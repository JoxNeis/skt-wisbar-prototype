import { Request } from './Request';
import type { HeaderType, StorageType, WarehouseType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** production_rejects: unfit material found in production (staging or return) moved to quarantine. */
export class ProductionReject extends Request {
  static override readonly resource: string = 'production_rejects';
  static override readonly headerType: HeaderType = 'production_reject';
  override transactionHeaderType: HeaderType = 'production_reject';
  productionId = 0;
  fromWarehouseId = 0;
  fromStorageType: StorageType = 'staging';
  toWarehouseId = 0;
  toWarehouseType: WarehouseType = 'quarantine';

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('ProductionReject').id('productionId', this.productionId).id('fromWarehouseId', this.fromWarehouseId).id('toWarehouseId', this.toWarehouseId)
        .check(this.fromWarehouseId !== this.toWarehouseId, 'ProductionReject.Warehouses.Same').list,
    ];
  }
}
