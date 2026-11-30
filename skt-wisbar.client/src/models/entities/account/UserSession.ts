import { Entity } from '@/models/base/Model';

/** user_sessions: one issued login, refreshed by token until it expires or is revoked. */
export class UserSession extends Entity {
  static override readonly resource: string = 'user_sessions';
  userId = 0;
  sessionId = '';
  refreshTokenHash: string | null = null;
  ipAddress: string | null = null;
  userAgent: string | null = null;
  /** Scanner, terminal or PC. */
  deviceIdentifier: string | null = null;
  issuedAt = '';
  expiresAt = '';
  lastSeenAt: string | null = null;
  revokedAt: string | null = null;

  isActive(at = new Date()): boolean {
    return !this.revokedAt && new Date(this.expiresAt) > at;
  }
}
