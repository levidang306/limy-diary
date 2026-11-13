import {
  keysResponseSchema,
  RESET_DIARY_CONFIRMATION,
  type KeysResponse,
  type PutKeysRequest,
} from '@limy/contracts';
import type { KdfParams, LimyCrypto } from '@limy/crypto';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { api, ApiError } from '@/lib/api';
import { getCrypto, nextFrame } from '@/lib/crypto';
import { keyStore } from '@/lib/key-store';
import { localStore } from '@/lib/local-store';

import { useAuth } from './auth-context';

/**
 * - checking:   signed in, figuring out whether this device holds the key
 * - needsSetup: account has no diary keys yet → passphrase + recovery code onboarding
 * - locked:     keys exist, but not on this device → unlock with passphrase / recovery code
 * - unlocked:   UMK in memory; the diary is usable
 */
export type KeysStatus = 'none' | 'checking' | 'needsSetup' | 'locked' | 'unlocked';

export interface PendingSetup {
  recoveryCode: string;
  /** Upload the wrapped keys and store the UMK on this device. Call after the user confirmed the code. */
  commit: () => Promise<void>;
}

interface KeysContextValue {
  status: KeysStatus;
  /** The User Master Key — only present while unlocked. Never log, persist or send it. */
  umk: Uint8Array | null;
  prepareSetup: (passphrase: string) => Promise<PendingSetup>;
  unlockWithPassphrase: (passphrase: string, opts?: { remember?: boolean }) => Promise<void>;
  unlockWithRecoveryCode: (code: string, opts?: { remember?: boolean }) => Promise<void>;
  changePassphrase: (passphrase: string) => Promise<void>;
  regenerateRecoveryCode: () => Promise<PendingSetup>;
  forgetOnThisDevice: () => Promise<void>;
  resetDiary: () => Promise<void>;
}

const KeysContext = createContext<KeysContextValue | null>(null);

const kdfFrom = (c: LimyCrypto, k: KeysResponse): KdfParams => ({
  salt: c.fromB64(k.kdf.salt),
  opsLimit: k.kdf.opsLimit,
  memLimit: k.kdf.memLimit,
});

const fetchKeys = () => api.request('GET', '/v1/keys', { schema: keysResponseSchema });

