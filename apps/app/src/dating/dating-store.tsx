import {
  couplePlaceItemSchema,
  couplePlaceListResponseSchema,
  couplePlacePayloadSchema,
  datePlanItemSchema,
  datePlanListResponseSchema,
  datePlanPayloadSchema,
  partnerNoteItemSchema,
  partnerNoteListResponseSchema,
  partnerNotePayloadSchema,
  type CouplePlacePayload,
  type DatePlanPayload,
  type DatePlanStatus,
  type PartnerNoteCategory,
  type PartnerNotePayload,
  type PlaceStatus,
  type VnCityCode,
} from '@limy/contracts';
import type { SealContext } from '@limy/crypto';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useAuth } from '@/auth/auth-context';
import { useKeys } from '@/auth/keys-context';
import { useBilling } from '@/billing/billing-store';
import { useCouple } from '@/couple/couple-store';
import { api } from '@/lib/api';
import { getCrypto } from '@/lib/crypto';
import { uuidv7 } from '@/lib/uuid';

export interface DecryptedPlace {
  id: string;
  cityCode: VnCityCode;
  status: PlaceStatus;
  visitedAt: string | null;
  linkedEntryId: string | null;
  payload: CouplePlacePayload | null;
  createdAt: string;
}

export interface DecryptedDatePlan {
  id: string;
  plannedDate: string;
  status: DatePlanStatus;
  payload: DatePlanPayload | null;
  createdAt: string;
}

export interface DecryptedPartnerNote {
  id: string;
  authorId: string;
  subjectUserId: string;
  category: PartnerNoteCategory;
  payload: PartnerNotePayload | null;
  createdAt: string;
}

interface DatingContextValue {
  loading: boolean;
  places: DecryptedPlace[];
  plans: DecryptedDatePlan[];
  partnerNotes: DecryptedPartnerNote[];
  refresh: () => Promise<void>;
  addPlace: (input: {
    cityCode: VnCityCode;
    status?: PlaceStatus;
    payload: CouplePlacePayload;
  }) => Promise<DecryptedPlace>;
  togglePlaceStatus: (id: string, status: PlaceStatus) => Promise<void>;
  deletePlace: (id: string) => Promise<void>;
  addDatePlan: (input: {
    plannedDate: string;
    payload: DatePlanPayload;
  }) => Promise<DecryptedDatePlan>;
  toggleDatePlanStatus: (id: string, status: DatePlanStatus) => Promise<void>;
  deleteDatePlan: (id: string) => Promise<void>;
  addPartnerNote: (input: {
    category: PartnerNoteCategory;
    payload: PartnerNotePayload;
  }) => Promise<DecryptedPartnerNote>;
  deletePartnerNote: (id: string) => Promise<void>;
}

const DatingContext = createContext<DatingContextValue | null>(null);

const placeCtx = (scopeId: string, id: string, v: number): SealContext => ({
  type: 'couple-place',
  id: `${scopeId}:${id}`,
  keyVersion: v,
});
const planCtx = (scopeId: string, id: string, v: number): SealContext => ({
  type: 'date-plan',
  id: `${scopeId}:${id}`,
  keyVersion: v,
});
const noteCtx = (scopeId: string, id: string, v: number): SealContext => ({
  type: 'partner-note',
  id: `${scopeId}:${id}`,
  keyVersion: v,
});

