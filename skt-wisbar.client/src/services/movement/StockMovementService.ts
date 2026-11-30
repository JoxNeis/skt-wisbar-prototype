// Bin move (a plain stock_movement): stock moved between bins of one warehouse. Every move is one OUT line from
// the source bin inventory and one IN line into the target, scanned in fixed steps: item → source bin → target
// bin → amount. Bin stock changes when the supervisor signs.
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { stockService } from '@/services/stock/StockService';
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog } from '@/services/reference/Catalog';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { BarcodeManager } from '@/managers/BarcodeManager';
import { StockMovement } from '@/models/entities/stock/StockMovement';
import { StockMovementDetail } from '@/models/entities/stock/StockMovementDetail';
import { WarehouseBinInventory } from '@/models/entities/facility/WarehouseBinInventory';
import type { DocumentStatus } from '@/models/enums';
import { round3, sum } from '@/utils/format';

export interface MoveView {
  outLineId: number;
  inLineId: number;
  batchCode: string;
  itemCode: string;
  itemName: string;
  warehouseCode: string;
  fromBinCode: string;
  toBinCode: string;
  amount: number;
  unitCode: string;
  palletCount: number | null;
  movedByName: string;
}

export interface StockMovementRow {
  id: number;
  documentNumber: string;
  status: DocumentStatus;
  moveCount: number;
  summary: string;
  createdByName: string;
  createdAt: string | null;
}

export interface StockMovementFull {
  movement: StockMovement;
  meta: DocumentMeta;
  moves: MoveView[];
  canEdit: boolean;
}

export interface MoveScan {
  label: string;
  fromBinCode: string;
  toBinCode: string;
  amount: number;
  palletCount: number | null;
}

export class StockMovementService extends BaseService {
  /** OUT then IN, in the order they were written. */
  pairs(lines: StockMovementDetail[]): Array<[StockMovementDetail, StockMovementDetail]> {
    const sorted = [...lines].sort((a, b) => a.id - b.id);
    const out: Array<[StockMovementDetail, StockMovementDetail]> = [];
    for (let i = 0; i + 1 < sorted.length; i += 2) if (sorted[i].type === 'out' && sorted[i + 1].type === 'in') out.push([sorted[i], sorted[i + 1]]);
    return out;
  }

  moveViews(lines: StockMovementDetail[], invs: WarehouseBinInventory[], c: Catalog): MoveView[] {
    return this.pairs(lines).map(([o, i]) => {
      const from = invs.find(x => x.id === o.warehouseBinInventoryId);
      const to = invs.find(x => x.id === i.warehouseBinInventoryId);
      const batch = c.batch(from?.batchId);
      const item = c.item(batch?.itemId);
      const fromBin = c.bin(from?.warehouseBinId);
      return {
        outLineId: o.id, inLineId: i.id, batchCode: batch?.batchCode ?? '', itemCode: item?.code ?? '', itemName: item?.name ?? '', warehouseCode: c.warehouse(fromBin?.warehouseId)?.code ?? '',
        fromBinCode: fromBin?.code ?? '', toBinCode: c.bin(to?.warehouseBinId)?.code ?? '', amount: o.amount, unitCode: c.baseUnitCode(item?.id), palletCount: o.palletCount, movedByName: c.personName(o.movedBy),
      };
    });
  }

  async list(): Promise<StockMovementRow[]> {
    const [c, docs, lines, invs] = await Promise.all([catalogService.load(), this.data.list(StockMovement, { location_id: this.locationId(), transaction_header_type: 'stock_movement' }), this.data.list(StockMovementDetail, { transaction_header_type: 'stock_movement' }), this.data.list(WarehouseBinInventory)]);
    return docs.map(d => {
      const moves = this.moveViews(lines.filter(l => l.transactionHeaderId === d.id), invs, c);
      return { id: d.id, documentNumber: d.documentNumber, status: d.status, moveCount: moves.length, summary: moves.slice(0, 2).map(m => `${m.fromBinCode} → ${m.toBinCode}`).join(', ') + (moves.length > 2 ? ' …' : ''), createdByName: c.personName(d.createdBy), createdAt: d.createdAt };
    }).sort((a, b) => b.id - a.id);
  }

