import { SoftDeletableEntity } from '@/models/base/Model';
import { USER_ROLES, USER_STATUSES, type UserRole, type UserStatus } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** users: the login account. Handles authentication only; the person's data is in Employee. */
export class User extends SoftDeletableEntity {
  static override readonly resource: string = 'users';
  static readonly MinUsernameLength = 3;
  static readonly MaxUsernameLength = 127;

  username = '';
  passwordHash = '';
  email: string | null = null;
  lastPasswordChangedAt: string | null = null;
  mustChangePassword = 0;
  status: UserStatus = 'active';
  role: UserRole = 'normal';
  isLockedUntil: string | null = null;
  lastLoginAt: string | null = null;

  /** Admins see and maintain everything; a site_admin only the locations in user_admin_sites. */
  get isAdmin(): boolean {
    return this.role === 'super_admin' || this.role === 'admin';
  }

  isLocked(at = new Date()): boolean {
    return !!this.isLockedUntil && new Date(this.isLockedUntil) > at;
  }

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('User')
        .required('username', this.username)
        .length('username', this.username, User.MinUsernameLength, User.MaxUsernameLength)
        .pattern('email', this.email, /^[^@\s]+@[^@\s]+\.[^@\s]+$/)
        .oneOf('status', this.status, USER_STATUSES)
        .oneOf('role', this.role, USER_ROLES).list,
    ];
  }
}
