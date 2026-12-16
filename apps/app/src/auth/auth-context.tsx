import {
  authResponseSchema,
  sessionListResponseSchema,
  userSchema,
  type LoginRequest,
  type SignupRequest,
  type UpdateMeRequest,
  type User,
} from '@limy/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { getLocale } from '@/i18n/runtime';
import { api } from '@/lib/api';
import { currentDevice } from '@/lib/device';
import { keyStore } from '@/lib/key-store';
import { localStore } from '@/lib/local-store';
import { unregisterPush } from '@/lib/push';
import { tokenStore } from '@/lib/token-store';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  status: Status;
  user: User | null;
  signIn: (input: Omit<LoginRequest, 'device'>) => Promise<void>;
  signUp: (input: Omit<SignupRequest, 'device'>) => Promise<void>;
  signInWithGoogle: (idToken: string) => Promise<void>;
  refreshSession: () => Promise<boolean>;
  signOut: () => Promise<void>;
  reloadUser: () => Promise<void>;
  updateProfile: (input: UpdateMeRequest) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const off = api.onSessionChange((session) => {
      setUser(session?.user ?? null);
      setStatus(session ? 'signedIn' : 'signedOut');
    });
    // Restore a previous session (refresh token in secure storage / HttpOnly cookie).
    // A definite "no session" (401) shows sign-in at once. Transient failures (offline, rate limit,
    // server restart) are retried with backoff so a hiccup at launch doesn't sign the user out.
    let cancelled = false;
    const restore = async () => {
      for (const delay of [0, 1500, 4000, 8000]) {
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (cancelled) return;
        try {
          const session = await api.refresh();
          if (!session && !cancelled) setStatus('signedOut');
          return;
        } catch {
          // transient — try again
        }
      }
      if (!cancelled) setStatus('signedOut');
    };
    restore();
    return () => {
      cancelled = true;
      off();
    };
  }, []);

  const signIn = useCallback(async (input: Omit<LoginRequest, 'device'>) => {
    const session = await api.request('POST', '/v1/auth/login', {
      body: { ...input, device: currentDevice() },
      schema: authResponseSchema,
      auth: false,
    });
    await api.adopt(session);
  }, []);

  const signUp = useCallback(async (input: Omit<SignupRequest, 'device'>) => {
    const session = await api.request('POST', '/v1/auth/signup', {
      body: { locale: getLocale(), ...input, device: currentDevice() },
      schema: authResponseSchema,
      auth: false,
    });
    await api.adopt(session);
  }, []);

  const signInWithGoogle = useCallback(async (idToken: string) => {
    const session = await api.request('POST', '/v1/auth/google', {
      body: { idToken, device: currentDevice(), locale: getLocale() },
      schema: authResponseSchema,
      auth: false,
    });
    await api.adopt(session);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const session = await api.refresh();
      return Boolean(session);
    } catch {
      return false;
    }
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPush().catch(() => undefined);
    try {
      const refreshToken = await tokenStore.get();
      await api.request('POST', '/v1/auth/logout', {
        body: refreshToken ? { refreshToken } : {},
        auth: false,
      });
    } catch {
      // Signing out locally must always work, even offline.
    }
    // Shared/borrowed devices: don't leave diary keys behind after signing out.
    await keyStore.clearAll().catch(() => undefined);
    await localStore.clear('draft.').catch(() => undefined);
    await localStore.clear('invite.').catch(() => undefined);
    await api.clear();
  }, []);

  const reloadUser = useCallback(async () => {
    setUser(await api.request('GET', '/v1/me', { schema: userSchema }));
  }, []);

  const updateProfile = useCallback(async (input: UpdateMeRequest) => {
    setUser(await api.request('PATCH', '/v1/me', { body: input, schema: userSchema }));
  }, []);

  const value = useMemo(
    () => ({
      status,
      user,
      signIn,
      signUp,
      signInWithGoogle,
      refreshSession,
      signOut,
      reloadUser,
      updateProfile,
    }),
    [
      status,
      user,
      signIn,
      signUp,
      signInWithGoogle,
      refreshSession,
      signOut,
      reloadUser,
      updateProfile,
    ],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export const sessionsApi = {
  list: () => api.request('GET', '/v1/auth/sessions', { schema: sessionListResponseSchema }),
  revoke: (id: string) => api.request('DELETE', `/v1/auth/sessions/${id}`),
};
