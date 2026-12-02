// Picking: takes the allocated stock out of its bins (stock OUT on signing). Each allocation is picked in fixed
// steps: item label → bin → amount. One picking per request and warehouse; one active line per allocation.
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { stockService, type StockPicture } from '@/services/stock/StockService';
import { requestProgressService, type RequestProgress } from './RequestProgressService';
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog } from '@/services/reference/Catalog';
import type { ScanInput, ScanTaskView } from '@/services/inbound/PutAwayService';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { BarcodeManager } from '@/managers/BarcodeManager';
import { Allocation } from '@/models/entities/stock/Allocation';
import { Picking } from '@/models/entities/stock/Picking';
import { PickingDetail } from '@/models/entities/stock/PickingDetail';
import { WarehouseBinInventory } from '@/models/entities/facility/WarehouseBinInventory';
import { naturalCompare } from '@/utils/format';

export interface PickingView {
  picking: Picking;
  meta: DocumentMeta;
  warehouseCode: string;
  lines: Array<{ id: number; binCode: string; batchCode: string; itemName: string; reserved: number; amount: number; unitCode: string; movedByName: string }>;
}

export class PickingService extends BaseService {
  /** Reserved allocations that have no picking line yet, sorted by bin path. */
  tasks(progress: RequestProgress, c: Catalog, picture: StockPicture): ScanTaskView[] {
    const active = progress.pickingLines.filter(l => l.activeKey === 1);
    return progress.allocations.filter(a => a.status === 'reserved' && !active.some(l => l.allocationId === a.id)).map(a => {
      const inv = picture.inventories.find(i => i.id === a.warehouseBinInventoryId);
      const bin = c.bin(inv?.warehouseBinId);
      const batch = c.batch(a.batchId);
      const item = c.item(batch?.itemId);
      return {
        id: a.id, binId: bin?.id ?? 0, binCode: bin?.code ?? '', warehouseCode: c.warehouse(bin?.warehouseId)?.code ?? '', binType: bin?.type ?? 'storage',
        itemId: item?.id ?? 0, itemCode: item?.code ?? '', itemName: item?.name ?? '', batchId: a.batchId, batchCode: batch?.batchCode ?? '', expiryDate: batch?.expiryDate ?? null,
        amount: a.amount, unitCode: c.baseUnitCode(item?.id),
        demoLabel: BarcodeManager.formatBoxLabel(item?.code ?? '', batch?.batchCode ?? '', batch?.productionDate ?? null, 1, a.amount, c.baseUnitCode(item?.id)),
      };
    }).sort((a, b) => a.warehouseCode.localeCompare(b.warehouseCode) || naturalCompare(a.binCode, b.binCode));
  }

  async views(progress: RequestProgress, c: Catalog, picture: StockPicture): Promise<PickingView[]> {
    const out: PickingView[] = [];
    for (const p of progress.pickings.filter(x => !x.isDeleted)) {
      const lines = progress.pickingLines.filter(l => l.pickingId === p.id && !l.isDeleted);
      out.push({
        picking: p, meta: await documentService.meta(p, c), warehouseCode: c.warehouse(p.fromWarehouseId)?.code ?? '',
        lines: lines.map(l => {
          const inv = picture.inventories.find(i => i.id === l.warehouseBinInventoryId);
          const batch = c.batch(inv?.batchId);
          return {
            id: l.id, binCode: c.bin(inv?.warehouseBinId)?.code ?? '', batchCode: batch?.batchCode ?? '', itemName: c.item(batch?.itemId)?.name ?? '',
            reserved: progress.allocations.find(a => a.id === l.allocationId)?.amount ?? 0, amount: l.amount, unitCode: c.baseUnitCode(batch?.itemId), movedByName: c.personName(l.movedBy),
          };
        }),
      });
    }
    return out;
  }

  /** One scanned pick: the label must be the allocated batch, the bin the allocated bin, the amount at most the allocation. */
  async confirm(allocationId: number, scan: ScanInput) {
    if (!(await this.can('floor.scan')) && !(await this.can('picking.manage'))) throw new AppError('Permission.Denied');
    const [c, allocation] = await Promise.all([catalogService.load(), this.data.get(Allocation, allocationId)]);
    if (allocation.status !== 'reserved') throw new AppError('Allocation.NotReserved');
    const inv = await this.data.get(WarehouseBinInventory, allocation.warehouseBinInventoryId);
    const bin = c.bin(inv.warehouseBinId)!;
    const batch = c.batch(allocation.batchId)!;
    const item = c.item(batch.itemId)!;
    const label = BarcodeManager.parseBoxLabel(scan.label);
    if (!label || !BarcodeManager.labelMatches(label, item.code, batch.batchCode)) throw new AppError('Picking.Scan.WrongItem');
    if (!BarcodeManager.sameBin(scan.binCode, bin.code)) throw new AppError('Picking.Scan.WrongBin');
    ValidationManager.assert(scan.amount > 0, 'PickingDetail.Amount.MustBePositive');
    if (scan.amount > allocation.amount + 1e-9) throw new AppError('Picking.Amount.MoreThanAllocated');
    const existing = (await this.data.list(PickingDetail, { allocation_id: allocationId })).find(l => l.activeKey === 1);
    if (existing) throw new AppError('Database.Duplicate');
    await this.data.transaction(async () => {
      const open = (await this.data.list(Picking, { request_id: allocation.requestId, from_warehouse_id: bin.warehouseId, status: 'unsigned' })).find(p => !p.isDeleted);
      const picking = open ?? await documentService.createDraft(Picking.create({ requestId: allocation.requestId, fromWarehouseId: bin.warehouseId }));
      await documentService.addLine(picking, PickingDetail.create({
        pickingId: picking.id, requestId: allocation.requestId, allocationId, warehouseBinInventoryId: inv.id, type: 'out', amount: scan.amount, palletCount: scan.palletCount, movedBy: this.actorId(),
      }));
    });
  }

  private async can(code: 'floor.scan' | 'picking.manage') {
    try { await this.requirePermission(code); return true; } catch { return false; }
  }

  async removeLine(lineId: number) {
    const line = await this.data.get(PickingDetail, lineId);
    const picking = await this.data.get(Picking, line.pickingId);
    documentService.assertDraft(picking);
    await this.data.update(line, { activeKey: null });
    await this.data.remove(PickingDetail, lineId);
  }

  async beforeSign(id: number) {
    const lines = (await this.data.list(PickingDetail, { picking_id: id })).filter(l => l.activeKey === 1);
    ValidationManager.assert(lines.length > 0, 'Document.NoLines');
    for (const l of lines) ValidationManager.assertValid(l);
  }

  /** On signing: bin stock goes down and the allocations become picked. */
  async afterSign(id: number) {
    const picking = await this.data.get(Picking, id);
    const lines = (await this.data.list(PickingDetail, { picking_id: id })).filter(l => l.activeKey === 1);
    await stockService.apply(lines);
    for (const l of lines) await this.data.update(await this.data.get(Allocation, l.allocationId), { status: 'picked' });
    await requestProgressService.refresh(picking.requestId);
  }
}

export const pickingService = new PickingService();
