import { TimeBoundAssignment } from '@/models/base/TimeBoundAssignment';
import type { StorageType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** production_return_bins: bins in the production's own return warehouse that receive the end-of-day leftover. */
export class ProductionReturnBin extends TimeBoundAssignment {
  static override readonly resource: string = 'production_return_bins';
  productionId = 0;
  warehouseId = 0;
  storageType: StorageType = 'return';
  warehouseBinId = 0;
  assignedBy = 0;

  override validate(): string[] {
    return [...this.validity('ProductionReturnBin'), ...ValidationManager.for('ProductionReturnBin').id('productionId', this.productionId).id('warehouseId', this.warehouseId).id('warehouseBinId', this.warehouseBinId).list];
  }
}
