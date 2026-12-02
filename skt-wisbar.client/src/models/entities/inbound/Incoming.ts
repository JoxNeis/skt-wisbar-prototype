import { TransactionHeader } from '@/models/entities/document/TransactionHeader';
import type { HeaderType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * incomings: what actually arrived, checked against the delivery note. No stock effect by itself:
 * stock goes up when the received goods are plotted and put away.
 */
export class Incoming extends TransactionHeader {
  static override readonly resource: string = 'incomings';
  static override readonly headerType: HeaderType = 'incoming';
  override transactionHeaderType: HeaderType = 'incoming';

  deliveryNoteId = 0;
  /** actual sender and receiver */
  fromOrganizationId = 0;
  toOrganizationId = 0;
  vehiclePlateNumber = '';
  driverName: string | null = null;
  actualArrivalDate = '';
  serviceName = '';
  activeKey: number | null = 1;

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('Incoming').id('deliveryNoteId', this.deliveryNoteId).id('fromOrganizationId', this.fromOrganizationId).id('toOrganizationId', this.toOrganizationId)
        .check(this.fromOrganizationId !== this.toOrganizationId, 'Incoming.Organizations.Same')
        .required('vehiclePlateNumber', this.vehiclePlateNumber).date('actualArrivalDate', this.actualArrivalDate).required('serviceName', this.serviceName).list,
    ];
  }
}