  async get(id: number): Promise<StockMovementFull> {
    const [c, movement, lines, invs] = await Promise.all([catalogService.load(), this.data.get(StockMovement, id), this.data.list(StockMovementDetail, { transaction_header_id: id }), this.data.list(WarehouseBinInventory)]);
    let canEdit = false;
    try { await this.requirePermission('stock_movement.manage'); canEdit = movement.status === 'unsigned' && !movement.isDeleted; } catch { /* read only */ }
    return { movement, meta: await documentService.meta(movement, c), moves: this.moveViews(lines, invs, c), canEdit };
  }

  async create(remarks: string | null): Promise<number> {
    await this.requirePermission('stock_movement.manage');
    return (await documentService.createDraft(StockMovement.create({ remarks }))).id;
  }

  /** Adds one scanned move: OUT from the source bin, IN to the target bin of the same warehouse. */
  async addMove(id: number, scan: MoveScan) {
    await this.requirePermission('stock_movement.manage');
    const [c, movement, picture, lines] = await Promise.all([catalogService.load(), this.data.get(StockMovement, id), stockService.picture(), this.data.list(StockMovementDetail, { transaction_header_id: id })]);
    documentService.assertDraft(movement);
    const label = BarcodeManager.parseBoxLabel(scan.label);
    if (!label) throw new AppError('PutAway.Scan.WrongItem');
    const locationId = this.locationId();
    const sourceBins = [...c.bins.values()].filter(b => BarcodeManager.sameBin(scan.fromBinCode, b.code) && c.warehouse(b.warehouseId)?.locationId === locationId);
    const source = picture.inventories.find(inv => sourceBins.some(b => b.id === inv.warehouseBinId) && inv.currentAmount > 0 && (() => {
      const batch = c.batch(inv.batchId);
      return !!batch && BarcodeManager.labelMatches(label, c.item(batch.itemId)?.code ?? '', batch.batchCode);
    })());
    if (!source) throw new AppError('StockMovement.Scan.WrongBin');
    const fromBin = c.bin(source.warehouseBinId)!;
    const toBin = c.binsOf(fromBin.warehouseId).find(b => BarcodeManager.sameBin(scan.toBinCode, b.code));
    if (!toBin) throw new AppError('StockMovement.TargetBin.OtherWarehouse');
    if (toBin.id === fromBin.id) throw new AppError('StockMovement.TargetBin.SameAsSource');
    if (!toBin.active) throw new AppError('Plotting.Bin.Inactive');
    const itemId = c.batch(source.batchId)!.itemId;
    if (c.designationsOfBin(toBin.id, this.today()).length && !c.designation(toBin.id, itemId, this.today())) throw new AppError('Plotting.Bin.WrongWarehouse');
    const room = stockService.roomLeft(c, picture, toBin.id, itemId, this.today());
    if (room !== null && scan.amount > room + 1e-9) throw new AppError('Plotting.Bin.NoRoom', { room });
    ValidationManager.assert(scan.amount > 0, 'StockMovementDetail.Amount.MustBePositive');
    const draftOut = sum(lines.filter(l => l.type === 'out' && l.warehouseBinInventoryId === source.id), l => l.amount);
    if (scan.amount > round3(stockService.available(picture, source.id) - draftOut) + 1e-9) throw new AppError('Allocation.Amount.MoreThanAvailable');
    await this.data.transaction(async () => {
      const target = await stockService.inventoryFor(toBin.id, source.batchId);
      const common = { amount: scan.amount, palletCount: scan.palletCount, movedBy: this.actorId() };
      await documentService.addLine(movement, StockMovementDetail.create({ ...common, warehouseBinInventoryId: source.id, type: 'out' }));
      await documentService.addLine(movement, StockMovementDetail.create({ ...common, warehouseBinInventoryId: target.id, type: 'in' }));
    });
  }

  async removeMove(id: number, outLineId: number) {
    const movement = await this.data.get(StockMovement, id);
    documentService.assertDraft(movement);
    const lines = await this.data.list(StockMovementDetail, { transaction_header_id: id });
    const pair = this.pairs(lines).find(([o]) => o.id === outLineId);
    if (!pair) return;
    await this.data.transaction(async () => { for (const l of pair) await this.data.remove(StockMovementDetail, l.id); });
  }

  async beforeSign(id: number) {
    const lines = await this.data.list(StockMovementDetail, { transaction_header_id: id });
    ValidationManager.assert(lines.length > 0 && this.pairs(lines).length * 2 === lines.length, 'Document.NoLines');
  }

  async afterSign(id: number) {
    await stockService.apply(await this.data.list(StockMovementDetail, { transaction_header_id: id }));
  }
}

export const stockMovementService = new StockMovementService();
