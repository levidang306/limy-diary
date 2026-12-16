import type { EntryMedia, PayloadAudio } from '@limy/contracts';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useI18n } from '@/i18n';
import { getCrypto } from '@/lib/crypto';
import { loadAudioUri } from '@/lib/photos';
import {
  formatDuration,
  isVoiceRecordingSupported,
  startVoiceRecording,
  type RecordedVoice,
  type VoiceRecorderSession,
} from '@/lib/voice';
import { radii, spacing, useTheme } from '@/theme';

import { Icon } from './icon';
import { Text } from './text';

const BAR_HEIGHTS = [8, 14, 20, 12, 22, 16, 10, 18, 22, 14, 16, 10, 18, 12, 15, 9];

/** Plays an encrypted voice note (downloads & decrypts on demand via loadAudioUri). */
export const VoiceNotePlayer = memo(function VoiceNotePlayer({
  dek,
  media,
  meta,
  previewUrl,
  onRemove,
}: {
  dek?: Uint8Array | null;
  media?: Pick<EntryMedia, 'id' | 'url' | 'durationMs'>;
  meta?: PayloadAudio;
  /** Optional local blob URL when previewing a freshly recorded clip before saving. */
  previewUrl?: string;
  onRemove?: () => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const durationMs = meta?.durationMs ?? media?.durationMs ?? 0;

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const toggle = useCallback(async () => {
    if (Platform.OS !== 'web' || typeof Audio === 'undefined') return;
    if (playing && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
      return;
    }
    try {
      if (!audioRef.current) {
        setLoading(true);
        let uri = previewUrl ?? null;
        if (!uri && dek && media) {
          const crypto = await getCrypto();
          uri = await loadAudioUri(crypto, dek, media.id, media.url, meta?.mimeType ?? 'audio/mp4');
        }
        if (!uri) return;
        const el = new Audio(uri);
        el.ontimeupdate = () => {
          if (el.duration && Number.isFinite(el.duration)) {
            setProgress(Math.min(1, el.currentTime / el.duration));
          }
        };
        el.onended = () => {
          setPlaying(false);
          setProgress(0);
        };
        audioRef.current = el;
      }
      await audioRef.current.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    } finally {
      setLoading(false);
    }
  }, [playing, previewUrl, dek, media, meta?.mimeType]);

  return (
    <View
      style={[
        styles.player,
        { backgroundColor: c.surfaceMuted, borderColor: c.border },
      ]}
    >
      <Pressable
        onPress={toggle}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={playing ? t('rituals.voice.pause') : t('rituals.voice.play')}
        style={({ pressed }) => [
          styles.playBtn,
          { backgroundColor: c.primary },
          pressed && { opacity: 0.85 },
        ]}
      >
        <Icon name={playing ? 'pause' : 'play'} size={16} color={c.textInverse} />
      </Pressable>

      <View style={styles.waveWrap}>
        <View style={styles.bars}>
          {BAR_HEIGHTS.map((h, i) => {
            const filled = i / BAR_HEIGHTS.length <= progress;
            return (
              <View
                key={i}
                style={[
                  styles.bar,
                  {
                    height: h,
                    backgroundColor: filled ? c.primary : c.border,
                  },
                ]}
              />
            );
          })}
        </View>
        <Text variant="caption" color="textMuted" style={styles.tabular}>
          {meta?.label || t('rituals.voice.label')}
          {durationMs ? ` · ${formatDuration(durationMs)}` : ''}
        </Text>
      </View>

      {onRemove ? (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={t('rituals.voice.remove')}
          hitSlop={10}
          style={({ pressed }) => [styles.removeBtn, pressed && { opacity: 0.6 }]}
        >
          <Icon name="close" size={16} color={c.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
});

/** Editorial inline voice recorder bar for the memory composer (max 2 minutes). */
export function VoiceNoteRecorder({
  disabled,
  onRecorded,
  onError,
}: {
  disabled?: boolean;
  onRecorded: (voice: RecordedVoice) => void;
  onError?: (msg: string) => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const sessionRef = useRef<VoiceRecorderSession | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      sessionRef.current?.cancel();
    };
  }, []);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  async function start() {
    if (!isVoiceRecordingSupported()) {
      onError?.(t('rituals.voice.unsupported'));
      return;
    }
    try {
      const started = Date.now();
      setElapsedMs(0);
      setRecording(true);
      timerRef.current = setInterval(() => setElapsedMs(Date.now() - started), 250);
      sessionRef.current = await startVoiceRecording((voice) => {
        stopTimer();
        setRecording(false);
        sessionRef.current = null;
        onRecorded(voice);
      });
    } catch {
      stopTimer();
      setRecording(false);
      onError?.(t('rituals.voice.micError'));
    }
  }

  async function stop() {
    stopTimer();
    const s = sessionRef.current;
    sessionRef.current = null;
    setRecording(false);
    if (!s) return;
    try {
      const voice = await s.stop();
      onRecorded(voice);
    } catch {
      onError?.(t('rituals.voice.micError'));
    }
  }

  return (
    <Pressable
      onPress={recording ? stop : start}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={recording ? t('rituals.voice.stop', { time: formatDuration(elapsedMs) }) : t('rituals.voice.record')}
      style={({ pressed }) => [
        styles.recordBtn,
        {
          borderColor: recording ? c.danger : c.border,
          backgroundColor: recording ? c.primarySoft : c.surface,
        },
        pressed && { opacity: 0.8 },
        disabled && { opacity: 0.45 },
      ]}
    >
      <Icon
        name={recording ? 'stop' : 'mic'}
        size={18}
        color={recording ? c.danger : c.primary}
      />
      <Text
        variant="caption"
        color={recording ? 'danger' : 'text'}
        style={styles.tabular}
      >
        {recording
          ? t('rituals.voice.stop', { time: formatDuration(elapsedMs) })
          : t('rituals.voice.record')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  player: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  playBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveWrap: { flex: 1, gap: 4 },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 22 },
  bar: { width: 3, borderRadius: 2 },
  tabular: { fontVariant: ['tabular-nums'] },
  removeBtn: {
    minWidth: 32,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
});
