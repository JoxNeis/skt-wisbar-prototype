import { Transaction } from '@/models/entities/document/Transaction';
import type { HeaderType, LineType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** delivery_note_details: a line as written on the note (amount in the unit written). */
export class DeliveryNoteDetail extends Transaction {
  static override readonly resource: string = 'delivery_note_details';
  static override readonly lineType: LineType = 'delivery_note_detail';
  override transactionHeaderType: HeaderType = 'delivery_note';
  override transactionType: LineType = 'delivery_note_detail';

  deliveryNoteId = 0;
  itemId = 0;
  /** NULL if not printed on the note or not created yet */
  batchId: number | null = null;
  amount = 0;
  unitOfMeasurementId = 0;

  override validate(): string[] {
    return ValidationManager.for('DeliveryNoteDetail').id('itemId', this.itemId).id('unitOfMeasurementId', this.unitOfMeasurementId).positive('amount', this.amount).list;
  }
}
