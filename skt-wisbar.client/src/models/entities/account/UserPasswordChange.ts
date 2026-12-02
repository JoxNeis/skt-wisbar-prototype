import { Model } from '@/models/base/Model';
import type { PasswordChangeReason } from '@/models/enums';

/** user_password_changes: password history (append-only). */
export class UserPasswordChange extends Model {
  static override readonly resource: string = 'user_password_changes';
  id = 0;
  userId = 0;
  previousPasswordHash = '';
  changedAt = '';
  changedBy = 0;
  changeReason: PasswordChangeReason = 'self_service';
}
