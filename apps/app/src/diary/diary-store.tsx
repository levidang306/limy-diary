import {
  entryDaysResponseSchema,
  entryListResponseSchema,
  entryPayloadSchema,
  entrySchema,
  type Entry,
  type EntryMedia,
  type EntryListResponse,
  type EntryPayload,
  type EntryStatus,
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
import { api, ApiError } from '@/lib/api';
import { getCrypto } from '@/lib/crypto';
import { localStore } from '@/lib/local-store';
import { matches } from '@/lib/search';
import { uuidv7 } from '@/lib/uuid';

/** A decrypted entry as the UI sees it. `dek` is kept in memory so edits re-use the entry's key. */
export interface DiaryEntry {
  id: string;
  status: EntryStatus;
  occurredOn: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  payload: EntryPayload | null; // null = could not be decrypted
  dek: Uint8Array | null;
  /** Attached photos with short-lived signed URLs to their ciphertext (display order). */
  media: EntryMedia[];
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
  savedAt: string;
}

const KEY_VERSION = 1; // entry DEK/ciphertext key version (entry keys are never rotated in place)
const entryCtx = (id: string) => ({ type: 'entry', id, keyVersion: KEY_VERSION });
const dekCtx = (id: string, umkVersion: number) => ({
  type: 'entry-dek',
  id,
  keyVersion: umkVersion,
});
const draftCtx = (id: string) => ({ type: 'local-draft', id, keyVersion: 1 });

interface DiaryContextValue {
  /**
   * Bumps after every *change* (save, delete, restore, purge, discarded draft) so screens can refetch.
   * Reads never bump it — otherwise a screen that reads on `version` would loop.
   */
  version: number;
  newEntryId: () => Promise<string>;
  get: (id: string) => DiaryEntry | undefined;
  fetchEntry: (id: string) => Promise<DiaryEntry>;
  listRange: (from: string, to: string) => Promise<DiaryEntry[]>;
  listRecent: (limit: number) => Promise<DiaryEntry[]>;
  listDrafts: () => Promise<DiaryEntry[]>;
  listTrash: () => Promise<DiaryEntry[]>;
  daysWithEntries: (from: string, to: string) => Promise<Set<string>>;
  search: (query: string) => Promise<DiaryEntry[]>;
  save: (input: {
    id: string;
    payload: EntryPayload;
    occurredOn: string;
    status: EntryStatus;
    /** Required for a new entry that already has photos encrypted under this DEK. */
    dek?: Uint8Array;
    mediaIds?: string[];
  }) => Promise<DiaryEntry>;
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
  const cache = useRef(new Map<string, DiaryEntry>());
  const allLoaded = useRef(false);
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const userId = user?.id ?? null;

  // A different user or a locked diary must never see the previous cache.
  useEffect(() => {
    cache.current = new Map();
    allLoaded.current = false;
  }, [userId, umk]);

  const draftPrefix = `draft.${userId}.`;

  const ready = useCallback(async (): Promise<{
    c: LimyCrypto;
    umk: Uint8Array;
    userId: string;
  }> => {
    if (!umk || !userId) throw new Error('Diary is locked');
    return { c: await getCrypto(), umk, userId };
  }, [umk, userId]);

  const decrypt = useCallback(
    async (e: Entry): Promise<DiaryEntry> => {
      const { c, umk: key } = await ready();
      let payload: EntryPayload | null = null;
      let dek: Uint8Array | null = null;
      try {
        dek = c.unwrapKey(key, c.fromB64(e.wrappedDek), dekCtx(e.id, e.wrapKeyVersion));
        payload = entryPayloadSchema.parse(
          c.openJson(dek, c.fromB64(e.ciphertext), entryCtx(e.id)),
        );
      } catch {
        // Tampered or written with keys this device doesn't have: show as unreadable, never crash.
      }
      const entry: DiaryEntry = {
        id: e.id,
        status: e.status,
        occurredOn: e.occurredOn,
        revision: e.revision,
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
        deletedAt: e.deletedAt,
        payload,
        dek,
        media: e.media,
      };
      cache.current.set(e.id, entry);
      return entry;
    },
    [ready],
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
        for (const e of page.items) out.push(await decrypt(e));
        cursor = page.nextCursor;
      } while (cursor);
      return out;
    },
    [decrypt],
  );

  const newEntryId = useCallback(async () => uuidv7(await getCrypto()), []);
  const get = useCallback((id: string) => cache.current.get(id), []);

  const fetchEntry = useCallback(
    async (id: string) => {
      return decrypt(await api.request('GET', `/v1/entries/${id}`, { schema: entrySchema }));
    },
    [decrypt],
  );

  const listRange = useCallback((from: string, to: string) => fetchAll({ from, to }), [fetchAll]);

  const listRecent = useCallback(
    async (limit: number) => {
      const page = await api.request('GET', `/v1/entries?limit=${limit}`, {
        schema: entryListResponseSchema,
      });
      return Promise.all(page.items.map(decrypt));
    },
    [decrypt],
  );

  const listDrafts = useCallback(() => fetchAll({ status: 'DRAFT' }), [fetchAll]);
  const listTrash = useCallback(() => fetchAll({ deleted: 'true' }), [fetchAll]);

  const daysWithEntries = useCallback(async (from: string, to: string) => {
    const res = await api.request('GET', `/v1/entries/days?from=${from}&to=${to}`, {
      schema: entryDaysResponseSchema,
    });
    return new Set(res.days.map((d) => d.date));
  }, []);

  /** On-device search: the server can't search ciphertext (ENCRYPTION.md §6.8). */
  const search = useCallback(
    async (query: string) => {
      if (!allLoaded.current) {
        await fetchAll({});
        allLoaded.current = true;
      }
      return [...cache.current.values()]
        .filter((e) => !e.deletedAt && e.status === 'PUBLISHED' && e.payload)
        .filter((e) => matches(`${e.payload!.title ?? ''}\n${e.payload!.body}`, query))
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
    }) => {
      const { c, umk: key } = await ready();
      const existing = cache.current.get(input.id);
      const payload = entryPayloadSchema.parse(input.payload);
      let saved: Entry;
      if (existing?.dek) {
        // Same DEK, fresh nonce: only the ciphertext changes.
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
        saved = await api.request('POST', '/v1/entries', {
          body: {
            id: input.id,
            scope: 'PERSONAL',
            status: input.status,
            occurredOn: input.occurredOn,
            ciphertext: c.toB64(c.sealJson(dek, payload, entryCtx(input.id))),
            wrappedDek: c.toB64(c.wrapKey(key, dek, dekCtx(input.id, 1))),
            wrapKeyVersion: 1,
            mediaIds: input.mediaIds ?? [],
          },
          schema: entrySchema,
        });
      }
      const entry = await decrypt(saved);
      bump();
      return entry;
    },
    [ready, decrypt, bump],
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
      listRecent,
      listDrafts,
      listTrash,
      daysWithEntries,
      search,
      save,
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
      listRecent,
      listDrafts,
      listTrash,
      daysWithEntries,
      search,
      save,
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

/** First line / title for list rows. */
export function entryHeadline(e: DiaryEntry): string {
  if (!e.payload) return 'Can’t open this entry on this device';
  const title = e.payload.title?.trim();
  if (title) return title;
  const first = e.payload.body.trim().split('\n')[0] ?? '';
  return first.length > 80 ? `${first.slice(0, 80)}…` : first || 'Untitled';
}

export function entrySnippet(e: DiaryEntry): string {
  if (!e.payload) return '';
  const body = e.payload.body.trim();
  const rest = e.payload.title?.trim() ? body : body.split('\n').slice(1).join(' ');
  return rest.length > 140 ? `${rest.slice(0, 140)}…` : rest;
}
