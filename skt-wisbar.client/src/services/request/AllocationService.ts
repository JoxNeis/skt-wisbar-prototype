// Allocation: reserves stock in a bin × batch for one request line until it is picked. Candidates are filtered
// (released, not expired, available) and sorted FEFO (earliest expiry) then FIFO (earliest filled_at).
import { BaseService } from '@/services/base/BaseService';
import { stockService, type StockPicture } from '@/services/stock/StockService';
import { requestProgressService, type RequestProgress } from './RequestProgressService';
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog } from '@/services/reference/Catalog';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { Allocation } from '@/models/entities/stock/Allocation';
import { PickingDetail } from '@/models/entities/stock/PickingDetail';
import type { Request } from '@/models/entities/request/Request';
import type { ProductionOrder } from '@/models/entities/request/ProductionOrder';
import type { RequestDetail } from '@/models/entities/request/RequestDetail';
import type { AllocationStatus } from '@/models/enums';
import { round3 } from '@/utils/format';

export interface InventoryOption {
  inventoryId: number;
  binId: number;
  binCode: string;
  warehouseCode: string;
  batchId: number;
  batchCode: string;
  expiryDate: string | null;
  filledAt: string | null;
  available: number;
}

export interface AllocationProposal {
  requestDetailId: number;
  itemCode: string;
  itemName: string;
  batchCode: string | null;
  unitCode: string;
  open: number;
  picks: Array<InventoryOption & { amount: number }>;
  short: number;
  options: InventoryOption[];
}

export interface AllocationView {
  id: number;
  requestDetailId: number;
  binCode: string;
  warehouseCode: string;
  batchCode: string;
  itemName: string;
  expiryDate: string | null;
  amount: number;
  unitCode: string;
  status: AllocationStatus;
  reservedByName: string;
  reservedAt: string;
  pickedAmount: number | null;
}

export class AllocationService extends BaseService {
  /** The source warehouses of a request: a production order takes from the main warehouses, the others from from_warehouse. */
  sourceWarehouses(request: Request, c: Catalog): number[] {
    if (request.transactionHeaderType === 'production_order') return c.warehousesAt(request.locationId).filter(w => w.warehouseType === 'main').map(w => w.id);
    const from = (request as unknown as { fromWarehouseId?: number }).fromWarehouseId;
    return from ? [from] : [];
  }

  candidates(request: Request, detail: RequestDetail, c: Catalog, picture: StockPicture, excludeInventoryIds: number[] = []): InventoryOption[] {
    const warehouses = this.sourceWarehouses(request, c);
    const onDate = request.transactionHeaderType === 'production_order' ? (request as ProductionOrder).productionDate : this.today();
    const rows: InventoryOption[] = [];
    for (const inv of picture.inventories) {
      if (inv.currentAmount <= 0 || excludeInventoryIds.includes(inv.id)) continue;
      const bin = c.bin(inv.warehouseBinId);
      if (!bin || !warehouses.includes(bin.warehouseId)) continue;
      const wh = c.warehouse(bin.warehouseId);
      if (wh?.warehouseType === 'main' && bin.type !== 'storage' && bin.type !== 'buffer') continue;
      const batch = c.batch(inv.batchId);
      if (!batch || batch.itemId !== detail.itemId) continue;
      if (detail.batchId && batch.id !== detail.batchId) continue;
      if (!batch.isAllocatable || batch.isExpired(onDate)) continue;
      const available = stockService.available(picture, inv.id);
      if (available <= 0) continue;
      rows.push({ inventoryId: inv.id, binId: bin.id, binCode: bin.code, warehouseCode: wh?.code ?? '', batchId: batch.id, batchCode: batch.batchCode, expiryDate: batch.expiryDate, filledAt: inv.filledAt, available });
    }
    // FEFO, then FIFO
    return rows.sort((a, b) => (a.expiryDate ?? '9999').localeCompare(b.expiryDate ?? '9999') || (a.filledAt ?? '').localeCompare(b.filledAt ?? '') || a.binCode.localeCompare(b.binCode));
  }

