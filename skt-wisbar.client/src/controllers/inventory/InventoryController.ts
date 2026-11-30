import { inventoryService, NEAR_EXPIRY_DAYS, type BatchRow, type BinView, type ExpiryState, type FillState, type StockRow } from '@/services/inventory/InventoryService';
import { ValidationManager as V } from '@/managers/ValidationManager';
import { AppError } from '@/managers/AppError';
import { QUALITY_STATUSES, type QualityStatus } from '@/models/enums';

export type { BatchRow, BinView, ExpiryState, FillState, StockRow };
export { NEAR_EXPIRY_DAYS };

export class InventoryController {
  stock(): Promise<StockRow[]> {
    return inventoryService.stock();
  }

  warehouses() {
    return inventoryService.warehouses();
  }

  map(warehouseId: unknown): Promise<BinView[]> {
    return inventoryService.map(V.parseId(warehouseId, 'warehouseId'));
  }

  batches(): Promise<BatchRow[]> {
    return inventoryService.batches();
  }

  setQuality(batchId: unknown, status: unknown) {
    if (!(QUALITY_STATUSES as readonly string[]).includes(String(status))) throw new AppError('Batch.QualityStatus.InvalidValue');
    return inventoryService.setQuality(V.parseId(batchId, 'batchId'), status as QualityStatus);
  }

  designate(form: { binId: unknown; itemId: unknown; maximumAmount: unknown; validFrom: unknown }) {
    return inventoryService.designate(V.parseId(form.binId, 'warehouseBinId'), V.parseId(form.itemId, 'itemId'), V.parseNumber(form.maximumAmount, 'maximumAmount'), V.parseOptionalDate(form.validFrom, 'validFrom'));
  }

  endDesignation(id: unknown) {
    return inventoryService.endDesignation(V.parseId(id, 'id'));
  }

  setBinActive(binId: unknown, active: boolean) {
    return inventoryService.setBinActive(V.parseId(binId, 'warehouseBinId'), active);
  }
}

export const inventoryController = new InventoryController();
