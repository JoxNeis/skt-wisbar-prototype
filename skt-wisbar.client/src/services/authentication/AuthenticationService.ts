// Sign-in: every attempt is logged; 5 failures in 15 minutes lock the account for 15 minutes. A successful login
// creates a session (refresh token stored as a SHA-256 hash). The session location decides the business date
// and the permissions.
import { BaseService } from '@/services/base/BaseService';
import { permissionService } from './PermissionService';
import { AppError } from '@/managers/AppError';
import { CryptoManager } from '@/managers/CryptoManager';
import { SessionManager } from '@/managers/SessionManager';
import { User } from '@/models/entities/account/User';
import { Employee } from '@/models/entities/account/Employee';
import { EmployeeJobdesk } from '@/models/entities/account/EmployeeJobdesk';
import { Jobdesk } from '@/models/entities/account/Jobdesk';
import { UserSession } from '@/models/entities/account/UserSession';
import { UserLoginAttempt } from '@/models/entities/account/UserLoginAttempt';
import { UserAdminSite } from '@/models/entities/account/UserAdminSite';
import { Location } from '@/models/entities/organization/Location';
import type { LoginOutcome, TimeZoneCode, UserRole } from '@/models/enums';
import type { PermissionCode } from '@/models/PermissionCode';
import { localDate, setActiveTimeZone } from '@/utils/format';

export const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MINUTES = 15;

export interface CurrentUser {
  userId: number;
  username: string;
  name: string;
  initials: string;
  role: UserRole;
  isEmployee: boolean;
  supervisorName: string | null;
  sessionId: string;
  locationId: number;
  locationCode: string;
  locationName: string;
  timeZone: TimeZoneCode;
  locations: Array<{ id: number; label: string }>;
  jobdesks: string[];
  permissions: PermissionCode[];
}

export interface Persona {
  userId: number;
  username: string;
  name: string;
  jobdesks: string;
  password: string;
}

export class AuthenticationService extends BaseService {
  private async attempt(username: string, userId: number | null, outcome: LoginOutcome) {
    await this.data.insert(UserLoginAttempt.create({ attemptedUsername: username, userId, outcome, ipAddress: '127.0.0.1', userAgent: navigator.userAgent.slice(0, 500), attemptedAt: this.now() }));
  }

  /** Locations where the user holds a jobdesk today (admins: every location). */
  private async locationsOf(user: User): Promise<Location[]> {
    const all = await this.data.list(Location);
    if (user.isAdmin) return all;
    const [held, sites] = await Promise.all([this.data.list(EmployeeJobdesk, { employee_id: user.id }), this.data.list(UserAdminSite, { user_id: user.id })]);
    const ids = new Set([...held.filter(h => h.isValidOn(localDate())).map(h => h.locationId), ...sites.map(s => s.locationId)]);
    return all.filter(l => ids.has(l.id));
  }

  private async openSession(user: User, locationId?: number): Promise<CurrentUser> {
    const locations = await this.locationsOf(user);
    const location = locations.find(l => l.id === locationId) ?? locations[0];
    if (!location) throw new AppError('Authentication.NoLocation');
    const token = CryptoManager.randomToken();
    const session = await this.data.insert(UserSession.create({
      userId: user.id, sessionId: CryptoManager.uuid(), refreshTokenHash: await CryptoManager.sha256(token), ipAddress: '127.0.0.1',
      userAgent: navigator.userAgent.slice(0, 500), deviceIdentifier: 'prototype-browser', issuedAt: this.now(), expiresAt: new Date(Date.now() + 12 * 3_600_000).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    }));
    await this.data.update(user, { lastLoginAt: this.now() });
    SessionManager.write({ sessionId: session.sessionId, userId: user.id, locationId: location.id });
    permissionService.clear();
    await this.log('session.login', 'user', user.id, 'Masuk ke WISBAR');
    return (await this.current())!;
  }

