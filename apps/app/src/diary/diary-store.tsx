import {
  commentListResponseSchema,
  commentPayloadSchema,
  commentSchema,
  entryDaysResponseSchema,
  entryListResponseSchema,
  entryPayloadSchema,
  entryPerspectiveSchema,
  entrySchema,
  onThisDayResponseSchema,
  perspectivePayloadSchema,
  timelinePhotosResponseSchema,
  timelineSummaryResponseSchema,
  type Entry,
  type EntryListResponse,
  type EntryMedia,
  type EntryPayload,
  type EntryScope,
  type EntryStatus,
  type PerspectivePayload,
  type ReactionKind,
} from '@limy/contracts';
import type { LimyCrypto } from '@limy/crypto';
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

import { useAuth } from '@/auth/auth-context';
import { useKeys } from '@/auth/keys-context';
import { sharedDekCtx, useCouple } from '@/couple/couple-store';
import { translate } from '@/i18n/runtime';
import { api, ApiError } from '@/lib/api';
import { getCrypto } from '@/lib/crypto';
import { localStore } from '@/lib/local-store';
import { matches } from '@/lib/search';
import { uuidv7 } from '@/lib/uuid';

/** Partner's decrypted side-by-side reflection on a shared entry. */
export interface DiaryPerspective {
  id: string;
  entryId: string;
  authorId: string;
  payload: PerspectivePayload | null;
  createdAt: string;
  updatedAt: string;
}

/** A decrypted entry as the UI sees it. `dek` is kept in memory so edits re-use the entry's key. */
export interface DiaryEntry {
  id: string;
  authorId: string;
  scope: EntryScope;
  coupleSpaceId: string | null;
  status: EntryStatus;
  occurredOn: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  payload: EntryPayload | null; // null = could not be decrypted
  dek: Uint8Array | null;
  /** Attached photos & voice notes with short-lived signed URLs to their ciphertext (display order). */
  media: EntryMedia[];
  reactions: { userId: string; kind: string }[];
  commentCount: number;
  /** Both-sides partner reflections on shared entries. */
  perspectives: DiaryPerspective[];
}

/** A decrypted comment on a shared entry. `text` is null when it can't be opened on this device. */
export interface DiaryComment {
  id: string;
  authorId: string;
  text: string | null;
  createdAt: string;
  editedAt: string | null;
}

/** Which entries a list shows: mine (personal), ours (shared in the couple space) or both. */
export type ListScope = 'PERSONAL' | 'SHARED' | 'ALL';

/** A month or year on the timeline, with a few decrypted cover entries for its collage. */
export interface TimelineBucket {
  period: string;
  entryCount: number;
  photoCount: number;
  firstDay: string;
  lastDay: string;
  covers: DiaryEntry[];
}

/** A photo item in the Curated Shared Photo Gallery (with its entry DEK ready to decrypt). */
export interface TimelinePhoto {
  media: EntryMedia;
  entryId: string;
  authorId: string;
  scope: EntryScope;
  occurredOn: string;
  dek: Uint8Array | null;
}

/** An unsent edit kept on this device (sealed with the UMK — never plaintext on disk). */
export interface LocalDraft {
  id: string;
  /** Revision of the server copy this edit started from; null = entry not on the server yet. */
  baseRevision: number | null;
  occurredOn: string;
  payload: EntryPayload;
  /** base64url DEK for entries not on the server yet — their photos are already encrypted with it. */
  dek?: string;
  /** Where a new entry goes when sent (entries already on the server keep their scope). */
  scope?: EntryScope;
  savedAt: string;
}

const KEY_VERSION = 1; // entry DEK/ciphertext key version (entry keys are never rotated in place)
const DECRYPT_BATCH_SIZE = 20;

const entryCtx = (id: string) => ({ type: 'entry', id, keyVersion: KEY_VERSION });
const dekCtx = (id: string, umkVersion: number) => ({
  type: 'entry-dek',
  id,
  keyVersion: umkVersion,
});
const draftCtx = (id: string) => ({ type: 'local-draft', id, keyVersion: 1 });
const commentCtx = (id: string) => ({ type: 'comment', id, keyVersion: 1 });
const perspectiveCtx = (entryId: string, authorId: string) => ({
  type: 'perspective',
  id: `${entryId}:${authorId}`,
  keyVersion: 1,
});

