import {
  MAX_MEDIA_PER_ENTRY,
  type EntryMedia,
  type EntryScope,
  type EntryPayload,
  type PayloadAudio,
  type PayloadMedia,
  getDailyPrompt,
  getPromptById,
  getPromptText,
  type CouplePrompt,
} from '@limy/contracts';
import type { MoodId } from '@limy/design';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card } from '@/components/card';
import { DailyPromptCard } from '@/components/daily-prompt-card';
import { Icon } from '@/components/icon';
import { MoodPicker } from '@/components/mood-picker';
import { Notice } from '@/components/notice';
import { EncryptedImage } from '@/components/photo-thumb';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { VoiceNotePlayer, VoiceNoteRecorder } from '@/components/voice-note';
import { useCouple } from '@/couple/couple-store';
import { useDiary } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { getCrypto } from '@/lib/crypto';
import { formatDay, fromDay, today } from '@/lib/dates';
import {
  pickFromLibrary,
  previewUri,
  processPhoto,
  sealAudio,
  sealPhoto,
  takePhoto,
  uploadSealed,
  uploadSealedAudio,
  type PickedPhoto,
  type SealedAudio,
  type SealedPhoto,
} from '@/lib/photos';
import { uuidv7 } from '@/lib/uuid';
import type { RecordedVoice } from '@/lib/voice';
import { fonts, radii, spacing, typeScale, useTheme } from '@/theme';

const ExpoImage = Image as unknown as React.ComponentType<{
  source: { uri: string };
  style?: unknown;
  contentFit?: 'cover' | 'contain';
  accessibilityLabel?: string;
}>;

const AUTOSAVE_MS = 700;

type Notice_ = {
  tone: 'info' | 'error' | 'success';
  text: string;
  action?: { label: string; run: () => void };
};

/** A photo in the editor: already on the server, or being processed/uploaded from this device. */
interface EditorPhoto {
  id: string;
  w: number;
  h: number;
  state: 'processing' | 'uploading' | 'ready' | 'error';
  progress: number;
  /** Local preview (new photos) … */
  preview?: string;
  /** … or signed URLs (photos already attached on the server). */
  remote?: EntryMedia;
  /** Kept in memory so a failed upload can be retried without re-processing. */
  sealed?: SealedPhoto;
  error?: string;
}

/** An encrypted voice note in the editor. */
interface EditorAudio {
  id: string;
  durationMs: number;
  mimeType: string;
  state: 'uploading' | 'ready' | 'error';
  progress: number;
  previewUrl?: string;
  remote?: EntryMedia;
  sealed?: SealedAudio;
  error?: string;
}

/**
 * Write or edit an entry — personal, or shared with your partner (`?scope=shared`).
 * Personal entries' keys are wrapped with your diary key; shared ones' with the couple key.
 * Every change is autosaved to this device (sealed with the diary key)
 * so nothing is lost offline or on a crash; "Save" uploads it encrypted. Photos and voice notes
 * are encrypted with keys derived from this entry's key and uploaded straight to storage.
 */
