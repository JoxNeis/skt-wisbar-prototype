import { InventoryReservation } from './InventoryReservation';
import type { PlottingSourceHeaderType, PlottingSourceLineType, PlottingStatus, ReservationType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * plottings: room planned in one bin for a received line (incoming line, handover line or group return)
 * before it is physically moved. A planned plotting takes room at once; the put away carries it out.
 */
export class Plotting extends InventoryReservation {
  static override readonly resource: string = 'plottings';
  override reservationType: ReservationType = 'plotting';
  sourceTransactionId = 0;
  sourceTransactionType: PlottingSourceLineType = 'incoming_detail';
  sourceHeaderId = 0;
  sourceHeaderType: PlottingSourceHeaderType = 'incoming';
  status: PlottingStatus = 'planned';
  cancelReason: string | null = null;

  get takesRoom(): boolean {
    return this.status === 'planned';
  }

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('Plotting')
        .check((this.status === 'cancelled') === !ValidationManager.isEmpty(this.cancelReason), 'Plotting.CancelReason.ExactlyWhenCancelled').list,
    ];
  }
}
