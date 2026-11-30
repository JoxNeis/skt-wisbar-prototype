import { Entity } from '@/models/base/Model';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * warehouse_bin_inventories: the stock of one batch in one bin (base unit). A cache of the signed stock lines;
 * rows are never deleted, so an empty bin keeps its history. filled_at drives FIFO.
 */
export class WarehouseBinInventory extends Entity {
  static override readonly resource: string = 'warehouse_bin_inventories';
  warehouseBinId = 0;
  batchId = 0;
  currentAmount = 0;
  currentPalletAmount = 0;
  filledAt: string | null = null;
  depletedAt: string | null = null;

  get isEmpty(): boolean {
    return this.currentAmount <= 0;
  }

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('WarehouseBinInventory').nonNegative('currentAmount', this.currentAmount).nonNegative('currentPalletAmount', this.currentPalletAmount)
        .check(!(this.currentPalletAmount > 0 && this.currentAmount <= 0), 'WarehouseBinInventory.Pallets.WithoutStock').list,
    ];
  }
}
