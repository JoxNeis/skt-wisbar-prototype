import { TimeBoundAssignment } from '@/models/base/TimeBoundAssignment';
import { ValidationManager } from '@/managers/ValidationManager';

/** employee_permissions: an extra permission for one employee at one location (e.g. covering for a colleague). */
export class EmployeePermission extends TimeBoundAssignment {
  static override readonly resource: string = 'employee_permissions';
  permissionId = 0;
  employeeId = 0;
  locationId = 0;

  override validate(): string[] {
    return [...this.validity('EmployeePermission'), ...ValidationManager.for('EmployeePermission').id('permissionId', this.permissionId).id('employeeId', this.employeeId).id('locationId', this.locationId).list];
  }
}
