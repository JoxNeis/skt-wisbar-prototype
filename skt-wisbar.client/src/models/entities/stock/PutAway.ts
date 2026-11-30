import { StockMovement } from './StockMovement';
import type { HeaderType, PlottingSourceHeaderType } from '@/models/enums';

/**
 * put_aways: places the plotted goods of one source document into their bins (stock IN on signing).
 * One active put away per incoming or handover; a production day sheet may have several.
 */
export class PutAway extends StockMovement {
  static override readonly resource: string = 'put_aways';
  static override readonly headerType: HeaderType = 'put_away';
  override transactionHeaderType: HeaderType = 'put_away';
  sourceHeaderId = 0;
  sourceHeaderType: PlottingSourceHeaderType = 'incoming';
  activeKey: number | null = 1;
}
