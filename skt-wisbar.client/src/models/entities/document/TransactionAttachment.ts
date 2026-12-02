import { SoftDeletableEntity } from '@/models/base/Model';

/** transaction_attachments: files of a document or one line; can be added even after signing. */
export class TransactionAttachment extends SoftDeletableEntity {
  static override readonly resource: string = 'transaction_attachments';
  transactionHeaderId = 0;
  transactionId: number | null = null;
  attachmentId = 0;
}