interface DiaryContextValue {
  /**
   * Bumps after every *change* (save, delete, restore, purge, discarded draft) so screens can refetch.
   * Reads never bump it — otherwise a screen that reads on `version` would loop.
   */
  version: number;
  newEntryId: () => Promise<string>;
  get: (id: string) => DiaryEntry | undefined;
  fetchEntry: (id: string) => Promise<DiaryEntry>;
  listRange: (from: string, to: string, scope?: ListScope) => Promise<DiaryEntry[]>;
  /** Every published entry in scope (optionally within dates), decrypted — for the PDF book. */
  listAll: (scope: ListScope, from?: string, to?: string) => Promise<DiaryEntry[]>;
  listRecent: (limit: number, scope?: ListScope) => Promise<DiaryEntry[]>;
  /** O(1) On-This-Day query backed by SQL — avoids scanning the full diary on Home load. */
  listOnThisDay: (date: string, scope?: ListScope) => Promise<DiaryEntry[]>;
  /** One page of the published feed, newest first; `to` starts it on or before a day. */
  listPage: (q: {
    scope: ListScope;
    to?: string;
    cursor?: string | null;
    limit?: number;
  }) => Promise<{ items: DiaryEntry[]; nextCursor: string | null }>;
  timelineSummary: (scope: ListScope, granularity: 'month' | 'year') => Promise<TimelineBucket[]>;
  /** Curated Shared Photo Gallery paginated feed (photos only, DEK unwrapped). */
  listTimelinePhotos: (q: {
    scope: ListScope;
    cursor?: string | null;
    limit?: number;
  }) => Promise<{ items: TimelinePhoto[]; nextCursor: string | null }>;
  /** Your own drafts and recently deleted entries, personal and shared (they're author-only). */
  listDrafts: () => Promise<DiaryEntry[]>;
  listTrash: () => Promise<DiaryEntry[]>;
  daysWithEntries: (from: string, to: string, scope?: ListScope) => Promise<Set<string>>;
  /** On-device search over decrypted entries (personal by default). */
  search: (query: string, scope?: ListScope) => Promise<DiaryEntry[]>;
  save: (input: {
    id: string;
    payload: EntryPayload;
    occurredOn: string;
    status: EntryStatus;
    /** Required for a new entry that already has photos/audio encrypted under this DEK. */
    dek?: Uint8Array;
    mediaIds?: string[];
    /** New entries only (default PERSONAL). SHARED needs the couple key. */
    scope?: EntryScope;
  }) => Promise<DiaryEntry>;
  /** Personal → shared: re-wraps the entry key with the couple key. Content is untouched. */
  share: (id: string) => Promise<DiaryEntry>;
  /** Shared → personal: takes it back; reactions, perspectives and notes on it are removed. */
  unshare: (id: string) => Promise<DiaryEntry>;
  /** Both-sides memory: add or edit the partner's perspective on a shared entry. */
  savePerspective: (entryId: string, payload: PerspectivePayload) => Promise<DiaryEntry>;
  deletePerspective: (entryId: string) => Promise<DiaryEntry>;
  react: (id: string, kind: ReactionKind, on: boolean) => Promise<void>;
  listComments: (entryId: string) => Promise<DiaryComment[]>;
  addComment: (entryId: string, text: string) => Promise<void>;
  editComment: (entryId: string, commentId: string, text: string) => Promise<void>;
  deleteComment: (entryId: string, commentId: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  purge: (id: string) => Promise<void>;
  // Local (device) drafts
  saveLocalDraft: (draft: Omit<LocalDraft, 'savedAt'>) => Promise<void>;
  loadLocalDraft: (id: string) => Promise<LocalDraft | null>;
  listLocalDrafts: () => Promise<LocalDraft[]>;
  discardLocalDraft: (id: string) => Promise<void>;
}

const DiaryContext = createContext<DiaryContextValue | null>(null);

export function DiaryProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { umk } = useKeys();
  const couple = useCouple();
  const { csk } = couple;
  const spaceId = couple.space?.space.id ?? null;
  const cskVersion = couple.space?.space.cskVersion ?? null;
  const cache = useRef(new Map<string, DiaryEntry>());
  const allLoaded = useRef(false);
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const userId = user?.id ?? null;

  // A different user, a locked diary or a different couple space must never see the previous cache.
  useEffect(() => {
    cache.current = new Map();
    allLoaded.current = false;
  }, [userId, umk, spaceId]);

