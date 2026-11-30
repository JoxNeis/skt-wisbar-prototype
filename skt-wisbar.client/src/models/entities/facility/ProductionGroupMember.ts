import { TimeBoundAssignment } from '@/models/base/TimeBoundAssignment';
import { ValidationManager } from '@/managers/ValidationManager';

/** production_group_members: who is in a group, per period. The day sheet checks membership on the usage date. */
export class ProductionGroupMember extends TimeBoundAssignment {
  static override readonly resource: string = 'production_group_members';
  productionGroupId = 0;
  employeeId = 0;

  override validate(): string[] {
    return [...this.validity('ProductionGroupMember'), ...ValidationManager.for('ProductionGroupMember').id('productionGroupId', this.productionGroupId).id('employeeId', this.employeeId).list];
  }
}
