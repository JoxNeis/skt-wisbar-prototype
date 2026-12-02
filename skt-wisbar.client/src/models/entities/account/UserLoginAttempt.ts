import { Model } from '@/models/base/Model';
import type { LoginOutcome } from '@/models/enums';

/** user_login_attempts: every login try (append-only), used for lockout. */
export class UserLoginAttempt extends Model {
  static override readonly resource: string = 'user_login_attempts';
  id = 0;
  attemptedUsername = '';
  userId: number | null = null;
  outcome: LoginOutcome = 'success';
  ipAddress: string | null = null;
  userAgent: string | null = null;
  attemptedAt = '';
}
