import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authenticationController, type CurrentUser } from '@/controllers/authentication/AuthenticationController';
import type { PermissionCode } from '@/models/PermissionCode';

interface Session {
  /** false until the stored session has been checked */
  ready: boolean;
  user: CurrentUser | null;
  /** bumps when the user, the location or the data change, so every page loads again */
  epoch: number;
  can: (permission: PermissionCode | PermissionCode[]) => boolean;
  signedIn: (user: CurrentUser) => void;
  loginAs: (userId: number) => Promise<void>;
  switchLocation: (locationId: number) => Promise<void>;
  resetDemo: () => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [epoch, setEpoch] = useState(0);

  useEffect(() => {
    authenticationController.current().then(u => setUser(u)).catch(() => setUser(null)).finally(() => setReady(true));
  }, []);

  const use = useCallback((u: CurrentUser | null) => { setUser(u); setEpoch(e => e + 1); }, []);
  const signedIn = useCallback((u: CurrentUser) => use(u), [use]);
  const loginAs = useCallback(async (userId: number) => use(await authenticationController.loginAs(userId)), [use]);
  const switchLocation = useCallback(async (id: number) => use(await authenticationController.switchLocation(id)), [use]);
  const resetDemo = useCallback(async () => use(await authenticationController.resetDemo()), [use]);
  const logout = useCallback(async () => { await authenticationController.logout(); use(null); }, [use]);

  const value = useMemo<Session>(() => ({
    ready, user, epoch, signedIn, loginAs, switchLocation, resetDemo, logout,
    can: p => !!user && (Array.isArray(p) ? p : [p]).some(code => user.permissions.includes(code)),
  }), [ready, user, epoch, signedIn, loginAs, switchLocation, resetDemo, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