  async proposals(progress: RequestProgress, c: Catalog, excludeInventoryIds: number[] = []): Promise<AllocationProposal[]> {
    if (!progress.request.isOpenForWork) return [];
    const picture = await stockService.picture();
    const out: AllocationProposal[] = [];
    for (const d of progress.details) {
      const p = progress.lines.find(l => l.requestDetailId === d.id)!;
      if (p.open <= 0) continue;
      const options = this.candidates(progress.request, d, c, picture, excludeInventoryIds);
      let left = p.open;
      const picks: AllocationProposal['picks'] = [];
      for (const o of options) {
        if (left <= 0) break;
        const take = round3(Math.min(left, o.available));
        picks.push({ ...o, amount: take });
        left = round3(left - take);
      }
      const item = c.item(d.itemId);
      out.push({ requestDetailId: d.id, itemCode: item?.code ?? '', itemName: item?.name ?? '', batchCode: c.batch(d.batchId)?.batchCode ?? null, unitCode: c.baseUnitCode(d.itemId), open: p.open, picks, short: left, options });
    }
    return out;
  }

  views(progress: RequestProgress, c: Catalog, picture: StockPicture): AllocationView[] {
    return progress.allocations.map(a => {
      const inv = picture.inventories.find(i => i.id === a.warehouseBinInventoryId);
      const bin = c.bin(inv?.warehouseBinId);
      const batch = c.batch(a.batchId);
      const line = progress.pickingLines.find(l => l.allocationId === a.id && l.activeKey === 1);
      return {
        id: a.id, requestDetailId: a.requestDetailId, binCode: bin?.code ?? '', warehouseCode: c.warehouse(bin?.warehouseId)?.code ?? '', batchCode: batch?.batchCode ?? '',
        itemName: c.item(batch?.itemId)?.name ?? '', expiryDate: batch?.expiryDate ?? null, amount: a.amount, unitCode: c.baseUnitCode(batch?.itemId), status: a.status,
        reservedByName: c.personName(a.reservedBy), reservedAt: a.reservedAt, pickedAmount: line ? line.amount : null,
      };
    }).sort((a, b) => a.status.localeCompare(b.status) || a.binCode.localeCompare(b.binCode));
  }

  /** Reserves the given amounts; the request becomes in_progress. */
  async save(requestId: number, rows: Array<{ requestDetailId: number; inventoryId: number; amount: number }>) {
    await this.requirePermission('allocation.manage');
    const [c, picture, progress] = await Promise.all([catalogService.load(), stockService.picture(), requestProgressService.progress(requestId)]);
    if (!progress.request.isOpenForWork) throw new AppError('Request.NotOpen');
    await this.data.transaction(async () => {
      for (const r of rows) {
        const detail = progress.details.find(d => d.id === r.requestDetailId);
        const line = progress.lines.find(l => l.requestDetailId === r.requestDetailId);
        if (!detail || !line) throw new AppError('Allocation.NotFound');
        ValidationManager.assert(r.amount > 0, 'Allocation.Amount.MustBePositive');
        if (r.amount > line.open + 1e-9) throw new AppError('Allocation.Amount.MoreThanOpen');
        const option = this.candidates(progress.request, detail, c, picture).find(o => o.inventoryId === r.inventoryId);
        if (!option) throw new AppError('Allocation.Batch.NotReleased');
        if (r.amount > option.available + 1e-9) throw new AppError('Allocation.Amount.MoreThanAvailable');
        const a = Allocation.create({
          warehouseBinInventoryId: r.inventoryId, batchId: option.batchId, amount: round3(r.amount), reservedBy: this.actorId(), reservedAt: this.now(),
          requestDetailId: detail.id, requestId, status: 'reserved',
        });
        ValidationManager.assertValid(a);
        picture.allocations.push(await this.data.insert(a));
        line.open = round3(line.open - r.amount);
      }
      await requestProgressService.refresh(requestId);
    });
    await this.log('allocation.create', progress.request.transactionHeaderType, requestId, `Mengalokasikan ${rows.length} baris untuk ${progress.request.documentNumber}`);
  }

  /** Releases a reservation that has not been picked: its stock is free again. */
  async release(allocationId: number) {
    await this.requirePermission('allocation.manage');
    const a = await this.data.get(Allocation, allocationId);
    if (a.status !== 'reserved') throw new AppError('Allocation.NotReserved');
    const active = (await this.data.list(PickingDetail, { allocation_id: allocationId })).some(l => l.activeKey === 1);
    if (active) throw new AppError('Allocation.NotReserved');
    await this.data.update(a, { status: 'released' });
    await this.log('allocation.release', 'allocation', allocationId, 'Melepas alokasi');
  }
}

export const allocationService = new AllocationService();
