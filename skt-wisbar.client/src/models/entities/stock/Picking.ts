import { StockMovement } from './StockMovement';
import type { HeaderType } from '@/models/enums';

/** pickings: takes the allocated stock of one request out of the bins of one warehouse (stock OUT on signing). */
export class Picking extends StockMovement {
  static override readonly resource: string = 'pickings';
  static override readonly headerType: HeaderType = 'picking';
  override transactionHeaderType: HeaderType = 'picking';
  requestId = 0;
  fromWarehouseId = 0;
}
