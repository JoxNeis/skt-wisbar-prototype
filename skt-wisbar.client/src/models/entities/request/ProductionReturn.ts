import { Request } from './Request';
import type { HeaderType, StorageType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** production_returns: end-of-day leftover from staging into the production return bins. One active per production per day. */
export class ProductionReturn extends Request {
  static override readonly resource: string = 'production_returns';
  static override readonly headerType: HeaderType = 'production_return';
  override transactionHeaderType: HeaderType = 'production_return';
  productionId = 0;
  productionDate = '';
  fromWarehouseId = 0;
  fromStorageType: StorageType = 'staging';
  activeKey: number | null = 1;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('ProductionReturn').id('productionId', this.productionId).date('productionDate', this.productionDate).id('fromWarehouseId', this.fromWarehouseId).list];
  }
}
