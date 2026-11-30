// Parent of every service: data access, the signed-in user and location, the business date, the activity log
// and permission checks. A service holds the business rules; it never builds HTTP requests itself.
import { DataManager } from '@/managers/DataManager';
import { SessionManager } from '@/managers/SessionManager';
import { AppError } from '@/managers/AppError';
import { ActivityLog } from '@/models/entities/logs/ActivityLog';
import type { LogOutcome } from '@/models/enums';
import type { PermissionCode } from '@/models/PermissionCode';
import { localDate, nowIso } from '@/utils/format';
import { permissionService } from '@/services/authentication/PermissionService';

export abstract class BaseService {
  protected readonly data = DataManager.instance;

  protected actorId(): number {
    return SessionManager.requireUserId();
  }

  protected locationId(): number {
    return SessionManager.requireLocationId();
  }

  /** Business date: the local date of the session location. */
  protected today(): string {
    return localDate();
  }

  protected now(): string {
    return nowIso();
  }

  protected async requirePermission(code: PermissionCode): Promise<void> {
    if (!(await permissionService.has(code))) throw new AppError('Permission.Denied', { permission: code });
  }

  protected async log(action: string, entityType: string, entityId: number | null, description: string, outcome: LogOutcome = 'success') {
    const s = SessionManager.read();
    await this.data.insert(ActivityLog.create({
      actorUserId: s?.userId ?? null, locationId: s?.locationId ?? null, action, entityType, entityId, description,
      sessionId: s?.sessionId ?? null, source: 'application', outcome, createdAt: this.now(),
    }));
  }
}
