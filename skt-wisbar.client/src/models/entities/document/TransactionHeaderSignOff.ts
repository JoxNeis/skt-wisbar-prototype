import { Entity } from '@/models/base/Model';
import type { SignOffDecision } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * transaction_header_sign_offs: append-only decisions of the creator's supervisor. A signed sign-off carries
 * an HMAC of the signed content (tamper evidence); a rejection needs remarks and leaves the document a draft.
 */
export class TransactionHeaderSignOff extends Entity {
  static override readonly resource: string = 'transaction_header_sign_offs';
  transactionHeaderId = 0;
  decision: SignOffDecision = 'signed';
  remarks: string | null = null;
  signedBy = 0;
  signedAt = '';
  hashAlgorithm = 'hmac-sha256';
  hashKey = '';

  override validate(): string[] {
    return ValidationManager.for('SignOff').id('transactionHeaderId', this.transactionHeaderId).id('signedBy', this.signedBy)
      .check(this.decision !== 'rejected' || !ValidationManager.isEmpty(this.remarks), 'SignOff.Remarks.RequiredWhenRejected').list;
  }
}
