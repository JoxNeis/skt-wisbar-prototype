// People and access: sessions and login history, and the jobdesk × permission matrix.
import { BaseService } from '@/services/base/BaseService';
import { permissionService } from '@/services/authentication/PermissionService';
import { catalogService } from '@/services/reference/CatalogService';
import { UserSession } from '@/models/entities/account/UserSession';
import { UserLoginAttempt } from '@/models/entities/account/UserLoginAttempt';
import { User } from '@/models/entities/account/User';
import { Jobdesk } from '@/models/entities/account/Jobdesk';
import { Permission } from '@/models/entities/account/Permission';
import { JobdeskPermission } from '@/models/entities/account/JobdeskPermission';
import { EmployeePermission } from '@/models/entities/account/EmployeePermission';
import { addDays } from '@/utils/format';

export interface SessionRow { id: number; userName: string; device: string | null; issuedAt: string; expiresAt: string; revokedAt: string | null; active: boolean }
export interface AttemptRow { id: number; attemptedUsername: string; outcome: string; attemptedAt: string }
export interface LockRow { userId: number; username: string; lockedUntil: string }

export interface PermissionMatrix {
  jobdesks: Array<{ id: number; code: string; name: string }>;
  permissions: Array<{ id: number; code: string; name: string }>;
  /** `${jobdeskId}:${permissionId}` → the active grant id */
  grants: Record<string, number>;
  extra: Array<{ id: number; employeeName: string; permissionName: string; validFrom: string | null; validUntil: string | null; locationName: string }>;
}

export class AccountService extends BaseService {
  async sessions(): Promise<{ sessions: SessionRow[]; attempts: AttemptRow[]; locks: LockRow[] }> {
    const [c, sessions, attempts, users] = await Promise.all([catalogService.load(), this.data.list(UserSession), this.data.list(UserLoginAttempt), this.data.list(User)]);
    return {
      sessions: sessions.sort((a, b) => b.id - a.id).slice(0, 100).map(s => ({ id: s.id, userName: c.personName(s.userId), device: s.deviceIdentifier, issuedAt: s.issuedAt, expiresAt: s.expiresAt, revokedAt: s.revokedAt, active: s.isActive() })),
      attempts: attempts.sort((a, b) => b.id - a.id).slice(0, 100).map(a => ({ id: a.id, attemptedUsername: a.attemptedUsername, outcome: a.outcome, attemptedAt: a.attemptedAt })),
      locks: users.filter(u => u.isLocked()).map(u => ({ userId: u.id, username: u.username, lockedUntil: u.isLockedUntil! })),
    };
  }

  async revokeSession(id: number) {
    await this.requirePermission('account.manage');
    const s = await this.data.get(UserSession, id);
    if (!s.revokedAt) await this.data.update(s, { revokedAt: this.now() });
  }

  async unlock(userId: number) {
    await this.requirePermission('account.manage');
    await this.data.update(await this.data.get(User, userId), { isLockedUntil: null });
  }

  async matrix(): Promise<PermissionMatrix> {
    const today = this.today();
    const [c, jobdesks, permissions, grants, extra] = await Promise.all([catalogService.load(), this.data.list(Jobdesk), this.data.list(Permission), this.data.list(JobdeskPermission), this.data.list(EmployeePermission)]);
    const active: Record<string, number> = {};
    for (const g of grants) if (g.isValidOn(today)) active[`${g.jobdeskId}:${g.permissionId}`] = g.id;
    return {
      jobdesks: jobdesks.map(j => ({ id: j.id, code: j.code, name: j.name })), permissions: permissions.map(p => ({ id: p.id, code: p.permissionCode, name: p.name })), grants: active,
      extra: extra.map(e => ({ id: e.id, employeeName: c.personName(e.employeeId), permissionName: permissions.find(p => p.id === e.permissionId)?.name ?? '', validFrom: e.validFrom, validUntil: e.validUntil, locationName: c.orgName(e.locationId) })),
    };
  }

  /** Grants a permission to a jobdesk from today, or ends the active grant (valid_until = yesterday; a grant made today is soft-deleted). */
  async toggleGrant(jobdeskId: number, permissionId: number) {
    await this.requirePermission('account.manage');
    const today = this.today();
    const current = (await this.data.list(JobdeskPermission, { jobdesk_id: jobdeskId, permission_id: permissionId })).find(g => g.isValidOn(today));
    // a grant that started today is withdrawn (soft delete); an older one ends yesterday
    if (current && current.validFrom && current.validFrom.slice(0, 10) >= today) await this.data.remove(JobdeskPermission, current.id);
    else if (current) await this.data.update(current, { validUntil: addDays(today, -1) });
    else await this.data.insert(JobdeskPermission.create({ jobdeskId, permissionId, validFrom: today }));
    permissionService.clear();
  }
}

export const accountService = new AccountService();
