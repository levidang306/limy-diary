import {
  coupleEntryKeysResponseSchema,
  coupleSpaceResponseSchema,
  inviteInfoSchema,
  keysResponseSchema,
  LEAVE_CONFIRMATION,
  type CoupleMember,
  type CoupleSpaceResponse,
  type InviteInfo,
} from '@limy/contracts';
import { createCoupleCrypto, type CoupleProfile, type ParsedInviteCode } from '@limy/crypto';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { useAuth } from '@/auth/auth-context';
import { useKeys } from '@/auth/keys-context';
import { subscribeLocale } from '@/i18n/core';
import { getLocale, translate } from '@/i18n/runtime';
import { api, ApiError } from '@/lib/api';
import { getCrypto, nextFrame } from '@/lib/crypto';
import { localStore } from '@/lib/local-store';
import { uuidv7 } from '@/lib/uuid';

/**
 * - none:          not in a couple space
 * - active:        in a space and holding the couple key (CSK)
 * - waitingForKey: this device's diary was reset; the partner must re-share the couple key
 */
export type CoupleStatus = 'loading' | 'none' | 'active' | 'waitingForKey' | 'error';

export interface InvitePreview {
  code: ParsedInviteCode;
  info: InviteInfo;
  csk: Uint8Array;
  proof: Uint8Array;
}

interface CoupleContextValue {
  status: CoupleStatus;
  space: CoupleSpaceResponse | null;
  partner: CoupleMember | null;
  /** Couple Space Key — only in memory. Never log, persist or send it. */
  csk: Uint8Array | null;
  profile: CoupleProfile;
  /** The invite code this device created and is still waiting on (readable only here). */
  myInviteCode: string | null;
  /** The partner reset their diary and needs the key again; `safetyCode` lets you both compare. */
  partnerNeedsKey: { name: string; safetyCode: string } | null;
  error: string | null;
  reload: () => Promise<void>;
  createSpace: (profile?: CoupleProfile) => Promise<void>;
  createInvite: () => Promise<string>;
  cancelInvite: () => Promise<void>;
  previewInvite: (code: string) => Promise<InvitePreview>;
  acceptInvite: (preview: InvitePreview) => Promise<void>;
  declineInvite: (preview: InvitePreview) => Promise<void>;
  updateProfile: (profile: CoupleProfile) => Promise<void>;
  leave: () => Promise<void>;
  reshareToPartner: () => Promise<void>;
}

const CoupleContext = createContext<CoupleContextValue | null>(null);
const inviteCtx = (spaceId: string) => ({ type: 'local-invite', id: spaceId, keyVersion: 1 });
/** A shared entry's DEK wrapped with the couple key (ENCRYPTION.md §6.6); keyVersion = CSK version. */
export const sharedDekCtx = (entryId: string, cskVersion: number) => ({
  type: 'entry-dek-shared',
  id: entryId,
  keyVersion: cskVersion,
});

