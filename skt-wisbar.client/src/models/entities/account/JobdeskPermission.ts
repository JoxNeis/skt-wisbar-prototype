import { TimeBoundAssignment } from '@/models/base/TimeBoundAssignment';
import { ValidationManager } from '@/managers/ValidationManager';

/** jobdesk_permissions: permissions that come with a jobdesk, valid at every location where it is held. */
export class JobdeskPermission extends TimeBoundAssignment {
  static override readonly resource: string = 'jobdesk_permissions';
  permissionId = 0;
  jobdeskId = 0;

  override validate(): string[] {
    return [...this.validity('JobdeskPermission'), ...ValidationManager.for('JobdeskPermission').id('permissionId', this.permissionId).id('jobdeskId', this.jobdeskId).list];
  }
}