export default function WriteEntry() {
  const params = useLocalSearchParams<{
    id?: string;
    date?: string;
    scope?: string;
    promptId?: string;
    title?: string;
  }>();
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const diary = useDiary();
  const couple = useCouple();
  const [scope, setScope] = useState<EntryScope>(
    params.scope?.toLowerCase() === 'shared' ? 'SHARED' : 'PERSONAL',
  );

  const [id, setId] = useState<string | null>(params.id ?? null);
  const [dek, setDek] = useState<Uint8Array | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [mood, setMood] = useState<MoodId | undefined>();
  const [photos, setPhotos] = useState<EditorPhoto[]>([]);
  const [audios, setAudios] = useState<EditorAudio[]>([]);
  const [occurredOn, setOccurredOn] = useState(params.date ?? today());
  const [pickingDate, setPickingDate] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const d = fromDay(params.date ?? today());
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [busy, setBusy] = useState<'publish' | 'draft' | null>(null);
  const [notice, setNotice] = useState<Notice_ | null>(null);
  const [savedLocallyAt, setSavedLocallyAt] = useState<Date | null>(null);
  const dirty = useRef(false);
  const isExisting = useRef(false);

  // Daily Idea & Speech Dictation support
  const [prompt, setPrompt] = useState<CouplePrompt>(() => {
    if (params.promptId) {
      const p = getPromptById(params.promptId);
      if (p) return p;
    }
    return getDailyPrompt();
  });
  const [showPromptBanner, setShowPromptBanner] = useState(() => !params.id && !params.title);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const speechSupported =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  // Load: unsent local edits win over the server copy (they're newer by definition).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const crypto = await getCrypto();
      const entryId = params.id ?? (await diary.newEntryId());
      const local = params.id ? await diary.loadLocalDraft(entryId) : null;
      let server = params.id ? diary.get(entryId) : undefined;
      if (params.id) {
        try {
          server = await diary.fetchEntry(entryId);
        } catch {
          // Not on the server yet (offline-only draft) — fine.
        }
      }
      if (cancelled) return;
      isExisting.current = !!server;
      if (server) setScope(server.scope);
      else if (local?.scope) setScope(local.scope);
      setDek(server?.dek ?? (local?.dek ? crypto.fromB64(local.dek) : crypto.randomKey()));
      const source = local?.payload ?? server?.payload;
      if (source) {
        setTitle(source.title ?? '');
        setBody(source.body);
        setMood(source.mood);
        const remote = new Map((server?.media ?? []).map((m) => [m.id, m]));
        setPhotos(
          (source.media ?? []).map((m) => ({
            id: m.id,
            w: m.w,
            h: m.h,
            state: 'ready' as const,
            progress: 1,
            remote: remote.get(m.id),
          })),
        );
        setAudios(
          (source.audio ?? []).map((a) => ({
            id: a.id,
            durationMs: a.durationMs,
            mimeType: a.mimeType,
            state: 'ready' as const,
            progress: 1,
            remote: remote.get(a.id),
          })),
        );
      } else if (params.title && !params.id) {
        setTitle(params.title);
      } else if (params.promptId && !params.id) {
        const p = getPromptById(params.promptId);
        if (p) {
          setTitle(getPromptText(p, locale));
        }
      }
      const day = local?.occurredOn ?? server?.occurredOn;
      if (day) {
        setOccurredOn(day);
        setCalMonth({ y: fromDay(day).getFullYear(), m: fromDay(day).getMonth() });
      }
      if (local && server && local.baseRevision !== null && local.baseRevision < server.revision) {
        setNotice({
          tone: 'info',
          text: t('diary.write.notices.staleLocal'),
        });
      } else if (local) {
        setNotice({ tone: 'info', text: t('diary.write.notices.restored') });
      }
      setId(entryId);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per route id
  }, [params.id]);

  const payload = useCallback((): EntryPayload => {
    const media: PayloadMedia[] = photos
      .filter((p) => p.state === 'ready')
      .map((p) => ({ id: p.id, w: p.w, h: p.h }));
    const audio: PayloadAudio[] = audios
      .filter((a) => a.state === 'ready')
      .map((a) => ({ id: a.id, durationMs: a.durationMs, mimeType: a.mimeType }));
    return {
      v: 1,
      ...(title.trim() ? { title: title.trim() } : {}),
      body,
      ...(mood ? { mood } : {}),
      ...(media.length ? { media } : {}),
      ...(audio.length ? { audio } : {}),
    };
  }, [title, body, mood, photos, audios]);

  const saveLocally = useCallback(async () => {
    if (!id || !dek) return;
    const crypto = await getCrypto();
    await diary.saveLocalDraft({
      id,
      baseRevision: diary.get(id)?.revision ?? null,
      occurredOn,
      payload: payload(),
      ...(isExisting.current ? {} : { dek: crypto.toB64(dek), scope }),
    });
  }, [id, dek, occurredOn, payload, diary, scope]);

  // Debounced local autosave.
  useEffect(() => {
    if (!loaded || !id || !dirty.current) return;
    const timer = setTimeout(() => {
      saveLocally()
        .then(() => setSavedLocallyAt(new Date()))
        .catch(() => undefined);
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [title, body, mood, occurredOn, photos, audios, loaded, id, saveLocally]);

  const edit =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      dirty.current = true;
      setter(v);
    };

  const handleUsePrompt = useCallback(
    (p: CouplePrompt) => {
      const promptText = getPromptText(p, locale);
      dirty.current = true;
      if (!title.trim()) {
        setTitle(promptText);
      } else if (!body.trim()) {
        setBody(`${promptText}\n\n`);
      } else {
        setBody((prev) => `${prev.trimEnd()}\n\n${promptText}\n`);
      }
    },
    [title, body, locale],
  );

  const toggleDictation = useCallback(() => {
    if (!speechSupported) {
      setNotice({ tone: 'info', text: t('diary.write.dictation.notSupported') });
      return;
    }
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }
    try {
      const SpeechClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechClass();
      recognition.lang = locale?.toLowerCase().startsWith('vi') ? 'vi-VN' : 'en-US';
      recognition.continuous = true;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
      };
      recognition.onresult = (event: any) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i]?.isFinal) {
            finalTranscript += event.results[i][0]?.transcript ?? '';
          }
        }
        if (finalTranscript.trim()) {
          dirty.current = true;
          setBody((prev) =>
            prev ? `${prev.trimEnd()} ${finalTranscript.trim()}` : finalTranscript.trim(),
          );
        }
      };
      recognition.onerror = (e: any) => {
        setIsListening(false);
        if (e.error === 'not-allowed') {
          setNotice({ tone: 'error', text: t('diary.write.dictation.permissionDenied') });
        }
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  }, [speechSupported, isListening, locale, t]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const updatePhoto = (pid: string, patch: Partial<EditorPhoto>) =>
    setPhotos((list) => list.map((p) => (p.id === pid ? { ...p, ...patch } : p)));

  const updateAudio = (aid: string, patch: Partial<EditorAudio>) =>
    setAudios((list) => list.map((a) => (a.id === aid ? { ...a, ...patch } : a)));

  async function upload(photo: EditorPhoto, sealed: SealedPhoto) {
    updatePhoto(photo.id, { state: 'uploading', progress: 0, sealed, error: undefined });
    try {
      await uploadSealed(sealed, (f) => updatePhoto(photo.id, { progress: f }));
      dirty.current = true;
      updatePhoto(photo.id, { state: 'ready', progress: 1, sealed: undefined });
    } catch (e) {
      updatePhoto(photo.id, {
        state: 'error',
        error: e instanceof ApiError ? e.message : t('diary.write.notices.uploadFailed'),
      });
    }
  }

  async function uploadVoice(audio: EditorAudio, sealed: SealedAudio) {
    updateAudio(audio.id, { state: 'uploading', progress: 0, sealed, error: undefined });
    try {
      await uploadSealedAudio(sealed, (f: number) =>
        updateAudio(audio.id, { progress: f }),
      );
      dirty.current = true;
      updateAudio(audio.id, { state: 'ready', progress: 1, sealed: undefined });
    } catch (e) {
      updateAudio(audio.id, {
        state: 'error',
        error: e instanceof ApiError ? e.message : t('diary.write.notices.uploadFailed'),
      });
    }
  }

  async function handleVoiceRecorded(voice: RecordedVoice) {
    if (!dek) return;
    if (photos.length + audios.length >= MAX_MEDIA_PER_ENTRY) {
      setNotice({
        tone: 'info',
        text: t('diary.write.notices.maxPhotos', { count: MAX_MEDIA_PER_ENTRY }),
      });
      return;
    }
    const crypto = await getCrypto();
    const audioId = uuidv7(crypto);
    const sealed = sealAudio(crypto, dek, audioId, voice.bytes, voice.durationMs);
    const item: EditorAudio = {
      id: audioId,
      durationMs: voice.durationMs,
      mimeType: voice.mimeType,
      state: 'uploading',
      progress: 0,
      previewUrl: voice.previewUrl,
      sealed,
    };
    setAudios((prev) => [...prev, item]);
    await uploadVoice(item, sealed);
  }

  async function addPhotos(source: 'library' | 'camera') {
    if (!dek) return;
    const room = MAX_MEDIA_PER_ENTRY - (photos.length + audios.length);
    if (room <= 0)
      return setNotice({
        tone: 'info',
        text: t('diary.write.notices.maxPhotos', { count: MAX_MEDIA_PER_ENTRY }),
      });
    let picked: PickedPhoto[];
    try {
      picked = (source === 'camera' ? await takePhoto() : await pickFromLibrary(room)).slice(
        0,
        room,
      );
    } catch (e) {
      return setNotice({
        tone: 'error',
        text: e instanceof Error ? e.message : t('diary.write.notices.openPhotosFailed'),
      });
    }
    if (picked.length === 0) return;
    const crypto = await getCrypto();
    const fresh: EditorPhoto[] = picked.map((p) => ({
      id: uuidv7(crypto),
      w: p.width,
      h: p.height,
      state: 'processing',
      progress: 0,
    }));
    setPhotos((list) => [...list, ...fresh]);
    const queue = picked.map((p, i) => ({ picked: p, photo: fresh[i]! }));
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          const processed = await processPhoto(next.picked);
          updatePhoto(next.photo.id, {
            w: processed.w,
            h: processed.h,
            preview: previewUri(processed),
          });
          await upload(
            { ...next.photo, w: processed.w, h: processed.h },
            sealPhoto(crypto, dek, next.photo.id, processed),
          );
        } catch (e) {
          if (__DEV__) console.warn('Photo processing failed', e);
          updatePhoto(next.photo.id, {
            state: 'error',
            error: t('diary.write.notices.readFailed'),
          });
        }
      }
    };
    await Promise.all([worker(), worker()]);
  }

  const removePhoto = (pid: string) => edit(setPhotos)(photos.filter((p) => p.id !== pid));
  const removeAudio = (aid: string) => edit(setAudios)(audios.filter((a) => a.id !== aid));
  const movePhoto = (index: number, delta: number) => {
    const next = [...photos];
    const [item] = next.splice(index, 1);
    next.splice(Math.max(0, Math.min(next.length, index + delta)), 0, item!);
    edit(setPhotos)(next);
  };

  async function submit(status: 'PUBLISHED' | 'DRAFT', overwrite = false) {
    if (!id || !dek) return;
    if (!body.trim() && !title.trim() && photos.length === 0 && audios.length === 0)
      return setNotice({ tone: 'error', text: t('diary.write.notices.empty') });
    if (
      photos.some((p) => p.state === 'processing' || p.state === 'uploading') ||
      audios.some((a) => a.state === 'uploading')
    ) {
      return setNotice({ tone: 'info', text: t('diary.write.notices.stillUploading') });
    }
    if (scope === 'SHARED' && !isExisting.current && couple.status !== 'active') {
      return setNotice({
        tone: 'error',
        text: t('diary.write.notices.needsCouple'),
      });
    }
    if (photos.some((p) => p.state === 'error') || audios.some((a) => a.state === 'error')) {
      return setNotice({
        tone: 'error',
        text: t('diary.write.notices.photoErrors'),
      });
    }
    setBusy(status === 'PUBLISHED' ? 'publish' : 'draft');
    setNotice(null);
    try {
      if (overwrite) await diary.fetchEntry(id);
      await diary.save({
        id,
        payload: payload(),
        occurredOn,
        status,
        dek,
        mediaIds: [...photos.map((p) => p.id), ...audios.map((a) => a.id)],
        scope,
      });
      await diary.discardLocalDraft(id);
      dirty.current = false;
      if (status === 'PUBLISHED') router.replace(`/diary/entry/${id}`);
      else router.replace('/diary/drafts');
    } catch (e) {
      await saveLocally().catch(() => undefined);
      if (e instanceof ApiError && e.code === 'REVISION_CONFLICT') {
        setNotice({
          tone: 'error',
          text: t('diary.write.notices.conflict'),
          action: { label: t('diary.write.notices.saveMine'), run: () => submit(status, true) },
        });
      } else if (e instanceof ApiError && e.code === 'INVALID_MEDIA') {
        setNotice({
          tone: 'error',
          text: t('diary.write.notices.mediaExpired'),
        });
      } else if (e instanceof ApiError && e.status === 0) {
        setNotice({
          tone: 'info',
          text: t('diary.write.notices.offline'),
        });
      } else {
        setNotice({
          tone: 'error',
          text: e instanceof ApiError ? e.message : t('diary.write.notices.saveFailed'),
        });
      }
    } finally {
      setBusy(null);
    }
  }

  if (!loaded) {
    return (
      <Screen
        title={scope === 'SHARED' ? t('diary.write.titleNewShared') : t('diary.write.titleNew')}
      >
        <Text color="textMuted">{t('diary.opening')}</Text>
      </Screen>
    );
  }

  const uploading =
    photos.filter((p) => p.state === 'processing' || p.state === 'uploading').length +
    audios.filter((a) => a.state === 'uploading').length;

  return (
    <Screen
      title={
        isExisting.current
          ? t('diary.write.titleEdit')
          : scope === 'SHARED'
            ? t('diary.write.titleNewShared')
            : t('diary.write.titleNew')
      }
      subtitle={
        scope === 'SHARED'
          ? couple.partner?.displayName
            ? t('diary.write.subtitleShared', { name: couple.partner.displayName })
            : t('diary.write.subtitleSharedPartner')
          : t('diary.write.subtitlePrivate')
      }
      right={
        <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={12}>
          <Text color="primary" variant="bodyStrong">
            {t('common.actions.close')}
          </Text>
        </Pressable>
      }
    >
      {notice ? (
        <Notice tone={notice.tone}>
          <View style={{ gap: spacing.sm }}>
            <Text>{notice.text}</Text>
            {notice.action ? (
              <Button label={notice.action.label} variant="secondary" onPress={notice.action.run} />
            ) : null}
          </View>
        </Notice>
      ) : null}

      <Card>
        <Pressable
          onPress={() => setPickingDate((p) => !p)}
          accessibilityRole="button"
          style={styles.dateRow}
        >
          <Text variant="label" color="textMuted">
            {t('diary.write.date')}
          </Text>
          <Text variant="bodyStrong" color="primary">
            {formatDay(occurredOn, locale, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}{' '}
            ▾
          </Text>
        </Pressable>
        {pickingDate ? (
          <Calendar
            year={calMonth.y}
            month={calMonth.m}
            selected={occurredOn}
            locale={locale}
            onChangeMonth={(y, m) => setCalMonth({ y, m })}
            onSelect={(d) => {
              edit(setOccurredOn)(d);
              setPickingDate(false);
            }}
          />
        ) : null}
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textMuted">
          {t('diary.write.feeling')}
        </Text>
        <MoodPicker value={mood} onChange={edit(setMood)} />
      </View>

      {showPromptBanner ? (
        <DailyPromptCard
          initialPrompt={prompt}
          variant="writer"
          onUsePrompt={handleUsePrompt}
          onSelectPrompt={setPrompt}
          onDismiss={() => setShowPromptBanner(false)}
        />
      ) : (
        <Pressable
          onPress={() => setShowPromptBanner(true)}
          accessibilityRole="button"
          accessibilityLabel={t('diary.write.prompts.show')}
          style={styles.promptToggle}
        >
          <Icon name="sparkles" size={14} color={c.primary} />
          <Text variant="caption" color="primary">
            {t('diary.write.prompts.show')}
          </Text>
        </Pressable>
      )}

      <Card>
        <TextInput
          value={title}
          onChangeText={edit(setTitle)}
          placeholder={t('diary.write.titlePlaceholder')}
          placeholderTextColor={c.textMuted}
          accessibilityLabel={t('diary.write.titleLabel')}
          maxLength={200}
          style={[styles.title, { color: c.text, fontFamily: fonts.serif }]}
        />
        <TextInput
          value={body}
          onChangeText={edit(setBody)}
          placeholder={t('diary.write.bodyPlaceholder')}
          placeholderTextColor={c.textMuted}
          accessibilityLabel={t('diary.write.bodyLabel')}
          multiline
          textAlignVertical="top"
          autoFocus={Platform.OS === 'web' && !isExisting.current}
          style={[styles.body, { color: c.text, fontFamily: fonts.sans, borderTopColor: c.border }]}
        />
        <View style={styles.editorFooter}>
          <Text variant="caption" color="textMuted">
            {savedLocallyAt
              ? t('diary.write.savedOnDevice', {
                  time: savedLocallyAt.toLocaleTimeString(locale, {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                })
              : ' '}
          </Text>

          {speechSupported ? (
            <Pressable
              onPress={toggleDictation}
              accessibilityRole="button"
              accessibilityLabel={
                isListening
                  ? t('diary.write.dictation.buttonStop')
                  : t('diary.write.dictation.buttonStart')
              }
              hitSlop={6}
              style={[
                styles.dictationChip,
                {
                  backgroundColor: isListening ? c.primarySoft : c.surfaceMuted,
                  borderColor: isListening ? c.primary : c.border,
                },
              ]}
            >
              <Icon
                name={isListening ? 'stop' : 'mic'}
                size={14}
                color={isListening ? c.primary : c.textMuted}
              />
              <Text
                variant="caption"
                style={{
                  color: isListening ? c.primary : c.text,
                  fontWeight: isListening ? '600' : '400',
                }}
              >
                {isListening
                  ? t('diary.write.dictation.listening')
                  : t('diary.write.dictation.buttonStart')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Card>

      {/* Encrypted Voice Notes */}
      <Card>
        <View style={styles.photoHeader}>
          <Text variant="label" color="textMuted">
            {t('rituals.voice.title')}
          </Text>
          <Text variant="caption" color="textMuted">
            {t('rituals.voice.maxLength')}
          </Text>
        </View>
        {audios.map((a) => (
          <View key={a.id} style={{ gap: spacing.xs }}>
            <VoiceNotePlayer
              dek={dek}
              media={a.remote}
              meta={{ id: a.id, durationMs: a.durationMs, mimeType: a.mimeType }}
              previewUrl={a.previewUrl}
              onRemove={() => removeAudio(a.id)}
            />
            {a.state === 'uploading' ? (
              <Text variant="caption" color="textMuted">
                {`${Math.round(a.progress * 100)}%`}
              </Text>
            ) : null}
            {a.state === 'error' ? (
              <Pressable
                onPress={() => (a.sealed ? uploadVoice(a, a.sealed) : removeAudio(a.id))}
                accessibilityRole="button"
              >
                <Text variant="caption" color="danger">
                  {a.error} · {a.sealed ? t('diary.write.retry') : t('diary.write.remove')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ))}
        <View style={{ alignItems: 'flex-start' }}>
          <VoiceNoteRecorder
            disabled={photos.length + audios.length >= MAX_MEDIA_PER_ENTRY}
            onRecorded={handleVoiceRecorded}
            onError={(msg) => setNotice({ tone: 'error', text: msg })}
          />
        </View>
      </Card>

      {/* Encrypted Photos */}
      <Card>
        <View style={styles.photoHeader}>
          <Text variant="label" color="textMuted">
            {t('diary.write.photos')}{' '}
            {photos.length ? `· ${photos.length}/${MAX_MEDIA_PER_ENTRY}` : ''}
          </Text>
          <Text variant="caption" color="textMuted">
            {t('diary.write.photosHint')}
          </Text>
        </View>
        {photos.length ? (
          <View style={styles.grid}>
            {photos.map((p, i) => (
              <View key={p.id} style={styles.tile}>
                {p.preview ? (
                  <ExpoImage
                    source={{ uri: p.preview }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    accessibilityLabel={t('diary.photos.numbered', { n: i + 1 })}
                  />
                ) : p.remote ? (
                  <EncryptedImage dek={dek} media={p.remote} style={StyleSheet.absoluteFill} />
                ) : (
                  <View style={[StyleSheet.absoluteFill, { backgroundColor: c.surfaceMuted }]} />
                )}
                {p.state === 'processing' || p.state === 'uploading' ? (
                  <View style={styles.overlay}>
                    <ActivityIndicator color="#fff" />
                    <Text variant="label" style={{ color: '#fff' }}>
                      {p.state === 'processing'
                        ? t('diary.write.preparing')
                        : `${Math.round(p.progress * 100)}%`}
                    </Text>
                  </View>
                ) : null}
                {p.state === 'error' ? (
                  <Pressable
                    style={[styles.overlay, { backgroundColor: 'rgba(160,40,40,0.75)' }]}
                    accessibilityRole="button"
                    accessibilityLabel={
                      p.sealed ? t('diary.write.retryUpload') : t('diary.write.removePhoto')
                    }
                    onPress={() => (p.sealed ? upload(p, p.sealed) : removePhoto(p.id))}
                  >
                    <Text variant="label" style={{ color: '#fff', textAlign: 'center' }}>
                      {p.sealed ? t('diary.write.retry') : t('diary.write.remove')}
                    </Text>
                  </Pressable>
                ) : null}
                <View style={styles.tileActions}>
                  {i > 0 ? (
                    <Pressable
                      onPress={() => movePhoto(i, -1)}
                      accessibilityRole="button"
                      accessibilityLabel={t('diary.write.moveEarlier')}
                      hitSlop={6}
                      style={styles.chip}
                    >
                      <Text variant="label" style={{ color: '#fff' }}>
                        ‹
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => removePhoto(p.id)}
                    accessibilityRole="button"
                    accessibilityLabel={t('diary.write.removePhoto')}
                    hitSlop={6}
                    style={styles.chip}
                  >
                    <Text variant="label" style={{ color: '#fff' }}>
                      ✕
                    </Text>
                  </Pressable>
                  {i < photos.length - 1 ? (
                    <Pressable
                      onPress={() => movePhoto(i, 1)}
                      accessibilityRole="button"
                      accessibilityLabel={t('diary.write.moveLater')}
                      hitSlop={6}
                      style={styles.chip}
                    >
                      <Text variant="label" style={{ color: '#fff' }}>
                        ›
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.photoButtons}>
          <View style={{ flex: 1 }}>
            <Button
              label={t('diary.write.addPhotos')}
              variant="secondary"
              onPress={() => addPhotos('library')}
              disabled={photos.length + audios.length >= MAX_MEDIA_PER_ENTRY}
            />
          </View>
          {Platform.OS !== 'web' ? (
            <View style={{ flex: 1 }}>
              <Button
                label={t('diary.write.camera')}
                variant="secondary"
                onPress={() => addPhotos('camera')}
                disabled={photos.length + audios.length >= MAX_MEDIA_PER_ENTRY}
              />
            </View>
          ) : null}
        </View>
      </Card>

      <Button
        label={
          uploading ? t('diary.write.uploading', { count: uploading }) : t('common.actions.save')
        }
        onPress={() => submit('PUBLISHED')}
        loading={busy === 'publish'}
        disabled={busy !== null || uploading > 0}
      />
      <Button
        label={t('diary.write.saveDraft')}
        variant="secondary"
        onPress={() => submit('DRAFT')}
        loading={busy === 'draft'}
        disabled={busy !== null || uploading > 0}
      />
    </Screen>
  );
}

/** Absolute fill (StyleSheet.absoluteFillObject was removed in RN 0.88). */
const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const styles = StyleSheet.create({
  dateRow: { gap: spacing.xs },
  title: {
    fontSize: typeScale.title.fontSize,
    lineHeight: typeScale.title.lineHeight,
    paddingVertical: spacing.xs,
    outlineStyle: 'none',
  } as never,
  body: {
    minHeight: 220,
    fontSize: typeScale.body.fontSize + 1,
    lineHeight: typeScale.body.lineHeight + 4,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.sm,
    outlineStyle: 'none',
  } as never,
  photoHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: 104, height: 104, borderRadius: radii.md, overflow: 'hidden' },
  overlay: {
    ...FILL,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tileActions: {
    position: 'absolute',
    top: 4,
    left: 4,
    right: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chip: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: radii.pill,
    minWidth: 24,
    minHeight: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  photoButtons: { flexDirection: 'row', gap: spacing.sm },
  promptToggle: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
  },
  editorFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  dictationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    gap: 4,
  },
});
