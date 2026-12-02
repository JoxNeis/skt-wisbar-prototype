import { Transaction } from '@/models/entities/document/Transaction';
import type { HeaderType, LineType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** handover_details: one per picked line, with the amount actually handed over. */
export class HandoverDetail extends Transaction {
  static override readonly resource: string = 'handover_details';
  static override readonly lineType: LineType = 'handover_detail';
  override transactionHeaderType: HeaderType = 'handover';
  override transactionType: LineType = 'handover_detail';

  handoverId = 0;
  pickingId = 0;
  pickingDetailId = 0;
  amount = 0;
  unitOfMeasurementId = 0;
  baseAmount = 0;
  remarks: string | null = null;
  activeKey: number | null = 1;

  override validate(): string[] {
    return ValidationManager.for('HandoverDetail').id('pickingDetailId', this.pickingDetailId).id('unitOfMeasurementId', this.unitOfMeasurementId).nonNegative('amount', this.amount).list;
  }
}