  // The couple key usually arrives a moment after the diary unlocks (or changes on renewal/re-share):
  // drop entries decrypted without it and let screens refetch so shared memories open.
  const seenCsk = useRef(csk);
  useEffect(() => {
    if (seenCsk.current === csk) return;
    seenCsk.current = csk;
    for (const [id, e] of cache.current) if (e.scope === 'SHARED') cache.current.delete(id);
    allLoaded.current = false;
    setVersion((v) => v + 1);
  }, [csk]);

  const draftPrefix = `draft.${userId}.`;

  const ready = useCallback(async (): Promise<{
    c: LimyCrypto;
    umk: Uint8Array;
    userId: string;
  }> => {
    if (!umk || !userId) throw new Error(translate('diary.errors.locked'));
    return { c: await getCrypto(), umk, userId };
  }, [umk, userId]);

  const decrypt = useCallback(
    async (e: Entry): Promise<DiaryEntry> => {
      const { c, umk: key } = await ready();
      let payload: EntryPayload | null = null;
      let dek: Uint8Array | null = null;
      try {
        if (e.scope === 'SHARED') {
          if (!csk) throw new Error('no couple key on this device');
          dek = c.unwrapKey(csk, c.fromB64(e.wrappedDek), sharedDekCtx(e.id, e.wrapKeyVersion));
        } else {
          dek = c.unwrapKey(key, c.fromB64(e.wrappedDek), dekCtx(e.id, e.wrapKeyVersion));
        }
        payload = entryPayloadSchema.parse(
          c.openJson(dek, c.fromB64(e.ciphertext), entryCtx(e.id)),
        );
      } catch {
        // Tampered or written with keys this device doesn't have: show as unreadable, never crash.
      }
      const perspectives: DiaryPerspective[] = (e.perspectives ?? []).map((p) => {
        let pPayload: PerspectivePayload | null = null;
        if (dek) {
          try {
            pPayload = perspectivePayloadSchema.parse(
              c.openJson(dek, c.fromB64(p.ciphertext), perspectiveCtx(e.id, p.authorId)),
            );
          } catch {
            // unreadable perspective
          }
        }
        return {
          id: p.id,
          entryId: p.entryId,
          authorId: p.authorId,
          payload: pPayload,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        };
      });
      const entry: DiaryEntry = {
        id: e.id,
        authorId: e.authorId,
        scope: e.scope,
        coupleSpaceId: e.coupleSpaceId,
        status: e.status,
        occurredOn: e.occurredOn,
        revision: e.revision,
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
        deletedAt: e.deletedAt,
        payload,
        dek,
        media: e.media,
        reactions: e.reactions,
        commentCount: e.commentCount,
        perspectives,
      };
      cache.current.set(e.id, entry);
      return entry;
    },
    [ready, csk],
  );

  /** Decrypt entries in parallel chunks so large libraries open quickly without blocking UI. */
  const decryptBatch = useCallback(
    async (items: Entry[]): Promise<DiaryEntry[]> => {
      const out: DiaryEntry[] = [];
      for (let i = 0; i < items.length; i += DECRYPT_BATCH_SIZE) {
        const chunk = items.slice(i, i + DECRYPT_BATCH_SIZE);
        const decrypted = await Promise.all(chunk.map(decrypt));
        out.push(...decrypted);
      }
      return out;
    },
    [decrypt],
  );

  const fetchAll = useCallback(
    async (query: Record<string, string>): Promise<DiaryEntry[]> => {
      const out: DiaryEntry[] = [];
      let cursor: string | null = null;
      do {
        const qs: URLSearchParams = new URLSearchParams({
          ...query,
          limit: '100',
          ...(cursor ? { cursor } : {}),
        });
        const page: EntryListResponse = await api.request('GET', `/v1/entries?${qs}`, {
          schema: entryListResponseSchema,
        });
        out.push(...(await decryptBatch(page.items)));
        cursor = page.nextCursor;
      } while (cursor);
      return out;
    },
    [decryptBatch],
  );

  const newEntryId = useCallback(async () => uuidv7(await getCrypto()), []);
  const get = useCallback((id: string) => cache.current.get(id), []);

  const fetchEntry = useCallback(
    async (id: string) => {
      return decrypt(await api.request('GET', `/v1/entries/${id}`, { schema: entrySchema }));
    },
    [decrypt],
  );

