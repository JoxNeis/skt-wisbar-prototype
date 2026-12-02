import { StockMovement } from './StockMovement';
import type { HeaderType, MovementType } from '@/models/enums';

/**
 * item_reclassifications: re-records stock already in a bin as another item or batch, without moving it:
 * one OUT line (old) and one IN line (new) in the same bin.
 */
export class ItemReclassification extends StockMovement {
  static override readonly resource: string = 'item_reclassifications';
  static override readonly headerType: HeaderType = 'item_reclassification';
  override transactionHeaderType: HeaderType = 'item_reclassification';
  outStockMovementDetailId = 0;
  outMovementType: MovementType = 'out';
  inStockMovementDetailId = 0;
  inMovementType: MovementType = 'in';
}
