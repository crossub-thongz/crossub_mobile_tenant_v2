import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { refreshStoredSessionResult } from '@/src/api/client';
import { loginWithPassword, logoutRequest } from '@/src/api/auth';
import {
  accessTokenCurrent,
  clearSession,
  getAccessToken,
  getRefreshToken,
  loadStoredUser,
  mirrorSessionFile,
} from '@/src/auth/session';
import type { AuthUser } from '@/src/auth/types';
import { unregisterTenantPush } from '@/src/push/register-push';

type Status = 'loading' | 'authed' | 'guest';

type AuthApi = {
  status: Status;
  email: string | null;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthApi | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await loadStoredUser().catch(() => null);
      const access = await getAccessToken().catch(() => null);
      const refresh = await getRefreshToken().catch(() => null);
      if (cancelled) return;
      if (!stored && !refresh) {
        setStatus('guest');
        return;
      }
      // A still-valid access token is enough. Refreshing on every open rotates the
      // login and can sign the tenant out when a second refresh races the first.
      if (stored && accessTokenCurrent(access)) {
        await mirrorSessionFile();
        if (cancelled) return;
        setUser(stored);
        setStatus('authed');
        return;
      }
      if (!refresh) {
        setUser(null);
        setStatus('guest');
        return;
      }
      const result = await refreshStoredSessionResult();
      if (cancelled) return;
      if (result === 'invalid') {
        await clearSession();
        setUser(null);
        setStatus('guest');
        return;
      }
      const next = (await loadStoredUser().catch(() => null)) ?? stored;
      if (next) await mirrorSessionFile();
      if (cancelled) return;
      setUser(next);
      setStatus(next ? 'authed' : 'guest');
    })().catch(() => {
      if (!cancelled) setStatus('guest');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (nextEmail: string, password: string) => {
    if (!nextEmail.trim().includes('@')) throw new Error('Enter a valid email.');
    if (!password) throw new Error('Enter your password.');
    const signedIn = await loginWithPassword(nextEmail, password);
    setUser(signedIn);
    setStatus('authed');
  }, []);

  const logout = useCallback(async () => {
    await unregisterTenantPush().catch(() => undefined);
    await logoutRequest();
    setUser(null);
    setStatus('guest');
  }, []);

  const value = useMemo(
    () => ({ status, email: user?.email ?? null, user, login, logout }),
    [login, logout, status, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
