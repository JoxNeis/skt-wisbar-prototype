import { CodedEntity } from '@/models/base/Model';
import { ValidationManager } from '@/managers/ValidationManager';

/** jobdesks: the role on the job (Warehouse Admin, Logistic Supervisor …). The same at every location. */
export class Jobdesk extends CodedEntity {
  static override readonly resource: string = 'jobdesks';
  description: string | null = null;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('Jobdesk').required('code', this.code).length('code', this.code, 1, 15).required('name', this.name).list];
  }
}
