import { Transaction } from '@/models/entities/document/Transaction';
import { MOVEMENT_TYPES, type HeaderType, type LineType, type MovementType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * stock_movement_details: one stock line, IN or OUT of one bin inventory (bin × batch). The sum of the signed
 * lines is the bin stock. Picking, put-away and reversal lines are its CTI children.
 */
export class StockMovementDetail extends Transaction {
  static override readonly resource: string = 'stock_movement_details';
  static override readonly lineType: LineType = 'stock_movement_detail';
  override transactionHeaderType: HeaderType = 'stock_movement';
  override transactionType: LineType = 'stock_movement_detail';

  warehouseBinInventoryId = 0;
  type: MovementType = 'in';
  /** base unit, > 0 */
  amount = 0;
  /** NULL = not counted */
  palletCount: number | null = null;
  /** who physically moved it */
  movedBy = 0;

  /** + for in, − for out */
  get signedAmount(): number {
    return this.type === 'in' ? this.amount : -this.amount;
  }

  override validate(): string[] {
    return ValidationManager.for('StockMovementDetail').id('warehouseBinInventoryId', this.warehouseBinInventoryId).oneOf('type', this.type, MOVEMENT_TYPES)
      .positive('amount', this.amount).nonNegative('palletCount', this.palletCount).id('movedBy', this.movedBy).list;
  }
}
