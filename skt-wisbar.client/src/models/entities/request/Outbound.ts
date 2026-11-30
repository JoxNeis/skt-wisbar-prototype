import { Request } from './Request';
import type { HeaderType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** outbounds: stock out of our location to another organization; ends at the handover to the driver. */
export class Outbound extends Request {
  static override readonly resource: string = 'outbounds';
  static override readonly headerType: HeaderType = 'outbound';
  override transactionHeaderType: HeaderType = 'outbound';
  fromWarehouseId = 0;
  toOrganizationId = 0;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('Outbound').id('fromWarehouseId', this.fromWarehouseId).id('toOrganizationId', this.toOrganizationId).list];
  }
}
