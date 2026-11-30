// Item reclassification: stock already in a bin re-recorded as another item or batch, without moving it.
// Exactly one OUT line (old) and one IN line (new) in the same bin.
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { stockService } from '@/services/stock/StockService';
import { catalogService } from '@/services/reference/CatalogService';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { ItemReclassification } from '@/models/entities/stock/ItemReclassification';
import { StockMovement } from '@/models/entities/stock/StockMovement';
import { StockMovementDetail } from '@/models/entities/stock/StockMovementDetail';
import { WarehouseBinInventory } from '@/models/entities/facility/WarehouseBinInventory';
import { Batch } from '@/models/entities/item/Batch';
import type { DocumentStatus } from '@/models/enums';
import { addDays } from '@/utils/format';

export interface ReclassSide {
  lineId: number;
  binCode: string;
  warehouseCode: string;
  itemCode: string;
  itemName: string;
  batchCode: string;
  amount: number;
  unitCode: string;
}

export interface ReclassificationRow {
  id: number;
  documentNumber: string;
  status: DocumentStatus;
  out: ReclassSide | null;
  in: ReclassSide | null;
  createdByName: string;
  createdAt: string | null;
}

export interface ReclassificationFull extends ReclassificationRow {
  meta: DocumentMeta;
  remarks: string | null;
}

export interface ReclassificationInput {
  inventoryId: number;
  outAmount: number;
  newItemId: number;
  newBatchCode: string;
  newProductionDate: string | null;
  inAmount: number;
  palletCount: number | null;
  remarks: string | null;
}

export class ItemReclassificationService extends BaseService {
  private async rows(filter: Record<string, number | string>): Promise<ReclassificationFull[]> {
    const [c, docs, invs] = await Promise.all([catalogService.load(), this.data.list(ItemReclassification, filter), this.data.list(WarehouseBinInventory)]);
    const out: ReclassificationFull[] = [];
    for (const d of docs) {
      const lines = await this.data.list(StockMovementDetail, { transaction_header_id: d.id });
      const side = (l: StockMovementDetail | undefined): ReclassSide | null => {
        if (!l) return null;
        const inv = invs.find(i => i.id === l.warehouseBinInventoryId);
        const bin = c.bin(inv?.warehouseBinId);
        const batch = c.batch(inv?.batchId);
        const item = c.item(batch?.itemId);
        return { lineId: l.id, binCode: bin?.code ?? '', warehouseCode: c.warehouse(bin?.warehouseId)?.code ?? '', itemCode: item?.code ?? '', itemName: item?.name ?? '', batchCode: batch?.batchCode ?? '', amount: l.amount, unitCode: c.baseUnitCode(item?.id) };
      };
      out.push({
        id: d.id, documentNumber: d.documentNumber, status: d.status, out: side(lines.find(l => l.id === d.outStockMovementDetailId)), in: side(lines.find(l => l.id === d.inStockMovementDetailId)),
        createdByName: c.personName(d.createdBy), createdAt: d.createdAt, meta: await documentService.meta(d, c), remarks: d.remarks,
      });
    }
    return out.sort((a, b) => b.id - a.id);
  }

  async list(): Promise<ReclassificationRow[]> {
    return this.rows({ location_id: this.locationId() });
  }

  async get(id: number): Promise<ReclassificationFull> {
    const [row] = await this.rows({ id });
    if (!row) throw new AppError('ItemReclassification.NotFound');
    return row;
  }

  /** Creates the draft with its OUT (old) and IN (new) line in the same bin; a new batch is created when needed. */
  async create(input: ReclassificationInput): Promise<number> {
    await this.requirePermission('item_reclassification.manage');
    const [c, picture] = await Promise.all([catalogService.load(), stockService.picture()]);
    const inv = picture.inventories.find(i => i.id === input.inventoryId);
    if (!inv) throw new AppError('WarehouseBinInventory.NotFound');
    const oldBatch = c.batch(inv.batchId)!;
    ValidationManager.assert(input.outAmount > 0 && input.inAmount > 0, 'StockMovementDetail.Amount.MustBePositive');
    if (input.outAmount > stockService.available(picture, inv.id) + 1e-9) throw new AppError('Allocation.Amount.MoreThanAvailable');
    const newItem = c.item(input.newItemId);
    if (!newItem) throw new AppError('Item.NotFound');
    let newBatch = [...c.batches.values()].find(b => b.itemId === newItem.id && b.originOrganizationId === oldBatch.originOrganizationId && b.batchCode.toLowerCase() === input.newBatchCode.trim().toLowerCase());
    if (newBatch?.id === oldBatch.id) throw new AppError('ItemReclassification.SameBatch');
    return this.data.transaction(async () => {
      if (!newBatch) {
        const shelf = newItem.shelfLife(c.itemTypeOf(newItem.id));
        const created = Batch.create({
          itemId: newItem.id, originOrganizationId: oldBatch.originOrganizationId, batchCode: input.newBatchCode.trim(), productionDate: input.newProductionDate ?? oldBatch.productionDate,
          expiryDate: (input.newProductionDate ?? oldBatch.productionDate) && shelf !== null ? addDays(input.newProductionDate ?? oldBatch.productionDate!, shelf) : oldBatch.expiryDate,
          qualityStatus: 'released', administeredBy: this.actorId(),
        });
        ValidationManager.assertValid(created);
        newBatch = await this.data.insert(created);
      }
      // header first as a plain stock movement, then the two lines, then the reclassification subtype row
      const header = await documentService.createDraft(StockMovement.create({ transactionHeaderType: 'item_reclassification', remarks: input.remarks }));
      const target = await stockService.inventoryFor(inv.warehouseBinId, newBatch.id);
      const common = { palletCount: input.palletCount, movedBy: this.actorId(), transactionHeaderType: 'item_reclassification' as const };
      const outLine = await documentService.addLine(header, StockMovementDetail.create({ ...common, warehouseBinInventoryId: inv.id, type: 'out', amount: input.outAmount }));
      const inLine = await documentService.addLine(header, StockMovementDetail.create({ ...common, warehouseBinInventoryId: target.id, type: 'in', amount: input.inAmount }));
      await this.data.extend(ItemReclassification.create({ ...header, id: header.id, outStockMovementDetailId: outLine.id, inStockMovementDetailId: inLine.id }));
      return header.id;
    });
  }

  async beforeSign(id: number) {
    const doc = await this.data.get(ItemReclassification, id);
    const lines = await this.data.list(StockMovementDetail, { transaction_header_id: id });
    ValidationManager.assert(lines.length === 2, 'ItemReclassification.AlreadyHasLines');
    const invs = await this.data.list(WarehouseBinInventory, { id: [doc.outStockMovementDetailId, doc.inStockMovementDetailId].map(x => lines.find(l => l.id === x)?.warehouseBinInventoryId ?? 0) });
    ValidationManager.assert(invs.length === 2 && invs[0].warehouseBinId === invs[1].warehouseBinId, 'ItemReclassification.Bin.Different');
  }

  async afterSign(id: number) {
    await stockService.apply(await this.data.list(StockMovementDetail, { transaction_header_id: id }));
  }
}

export const itemReclassificationService = new ItemReclassificationService();