  const listRange = useCallback(
    (from: string, to: string, scope: ListScope = 'PERSONAL') => fetchAll({ from, to, scope }),
    [fetchAll],
  );

  const listAll = useCallback(
    (scope: ListScope, from?: string, to?: string) =>
      fetchAll({ scope, ...(from ? { from } : {}), ...(to ? { to } : {}) }),
    [fetchAll],
  );

  const listRecent = useCallback(
    async (limit: number, scope: ListScope = 'PERSONAL') => {
      const page = await api.request('GET', `/v1/entries?limit=${limit}&scope=${scope}`, {
        schema: entryListResponseSchema,
      });
      return decryptBatch(page.items);
    },
    [decryptBatch],
  );

  const listOnThisDay = useCallback(
    async (date: string, scope: ListScope = 'ALL') => {
      const res = await api.request('GET', `/v1/entries/on-this-day?date=${date}&scope=${scope}`, {
        schema: onThisDayResponseSchema,
      });
      return decryptBatch(res.items);
    },
    [decryptBatch],
  );

  const listPage = useCallback(
    async (q: { scope: ListScope; to?: string; cursor?: string | null; limit?: number }) => {
      const qs = new URLSearchParams({
        scope: q.scope,
        limit: String(q.limit ?? 30),
        ...(q.to ? { to: q.to } : {}),
        ...(q.cursor ? { cursor: q.cursor } : {}),
      });
      const page = await api.request('GET', `/v1/entries?${qs}`, {
        schema: entryListResponseSchema,
      });
      return { items: await decryptBatch(page.items), nextCursor: page.nextCursor };
    },
    [decryptBatch],
  );

  const timelineSummary = useCallback(
    async (scope: ListScope, granularity: 'month' | 'year'): Promise<TimelineBucket[]> => {
      const res = await api.request(
        'GET',
        `/v1/timeline/summary?scope=${scope}&granularity=${granularity}`,
        { schema: timelineSummaryResponseSchema },
      );
      return Promise.all(
        res.buckets.map(async (b) => ({ ...b, covers: await decryptBatch(b.covers) })),
      );
    },
    [decryptBatch],
  );

  const listTimelinePhotos = useCallback(
    async (q: { scope: ListScope; cursor?: string | null; limit?: number }) => {
      const { c, umk: key } = await ready();
      const qs = new URLSearchParams({
        scope: q.scope,
        limit: String(q.limit ?? 36),
        ...(q.cursor ? { cursor: q.cursor } : {}),
      });
      const res = await api.request('GET', `/v1/timeline/photos?${qs}`, {
        schema: timelinePhotosResponseSchema,
      });
      const dekCache = new Map<string, Uint8Array | null>();
      const items: TimelinePhoto[] = res.items.map((item) => {
        let dek = dekCache.get(item.entryId);
        if (dek === undefined) {
          try {
            if (item.scope === 'SHARED') {
              dek = csk
                ? c.unwrapKey(
                    csk,
                    c.fromB64(item.wrappedDek),
                    sharedDekCtx(item.entryId, item.wrapKeyVersion),
                  )
                : null;
            } else {
              dek = c.unwrapKey(
                key,
                c.fromB64(item.wrappedDek),
                dekCtx(item.entryId, item.wrapKeyVersion),
              );
            }
          } catch {
            dek = null;
          }
          dekCache.set(item.entryId, dek);
        }
        return {
          media: item.media,
          entryId: item.entryId,
          authorId: item.authorId,
          scope: item.scope,
          occurredOn: item.occurredOn,
          dek,
        };
      });
      return { items, nextCursor: res.nextCursor };
    },
    [ready, csk],
  );

  const listDrafts = useCallback(() => fetchAll({ status: 'DRAFT', scope: 'ALL' }), [fetchAll]);
  const listTrash = useCallback(() => fetchAll({ deleted: 'true', scope: 'ALL' }), [fetchAll]);

  const daysWithEntries = useCallback(
    async (from: string, to: string, scope: ListScope = 'PERSONAL') => {
      const res = await api.request(
        'GET',
        `/v1/entries/days?from=${from}&to=${to}&scope=${scope}`,
        { schema: entryDaysResponseSchema },
      );
      return new Set(res.days.map((d) => d.date));
    },
    [],
  );

