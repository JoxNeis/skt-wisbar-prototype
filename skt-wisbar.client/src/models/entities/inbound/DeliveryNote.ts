import { TransactionHeader } from '@/models/entities/document/TransactionHeader';
import type { HeaderType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * delivery_notes: who sends goods to whom, by which vehicle, when. For goods coming in it is the reference
 * the incoming is checked against; for an outbound WISBAR issues one from our location to the receiver.
 */
export class DeliveryNote extends TransactionHeader {
  static override readonly resource: string = 'delivery_notes';
  static override readonly headerType: HeaderType = 'delivery_note';
  override transactionHeaderType: HeaderType = 'delivery_note';

  /** Number printed by the sender */
  deliveryNumber = '';
  deliveryDate: string | null = null;
  fromOrganizationId = 0;
  toOrganizationId = 0;
  vehiclePlateNumber = '';
  estimatedArrivalDate = '';
  serviceName = '';
  /** 1 = draft or signed, NULL = reversed or deleted */
  activeKey: number | null = 1;

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('DeliveryNote').required('deliveryNumber', this.deliveryNumber).length('deliveryNumber', this.deliveryNumber, 1, 63)
        .id('fromOrganizationId', this.fromOrganizationId).id('toOrganizationId', this.toOrganizationId)
        .check(this.fromOrganizationId !== this.toOrganizationId, 'DeliveryNote.Organizations.Same')
        .required('vehiclePlateNumber', this.vehiclePlateNumber).date('estimatedArrivalDate', this.estimatedArrivalDate)
        .date('deliveryDate', this.deliveryDate, true).required('serviceName', this.serviceName).list,
    ];
  }
}
