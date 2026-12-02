import { TransactionHeader } from '@/models/entities/document/TransactionHeader';
import type { HeaderType, RequestType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * handovers: picked material passed from the warehouse to the receiver. No stock effect (stock went down at
 * picking). An outbound goes to a driver (receiver_name) with our delivery note; every other type to a user
 * of the receiving warehouse.
 */
export class Handover extends TransactionHeader {
  static override readonly resource: string = 'handovers';
  static override readonly headerType: HeaderType = 'handover';
  override transactionHeaderType: HeaderType = 'handover';

  requestId = 0;
  requestType: RequestType = 'production_order';
  pickingId = 0;
  fromWarehouseId = 0;
  toWarehouseId: number | null = null;
  handedBy = 0;
  receivedBy: number | null = null;
  receiverName: string | null = null;
  deliveryNoteId: number | null = null;
  handedOverAt = '';
  activeKey: number | null = 1;

  get isOutbound(): boolean {
    return this.requestType === 'outbound';
  }

  override validate(): string[] {
    const v = ValidationManager.for('Handover').id('requestId', this.requestId).id('pickingId', this.pickingId).id('handedBy', this.handedBy);
    if (this.isOutbound) {
      v.check(this.receivedBy === null && this.toWarehouseId === null, 'Handover.Outbound.NoReceiverUser')
        .required('receiverName', this.receiverName).id('deliveryNoteId', this.deliveryNoteId);
    } else {
      v.id('receivedBy', this.receivedBy).id('toWarehouseId', this.toWarehouseId)
        .check(this.receiverName === null && this.deliveryNoteId === null, 'Handover.NotOutbound.NoDriver')
        .check(this.handedBy !== this.receivedBy, 'Handover.ReceivedBy.SameAsHandedBy');
    }
    return [...super.validate(), ...v.list];
  }
}
