import { CodedEntity } from '@/models/base/Model';
import type { OrganizationType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** organizations: CTI parent of every company involved, our own locations and vendors. */
export abstract class Organization extends CodedEntity {
  static override readonly resource: string = 'organizations';
  static readonly MaxCodeLength = 15;

  organizationType: OrganizationType = 'vendor';
  address: string | null = null;

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('Organization')
        .required('code', this.code).length('code', this.code, 1, Organization.MaxCodeLength)
        .required('name', this.name).length('name', this.name, 1, 255).list,
    ];
  }
}
