import { TimeBoundAssignment } from '@/models/base/TimeBoundAssignment';
import { ValidationManager } from '@/managers/ValidationManager';

/** employee_jobdesks: an employee holds a jobdesk at one location, for a period. */
export class EmployeeJobdesk extends TimeBoundAssignment {
  static override readonly resource: string = 'employee_jobdesks';
  employeeId = 0;
  jobdeskId = 0;
  locationId = 0;

  override validate(): string[] {
    return [...this.validity('EmployeeJobdesk'), ...ValidationManager.for('EmployeeJobdesk').id('employeeId', this.employeeId).id('jobdeskId', this.jobdeskId).id('locationId', this.locationId).list];
  }
}
