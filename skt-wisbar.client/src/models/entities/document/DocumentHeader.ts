import { TransactionHeader } from './TransactionHeader';

/** A transaction header read without its subtype, for lists of every document and for signing. */
export class DocumentHeader extends TransactionHeader {
  static override readonly resource: string = 'transaction_headers';
}
