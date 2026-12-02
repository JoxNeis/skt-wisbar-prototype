// Keeps the session of this browser (session id, user, location) in localStorage, like the auth cookie.
import { HttpManager } from './HttpManager';
import { AppError } from './AppError';

export interface StoredSession {
  sessionId: string;
  userId: number;
  locationId: number;
}

const KEY = 'wisbar-session';

export const SessionManager = {
  read(): StoredSession | null {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as StoredSession) : null;
    } catch {
      return null;
    }
  },

  write(s: StoredSession | null) {
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch { /* storage blocked */ }
    HttpManager.instance.setActor(s?.userId ?? null);
  },

  /** The signed-in user id; throws when nobody is signed in. */
  requireUserId(): number {
    const s = SessionManager.read();
    if (!s) throw new AppError('Session.NotSignedIn');
    return s.userId;
  },

  requireLocationId(): number {
    const s = SessionManager.read();
    if (!s) throw new AppError('Session.NotSignedIn');
    return s.locationId;
  },
};

HttpManager.instance.setActor(SessionManager.read()?.userId ?? null);
