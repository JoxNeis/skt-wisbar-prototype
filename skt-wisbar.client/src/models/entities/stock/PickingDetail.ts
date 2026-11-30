import { StockMovementDetail } from './StockMovementDetail';
import type { HeaderType, LineType, MovementType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** picking_details: one OUT line per allocation, on the allocation's bin inventory. */
export class PickingDetail extends StockMovementDetail {
  static override readonly resource: string = 'picking_details';
  static override readonly lineType: LineType = 'picking_detail';
  override transactionHeaderType: HeaderType = 'picking';
  override transactionType: LineType = 'picking_detail';
  override type: MovementType = 'out';
  pickingId = 0;
  requestId = 0;
  allocationId = 0;
  activeKey: number | null = 1;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('PickingDetail').check(this.type === 'out', 'PickingDetail.Type.MustBeOut').id('allocationId', this.allocationId).list];
  }
}