export function CoupleProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { status: keysStatus, umk } = useKeys();
  const [status, setStatus] = useState<CoupleStatus>('loading');
  const [space, setSpace] = useState<CoupleSpaceResponse | null>(null);
  const [csk, setCsk] = useState<Uint8Array | null>(null);
  const [profile, setProfile] = useState<CoupleProfile>({});
  const [myInviteCode, setMyInviteCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const userId = user?.id ?? null;
  const ready = keysStatus === 'unlocked' && !!umk && !!userId;

  const fetchSpace = useCallback(async (): Promise<CoupleSpaceResponse | null> => {
    try {
      return await api.request('GET', '/v1/couples/current', { schema: coupleSpaceResponseSchema });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NO_COUPLE') return null;
      throw e;
    }
  }, []);

  /** Turn a server response into local state: open the CSK, recover or rotate it if needed. */
  const adopt = useCallback(
    async (initial: CoupleSpaceResponse | null) => {
      if (!ready) return;
      const c = await getCrypto();
      const cc = createCoupleCrypto(c);
      let s = initial;
      if (!s) {
        setSpace(null);
        setCsk(null);
        setProfile({});
        setMyInviteCode(null);
        setStatus('none');
        return;
      }
      const id = s.space.id;
      let key: Uint8Array | null = null;

      if (s.me.wrappedCsk) {
        try {
          key = cc.unwrapCsk(umk!, c.fromB64(s.me.wrappedCsk), id, userId!, s.me.cskVersion);
        } catch {
          key = null; // wrapped with a key this device doesn't have
        }
      } else if (s.me.sealedCsk) {
        // The partner re-shared the key to our identity key after a diary reset.
        const keys = await api.request('GET', '/v1/keys', { schema: keysResponseSchema });
        const sk = c.openIdentityKey(
          userId!,
          umk!,
          c.fromB64(keys.privateKeyWrapped),
          keys.umkVersion,
        );
        try {
          key = cc.openResharedCsk(c.fromB64(s.me.sealedCsk), c.fromB64(keys.publicKey), sk, {
            spaceId: id,
            version: s.space.cskVersion,
          });
        } finally {
          c.wipe(sk);
        }
        s = await api.request('PUT', '/v1/couples/current/my-key', {
          body: {
            cskVersion: s.space.cskVersion,
            wrappedCsk: c.toB64(cc.wrapCsk(umk!, key, id, userId!, s.space.cskVersion)),
          },
          schema: coupleSpaceResponseSchema,
        });
      }

      // Partner left: renew the key so nothing written from now on is readable with the old one.
      if (key && s.space.needsKeyRotation && s.members.length === 1) {
        const oldProfile = s.space.profileCipher
          ? safeOpen(() =>
              cc.openProfile(key!, id, s!.space.cskVersion, c.fromB64(s!.space.profileCipher!)),
            )
          : null;
        const next = c.randomKey();
        const v = s.space.cskVersion + 1;
        // Every shared entry's key moves to the new couple key (the server insists on all of them).
        const { items } = await api.request('GET', '/v1/couples/current/entry-keys', {
          schema: coupleEntryKeysResponseSchema,
        });
        const rewraps = [];
        for (const k of items) {
          const dek = c.unwrapKey(
            key,
            c.fromB64(k.wrappedDek),
            sharedDekCtx(k.entryId, k.wrapKeyVersion),
          );
          rewraps.push({
            entryId: k.entryId,
            wrappedDek: c.toB64(c.wrapKey(next, dek, sharedDekCtx(k.entryId, v))),
          });
          c.wipe(dek);
        }
        s = await api.request('POST', '/v1/couples/current/rotate-key', {
          body: {
            fromVersion: s.space.cskVersion,
            wrappedCsk: c.toB64(cc.wrapCsk(umk!, next, id, userId!, v)),
            rewraps,
            ...(oldProfile
              ? { profileCipher: c.toB64(cc.sealProfile(next, id, v, oldProfile)) }
              : {}),
          },
          schema: coupleSpaceResponseSchema,
        });
        key = next;
      }

      setSpace(s);
      setCsk(key);
      setProfile(
        key && s.space.profileCipher
          ? (safeOpen(() =>
              cc.openProfile(key!, id, s!.space.cskVersion, c.fromB64(s!.space.profileCipher!)),
            ) ?? {})
          : {},
      );
      setStatus(key ? 'active' : 'waitingForKey');

      // The code this device created (sealed with the UMK) — only while that invite is still live.
      const stored = await localStore.get(`invite.${userId}`);
      let code: string | null = null;
      if (stored && s.invite) {
        try {
          const parsed = c.openJson<{ code: string; lookupId: string }>(
            umk!,
            c.fromB64(stored),
            inviteCtx(id),
          );
          if (parsed.lookupId === s.invite.lookupId) code = parsed.code;
        } catch {
          // stale or for another space
        }
      }
      setMyInviteCode(code);
    },
    [ready, umk, userId],
  );

  const reload = useCallback(async () => {
    if (!ready) return;
    try {
      await adopt(await fetchSpace());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : translate('settings.coupleStore.loadError'));
      setStatus((s) => (s === 'loading' ? 'error' : s));
    }
  }, [ready, adopt, fetchSpace]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    fetchSpace()
      .then((s) => {
        if (!cancelled) return adopt(s);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof ApiError ? e.message : translate('settings.coupleStore.loadError'));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [ready, fetchSpace, adopt]);

  /** Make an invite for a space whose key we hold; remembers the code on this device (sealed). */
  const postInvite = useCallback(
    async (spaceId: string, key: Uint8Array, version: number): Promise<string> => {
      const c = await getCrypto();
      const cc = createCoupleCrypto(c);
      await nextFrame();
      for (let attempt = 0; ; attempt++) {
        const inv = cc.createInvite(key, version);
        try {
          await api.request('POST', '/v1/couples/current/invites', {
            body: {
              lookupId: inv.lookupId,
              kdfSalt: c.toB64(inv.kdfSalt),
              wrappedCsk: c.toB64(inv.wrappedCsk),
              proof: c.toB64(inv.proof),
            },
          });
        } catch (e) {
          if (e instanceof ApiError && e.code === 'INVITE_CODE_TAKEN' && attempt < 3) continue; // 4-char lookup collision
          throw e;
        }
        await localStore.set(
          `invite.${userId}`,
          c.toB64(c.sealJson(umk!, { code: inv.code, lookupId: inv.lookupId }, inviteCtx(spaceId))),
        );
        return inv.code;
      }
    },
    [umk, userId],
  );

  /** Create the space and its first invite in one step. */
  const createSpace = useCallback(
    async (p: CoupleProfile = {}) => {
      const c = await getCrypto();
      const cc = createCoupleCrypto(c);
      const id = uuidv7(c);
      const key = c.randomKey();
      await api.request('POST', '/v1/couples', {
        body: {
          id,
          wrappedCsk: c.toB64(cc.wrapCsk(umk!, key, id, userId!, 1)),
          ...(p.startDate || p.title
            ? { profileCipher: c.toB64(cc.sealProfile(key, id, 1, p)) }
            : {}),
        },
        schema: coupleSpaceResponseSchema,
      });
      await postInvite(id, key, 1);
      await reload();
    },
    [umk, userId, postInvite, reload],
  );

  const createInvite = useCallback(async () => {
    if (!space || !csk) throw new Error(translate('settings.coupleStore.noSpace'));
    const code = await postInvite(space.space.id, csk, space.space.cskVersion);
    await reload();
    return code;
  }, [space, csk, postInvite, reload]);

  const cancelInvite = useCallback(async () => {
    await api.request('DELETE', '/v1/couples/current/invites');
    await localStore.remove(`invite.${userId}`);
    await reload();
  }, [userId, reload]);

  const previewInvite = useCallback(async (input: string): Promise<InvitePreview> => {
    const c = await getCrypto();
    const cc = createCoupleCrypto(c);
    const code = cc.parseInviteCode(input);
    const info = await api.request('GET', `/v1/invites/${code.lookupId}`, {
      schema: inviteInfoSchema,
    });
    await nextFrame();
    try {
      const { csk: key, proof } = cc.openInvite(code, {
        kdfSalt: c.fromB64(info.kdfSalt),
        wrappedCsk: c.fromB64(info.wrappedCsk),
        cskVersion: info.cskVersion,
      });
      return { code, info, csk: key, proof };
    } catch {
      throw new Error(translate('settings.coupleStore.codeMismatch'));
    }
  }, []);

  const acceptInvite = useCallback(
    async (p: InvitePreview) => {
      const c = await getCrypto();
      const cc = createCoupleCrypto(c);
      await adopt(
        await api.request('POST', `/v1/invites/${p.code.lookupId}/accept`, {
          body: {
            proof: c.toB64(p.proof),
            wrappedCsk: c.toB64(
              cc.wrapCsk(umk!, p.csk, p.info.spaceId, userId!, p.info.cskVersion),
            ),
          },
          schema: coupleSpaceResponseSchema,
        }),
      );
    },
    [umk, userId, adopt],
  );

  const declineInvite = useCallback(async (p: InvitePreview) => {
    const c = await getCrypto();
    await api.request('POST', `/v1/invites/${p.code.lookupId}/decline`, {
      body: { proof: c.toB64(p.proof) },
    });
  }, []);

  const updateProfile = useCallback(
    async (p: CoupleProfile) => {
      if (!space || !csk) throw new Error(translate('settings.coupleStore.noKey'));
      const c = await getCrypto();
      const cc = createCoupleCrypto(c);
      await adopt(
        await api.request('PATCH', '/v1/couples/current/profile', {
          body: {
            cskVersion: space.space.cskVersion,
            profileCipher: c.toB64(cc.sealProfile(csk, space.space.id, space.space.cskVersion, p)),
          },
          schema: coupleSpaceResponseSchema,
        }),
      );
    },
    [space, csk, adopt],
  );

  const leave = useCallback(async () => {
    await api.request('POST', '/v1/couples/current/leave', {
      body: { confirm: LEAVE_CONFIRMATION },
    });
    await localStore.remove(`invite.${userId}`);
    csk?.fill(0);
    await adopt(null);
  }, [userId, csk, adopt]);

  const partner = useMemo(
    () => space?.members.find((m) => m.userId !== userId) ?? null,
    [space, userId],
  );

  const [partnerNeedsKey, setPartnerNeedsKey] = useState<{
    name: string;
    safetyCode: string;
  } | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!partner || partner.keyStatus !== 'NEEDS_RESHARE' || !partner.publicKey || !csk) {
      Promise.resolve().then(() => !cancelled && setPartnerNeedsKey(null));
    } else {
      getCrypto().then((c) => {
        if (!cancelled)
          setPartnerNeedsKey({
            name: partner.displayName,
            safetyCode: createCoupleCrypto(c).safetyCode(c.fromB64(partner.publicKey!)),
          });
      });
    }
    return () => {
      cancelled = true;
    };
  }, [partner, csk]);

  const reshareToPartner = useCallback(async () => {
    if (!space || !csk || !partner?.publicKey)
      throw new Error(translate('settings.coupleStore.nothingToShare'));
    const c = await getCrypto();
    const cc = createCoupleCrypto(c);
    await api.request('POST', '/v1/couples/current/reshare', {
      body: {
        userId: partner.userId,
        cskVersion: space.space.cskVersion,
        sealedCsk: c.toB64(
          cc.sealCskTo(c.fromB64(partner.publicKey), csk, space.space.id, space.space.cskVersion),
        ),
      },
    });
    await reload();
  }, [space, csk, partner, reload]);

  const value = useMemo(
    () => ({
      status: ready ? status : 'loading',
      space,
      partner,
      csk,
      profile,
      myInviteCode,
      partnerNeedsKey,
      error,
      reload,
      createSpace,
      createInvite,
      cancelInvite,
      previewInvite,
      acceptInvite,
      declineInvite,
      updateProfile,
      leave,
      reshareToPartner,
    }),
    [
      ready,
      status,
      space,
      partner,
      csk,
      profile,
      myInviteCode,
      partnerNeedsKey,
      error,
      reload,
      createSpace,
      createInvite,
      cancelInvite,
      previewInvite,
      acceptInvite,
      declineInvite,
      updateProfile,
      leave,
      reshareToPartner,
    ],
  );
  return (
    <CoupleContext.Provider value={value as CoupleContextValue}>{children}</CoupleContext.Provider>
  );
}

function safeOpen<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

export function useCouple(): CoupleContextValue {
  const ctx = useContext(CoupleContext);
  if (!ctx) throw new Error('useCouple must be used inside <CoupleProvider>');
  return ctx;
}

/** Display name for an entry/comment author: "You", the partner's name, or a neutral fallback. */
export function useAuthorName(): (userId: string) => string {
  const { user } = useAuth();
  const { partner } = useCouple();
  // Re-render (and rebuild the callback) when the language changes.
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale);
  return useCallback(
    (id: string) =>
      id === user?.id
        ? translate('common.people.you', undefined, locale)
        : partner?.userId === id
          ? partner.displayName
          : translate('common.people.yourPartner', undefined, locale),
    [user?.id, partner, locale],
  );
}

/** Whole days since the couple got together (counting the first day as day 1). */
export function daysTogether(startDate?: string, today = new Date()): number | null {
  if (!startDate) return null;
  const [y, m, d] = startDate.split('-').map(Number);
  const start = new Date(y!, m! - 1, d!);
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((now.getTime() - start.getTime()) / 86_400_000) + 1;
  return days > 0 ? days : null;
}
