import {
  bucketItemPayloadSchema,
  bucketListResponseSchema,
  computeCountdownDays,
  coupleBucketItemSchema,
  coupleMilestoneItemSchema,
  couplePulsesResponseSchema,
  couplePulseItemSchema,
  dailyAnswerPayloadSchema,
  dailyQuestionHistoryResponseSchema,
  dailyQuestionStatusSchema,
  loveNoteListResponseSchema,
  loveNotePayloadSchema,
  loveNoteSchema,
  memberAvatarSchema,
  milestoneListResponseSchema,
  milestonePayloadSchema,
  pulsePayloadSchema,
  timeCapsuleHintPayloadSchema,
  timeCapsuleListResponseSchema,
  timeCapsulePayloadSchema,
  timeCapsuleSchema,
  type BucketItemPayload,
  type BucketStatus,
  type DailyAnswerPayload,
  type EntryScope,
  type LoveNotePayload,
  type MemberAvatar,
  type MilestoneKind,
  type MilestonePayload,
  type MilestoneRecurrence,
  type PulsePayload,
  type TimeCapsulePayload,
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

import { useAuth } from '@/auth/auth-context';
import { useKeys } from '@/auth/keys-context';
import { useCouple } from '@/couple/couple-store';
import { api } from '@/lib/api';
import { getCrypto } from '@/lib/crypto';
import { today } from '@/lib/dates';
import {
  avatarKeyCtx,
  processAvatar,
  sealAvatar,
  uploadSealed,
  type PickedPhoto,
} from '@/lib/photos';
import { uuidv7 } from '@/lib/uuid';

// ---- Decrypted client types ---------------------------------------------------------

export interface DecryptedDailyQuestion {
  promptDate: string;
  promptId: string;
  myAnswer: { id: string; authorId: string; payload: DailyAnswerPayload | null; updatedAt: string } | null;
  partnerAnswered: boolean;
  bothAnswered: boolean;
  partnerAnswer: {
    id: string;
    authorId: string;
    payload: DailyAnswerPayload | null;
    updatedAt: string;
  } | null;
}

export interface DecryptedPulse {
  userId: string;
  payload: PulsePayload | null;
  updatedAt: string;
}

export interface DecryptedLoveNote {
  id: string;
  authorId: string;
  payload: LoveNotePayload | null;
  createdAt: string;
  seenAt: string | null;
}

export interface DecryptedMilestone {
  id: string;
  createdById: string;
  kind: MilestoneKind;
  targetDate: string;
  recurrence: MilestoneRecurrence;
  pinned: boolean;
  payload: MilestonePayload | null;
  createdAt: string;
}

export interface DecryptedBucketItem {
  id: string;
  createdById: string;
  status: BucketStatus;
  completedAt: string | null;
  linkedEntryId: string | null;
  payload: BucketItemPayload | null;
  createdAt: string;
}

export interface DecryptedTimeCapsule {
  id: string;
  authorId: string;
  scope: EntryScope;
  coupleSpaceId: string | null;
  unlockOn: string;
  isUnlocked: boolean;
  openedAt: string | null;
  hint: string | null;
  payload: TimeCapsulePayload | null;
  createdAt: string;
}

// ---- AAD Context Builders (domain-separated per docs/ENCRYPTION.md) -----------------

const dailyAnswerCtx = (spaceId: string, promptDate: string, authorId: string, cskVersion: number) => ({
  type: 'daily-answer',
  id: `${spaceId}:${promptDate}:${authorId}`,
  keyVersion: cskVersion,
});
const pulseCtx = (spaceId: string, userId: string, cskVersion: number) => ({
  type: 'couple-pulse',
  id: `${spaceId}:${userId}`,
  keyVersion: cskVersion,
});
const loveNoteCtx = (id: string, cskVersion: number) => ({
  type: 'love-note',
  id,
  keyVersion: cskVersion,
});
const milestoneCtx = (id: string, cskVersion: number) => ({
  type: 'couple-milestone',
  id,
  keyVersion: cskVersion,
});
const bucketCtx = (id: string, cskVersion: number) => ({
  type: 'couple-bucket',
  id,
  keyVersion: cskVersion,
});
const capsuleHintCtx = (id: string, version: number) => ({
  type: 'capsule-hint',
  id,
  keyVersion: version,
});
const capsuleDekCtx = (id: string, scope: EntryScope, version: number) => ({
  type: scope === 'SHARED' ? 'capsule-dek-shared' : 'capsule-dek',
  id,
  keyVersion: version,
});
const capsuleBodyCtx = (id: string) => ({ type: 'capsule', id, keyVersion: 1 });

interface RitualsContextValue {
  loading: boolean;
  dailyQuestion: DecryptedDailyQuestion | null;
  dailyHistory: DecryptedDailyQuestion[];
  myPulse: DecryptedPulse | null;
  partnerPulse: DecryptedPulse | null;
  loveNotes: DecryptedLoveNote[];
  unreadLoveNotesCount: number;
  milestones: DecryptedMilestone[];
  pinnedMilestone: DecryptedMilestone | null;
  bucketItems: DecryptedBucketItem[];
  capsules: DecryptedTimeCapsule[];
  readyCapsulesCount: number;
  myAvatar: MemberAvatar | null;
  partnerAvatar: MemberAvatar | null;
  refreshAll: () => Promise<void>;
  loadDailyQuestion: (date?: string, promptId?: string) => Promise<DecryptedDailyQuestion | null>;
  submitDailyAnswer: (
    date: string,
    promptId: string,
    payload: DailyAnswerPayload,
  ) => Promise<DecryptedDailyQuestion>;
  loadDailyHistory: () => Promise<DecryptedDailyQuestion[]>;
  updateMyPulse: (payload: PulsePayload) => Promise<void>;
  sendLoveNote: (payload: LoveNotePayload) => Promise<void>;
  markLoveNoteSeen: (id: string) => Promise<void>;
  deleteLoveNote: (id: string) => Promise<void>;
  addMilestone: (input: {
    kind: MilestoneKind;
    targetDate: string;
    recurrence: MilestoneRecurrence;
    pinned?: boolean;
    payload: MilestonePayload;
  }) => Promise<void>;
  togglePinMilestone: (id: string, pinned: boolean) => Promise<void>;
  deleteMilestone: (id: string) => Promise<void>;
  addBucketItem: (payload: BucketItemPayload) => Promise<void>;
  toggleBucketItem: (id: string, done: boolean, linkedEntryId?: string | null) => Promise<void>;
  deleteBucketItem: (id: string) => Promise<void>;
  createCapsule: (input: {
    scope: EntryScope;
    unlockOn: string;
    hint?: string;
    payload: TimeCapsulePayload;
  }) => Promise<void>;
  openCapsule: (id: string) => Promise<DecryptedTimeCapsule>;
  deleteCapsule: (id: string) => Promise<void>;
  uploadMyAvatar: (picked: PickedPhoto) => Promise<void>;
  removeMyAvatar: () => Promise<void>;
}

const RitualsContext = createContext<RitualsContextValue | null>(null);

export function RitualsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { umk, status: keysStatus } = useKeys();
  const couple = useCouple();
  const { csk, space, partner } = couple;

  const userId = user?.id ?? null;
  const spaceId = space?.space.id ?? null;
  const cskVersion = space?.space.cskVersion ?? null;
  const unlocked = keysStatus === 'unlocked' && !!umk && !!userId;
  const hasCoupleKey = unlocked && !!csk && !!spaceId && !!cskVersion;

  const [loading, setLoading] = useState(false);
  const [dailyQuestion, setDailyQuestion] = useState<DecryptedDailyQuestion | null>(null);
  const [dailyHistory, setDailyHistory] = useState<DecryptedDailyQuestion[]>([]);
  const [pulses, setPulses] = useState<DecryptedPulse[]>([]);
  const [loveNotes, setLoveNotes] = useState<DecryptedLoveNote[]>([]);
  const [milestones, setMilestones] = useState<DecryptedMilestone[]>([]);
  const [bucketItems, setBucketItems] = useState<DecryptedBucketItem[]>([]);
  const [capsules, setCapsules] = useState<DecryptedTimeCapsule[]>([]);
  const [soloAvatar, setSoloAvatar] = useState<MemberAvatar | null>(null);

  const decryptQuestion = useCallback(
    async (raw: ReturnType<typeof dailyQuestionStatusSchema.parse>): Promise<DecryptedDailyQuestion> => {
      const c = await getCrypto();
      const openAns = (
        ans: typeof raw.myAnswer,
      ): DecryptedDailyQuestion['myAnswer'] => {
        if (!ans) return null;
        let payload: DailyAnswerPayload | null = null;
        if (csk && spaceId) {
          try {
            payload = dailyAnswerPayloadSchema.parse(
              c.openJson(
                csk,
                c.fromB64(ans.ciphertext),
                dailyAnswerCtx(spaceId, ans.promptDate, ans.authorId, ans.cskVersion),
              ),
            );
          } catch {
            // unreadable
          }
        }
        return {
          id: ans.id,
          authorId: ans.authorId,
          payload,
          updatedAt: ans.updatedAt,
        };
      };
      return {
        promptDate: raw.promptDate,
        promptId: raw.promptId,
        myAnswer: openAns(raw.myAnswer),
        partnerAnswered: raw.partnerAnswered,
        bothAnswered: raw.bothAnswered,
        partnerAnswer: openAns(raw.partnerAnswer),
      };
    },
    [csk, spaceId],
  );

  const decryptCapsule = useCallback(
    async (raw: ReturnType<typeof timeCapsuleSchema.parse>): Promise<DecryptedTimeCapsule> => {
      const c = await getCrypto();
      let hint: string | null = null;
      const wrapKey = raw.scope === 'SHARED' ? csk : umk;
      if (raw.hintCipher && wrapKey) {
        try {
          hint = timeCapsuleHintPayloadSchema.parse(
            c.openJson(wrapKey, c.fromB64(raw.hintCipher), capsuleHintCtx(raw.id, raw.wrapKeyVersion)),
          ).hint;
        } catch {
          // unreadable hint
        }
      }
      let payload: TimeCapsulePayload | null = null;
      if (raw.isUnlocked && raw.ciphertext && raw.wrappedDek && wrapKey) {
        try {
          const dek = c.unwrapKey(
            wrapKey,
            c.fromB64(raw.wrappedDek),
            capsuleDekCtx(raw.id, raw.scope, raw.wrapKeyVersion),
          );
          payload = timeCapsulePayloadSchema.parse(
            c.openJson(dek, c.fromB64(raw.ciphertext), capsuleBodyCtx(raw.id)),
          );
          c.wipe(dek);
        } catch {
          // unreadable capsule
        }
      }
      return {
        id: raw.id,
        authorId: raw.authorId,
        scope: raw.scope,
        coupleSpaceId: raw.coupleSpaceId,
        unlockOn: raw.unlockOn,
        isUnlocked: raw.isUnlocked,
        openedAt: raw.openedAt,
        hint,
        payload,
        createdAt: raw.createdAt,
      };
    },
    [csk, umk],
  );

  const loadDailyQuestion = useCallback(
    async (date = today(), promptId?: string): Promise<DecryptedDailyQuestion | null> => {
      if (!hasCoupleKey) return null;
      const qs = new URLSearchParams({ date, ...(promptId ? { promptId } : {}) });
      const raw = await api.request('GET', `/v1/couples/current/daily-question?${qs}`, {
        schema: dailyQuestionStatusSchema,
      });
      const decrypted = await decryptQuestion(raw);
      if (date === today()) setDailyQuestion(decrypted);
      return decrypted;
    },
    [hasCoupleKey, decryptQuestion],
  );

  const loadDailyHistory = useCallback(async (): Promise<DecryptedDailyQuestion[]> => {
    if (!hasCoupleKey) return [];
    const res = await api.request('GET', '/v1/couples/current/daily-question/history', {
      schema: dailyQuestionHistoryResponseSchema,
    });
    const list = await Promise.all(res.items.map(decryptQuestion));
    setDailyHistory(list);
    return list;
  }, [hasCoupleKey, decryptQuestion]);

  const loadPulses = useCallback(async () => {
    if (!hasCoupleKey || !csk || !spaceId) return;
    const c = await getCrypto();
    const res = await api.request('GET', '/v1/couples/current/pulses', {
      schema: couplePulsesResponseSchema,
    });
    setPulses(
      res.items.map((p) => {
        let payload: PulsePayload | null = null;
        try {
          payload = pulsePayloadSchema.parse(
            c.openJson(csk, c.fromB64(p.ciphertext), pulseCtx(spaceId, p.userId, p.cskVersion)),
          );
        } catch {
          // unreadable
        }
        return { userId: p.userId, payload, updatedAt: p.updatedAt };
      }),
    );
  }, [hasCoupleKey, csk, spaceId]);

  const loadLoveNotes = useCallback(async () => {
    if (!hasCoupleKey || !csk) return;
    const c = await getCrypto();
    const res = await api.request('GET', '/v1/couples/current/love-notes', {
      schema: loveNoteListResponseSchema,
    });
    setLoveNotes(
      res.items.map((n) => {
        let payload: LoveNotePayload | null = null;
        try {
          payload = loveNotePayloadSchema.parse(
            c.openJson(csk, c.fromB64(n.ciphertext), loveNoteCtx(n.id, n.cskVersion)),
          );
        } catch {
          // unreadable
        }
        return {
          id: n.id,
          authorId: n.authorId,
          payload,
          createdAt: n.createdAt,
          seenAt: n.seenAt,
        };
      }),
    );
  }, [hasCoupleKey, csk]);

  const loadMilestones = useCallback(async () => {
    if (!hasCoupleKey || !csk) return;
    const c = await getCrypto();
    const res = await api.request('GET', '/v1/couples/current/milestones', {
      schema: milestoneListResponseSchema,
    });
    setMilestones(
      res.items.map((m) => {
        let payload: MilestonePayload | null = null;
        try {
          payload = milestonePayloadSchema.parse(
            c.openJson(csk, c.fromB64(m.ciphertext), milestoneCtx(m.id, m.cskVersion)),
          );
        } catch {
          // unreadable
        }
        return {
          id: m.id,
          createdById: m.createdById,
          kind: m.kind,
          targetDate: m.targetDate,
          recurrence: m.recurrence,
          pinned: m.pinned,
          payload,
          createdAt: m.createdAt,
        };
      }),
    );
  }, [hasCoupleKey, csk]);

  const loadBucket = useCallback(async () => {
    if (!hasCoupleKey || !csk) return;
    const c = await getCrypto();
    const res = await api.request('GET', '/v1/couples/current/bucket', {
      schema: bucketListResponseSchema,
    });
    setBucketItems(
      res.items.map((b) => {
        let payload: BucketItemPayload | null = null;
        try {
          payload = bucketItemPayloadSchema.parse(
            c.openJson(csk, c.fromB64(b.ciphertext), bucketCtx(b.id, b.cskVersion)),
          );
        } catch {
          // unreadable
        }
        return {
          id: b.id,
          createdById: b.createdById,
          status: b.status,
          completedAt: b.completedAt,
          linkedEntryId: b.linkedEntryId,
          payload,
          createdAt: b.createdAt,
        };
      }),
    );
  }, [hasCoupleKey, csk]);

  const loadCapsules = useCallback(async () => {
    if (!unlocked) return;
    const res = await api.request('GET', '/v1/capsules', {
      schema: timeCapsuleListResponseSchema,
    });
    setCapsules(await Promise.all(res.items.map(decryptCapsule)));
  }, [unlocked, decryptCapsule]);

  const loadSoloAvatar = useCallback(async () => {
    if (!unlocked) return;
    try {
      const av = await api.request('GET', '/v1/me/avatar', {
        schema: memberAvatarSchema.nullable(),
      });
      setSoloAvatar(av);
    } catch {
      // optional
    }
  }, [unlocked]);

  const refreshAll = useCallback(async () => {
    if (!unlocked) return;
    setLoading(true);
    try {
      await Promise.all([
        loadCapsules(),
        loadSoloAvatar(),
        ...(hasCoupleKey
          ? [loadDailyQuestion(), loadPulses(), loadLoveNotes(), loadMilestones(), loadBucket()]
          : []),
      ]);
    } catch {
      // individual screens handle offline gracefully
    } finally {
      setLoading(false);
    }
  }, [
    unlocked,
    hasCoupleKey,
    loadCapsules,
    loadSoloAvatar,
    loadDailyQuestion,
    loadPulses,
    loadLoveNotes,
    loadMilestones,
    loadBucket,
  ]);

  useEffect(() => {
    let cancelled = false;
    if (!unlocked) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setDailyQuestion(null);
        setDailyHistory([]);
        setPulses([]);
        setLoveNotes([]);
        setMilestones([]);
        setBucketItems([]);
        setCapsules([]);
        setSoloAvatar(null);
      });
      return () => {
        cancelled = true;
      };
    }
    void refreshAll();
    return () => {
      cancelled = true;
    };
  }, [unlocked, hasCoupleKey, spaceId, refreshAll]);

  // ---- Mutations --------------------------------------------------------------------

  const submitDailyAnswer = useCallback(
    async (date: string, promptId: string, payload: DailyAnswerPayload) => {
      if (!csk || !spaceId || !cskVersion || !userId) throw new Error('Not paired');
      const c = await getCrypto();
      const parsed = dailyAnswerPayloadSchema.parse(payload);
      const raw = await api.request('PUT', '/v1/couples/current/daily-question', {
        body: {
          promptDate: date,
          promptId,
          ciphertext: c.toB64(
            c.sealJson(csk, parsed, dailyAnswerCtx(spaceId, date, userId, cskVersion)),
          ),
          cskVersion,
        },
        schema: dailyQuestionStatusSchema,
      });
      const dec = await decryptQuestion(raw);
      if (date === today()) setDailyQuestion(dec);
      return dec;
    },
    [csk, spaceId, cskVersion, userId, decryptQuestion],
  );

  const updateMyPulse = useCallback(
    async (payload: PulsePayload) => {
      if (!csk || !spaceId || !cskVersion || !userId) throw new Error('Not paired');
      const c = await getCrypto();
      const tzOffsetMinutes =
        payload.tzOffsetMinutes ?? -new Date().getTimezoneOffset();
      const parsed = pulsePayloadSchema.parse({ ...payload, tzOffsetMinutes });
      const res = await api.request('PUT', '/v1/couples/current/pulse', {
        body: {
          ciphertext: c.toB64(c.sealJson(csk, parsed, pulseCtx(spaceId, userId, cskVersion))),
          cskVersion,
        },
        schema: couplePulseItemSchema,
      });
      setPulses((prev) => [
        { userId, payload: parsed, updatedAt: res.updatedAt },
        ...prev.filter((p) => p.userId !== userId),
      ]);
    },
    [csk, spaceId, cskVersion, userId],
  );

  const sendLoveNote = useCallback(
    async (payload: LoveNotePayload) => {
      if (!csk || !cskVersion || !userId) throw new Error('Not paired');
      const c = await getCrypto();
      const id = uuidv7(c);
      const parsed = loveNotePayloadSchema.parse(payload);
      const res = await api.request('POST', '/v1/couples/current/love-notes', {
        body: {
          id,
          ciphertext: c.toB64(c.sealJson(csk, parsed, loveNoteCtx(id, cskVersion))),
          cskVersion,
        },
        schema: loveNoteSchema,
      });
      setLoveNotes((prev) => [
        { id: res.id, authorId: userId, payload: parsed, createdAt: res.createdAt, seenAt: null },
        ...prev,
      ]);
    },
    [csk, cskVersion, userId],
  );

  const markLoveNoteSeen = useCallback(async (id: string) => {
    const res = await api.request('POST', `/v1/couples/current/love-notes/${id}/seen`, {
      schema: loveNoteSchema,
    });
    setLoveNotes((prev) => prev.map((n) => (n.id === id ? { ...n, seenAt: res.seenAt } : n)));
  }, []);

  const deleteLoveNote = useCallback(async (id: string) => {
    await api.request('DELETE', `/v1/couples/current/love-notes/${id}`);
    setLoveNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const addMilestone = useCallback(
    async (input: {
      kind: MilestoneKind;
      targetDate: string;
      recurrence: MilestoneRecurrence;
      pinned?: boolean;
      payload: MilestonePayload;
    }) => {
      if (!csk || !cskVersion || !userId) throw new Error('Not paired');
      const c = await getCrypto();
      const id = uuidv7(c);
      const parsed = milestonePayloadSchema.parse(input.payload);
      const res = await api.request('POST', '/v1/couples/current/milestones', {
        body: {
          id,
          kind: input.kind,
          targetDate: input.targetDate,
          recurrence: input.recurrence,
          pinned: input.pinned ?? false,
          ciphertext: c.toB64(c.sealJson(csk, parsed, milestoneCtx(id, cskVersion))),
          cskVersion,
        },
        schema: coupleMilestoneItemSchema,
      });
      setMilestones((prev) => {
        const base = res.pinned ? prev.map((m) => ({ ...m, pinned: false })) : prev;
        return [
          {
            id: res.id,
            createdById: res.createdById,
            kind: res.kind,
            targetDate: res.targetDate,
            recurrence: res.recurrence,
            pinned: res.pinned,
            payload: parsed,
            createdAt: res.createdAt,
          },
          ...base,
        ];
      });
    },
    [csk, cskVersion, userId],
  );

  const togglePinMilestone = useCallback(async (id: string, pinned: boolean) => {
    await api.request('PATCH', `/v1/couples/current/milestones/${id}`, {
      body: { pinned },
      schema: coupleMilestoneItemSchema,
    });
    setMilestones((prev) =>
      prev.map((m) => ({
        ...m,
        pinned: m.id === id ? pinned : pinned ? false : m.pinned,
      })),
    );
  }, []);

  const deleteMilestone = useCallback(async (id: string) => {
    await api.request('DELETE', `/v1/couples/current/milestones/${id}`);
    setMilestones((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const addBucketItem = useCallback(
    async (payload: BucketItemPayload) => {
      if (!csk || !cskVersion || !userId) throw new Error('Not paired');
      const c = await getCrypto();
      const id = uuidv7(c);
      const parsed = bucketItemPayloadSchema.parse(payload);
      const res = await api.request('POST', '/v1/couples/current/bucket', {
        body: {
          id,
          ciphertext: c.toB64(c.sealJson(csk, parsed, bucketCtx(id, cskVersion))),
          cskVersion,
        },
        schema: coupleBucketItemSchema,
      });
      setBucketItems((prev) => [
        {
          id: res.id,
          createdById: res.createdById,
          status: res.status,
          completedAt: res.completedAt,
          linkedEntryId: res.linkedEntryId,
          payload: parsed,
          createdAt: res.createdAt,
        },
        ...prev,
      ]);
    },
    [csk, cskVersion, userId],
  );

  const toggleBucketItem = useCallback(
    async (id: string, done: boolean, linkedEntryId?: string | null) => {
      const res = await api.request('PATCH', `/v1/couples/current/bucket/${id}`, {
        body: {
          status: done ? 'DONE' : 'OPEN',
          ...(linkedEntryId !== undefined ? { linkedEntryId } : {}),
        },
        schema: coupleBucketItemSchema,
      });
      setBucketItems((prev) =>
        prev.map((b) =>
          b.id === id
            ? {
                ...b,
                status: res.status,
                completedAt: res.completedAt,
                linkedEntryId: res.linkedEntryId,
              }
            : b,
        ),
      );
    },
    [],
  );

  const deleteBucketItem = useCallback(async (id: string) => {
    await api.request('DELETE', `/v1/couples/current/bucket/${id}`);
    setBucketItems((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const createCapsule = useCallback(
    async (input: {
      scope: EntryScope;
      unlockOn: string;
      hint?: string;
      payload: TimeCapsulePayload;
    }) => {
      if (!umk) throw new Error('Diary locked');
      const c = await getCrypto();
      const id = uuidv7(c);
      const shared = input.scope === 'SHARED';
      if (shared && (!csk || !spaceId || !cskVersion)) throw new Error('Not paired');
      const wrapKey = shared ? csk! : umk;
      const wrapKeyVersion = shared ? cskVersion! : 1;
      const dek = c.randomKey();
      const parsed = timeCapsulePayloadSchema.parse(input.payload);
      const hintText = input.hint?.trim();
      const raw = await api.request('POST', '/v1/capsules', {
        body: {
          id,
          scope: input.scope,
          ...(shared ? { coupleSpaceId: spaceId } : {}),
          unlockOn: input.unlockOn,
          ...(hintText
            ? {
                hintCipher: c.toB64(
                  c.sealJson(
                    wrapKey,
                    timeCapsuleHintPayloadSchema.parse({ v: 1, hint: hintText }),
                    capsuleHintCtx(id, wrapKeyVersion),
                  ),
                ),
              }
            : {}),
          ciphertext: c.toB64(c.sealJson(dek, parsed, capsuleBodyCtx(id))),
          wrappedDek: c.toB64(c.wrapKey(wrapKey, dek, capsuleDekCtx(id, input.scope, wrapKeyVersion))),
          wrapKeyVersion,
        },
        schema: timeCapsuleSchema,
      });
      c.wipe(dek);
      const dec = await decryptCapsule(raw);
      setCapsules((prev) => [...prev, dec].sort((a, b) => a.unlockOn.localeCompare(b.unlockOn)));
    },
    [umk, csk, spaceId, cskVersion, decryptCapsule],
  );

  const openCapsule = useCallback(
    async (id: string) => {
      const raw = await api.request('POST', `/v1/capsules/${id}/open`, {
        schema: timeCapsuleSchema,
      });
      const dec = await decryptCapsule(raw);
      setCapsules((prev) => prev.map((c) => (c.id === id ? dec : c)));
      return dec;
    },
    [decryptCapsule],
  );

  const deleteCapsule = useCallback(async (id: string) => {
    await api.request('DELETE', `/v1/capsules/${id}`);
    setCapsules((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const uploadMyAvatar = useCallback(
    async (picked: PickedPhoto) => {
      if (!umk) throw new Error('Diary locked');
      const c = await getCrypto();
      const mediaId = uuidv7(c);
      const processed = await processAvatar(picked);
      const avatarDek = c.randomKey();
      const sealed = sealAvatar(c, avatarDek, mediaId, processed);
      await uploadSealed(sealed, undefined, 'AVATAR');

      const wrappedKeyPersonal = c.toB64(
        c.wrapKey(umk, avatarDek, avatarKeyCtx(mediaId, 'PERSONAL', 1)),
      );
      const wrappedKeyShared =
        csk && cskVersion
          ? c.toB64(c.wrapKey(csk, avatarDek, avatarKeyCtx(mediaId, 'SHARED', cskVersion)))
          : undefined;
      c.wipe(avatarDek);

      const saved = await api.request('PUT', '/v1/me/avatar', {
        body: {
          mediaId,
          wrappedKeyPersonal,
          ...(wrappedKeyShared ? { wrappedKeyShared, cskVersion } : {}),
        },
        schema: memberAvatarSchema,
      });
      setSoloAvatar(saved);
      if (space) await couple.reload();
    },
    [umk, csk, cskVersion, space, couple],
  );

  const removeMyAvatar = useCallback(async () => {
    await api.request('DELETE', '/v1/me/avatar');
    setSoloAvatar(null);
    if (space) await couple.reload();
  }, [space, couple]);

  // ---- Derived selectors ------------------------------------------------------------

  const myPulse = useMemo(
    () => pulses.find((p) => p.userId === userId) ?? null,
    [pulses, userId],
  );
  const partnerPulse = useMemo(
    () => pulses.find((p) => p.userId !== userId) ?? null,
    [pulses, userId],
  );
  const unreadLoveNotesCount = useMemo(
    () => loveNotes.filter((n) => n.authorId !== userId && !n.seenAt).length,
    [loveNotes, userId],
  );
  const pinnedMilestone = useMemo(() => {
    const pinned = milestones.find((m) => m.pinned);
    if (pinned) return pinned;
    // Otherwise pick the nearest upcoming milestone
    const todayStr = today();
    const upcoming = milestones
      .map((m) => ({ m, c: computeCountdownDays(m.targetDate, m.recurrence, todayStr) }))
      .filter((x) => !x.c.isPast)
      .sort((a, b) => a.c.daysDelta - b.c.daysDelta);
    return upcoming[0]?.m ?? null;
  }, [milestones]);

  const readyCapsulesCount = useMemo(
    () => capsules.filter((c) => c.isUnlocked && !c.openedAt).length,
    [capsules],
  );

  const myMemberAvatar = useMemo(
    () => space?.members.find((m) => m.userId === userId)?.avatar ?? soloAvatar,
    [space, userId, soloAvatar],
  );
  const partnerAvatar = useMemo(() => partner?.avatar ?? null, [partner]);

  const value = useMemo<RitualsContextValue>(
    () => ({
      loading,
      dailyQuestion,
      dailyHistory,
      myPulse,
      partnerPulse,
      loveNotes,
      unreadLoveNotesCount,
      milestones,
      pinnedMilestone,
      bucketItems,
      capsules,
      readyCapsulesCount,
      myAvatar: myMemberAvatar,
      partnerAvatar,
      refreshAll,
      loadDailyQuestion,
      submitDailyAnswer,
      loadDailyHistory,
      updateMyPulse,
      sendLoveNote,
      markLoveNoteSeen,
      deleteLoveNote,
      addMilestone,
      togglePinMilestone,
      deleteMilestone,
      addBucketItem,
      toggleBucketItem,
      deleteBucketItem,
      createCapsule,
      openCapsule,
      deleteCapsule,
      uploadMyAvatar,
      removeMyAvatar,
    }),
    [
      loading,
      dailyQuestion,
      dailyHistory,
      myPulse,
      partnerPulse,
      loveNotes,
      unreadLoveNotesCount,
      milestones,
      pinnedMilestone,
      bucketItems,
      capsules,
      readyCapsulesCount,
      myMemberAvatar,
      partnerAvatar,
      refreshAll,
      loadDailyQuestion,
      submitDailyAnswer,
      loadDailyHistory,
      updateMyPulse,
      sendLoveNote,
      markLoveNoteSeen,
      deleteLoveNote,
      addMilestone,
      togglePinMilestone,
      deleteMilestone,
      addBucketItem,
      toggleBucketItem,
      deleteBucketItem,
      createCapsule,
      openCapsule,
      deleteCapsule,
      uploadMyAvatar,
      removeMyAvatar,
    ],
  );

  return <RitualsContext.Provider value={value}>{children}</RitualsContext.Provider>;
}

export function useRituals(): RitualsContextValue {
  const ctx = useContext(RitualsContext);
  if (!ctx) throw new Error('useRituals must be used inside <RitualsProvider>');
  return ctx;
}
