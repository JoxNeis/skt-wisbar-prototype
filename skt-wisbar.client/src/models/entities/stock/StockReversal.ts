import { StockMovement } from './StockMovement';
import type { HeaderType, StockHeaderType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * stock_reversals: cancels a signed stock document by adding the exact opposite of every line; once signed
 * the original becomes reversed. A stock reversal itself can never be reversed.
 */
export class StockReversal extends StockMovement {
  static override readonly resource: string = 'stock_reversals';
  static override readonly headerType: HeaderType = 'stock_reversal';
  override transactionHeaderType: HeaderType = 'stock_reversal';
  reversedTransactionHeaderId = 0;
  reversedHeaderType: Exclude<StockHeaderType, 'stock_reversal'> = 'put_away';
  activeKey: number | null = 1;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('StockReversal').id('reversedTransactionHeaderId', this.reversedTransactionHeaderId)
      .check((this.reversedHeaderType as string) !== 'stock_reversal', 'StockReversal.ReversedHeaderType.CannotReverseReversal').list];
  }
}
