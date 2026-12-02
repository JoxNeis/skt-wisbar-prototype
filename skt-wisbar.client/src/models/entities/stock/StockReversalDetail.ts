import { StockMovementDetail } from './StockMovementDetail';
import type { HeaderType, LineType } from '@/models/enums';

/** stock_reversal_details: the exact opposite of one original line (same bin inventory, amount and pallets). */
export class StockReversalDetail extends StockMovementDetail {
  static override readonly resource: string = 'stock_reversal_details';
  static override readonly lineType: LineType = 'stock_reversal_detail';
  override transactionHeaderType: HeaderType = 'stock_reversal';
  override transactionType: LineType = 'stock_reversal_detail';
  stockReversalId = 0;
  reversedTransactionHeaderId = 0;
  reversesStockMovementDetailId = 0;
  activeKey: number | null = 1;
}
