import { Transaction } from '@/models/entities/document/Transaction';
import type { HeaderType, LineType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** request_details: a requested line. batch_id is NULL exactly on a production order. */
export class RequestDetail extends Transaction {
  static override readonly resource: string = 'request_details';
  static override readonly lineType: LineType = 'request_detail';
  override transactionHeaderType: HeaderType = 'production_order';
  override transactionType: LineType = 'request_detail';

  requestId = 0;
  itemId = 0;
  batchId: number | null = null;
  amount = 0;
  unitOfMeasurementId = 0;
  baseAmount = 0;
  remarks: string | null = null;

  override validate(): string[] {
    return ValidationManager.for('RequestDetail').id('itemId', this.itemId).id('unitOfMeasurementId', this.unitOfMeasurementId).positive('amount', this.amount)
      .check(this.transactionHeaderType === 'production_order' ? this.batchId === null : this.batchId !== null, this.transactionHeaderType === 'production_order' ? 'RequestDetail.BatchId.NotOnProductionOrder' : 'RequestDetail.BatchId.Required').list;
  }
}
