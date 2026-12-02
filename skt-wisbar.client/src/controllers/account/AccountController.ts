import { accountService, type AttemptRow, type LockRow, type PermissionMatrix, type SessionRow } from '@/services/account/AccountService';
import { ValidationManager as V } from '@/managers/ValidationManager';

export type { AttemptRow, LockRow, PermissionMatrix, SessionRow };

export class AccountController {
  sessions() {
    return accountService.sessions();
  }

  revokeSession(id: unknown) {
    return accountService.revokeSession(V.parseId(id, 'id'));
  }

  unlock(userId: unknown) {
    return accountService.unlock(V.parseId(userId, 'userId'));
  }

  matrix(): Promise<PermissionMatrix> {
    return accountService.matrix();
  }

  toggleGrant(jobdeskId: unknown, permissionId: unknown) {
    return accountService.toggleGrant(V.parseId(jobdeskId, 'jobdeskId'), V.parseId(permissionId, 'permissionId'));
  }
}

export const accountController = new AccountController();
