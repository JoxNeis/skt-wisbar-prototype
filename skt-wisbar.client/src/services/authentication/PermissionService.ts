// Effective permissions of the signed-in person at the session location:
// permissions of every jobdesk valid today there + employee_permissions valid today there.
// Admin roles have every permission; a site_admin has the admin permissions at the sites it administers.
import { DataManager } from '@/managers/DataManager';
import { SessionManager } from '@/managers/SessionManager';
import { User } from '@/models/entities/account/User';
import { EmployeeJobdesk } from '@/models/entities/account/EmployeeJobdesk';
import { JobdeskPermission } from '@/models/entities/account/JobdeskPermission';
import { EmployeePermission } from '@/models/entities/account/EmployeePermission';
import { Permission } from '@/models/entities/account/Permission';
import { UserAdminSite } from '@/models/entities/account/UserAdminSite';
import { ALL_PERMISSION_CODES, type PermissionCode } from '@/models/PermissionCode';
import { localDate } from '@/utils/format';

const SITE_ADMIN_PERMISSIONS: PermissionCode[] = ['master_data.manage', 'account.manage', 'production_group.manage', 'bin_designation.manage', 'records.view'];

export class PermissionService {
  private readonly data = DataManager.instance;
  private cache: { key: string; codes: Set<PermissionCode> } | null = null;

  clear() {
    this.cache = null;
  }

  async effective(userId: number, locationId: number, date = localDate()): Promise<Set<PermissionCode>> {
    const key = `${userId}:${locationId}:${date}`;
    if (this.cache?.key === key) return this.cache.codes;
    const user = await this.data.get(User, userId);
    const codes = new Set<PermissionCode>();
    if (user.isAdmin) for (const c of ALL_PERMISSION_CODES) codes.add(c);
    else {
      const [held, grants, extra, perms, adminSites] = await Promise.all([
        this.data.list(EmployeeJobdesk, { employee_id: userId, location_id: locationId }),
        this.data.list(JobdeskPermission),
        this.data.list(EmployeePermission, { employee_id: userId, location_id: locationId }),
        this.data.list(Permission),
        this.data.list(UserAdminSite, { user_id: userId }),
      ]);
      const codeOf = new Map(perms.map(p => [p.id, p.permissionCode as PermissionCode]));
      const jobdesks = new Set(held.filter(h => h.isValidOn(date)).map(h => h.jobdeskId));
      for (const g of grants) if (jobdesks.has(g.jobdeskId) && g.isValidOn(date)) { const c = codeOf.get(g.permissionId); if (c) codes.add(c); }
      for (const g of extra) if (g.isValidOn(date)) { const c = codeOf.get(g.permissionId); if (c) codes.add(c); }
      if (user.role === 'site_admin' && adminSites.some(s => s.locationId === locationId)) for (const c of SITE_ADMIN_PERMISSIONS) codes.add(c);
    }
    this.cache = { key, codes };
    return codes;
  }

  async has(code: PermissionCode): Promise<boolean> {
    const s = SessionManager.read();
    if (!s) return false;
    return (await this.effective(s.userId, s.locationId)).has(code);
  }
}

export const permissionService = new PermissionService();
