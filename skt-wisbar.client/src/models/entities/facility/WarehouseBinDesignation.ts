import { TimeBoundAssignment } from '@/models/base/TimeBoundAssignment';
import { ValidationManager } from '@/managers/ValidationManager';

/** warehouse_bin_designations: which item a bin is for and its maximum amount (base unit), per period. */
export class WarehouseBinDesignation extends TimeBoundAssignment {
  static override readonly resource: string = 'warehouse_bin_designations';
  warehouseBinId = 0;
  itemId = 0;
  maximumAmount = 0;
  designatedBy = 0;

  override validate(): string[] {
    return [...this.validity('WarehouseBinDesignation'), ...ValidationManager.for('WarehouseBinDesignation').id('warehouseBinId', this.warehouseBinId).id('itemId', this.itemId).positive('maximumAmount', this.maximumAmount).list];
  }
}
