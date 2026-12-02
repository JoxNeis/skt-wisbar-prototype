import { User } from './User';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * employees: the person's biodata and reporting line. CTI child of users (same id): every employee is a user,
 * a user does not have to be an employee. The supervisor signs every document this employee creates.
 */
export class Employee extends User {
  static override readonly resource: string = 'employees';

  employeeNumber = '';
  firstName = '';
  middleName: string | null = null;
  lastName: string | null = null;
  phoneNumber: string | null = null;
  address: string | null = null;
  supervisorId: number | null = null;

  get fullName(): string {
    return [this.firstName, this.middleName, this.lastName].filter(Boolean).join(' ');
  }

  get initials(): string {
    return this.fullName.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();
  }

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('Employee')
        .required('employeeNumber', this.employeeNumber)
        .length('employeeNumber', this.employeeNumber, 1, 31)
        .required('firstName', this.firstName)
        .check(!this.id || this.supervisorId !== this.id, 'Employee.SupervisorId.Self').list,
    ];
  }
}
