import { SoftDeletableEntity } from '@/models/base/Model';
import type { HeaderType, LineType } from '@/models/enums';

/** transactions: every document line (CTI parent). occurred_at is the business time of the line. */
export abstract class Transaction extends SoftDeletableEntity {
  static override readonly resource: string = 'transactions';
  static readonly lineType: LineType | null = null;

  transactionHeaderId = 0;
  transactionHeaderType: HeaderType = 'delivery_note';
  transactionType: LineType = 'delivery_note_detail';
  occurredAt = '';
}