  /** On-device search: the server can't search ciphertext (ENCRYPTION.md §6.8). */
  const search = useCallback(
    async (query: string, scope: ListScope = 'PERSONAL') => {
      if (!allLoaded.current) {
        await fetchAll({ scope: 'ALL' });
        allLoaded.current = true;
      }
      return [...cache.current.values()]
        .filter((e) => !e.deletedAt && e.status === 'PUBLISHED' && e.payload)
        .filter((e) => scope === 'ALL' || e.scope === scope)
        .filter((e) => {
          const perspectiveText = e.perspectives.map((p) => p.payload?.text ?? '').join('\n');
          return matches(
            `${e.payload!.title ?? ''}\n${e.payload!.body}\n${perspectiveText}`,
            query,
          );
        })
        .sort((a, b) =>
          a.occurredOn < b.occurredOn
            ? 1
            : a.occurredOn > b.occurredOn
              ? -1
              : b.id.localeCompare(a.id),
        );
    },
    [fetchAll],
  );

  const save = useCallback(
    async (input: {
      id: string;
      payload: EntryPayload;
      occurredOn: string;
      status: EntryStatus;
      dek?: Uint8Array;
      mediaIds?: string[];
      scope?: EntryScope;
    }) => {
      const { c, umk: key } = await ready();
      const existing = cache.current.get(input.id);
      const payload = entryPayloadSchema.parse(input.payload);
      let saved: Entry;
      if (existing?.dek) {
        saved = await api.request('PATCH', `/v1/entries/${input.id}`, {
          body: {
            revision: existing.revision,
            status: input.status,
            occurredOn: input.occurredOn,
            ciphertext: c.toB64(c.sealJson(existing.dek, payload, entryCtx(input.id))),
            ...(input.mediaIds ? { mediaIds: input.mediaIds } : {}),
          },
          schema: entrySchema,
        });
      } else {
        const dek = input.dek ?? c.randomKey();
        const shared = input.scope === 'SHARED';
        if (shared && (!csk || !spaceId || !cskVersion)) {
          throw new Error(translate('diary.errors.needsCoupleToShare'));
        }
        saved = await api.request('POST', '/v1/entries', {
          body: {
            id: input.id,
            status: input.status,
            occurredOn: input.occurredOn,
            ciphertext: c.toB64(c.sealJson(dek, payload, entryCtx(input.id))),
            mediaIds: input.mediaIds ?? [],
            ...(shared
              ? {
                  scope: 'SHARED',
                  coupleSpaceId: spaceId,
                  wrappedDek: c.toB64(c.wrapKey(csk!, dek, sharedDekCtx(input.id, cskVersion!))),
                  wrapKeyVersion: cskVersion,
                }
              : {
                  scope: 'PERSONAL',
                  wrappedDek: c.toB64(c.wrapKey(key, dek, dekCtx(input.id, 1))),
                  wrapKeyVersion: 1,
                }),
          },
          schema: entrySchema,
        });
      }
      const entry = await decrypt(saved);
      bump();
      return entry;
    },
    [ready, decrypt, bump, csk, spaceId, cskVersion],
  );

  /** The cached entry with its key, fetching it first if needed. */
  const withDek = useCallback(
    async (id: string) => {
      const e = cache.current.get(id)?.dek ? cache.current.get(id)! : await fetchEntry(id);
      if (!e.dek) throw new Error(translate('diary.errors.unreadable'));
      return e as DiaryEntry & { dek: Uint8Array };
    },
    [fetchEntry],
  );

  const share = useCallback(
    async (id: string) => {
      const { c } = await ready();
      if (!csk || !spaceId || !cskVersion) throw new Error(translate('diary.errors.notPaired'));
      const e = await withDek(id);
      const entry = await decrypt(
        await api.request('POST', `/v1/entries/${id}/share`, {
          body: {
            revision: e.revision,
            coupleSpaceId: spaceId,
            wrappedDek: c.toB64(c.wrapKey(csk, e.dek, sharedDekCtx(id, cskVersion))),
            wrapKeyVersion: cskVersion,
          },
          schema: entrySchema,
        }),
      );
      bump();
      return entry;
    },
    [ready, csk, spaceId, cskVersion, withDek, decrypt, bump],
  );

