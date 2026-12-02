import { SoftDeletableEntity } from '@/models/base/Model';
import { ValidationManager } from '@/managers/ValidationManager';

/** permissions: one row per application feature. The codes are defined by the application (PermissionCode). */
export class Permission extends SoftDeletableEntity {
  static override readonly resource: string = 'permissions';
  name = '';
  permissionCode = '';
  description: string | null = null;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('Permission').required('permissionCode', this.permissionCode).required('name', this.name).list];
  }
}
