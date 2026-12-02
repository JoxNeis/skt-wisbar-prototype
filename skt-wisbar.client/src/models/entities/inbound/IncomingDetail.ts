import { Transaction } from '@/models/entities/document/Transaction';
import { ACCEPTANCES, type Acceptance, type HeaderType, type LineType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** incoming_details: a received batch and amount as counted; accepted (to storage) or rejected (to quarantine). */
export class IncomingDetail extends Transaction {
  static override readonly resource: string = 'incoming_details';
  static override readonly lineType: LineType = 'incoming_detail';
  override transactionHeaderType: HeaderType = 'incoming';
  override transactionType: LineType = 'incoming_detail';

  incomingId = 0;
  deliveryNoteId = 0;
  /** NULL = not on the delivery note */
  deliveryNoteDetailId: number | null = null;
  batchId = 0;
  amount = 0;
  unitOfMeasurementId = 0;
  /** Same quantity in the item base unit (a trigger in the database) */
  baseAmount = 0;
  acceptance: Acceptance = 'accepted';
  rejectReason: string | null = null;
  remarks: string | null = null;

  override validate(): string[] {
    return ValidationManager.for('IncomingDetail').id('batchId', this.batchId).id('unitOfMeasurementId', this.unitOfMeasurementId).positive('amount', this.amount)
      .oneOf('acceptance', this.acceptance, ACCEPTANCES)
      .check(this.acceptance !== 'rejected' || !ValidationManager.isEmpty(this.rejectReason), 'IncomingDetail.RejectReason.Required')
      .check(this.acceptance !== 'accepted' || ValidationManager.isEmpty(this.rejectReason), 'IncomingDetail.RejectReason.OnlyWhenRejected').list;
  }
}
