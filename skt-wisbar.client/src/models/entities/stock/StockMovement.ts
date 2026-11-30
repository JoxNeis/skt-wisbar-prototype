import { TransactionHeader } from '@/models/entities/document/TransactionHeader';
import type { HeaderType } from '@/models/enums';

/**
 * stock_movements: CTI parent of every document that changes bin stock (picking, put away, item
 * reclassification, stock reversal). A plain stock_movement has no child table: it is a bin-to-bin move inside
 * one warehouse (one OUT line plus one IN line per batch moved).
 */
export class StockMovement extends TransactionHeader {
  static override readonly resource: string = 'stock_movements';
  static override readonly headerType: HeaderType = 'stock_movement';
  override transactionHeaderType: HeaderType = 'stock_movement';
}
