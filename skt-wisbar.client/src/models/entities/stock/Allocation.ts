import { InventoryReservation } from './InventoryReservation';
import type { AllocationStatus, ReservationType } from '@/models/enums';

/** allocations: stock in one bin × batch reserved for one request line until it is picked or released. */
export class Allocation extends InventoryReservation {
  static override readonly resource: string = 'allocations';
  override reservationType: ReservationType = 'allocation';
  requestDetailId = 0;
  requestId = 0;
  status: AllocationStatus = 'reserved';

  get holdsStock(): boolean {
    return this.status === 'reserved';
  }
}
