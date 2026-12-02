import { StockMovementDetail } from './StockMovementDetail';
import type { HeaderType, LineType, MovementType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** put_away_details: one IN line per plotting, on the plotting's bin inventory. */
export class PutAwayDetail extends StockMovementDetail {
  static override readonly resource: string = 'put_away_details';
  static override readonly lineType: LineType = 'put_away_detail';
  override transactionHeaderType: HeaderType = 'put_away';
  override transactionType: LineType = 'put_away_detail';
  override type: MovementType = 'in';
  putAwayId = 0;
  sourceHeaderId = 0;
  plottingId = 0;
  activeKey: number | null = 1;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('PutAwayDetail').check(this.type === 'in', 'PutAwayDetail.Type.MustBeIn').id('plottingId', this.plottingId).list];
  }
}
