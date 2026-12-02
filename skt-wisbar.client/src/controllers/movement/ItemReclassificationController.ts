import { itemReclassificationService, type ReclassificationFull, type ReclassificationRow, type ReclassSide } from '@/services/movement/ItemReclassificationService';
import { ValidationManager as V } from '@/managers/ValidationManager';

export type { ReclassificationFull, ReclassificationRow, ReclassSide };

export class ItemReclassificationController {
  list(): Promise<ReclassificationRow[]> {
    return itemReclassificationService.list();
  }

  get(id: unknown): Promise<ReclassificationFull> {
    return itemReclassificationService.get(V.parseId(id, 'id'));
  }

  create(form: { inventoryId: unknown; outAmount: unknown; newItemId: unknown; newBatchCode: unknown; newProductionDate: unknown; inAmount: unknown; palletCount: unknown; remarks: unknown }): Promise<number> {
    return itemReclassificationService.create({
      inventoryId: V.parseId(form.inventoryId, 'warehouseBinInventoryId'), outAmount: V.parseNumber(form.outAmount, 'amount'), newItemId: V.parseId(form.newItemId, 'itemId'),
      newBatchCode: V.requireText(form.newBatchCode, 'batchCode'), newProductionDate: V.parseOptionalDate(form.newProductionDate, 'productionDate'),
      inAmount: V.parseNumber(form.inAmount, 'amount'), palletCount: V.parseOptionalNumber(form.palletCount, 'palletCount'), remarks: V.parseText(form.remarks),
    });
  }
}

export const itemReclassificationController = new ItemReclassificationController();