export function KeysProvider({ children }: { children: ReactNode }) {
  const { status: authStatus, user, reloadUser } = useAuth();
  // What we know about *this device* for a given user. Set only from async work, never synchronously
  // in an effect; the public status is derived during render.
  const [device, setDevice] = useState<{
    userId: string;
    state: 'locked' | 'unlocked';
    umk: Uint8Array | null;
  } | null>(null);
  const keysRef = useRef<KeysResponse | null>(null);
  const userId = authStatus === 'signedIn' ? (user?.id ?? null) : null;
  const keysInitialized = user?.keysInitialized ?? false;

  const status: KeysStatus = !userId
    ? 'none'
    : !keysInitialized
      ? 'needsSetup'
      : device?.userId === userId
        ? device.state
        : 'checking';
  const umk = status === 'unlocked' ? (device?.umk ?? null) : null;

  const setStatus = useCallback(
    (state: 'locked' | 'unlocked', key: Uint8Array | null = null) => {
      if (userId) setDevice({ userId, state, umk: key });
    },
    [userId],
  );

  // Find out whether this device already holds the key for the signed-in user.
  useEffect(() => {
    if (!userId || !keysInitialized) return;
    let cancelled = false;
    const done = (state: 'locked' | 'unlocked', key: Uint8Array | null = null) => {
      if (!cancelled) setDevice({ userId, state, umk: key });
    };
    (async () => {
      const c = await getCrypto();
      const stored = await keyStore.load(userId, c.fromB64);
      if (!stored) return done('locked');
      try {
        // Integrity check: the stored UMK must still open this account's identity key. If the diary
        // was reset or re-keyed elsewhere, the local copy is stale — discard it.
        const keys = await fetchKeys();
        keysRef.current = keys;
        const sk = c.openIdentityKey(
          userId,
          stored,
          c.fromB64(keys.privateKeyWrapped),
          keys.umkVersion,
        );
        c.wipe(sk);
        done('unlocked', stored);
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) return done('unlocked', stored); // offline: trust the device copy
        await keyStore.clear(userId);
        done('locked');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, keysInitialized]);

  const requireUser = useCallback(() => {
    if (!userId) throw new Error('Not signed in');
    return userId;
  }, [userId]);

  const adoptUmk = useCallback(
    async (key: Uint8Array, remember = true) => {
      const c = await getCrypto();
      await keyStore.save(requireUser(), key, c.toB64, { remember });
      setStatus('unlocked', key);
    },
    [requireUser, setStatus],
  );

  const prepareSetup = useCallback(
    async (passphrase: string): Promise<PendingSetup> => {
      const id = requireUser();
      const c = await getCrypto();
      await nextFrame();
      const { umk: key, recoveryCode, upload } = c.setupUserKeys(id, passphrase);
      const body: PutKeysRequest = {
        suite: 1,
        umkVersion: 1,
        kdf: {
          salt: c.toB64(upload.kdf.salt),
          opsLimit: upload.kdf.opsLimit,
          memLimit: upload.kdf.memLimit,
        },
        umkWrappedByPass: c.toB64(upload.umkWrappedByPass),
        umkWrappedByRecovery: c.toB64(upload.umkWrappedByRecovery),
        publicKey: c.toB64(upload.publicKey),
        privateKeyWrapped: c.toB64(upload.privateKeyWrapped),
        umkVerifier: c.toB64(upload.umkVerifier),
      };
      return {
        recoveryCode,
        commit: async () => {
          keysRef.current = await api.request('PUT', '/v1/keys', {
            body,
            schema: keysResponseSchema,
          });
          await adoptUmk(key);
          await reloadUser(); // keysInitialized → true
        },
      };
    },
    [requireUser, adoptUmk, reloadUser],
  );

  const unlockWithPassphrase = useCallback(
    async (passphrase: string, opts: { remember?: boolean } = {}) => {
      const id = requireUser();
      const [c, keys] = await Promise.all([getCrypto(), fetchKeys()]);
      keysRef.current = keys;
      await nextFrame();
      const key = c.unlockWithPassphrase(
        id,
        passphrase,
        kdfFrom(c, keys),
        c.fromB64(keys.umkWrappedByPass),
        keys.umkVersion,
      );
      await adoptUmk(key, opts.remember);
    },
    [requireUser, adoptUmk],
  );

  const unlockWithRecoveryCode = useCallback(
    async (code: string, opts: { remember?: boolean } = {}) => {
      const id = requireUser();
      const [c, keys] = await Promise.all([getCrypto(), fetchKeys()]);
      keysRef.current = keys;
      const key = c.unlockWithRecoveryCode(
        id,
        code,
        c.fromB64(keys.umkWrappedByRecovery),
        keys.umkVersion,
      );
      await adoptUmk(key, opts.remember);
    },
    [requireUser, adoptUmk],
  );

  const changePassphrase = useCallback(
    async (passphrase: string) => {
      const id = requireUser();
      if (!umk) throw new Error('Diary is locked');
      const c = await getCrypto();
      await nextFrame();
      const version = keysRef.current?.umkVersion ?? 1;
      const next = c.rewrapWithPassphrase(id, umk, passphrase, version);
      keysRef.current = await api.request('PATCH', '/v1/keys/passphrase', {
        body: {
          umkVerifier: c.toB64(c.umkVerifier(umk)),
          kdf: {
            salt: c.toB64(next.kdf.salt),
            opsLimit: next.kdf.opsLimit,
            memLimit: next.kdf.memLimit,
          },
          umkWrappedByPass: c.toB64(next.umkWrappedByPass),
        },
        schema: keysResponseSchema,
      });
    },
    [requireUser, umk],
  );

  const regenerateRecoveryCode = useCallback(async (): Promise<PendingSetup> => {
    const id = requireUser();
    if (!umk) throw new Error('Diary is locked');
    const c = await getCrypto();
    const next = c.rewrapWithNewRecoveryCode(id, umk, keysRef.current?.umkVersion ?? 1);
    return {
      recoveryCode: next.recoveryCode,
      commit: async () => {
        keysRef.current = await api.request('PATCH', '/v1/keys/recovery', {
          body: {
            umkVerifier: c.toB64(c.umkVerifier(umk)),
            umkWrappedByRecovery: c.toB64(next.umkWrappedByRecovery),
          },
          schema: keysResponseSchema,
        });
      },
    };
  }, [requireUser, umk]);

  const forgetOnThisDevice = useCallback(async () => {
    await keyStore.clear(requireUser());
    umk?.fill(0);
    setStatus('locked');
  }, [requireUser, umk, setStatus]);

  const resetDiary = useCallback(async () => {
    const id = requireUser();
    await api.request('DELETE', '/v1/keys', { body: { confirm: RESET_DIARY_CONFIRMATION } });
    await keyStore.clear(id);
    await localStore.clear(`draft.${id}.`).catch(() => undefined); // sealed with the old key
    setStatus('locked');
    await reloadUser(); // keysInitialized → false → needsSetup
  }, [requireUser, reloadUser, setStatus]);

  const value = useMemo(
    () => ({
      status,
      umk,
      prepareSetup,
      unlockWithPassphrase,
      unlockWithRecoveryCode,
      changePassphrase,
      regenerateRecoveryCode,
      forgetOnThisDevice,
      resetDiary,
    }),
    [
      status,
      umk,
      prepareSetup,
      unlockWithPassphrase,
      unlockWithRecoveryCode,
      changePassphrase,
      regenerateRecoveryCode,
      forgetOnThisDevice,
      resetDiary,
    ],
  );
  return <KeysContext.Provider value={value}>{children}</KeysContext.Provider>;
}

export function useKeys(): KeysContextValue {
  const ctx = useContext(KeysContext);
  if (!ctx) throw new Error('useKeys must be used inside <KeysProvider>');
  return ctx;
}
