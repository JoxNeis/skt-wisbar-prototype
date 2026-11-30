import { Transaction } from './Transaction';

/** A transaction line read without its subtype. */
export class DocumentLine extends Transaction {
  static override readonly resource: string = 'transactions';
}