  async login(username: string, password: string): Promise<CurrentUser> {
    const name = username.trim();
    const user = (await this.data.list(User, { username: name }))[0];
    if (!user) { await this.attempt(name, null, 'invalid_credentials'); throw new AppError('Authentication.InvalidCredentials'); }
    if (user.status !== 'active') { await this.attempt(name, user.id, 'account_inactive'); throw new AppError('Authentication.AccountInactive'); }
    if (user.isLocked()) { await this.attempt(name, user.id, 'account_locked'); throw new AppError('Authentication.AccountLocked', { until: user.isLockedUntil }); }
    if ((await CryptoManager.hashPassword(password, name)) !== user.passwordHash) {
      await this.attempt(name, user.id, 'wrong_password');
      const since = Date.now() - WINDOW_MINUTES * 60_000;
      const failures = (await this.data.list(UserLoginAttempt, { user_id: user.id, outcome: 'wrong_password' })).filter(a => Date.parse(a.attemptedAt) >= since).length;
      if (failures >= MAX_FAILED_ATTEMPTS) {
        await this.data.update(user, { isLockedUntil: new Date(Date.now() + WINDOW_MINUTES * 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z') });
        throw new AppError('Authentication.AccountLocked');
      }
      throw new AppError('Authentication.WrongPassword', { attemptsLeft: MAX_FAILED_ATTEMPTS - failures });
    }
    await this.attempt(name, user.id, 'success');
    return this.openSession(user);
  }

  /** Prototype only: open a session as another demo account, to see its screens and tasks. */
  async loginAs(userId: number): Promise<CurrentUser> {
    const user = await this.data.get(User, userId);
    await this.revoke();
    await this.attempt(user.username, user.id, 'success');
    return this.openSession(user);
  }

  /** Prototype only: back to the seeded demo data, signed in again as the same demo account. */
  async resetDemo(): Promise<CurrentUser> {
    const before = SessionManager.read();
    await this.data.resetDatabase();
    SessionManager.write(null);
    permissionService.clear();
    const user = (before ? await this.data.find(User, before.userId) : null) ?? (await this.data.list(User, { username: 'admin' }))[0];
    return this.openSession(user);
  }

  async switchLocation(locationId: number): Promise<CurrentUser> {
    const s = SessionManager.read();
    if (!s) throw new AppError('Session.NotSignedIn');
    const user = await this.data.get(User, s.userId);
    if (!(await this.locationsOf(user)).some(l => l.id === locationId)) throw new AppError('Permission.Denied');
    SessionManager.write({ ...s, locationId });
    permissionService.clear();
    return (await this.current())!;
  }

  private async revoke() {
    const s = SessionManager.read();
    if (!s) return;
    const session = (await this.data.list(UserSession, { session_id: s.sessionId }))[0];
    if (session && !session.revokedAt) await this.data.update(session, { revokedAt: this.now() });
  }

  async logout() {
    await this.revoke();
    SessionManager.write(null);
    permissionService.clear();
  }

  /** The signed-in user, or null when the session is missing, revoked or expired. */
  async current(): Promise<CurrentUser | null> {
    const s = SessionManager.read();
    if (!s) return null;
    const session = (await this.data.list(UserSession, { session_id: s.sessionId }))[0];
    if (!session || !session.isActive()) { SessionManager.write(null); return null; }
    const user = await this.data.find(User, s.userId);
    if (!user || user.status !== 'active') { SessionManager.write(null); return null; }
    const [employee, locations, held, jobdesks] = await Promise.all([this.data.find(Employee, user.id), this.locationsOf(user), this.data.list(EmployeeJobdesk, { employee_id: user.id }), this.data.list(Jobdesk)]);
    const location = locations.find(l => l.id === s.locationId) ?? locations[0];
    if (!location) return null;
    setActiveTimeZone(location.timeZone);
    const supervisor = employee?.supervisorId ? await this.data.find(Employee, employee.supervisorId) : null;
    const name = employee?.fullName ?? user.username;
    const today = localDate();
    return {
      userId: user.id, username: user.username, name, initials: name.split(/[\s.]+/).map(p => p[0]).join('').slice(0, 2).toUpperCase(), role: user.role, isEmployee: !!employee,
      supervisorName: supervisor?.fullName ?? null, sessionId: s.sessionId, locationId: location.id, locationCode: location.code, locationName: location.name, timeZone: location.timeZone,
      locations: locations.map(l => ({ id: l.id, label: `${l.code} · ${l.name}` })),
      jobdesks: held.filter(h => h.locationId === location.id && h.isValidOn(today)).map(h => jobdesks.find(j => j.id === h.jobdeskId)?.name ?? '').filter(Boolean),
      permissions: [...(await permissionService.effective(user.id, location.id, today))],
    };
  }

  /** The demo accounts shown on the sign-in page and in the persona switch. */
  async personas(): Promise<Persona[]> {
    const [users, employees, held, jobdesks] = await Promise.all([this.data.list(User), this.data.list(Employee), this.data.list(EmployeeJobdesk), this.data.list(Jobdesk)]);
    const order = ['admin', 'agus.pratama', 'budi.santoso', 'dewi.lestari', 'rina.wijaya', 'hendra.gunawan', 'maya.kusuma', 'sari.putri', 'yusuf.hidayat'];
    return users.filter(u => order.includes(u.username)).sort((a, b) => order.indexOf(a.username) - order.indexOf(b.username)).map(u => {
      const e = employees.find(x => x.id === u.id);
      return {
        userId: u.id, username: u.username, name: e?.fullName ?? 'Administrator', password: u.username === 'admin' ? 'admin123' : 'demo',
        jobdesks: u.isAdmin ? 'Admin (akses penuh)' : held.filter(h => h.employeeId === u.id).map(h => jobdesks.find(j => j.id === h.jobdeskId)?.name).filter(Boolean).join(', '),
      };
    });
  }
}

export const authenticationService = new AuthenticationService();