export function DatingProvider({ children }: { children: ReactNode }) {
  const { user, status: authStatus } = useAuth();
  const { umk, status: keysStatus } = useKeys();
  const { csk, space } = useCouple();
  const billing = useBilling();

  const userId = user?.id ?? null;
  const spaceId = space?.space.id ?? null;
  const cskVersion = space?.space.cskVersion ?? 1;
  const unlocked = authStatus === 'signedIn' && keysStatus === 'unlocked' && !!umk && !!userId;

  const [loading, setLoading] = useState(false);
  const [places, setPlaces] = useState<DecryptedPlace[]>([]);
  const [plans, setPlans] = useState<DecryptedDatePlan[]>([]);
  const [partnerNotes, setPartnerNotes] = useState<DecryptedPartnerNote[]>([]);

  const activeKey = csk && spaceId ? csk : umk;
  const activeScopeId = spaceId ?? userId;
  const activeVersion = csk && spaceId ? cskVersion : 1;

  const tryOpen = useCallback(
    async <T,>(
      ciphertext: string,
      version: number,
      ctxFn: (scope: string) => SealContext,
      parse: (raw: unknown) => T,
    ): Promise<T | null> => {
      const c = await getCrypto();
      const bytes = c.fromB64(ciphertext);
      const candidates: { key: Uint8Array; scope: string }[] = [];
      if (csk && spaceId) candidates.push({ key: csk, scope: spaceId });
      if (umk && userId) candidates.push({ key: umk, scope: userId });
      for (const cand of candidates) {
        try {
          return parse(c.openJson(cand.key, bytes, ctxFn(cand.scope)));
        } catch {
          // try fallback key
        }
      }
      return null;
    },
    [csk, spaceId, umk, userId],
  );

  const refresh = useCallback(async () => {
    if (!unlocked) {
      setPlaces([]);
      setPlans([]);
      setPartnerNotes([]);
      return;
    }
    setLoading(true);
    try {
      const [rawPlaces, rawPlans, rawNotes] = await Promise.all([
        api.request('GET', '/v1/couples/current/places', { schema: couplePlaceListResponseSchema }),
        api.request('GET', '/v1/couples/current/plans', { schema: datePlanListResponseSchema }),
        api.request('GET', '/v1/couples/current/partner-notes', {
          schema: partnerNoteListResponseSchema,
        }),
      ]);

      const decPlaces = await Promise.all(
        rawPlaces.items.map(async (item) => ({
          id: item.id,
          cityCode: item.cityCode,
          status: item.status,
          visitedAt: item.visitedAt,
          linkedEntryId: item.linkedEntryId,
          payload: await tryOpen(
            item.ciphertext,
            item.cskVersion,
            (s) => placeCtx(s, item.id, item.cskVersion),
            (raw) => couplePlacePayloadSchema.parse(raw),
          ),
          createdAt: item.createdAt,
        })),
      );
      const decPlans = await Promise.all(
        rawPlans.items.map(async (item) => ({
          id: item.id,
          plannedDate: item.plannedDate,
          status: item.status,
          payload: await tryOpen(
            item.ciphertext,
            item.cskVersion,
            (s) => planCtx(s, item.id, item.cskVersion),
            (raw) => datePlanPayloadSchema.parse(raw),
          ),
          createdAt: item.createdAt,
        })),
      );
      const decNotes = await Promise.all(
        rawNotes.items.map(async (item) => ({
          id: item.id,
          authorId: item.authorId,
          subjectUserId: item.subjectUserId,
          category: item.category,
          payload: await tryOpen(
            item.ciphertext,
            item.cskVersion,
            (s) => noteCtx(s, item.id, item.cskVersion),
            (raw) => partnerNotePayloadSchema.parse(raw),
          ),
          createdAt: item.createdAt,
        })),
      );

      setPlaces(decPlaces);
      setPlans(decPlans);
      setPartnerNotes(decNotes);
    } catch {
      // Keep existing state on network hiccup
    } finally {
      setLoading(false);
    }
  }, [unlocked, tryOpen]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addPlace = useCallback(
    async (input: { cityCode: VnCityCode; status?: PlaceStatus; payload: CouplePlacePayload }) => {
      if (!activeKey || !activeScopeId) throw new Error('Diary key is locked');
      const c = await getCrypto();
      const id = uuidv7(c);
      const ciphertext = c.toB64(
        c.sealJson(activeKey, input.payload, placeCtx(activeScopeId, id, activeVersion)),
      );
      const created = await api.request('POST', '/v1/couples/current/places', {
        body: {
          id,
          cityCode: input.cityCode,
          status: input.status ?? 'WISHLIST',
          ciphertext,
          cskVersion: activeVersion,
        },
        schema: couplePlaceItemSchema,
      });
      const dec: DecryptedPlace = {
        id: created.id,
        cityCode: created.cityCode,
        status: created.status,
        visitedAt: created.visitedAt,
        linkedEntryId: created.linkedEntryId,
        payload: input.payload,
        createdAt: created.createdAt,
      };
      setPlaces((prev) => [dec, ...prev]);
      void billing.refresh();
      return dec;
    },
    [activeKey, activeScopeId, activeVersion, billing],
  );

  const togglePlaceStatus = useCallback(async (id: string, status: PlaceStatus) => {
    const updated = await api.request('PATCH', `/v1/couples/current/places/${id}`, {
      body: { status },
      schema: couplePlaceItemSchema,
    });
    setPlaces((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, status: updated.status, visitedAt: updated.visitedAt } : p,
      ),
    );
  }, []);

  const deletePlace = useCallback(
    async (id: string) => {
      await api.request('DELETE', `/v1/couples/current/places/${id}`);
      setPlaces((prev) => prev.filter((p) => p.id !== id));
      void billing.refresh();
    },
    [billing],
  );

  const addDatePlan = useCallback(
    async (input: { plannedDate: string; payload: DatePlanPayload }) => {
      if (!activeKey || !activeScopeId) throw new Error('Diary key is locked');
      const c = await getCrypto();
      const id = uuidv7(c);
      const ciphertext = c.toB64(
        c.sealJson(activeKey, input.payload, planCtx(activeScopeId, id, activeVersion)),
      );
      const created = await api.request('POST', '/v1/couples/current/plans', {
        body: {
          id,
          plannedDate: input.plannedDate,
          status: 'PLANNED',
          ciphertext,
          cskVersion: activeVersion,
        },
        schema: datePlanItemSchema,
      });
      const dec: DecryptedDatePlan = {
        id: created.id,
        plannedDate: created.plannedDate,
        status: created.status,
        payload: input.payload,
        createdAt: created.createdAt,
      };
      setPlans((prev) => [...prev, dec].sort((a, b) => a.plannedDate.localeCompare(b.plannedDate)));
      void billing.refresh();
      return dec;
    },
    [activeKey, activeScopeId, activeVersion, billing],
  );

  const toggleDatePlanStatus = useCallback(async (id: string, status: DatePlanStatus) => {
    const updated = await api.request('PATCH', `/v1/couples/current/plans/${id}`, {
      body: { status },
      schema: datePlanItemSchema,
    });
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, status: updated.status } : p)));
  }, []);

  const deleteDatePlan = useCallback(
    async (id: string) => {
      await api.request('DELETE', `/v1/couples/current/plans/${id}`);
      setPlans((prev) => prev.filter((p) => p.id !== id));
      void billing.refresh();
    },
    [billing],
  );

  const addPartnerNote = useCallback(
    async (input: { category: PartnerNoteCategory; payload: PartnerNotePayload }) => {
      if (!activeKey || !activeScopeId || !userId) throw new Error('Diary key is locked');
      const c = await getCrypto();
      const id = uuidv7(c);
      const ciphertext = c.toB64(
        c.sealJson(activeKey, input.payload, noteCtx(activeScopeId, id, activeVersion)),
      );
      const created = await api.request('POST', '/v1/couples/current/partner-notes', {
        body: {
          id,
          subjectUserId: userId,
          category: input.category,
          ciphertext,
          cskVersion: activeVersion,
        },
        schema: partnerNoteItemSchema,
      });
      const dec: DecryptedPartnerNote = {
        id: created.id,
        authorId: created.authorId,
        subjectUserId: created.subjectUserId,
        category: created.category,
        payload: input.payload,
        createdAt: created.createdAt,
      };
      setPartnerNotes((prev) => [dec, ...prev]);
      void billing.refresh();
      return dec;
    },
    [activeKey, activeScopeId, activeVersion, userId, billing],
  );

  const deletePartnerNote = useCallback(
    async (id: string) => {
      await api.request('DELETE', `/v1/couples/current/partner-notes/${id}`);
      setPartnerNotes((prev) => prev.filter((n) => n.id !== id));
      void billing.refresh();
    },
    [billing],
  );

  const value = useMemo<DatingContextValue>(
    () => ({
      loading,
      places,
      plans,
      partnerNotes,
      refresh,
      addPlace,
      togglePlaceStatus,
      deletePlace,
      addDatePlan,
      toggleDatePlanStatus,
      deleteDatePlan,
      addPartnerNote,
      deletePartnerNote,
    }),
    [
      loading,
      places,
      plans,
      partnerNotes,
      refresh,
      addPlace,
      togglePlaceStatus,
      deletePlace,
      addDatePlan,
      toggleDatePlanStatus,
      deleteDatePlan,
      addPartnerNote,
      deletePartnerNote,
    ],
  );

  return <DatingContext.Provider value={value}>{children}</DatingContext.Provider>;
}

export function useDating(): DatingContextValue {
  const ctx = useContext(DatingContext);
  if (!ctx) throw new Error('useDating must be used inside DatingProvider');
  return ctx;
}
