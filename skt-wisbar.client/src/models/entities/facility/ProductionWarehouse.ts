import { Warehouse } from './Warehouse';
import { STORAGE_TYPES, type StorageType, type WarehouseType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** production_warehouses: a warehouse that belongs to a production: staging (today) or return (leftover for tomorrow). */
export class ProductionWarehouse extends Warehouse {
  static override readonly resource: string = 'production_warehouses';
  override warehouseType: WarehouseType = 'production';
  storageType: StorageType = 'staging';
  productionId = 0;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('ProductionWarehouse').id('productionId', this.productionId).oneOf('storageType', this.storageType, STORAGE_TYPES).list];
  }
}
