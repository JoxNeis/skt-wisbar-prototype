import { SoftDeletableEntity } from '@/models/base/Model';
import { DOCUMENT_STATUSES, type DocumentStatus, type HeaderType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * transaction_headers: every document (CTI parent). A document is a draft (unsigned) until the creator's
 * supervisor signs it; then it is locked. A signed stock document can only be cancelled by a stock reversal.
 */
export abstract class TransactionHeader extends SoftDeletableEntity {
  static override readonly resource: string = 'transaction_headers';
  /** The transaction_header_type value of this document class. */
  static readonly headerType: HeaderType | null = null;

  uuid = '';
  transactionHeaderType: HeaderType = 'delivery_note';
  locationId = 0;
  /** Never reused, even after a draft is deleted. */
  documentNumber = '';
  status: DocumentStatus = 'unsigned';
  remarks: string | null = null;
  /** Creator. Their supervisor signs. */
  createdBy = 0;

  get isDraft(): boolean {
    return this.status === 'unsigned' && !this.isDeleted;
  }

  get isSigned(): boolean {
    return this.status === 'signed';
  }

  get isReversed(): boolean {
    return this.status === 'reversed';
  }

  /** Signed or reversed: header and lines can no longer change. */
  get isLocked(): boolean {
    return this.status !== 'unsigned';
  }

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('TransactionHeader').id('locationId', this.locationId).id('createdBy', this.createdBy)
        .oneOf('status', this.status, DOCUMENT_STATUSES).length('remarks', this.remarks, 0, 2000).list,
    ];
  }
}
