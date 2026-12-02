import { Request } from './Request';
import type { HeaderType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** internal_transfers: stock between two warehouses of the same location. */
export class InternalTransfer extends Request {
  static override readonly resource: string = 'internal_transfers';
  static override readonly headerType: HeaderType = 'internal_transfer';
  override transactionHeaderType: HeaderType = 'internal_transfer';
  fromWarehouseId = 0;
  toWarehouseId = 0;

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('InternalTransfer').id('fromWarehouseId', this.fromWarehouseId).id('toWarehouseId', this.toWarehouseId)
        .check(this.fromWarehouseId !== this.toWarehouseId, 'InternalTransfer.Warehouses.Same').list,
    ];
  }
}