  const unshare = useCallback(
    async (id: string) => {
      const { c, umk: key } = await ready();
      const e = await withDek(id);
      const entry = await decrypt(
        await api.request('POST', `/v1/entries/${id}/unshare`, {
          body: {
            revision: e.revision,
            wrappedDek: c.toB64(c.wrapKey(key, e.dek, dekCtx(id, 1))),
            wrapKeyVersion: 1,
          },
          schema: entrySchema,
        }),
      );
      bump();
      return entry;
    },
    [ready, withDek, decrypt, bump],
  );

  const savePerspective = useCallback(
    async (entryId: string, payload: PerspectivePayload) => {
      const { c, userId: uid } = await ready();
      const e = await withDek(entryId);
      const parsed = perspectivePayloadSchema.parse(payload);
      await api.request('PUT', `/v1/entries/${entryId}/perspective`, {
        body: {
          ciphertext: c.toB64(c.sealJson(e.dek, parsed, perspectiveCtx(entryId, uid))),
        },
        schema: entryPerspectiveSchema,
      });
      const updated = await fetchEntry(entryId);
      bump();
      return updated;
    },
    [ready, withDek, fetchEntry, bump],
  );

  const deletePerspective = useCallback(
    async (entryId: string) => {
      await api.request('DELETE', `/v1/entries/${entryId}/perspective`);
      const updated = await fetchEntry(entryId);
      bump();
      return updated;
    },
    [fetchEntry, bump],
  );

  const react = useCallback(
    async (id: string, kind: ReactionKind, on: boolean) => {
      // Optimistically update cache so UI reacts instantaneously.
      const prev = cache.current.get(id);
      if (prev && userId) {
        const nextReactions = on
          ? [
              ...prev.reactions.filter((r) => !(r.userId === userId && r.kind === kind)),
              { userId, kind },
            ]
          : prev.reactions.filter((r) => !(r.userId === userId && r.kind === kind));
        cache.current.set(id, { ...prev, reactions: nextReactions });
      }
      await api.request(on ? 'PUT' : 'DELETE', `/v1/entries/${id}/reactions/${kind}`);
      await fetchEntry(id);
      bump();
    },
    [userId, fetchEntry, bump],
  );

  const listComments = useCallback(
    async (entryId: string): Promise<DiaryComment[]> => {
      const { c } = await ready();
      const e = await withDek(entryId);
      const { items } = await api.request('GET', `/v1/entries/${entryId}/comments`, {
        schema: commentListResponseSchema,
      });
      return items.map((m) => {
        let text: string | null = null;
        try {
          text = commentPayloadSchema.parse(
            c.openJson(e.dek, c.fromB64(m.ciphertext), commentCtx(m.id)),
          ).text;
        } catch {
          // tampered or unreadable: shown as such
        }
        return {
          id: m.id,
          authorId: m.authorId,
          text,
          createdAt: m.createdAt,
          editedAt: m.editedAt,
        };
      });
    },
    [ready, withDek],
  );

  const sealComment = useCallback(
    async (entryId: string, commentId: string, text: string) => {
      const { c } = await ready();
      const e = await withDek(entryId);
      const body = commentPayloadSchema.parse({ v: 1, text: text.trim() });
      return c.toB64(c.sealJson(e.dek, body, commentCtx(commentId)));
    },
    [ready, withDek],
  );

  const addComment = useCallback(
    async (entryId: string, text: string) => {
      const id = uuidv7(await getCrypto());
      await api.request('POST', `/v1/entries/${entryId}/comments`, {
        body: { id, ciphertext: await sealComment(entryId, id, text) },
        schema: commentSchema,
      });
      await fetchEntry(entryId);
      bump();
    },
    [sealComment, fetchEntry, bump],
  );

  const editComment = useCallback(
    async (entryId: string, commentId: string, text: string) => {
      await api.request('PATCH', `/v1/comments/${commentId}`, {
        body: { ciphertext: await sealComment(entryId, commentId, text) },
        schema: commentSchema,
      });
      bump();
    },
    [sealComment, bump],
  );

  const deleteComment = useCallback(
    async (entryId: string, commentId: string) => {
      await api.request('DELETE', `/v1/comments/${commentId}`);
      await fetchEntry(entryId);
      bump();
    },
    [fetchEntry, bump],
  );

