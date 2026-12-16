import {
  buildWidgetSnapshot,
  DEFAULT_WIDGET_PREFERENCES,
  getDailyPrompt,
  getPromptById,
  getPromptText,
  type WidgetPreferences,
  type WidgetQuickAction,
  type WidgetSnapshot,
} from '@limy/contracts';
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
import { useCouple } from '@/couple/couple-store';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { getCrypto } from '@/lib/crypto';
import { today } from '@/lib/dates';
import { loadPhotoUri } from '@/lib/photos';
import { useRituals } from '@/rituals/rituals-store';

import {
  loadWidgetPreferences,
  purgeWidgetSnapshot,
  saveWidgetPreferences,
  syncWidgetSnapshot,
} from './widget-bridge';

interface WidgetContextValue {
  preferences: WidgetPreferences;
  snapshot: WidgetSnapshot;
  lastSyncedAt: string | null;
  syncing: boolean;
  updatePreferences: (patch: Partial<WidgetPreferences>) => Promise<void>;
  syncNow: () => Promise<void>;
  sendQuickAction: (action: Pick<WidgetQuickAction, 'mood' | 'note'>) => Promise<void>;
}

const WidgetContext = createContext<WidgetContextValue | null>(null);

export function WidgetProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { status: keysStatus } = useKeys();
  const { locale } = useI18n();
  const couple = useCouple();
  const diary = useDiary();
  const rituals = useRituals();

  const [preferences, setPreferences] = useState<WidgetPreferences>(DEFAULT_WIDGET_PREFERENCES);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [latestSharedPhoto, setLatestSharedPhoto] = useState<{
    entryId: string;
    photoUri: string | null;
    authorName: string;
    occurredOn: string;
    caption: string | null;
  } | null>(null);

  const userId = user?.id ?? null;
  const unlocked = !!userId && keysStatus === 'unlocked';
  const prevUserIdRef = useRef<string | null>(null);

  // Load persisted widget preferences per user
  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setPreferences(DEFAULT_WIDGET_PREFERENCES);
      return;
    }
    loadWidgetPreferences(userId).then((loaded) => {
      if (!cancelled) setPreferences(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Immediately purge widget snapshot when diary is locked or user signs out
  useEffect(() => {
    if (!unlocked) {
      void purgeWidgetSnapshot(userId ?? prevUserIdRef.current);
      setLatestSharedPhoto(null);
      setLastSyncedAt(null);
    }
    prevUserIdRef.current = userId;
  }, [unlocked, userId]);

  // Resolve the latest shared photo entry (with decrypted preview URI) for the Locket-style widget
  useEffect(() => {
    if (!unlocked) return;
    let cancelled = false;
    const scope = couple.status === 'active' ? 'SHARED' : 'ALL';
    diary
      .listRecent(6, scope)
      .then(async (entries: DiaryEntry[]) => {
        const withPhoto = entries.find((e) =>
          e.media.some((m) => (m.kind ?? 'PHOTO') === 'PHOTO'),
        );
        if (!withPhoto || !withPhoto.dek) {
          if (!cancelled) setLatestSharedPhoto(null);
          return;
        }
        const photoMedia = withPhoto.media.find((m) => (m.kind ?? 'PHOTO') === 'PHOTO')!;
        let photoUri: string | null = null;
        try {
          const url = photoMedia.thumbUrl ?? photoMedia.url;
          if (url) {
            const c = await getCrypto();
            photoUri = await loadPhotoUri(c, withPhoto.dek, photoMedia.id, url, 'thumb');
          }
        } catch {
          photoUri = null;
        }
        const authorName =
          withPhoto.authorId === userId
            ? user?.displayName ?? 'You'
            : couple.partner?.displayName ?? 'Partner';
        const caption = withPhoto.payload?.title || withPhoto.payload?.body || null;
        if (!cancelled) {
          setLatestSharedPhoto({
            entryId: withPhoto.id,
            photoUri,
            authorName,
            occurredOn: withPhoto.occurredOn,
            caption,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setLatestSharedPhoto(null);
      });
    return () => {
      cancelled = true;
    };
  }, [unlocked, diary, diary.version, couple.status, couple.partner?.displayName, user?.displayName, userId]);

  const snapshot = useMemo<WidgetSnapshot>(() => {
    const todayIso = today();
    const dailyRec = rituals.dailyQuestion;
    const promptObj =
      (dailyRec?.promptId ? getPromptById(dailyRec.promptId) : undefined) ??
      getDailyPrompt(todayIso);

    const partnerNotes = rituals.loveNotes.filter((n) => n.authorId !== userId && n.payload?.text);
    const latestNote = partnerNotes[0] ?? rituals.loveNotes[0] ?? null;

    return buildWidgetSnapshot({
      todayIso,
      locale,
      preferences,
      myName: user?.displayName ?? 'You',
      partnerName: couple.partner?.displayName ?? null,
      coupleTitle: couple.profile.title ?? null,
      startDate: couple.profile.startDate ?? null,
      milestones: rituals.milestones
        .filter((m) => !!m.payload?.title)
        .map((m) => ({
          id: m.id,
          title: m.payload!.title,
          kind: m.kind,
          targetDate: m.targetDate,
          recurrence: m.recurrence,
          pinned: m.pinned,
        })),
      partnerPulse: rituals.partnerPulse?.payload
        ? {
            mood: rituals.partnerPulse.payload.mood,
            note: rituals.partnerPulse.payload.note ?? null,
            tzOffsetMinutes: rituals.partnerPulse.payload.tzOffsetMinutes ?? null,
            updatedAt: rituals.partnerPulse.updatedAt,
          }
        : null,
      latestLoveNote: latestNote?.payload?.text
        ? { text: latestNote.payload.text, createdAt: latestNote.createdAt }
        : null,
      latestPhoto: latestSharedPhoto,
      dailyPrompt: {
        promptDate: dailyRec?.promptDate ?? todayIso,
        promptId: promptObj.id,
        promptText: getPromptText(promptObj, locale),
        myAnswerText: dailyRec?.myAnswer?.payload?.text ?? null,
        partnerAnswered: dailyRec?.partnerAnswered ?? false,
        bothAnswered: dailyRec?.bothAnswered ?? false,
        partnerAnswerText: dailyRec?.partnerAnswer?.payload?.text ?? null,
      },
    });
  }, [
    locale,
    preferences,
    user?.displayName,
    userId,
    couple.partner?.displayName,
    couple.profile.title,
    couple.profile.startDate,
    rituals.milestones,
    rituals.partnerPulse,
    rituals.loveNotes,
    rituals.dailyQuestion,
    latestSharedPhoto,
  ]);

  const syncNow = useCallback(async () => {
    if (!unlocked || !userId) return;
    setSyncing(true);
    try {
      await syncWidgetSnapshot(userId, snapshot);
      setLastSyncedAt(new Date().toISOString());
    } finally {
      setSyncing(false);
    }
  }, [unlocked, userId, snapshot]);

  // Automatically keep the OS widget container in sync when decrypted state updates
  useEffect(() => {
    if (!unlocked || !userId) return;
    let cancelled = false;
    syncWidgetSnapshot(userId, snapshot).then(() => {
      if (!cancelled) setLastSyncedAt(new Date().toISOString());
    });
    return () => {
      cancelled = true;
    };
  }, [unlocked, userId, snapshot]);

  const updatePreferences = useCallback(
    async (patch: Partial<WidgetPreferences>) => {
      const next: WidgetPreferences = { ...preferences, ...patch };
      setPreferences(next);
      if (userId) {
        await saveWidgetPreferences(userId, next);
      }
    },
    [preferences, userId],
  );

  const sendQuickAction = useCallback(
    async (action: Pick<WidgetQuickAction, 'mood' | 'note'>) => {
      const tzOffsetMinutes = -new Date().getTimezoneOffset();
      await rituals.updateMyPulse({
        v: 1,
        mood: action.mood,
        note: action.note,
        tzOffsetMinutes,
      });
      await rituals.sendLoveNote({
        v: 1,
        text: action.note,
        mood: action.mood,
      });
    },
    [rituals],
  );

  const value = useMemo<WidgetContextValue>(
    () => ({
      preferences,
      snapshot,
      lastSyncedAt,
      syncing,
      updatePreferences,
      syncNow,
      sendQuickAction,
    }),
    [preferences, snapshot, lastSyncedAt, syncing, updatePreferences, syncNow, sendQuickAction],
  );

  return <WidgetContext.Provider value={value}>{children}</WidgetContext.Provider>;
}

export function useWidgets(): WidgetContextValue {
  const ctx = useContext(WidgetContext);
  if (!ctx) throw new Error('useWidgets must be used inside <WidgetProvider>');
  return ctx;
}
