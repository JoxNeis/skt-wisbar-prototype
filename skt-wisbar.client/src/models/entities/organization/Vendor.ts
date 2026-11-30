import { Organization } from './Organization';
import { VENDOR_TYPES, type OrganizationType, type VendorType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** vendors: suppliers, contractors and logistics companies; senders and receivers on delivery notes. */
export class Vendor extends Organization {
  static override readonly resource: string = 'vendors';
  override organizationType: OrganizationType = 'vendor';
  /** NULL = unspecified */
  type: VendorType | null = null;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('Vendor').oneOf('type', this.type, VENDOR_TYPES).list];
  }
}