  const refreshOne = useCallback(
    async (id: string) => {
      try {
        await fetchEntry(id);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) cache.current.delete(id);
      } finally {
        bump();
      }
    },
    [fetchEntry, bump],
  );

  const remove = useCallback(
    async (id: string) => {
      await api.request('DELETE', `/v1/entries/${id}`);
      await refreshOne(id);
    },
    [refreshOne],
  );

  const restore = useCallback(
    async (id: string) => {
      await decrypt(
        await api.request('POST', `/v1/entries/${id}/restore`, { schema: entrySchema }),
      );
      bump();
    },
    [decrypt, bump],
  );

  const purge = useCallback(
    async (id: string) => {
      await api.request('POST', `/v1/entries/${id}/purge`);
      cache.current.delete(id);
      bump();
    },
    [bump],
  );

  // ---- local drafts (sealed with the UMK) -------------------------------------------

  const saveLocalDraft = useCallback(
    async (draft: Omit<LocalDraft, 'savedAt'>) => {
      const { c, umk: key } = await ready();
      const record: LocalDraft = { ...draft, savedAt: new Date().toISOString() };
      await localStore.set(
        draftPrefix + draft.id,
        c.toB64(c.sealJson(key, record, draftCtx(draft.id))),
      );
    },
    [ready, draftPrefix],
  );

  const loadLocalDraft = useCallback(
    async (id: string) => {
      const raw = await localStore.get(draftPrefix + id);
      if (!raw) return null;
      try {
        const { c, umk: key } = await ready();
        return c.openJson<LocalDraft>(key, c.fromB64(raw), draftCtx(id));
      } catch {
        return null;
      }
    },
    [ready, draftPrefix],
  );

  const listLocalDrafts = useCallback(async () => {
    const keys = await localStore.keys(draftPrefix);
    const drafts = await Promise.all(keys.map((k) => loadLocalDraft(k.slice(draftPrefix.length))));
    return drafts
      .filter((d): d is LocalDraft => d !== null)
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }, [draftPrefix, loadLocalDraft]);

  const discardLocalDraft = useCallback(
    async (id: string) => {
      await localStore.remove(draftPrefix + id);
      bump();
    },
    [draftPrefix, bump],
  );

  const value = useMemo(
    () => ({
      version,
      newEntryId,
      get,
      fetchEntry,
      listRange,
      listAll,
      listRecent,
      listOnThisDay,
      listPage,
      timelineSummary,
      listTimelinePhotos,
      listDrafts,
      listTrash,
      daysWithEntries,
      search,
      save,
      share,
      unshare,
      savePerspective,
      deletePerspective,
      react,
      listComments,
      addComment,
      editComment,
      deleteComment,
      remove,
      restore,
      purge,
      saveLocalDraft,
      loadLocalDraft,
      listLocalDrafts,
      discardLocalDraft,
    }),
    [
      version,
      newEntryId,
      get,
      fetchEntry,
      listRange,
      listAll,
      listRecent,
      listOnThisDay,
      listPage,
      timelineSummary,
      listTimelinePhotos,
      listDrafts,
      listTrash,
      daysWithEntries,
      search,
      save,
      share,
      unshare,
      savePerspective,
      deletePerspective,
      react,
      listComments,
      addComment,
      editComment,
      deleteComment,
      remove,
      restore,
      purge,
      saveLocalDraft,
      loadLocalDraft,
      listLocalDrafts,
      discardLocalDraft,
    ],
  );
  return <DiaryContext.Provider value={value}>{children}</DiaryContext.Provider>;
}

export function useDiary(): DiaryContextValue {
  const ctx = useContext(DiaryContext);
  if (!ctx) throw new Error('useDiary must be used inside <DiaryProvider>');
  return ctx;
}

/** First line / title for list rows (pass `t` from `useI18n()` in components). */
export function entryHeadline(
  e: DiaryEntry,
  t: (key: 'diary.unreadable' | 'diary.untitled') => string = translate,
): string {
  if (!e.payload) return t('diary.unreadable');
  const title = e.payload.title?.trim();
  if (title) return title;
  const first = e.payload.body.trim().split('\n')[0] ?? '';
  return first.length > 80 ? `${first.slice(0, 80)}…` : first || t('diary.untitled');
}

export function entrySnippet(e: DiaryEntry): string {
  if (!e.payload) return '';
  const body = e.payload.body.trim();
  const rest = e.payload.title?.trim() ? body : body.split('\n').slice(1).join(' ');
  return rest.length > 140 ? `${rest.slice(0, 140)}…` : rest;
}
