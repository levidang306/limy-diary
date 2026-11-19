// Types only: the encoder (mediabunny) must stay out of the phone bundle.
import type { FilmLength, FilmShape, FilmStyle } from '@limy/film';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section, Toggle, useScope } from '@/components/scope-picker';
import { Segmented } from '@/components/segmented';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { VideoPlayer } from '@/components/video-player';
import { useCouple } from '@/couple/couple-store';
import { useDiary } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { kindTitle } from '@/lib/memory-book';
import { canMakeFilmsHere, makeFilm } from '@/lib/memory-film';
import { usePublicConfig } from '@/lib/public-config';
import type { FilmStage, MadeFilm } from '@/lib/memory-film-types';
import { saveFile } from '@/lib/save-file';
import { radii, spacing, useTheme } from '@/theme';

const LENGTHS: FilmLength[] = ['short', 'medium', 'long'];
const SHAPES: FilmShape[] = ['vertical', 'square', 'landscape'];

const mmss = (s: number) => {
  const total = Math.round(s);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** "Memory film": a little romantic movie of your memories, made on this device. */
export default function FilmScreen() {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const couple = useCouple();
  const diary = useDiary();
  const supported = canMakeFilmsHere();
  const enabled = usePublicConfig().features.memoryFilms;
  const { kind, period, estimate, paired, sections } = useScope({
    countPhotos: true,
    invite: t('memories.film.invite'),
  });
  const [style, setStyle] = useState<FilmStyle>('film');
  const [shape, setShape] = useState<FilmShape>('vertical');
  const [length, setLength] = useState<FilmLength>('medium');
  const [title, setTitle] = useState('');
  const [music, setMusic] = useState(true);
  const [showDuration, setShowDuration] = useState(true);

  const [stage, setStage] = useState<FilmStage | null>(null);
  const [film, setFilm] = useState<MadeFilm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signal = useRef({ aborted: false });
  const madeUrl = useRef<string | null>(null);

  // The finished video is plaintext: release it when leaving the screen.
  useEffect(() => {
    const s = signal.current;
    return () => {
      s.aborted = true;
      if (madeUrl.current) URL.revokeObjectURL(madeUrl.current);
    };
  }, []);

  async function generate() {
    if (!period || !user) return;
    signal.current = { aborted: false };
    if (madeUrl.current) URL.revokeObjectURL(madeUrl.current);
    madeUrl.current = null;
    setFilm(null);
    setError(null);
    try {
      const made = await makeFilm(
        {
          kind,
          period,
          title: title.trim() || kindTitle(kind, locale),
          style,
          shape,
          length,
          music,
          showDuration,
        },
        {
          listAll: diary.listAll,
          fetchEntry: diary.fetchEntry,
          me: { id: user.id, name: user.displayName },
          partnerName: couple.partner?.displayName ?? null,
          startDate: couple.profile.startDate,
          locale,
        },
        setStage,
        signal.current,
      );
      if (!made) return;
      if (made.memoryCount === 0) {
        setError(t('memories.keepsake.empty'));
        return;
      }
      madeUrl.current = made.url;
      setFilm(made);
    } catch (e) {
      if (e instanceof Error && e.name === 'FilmCancelledError') return;
      if (__DEV__) console.warn('Film failed', e);
      setError(
        e instanceof Error && e.name === 'FilmUnsupportedError'
          ? t('memories.film.unsupported')
          : e instanceof ApiError
            ? e.message
            : t('memories.film.failed'),
      );
    } finally {
      setStage(null);
    }
  }

  const busy = stage !== null;
  const p = stage?.stage === 'film' ? stage.progress : null;
  const fraction = p
    ? p.phase === 'finishing'
      ? 1
      : p.framesDone / Math.max(1, p.framesTotal)
    : 0;
  const back = (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/memories'))}
      accessibilityRole="button"
      hitSlop={12}
    >
      <Text color="primary" variant="bodyStrong">
        {t('common.actions.back')}
      </Text>
    </Pressable>
  );

  if (!enabled) {
    return (
      <Screen title={t('memories.film.title')} subtitle={t('memories.film.subtitle')} right={back}>
        <Notice>{t('memories.film.paused')}</Notice>
      </Screen>
    );
  }

  if (!supported) {
    return (
      <Screen title={t('memories.film.title')} subtitle={t('memories.film.subtitle')} right={back}>
        <Notice>{t('memories.film.webOnly')}</Notice>
      </Screen>
    );
  }

  return (
    <Screen
      title={t('memories.film.titleReady')}
      subtitle={t('memories.film.subtitleHere')}
      right={back}
    >
      <Notice>
        {paired
          ? `${t('memories.film.privacy')} ${t('memories.film.privacyPaired')}`
          : t('memories.film.privacy')}
      </Notice>

      {sections}

      <Section label={t('memories.film.style')}>
        <View style={styles.row}>
          <StyleCard id="film" selected={style === 'film'} onPress={() => setStyle('film')} />
          <StyleCard
            id="polaroid"
            selected={style === 'polaroid'}
            onPress={() => setStyle('polaroid')}
          />
        </View>
      </Section>

      <Section label={t('memories.film.shape')}>
        <Segmented
          options={SHAPES.map((v) => ({
            value: v,
            label: t(`memories.film.shapes.${v}` as const),
          }))}
          value={shape}
          onChange={setShape}
        />
      </Section>

      <Section label={t('memories.film.length')}>
        <Segmented
          options={LENGTHS.map((v) => ({
            value: v,
            label: t(`memories.film.lengths.${v}` as const),
          }))}
          value={length}
          onChange={setLength}
        />
        <Text variant="caption" color="textMuted">
          {estimate && estimate.entries > 0
            ? t('memories.film.picks', {
                memories: t('common.count.memories', { count: estimate.entries }),
              })
            : t('memories.film.picksAny')}
        </Text>
      </Section>

      <Section label={t('memories.keepsake.makeItYours')}>
        <TextField
          label={t('memories.film.titleField')}
          value={title}
          onChangeText={setTitle}
          placeholder={kindTitle(kind, locale)}
          maxLength={60}
        />
        <Toggle
          label={t('memories.film.music')}
          hint={t('memories.film.musicHint')}
          value={music}
          onChange={setMusic}
        />
        {paired && kind !== 'PERSONAL' && couple.profile.startDate ? (
          <Toggle
            label={t('memories.keepsake.showDuration')}
            value={showDuration}
            onChange={setShowDuration}
          />
        ) : null}
      </Section>

      {error ? <Notice tone="error">{error}</Notice> : null}

      {busy ? (
        <Card>
          <Text variant="bodyStrong">
            {stage.stage === 'memories'
              ? t('memories.keepsake.opening')
              : p?.phase === 'music'
                ? t('memories.film.stage.music')
                : p?.phase === 'finishing'
                  ? t('memories.film.stage.finishing')
                  : t('memories.film.stage.frames', { percent: Math.round(fraction * 100) })}
          </Text>
          <View style={[styles.track, { backgroundColor: c.surfaceMuted }]}>
            <View
              style={[
                styles.bar,
                { backgroundColor: c.primary, width: `${Math.round(fraction * 100)}%` },
              ]}
            />
          </View>
          <Text variant="caption" color="textMuted">
            {t('memories.film.keepOpen')}
          </Text>
          <Button
            label={t('common.actions.cancel')}
            variant="secondary"
            onPress={() => (signal.current.aborted = true)}
          />
        </Card>
      ) : film ? (
        <Card>
          <Text variant="heading">{t('memories.film.ready')}</Text>
          <VideoPlayer
            uri={film.url}
            aspectRatio={film.width / film.height}
            label={t('memories.film.playerLabel')}
          />
          <Text color="textMuted">
            {t('memories.film.details', {
              duration: mmss(film.duration),
              memories: t('common.count.memories', { count: film.memoryCount }),
              format: film.mimeType === 'video/mp4' ? 'MP4' : 'WebM',
            })}
            {film.hasAudio ? '' : ` · ${t('memories.film.noMusic')}`}
          </Text>
          {film.unreadable || film.skippedPhotos ? (
            <Text variant="caption" color="textMuted">
              {[
                film.unreadable
                  ? t('memories.keepsake.unreadable', { count: film.unreadable })
                  : null,
                film.skippedPhotos
                  ? t('memories.keepsake.skippedPhotos', { count: film.skippedPhotos })
                  : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </Text>
          ) : null}
          <Button
            label={t('memories.film.download')}
            onPress={() =>
              saveFile(film.bytes, film.filename, film.mimeType).catch(() => undefined)
            }
          />
          <Text variant="caption" color="textMuted">
            {t('memories.film.notEncrypted')}
          </Text>
        </Card>
      ) : null}

      <Button
        label={film ? t('memories.film.makeAnother') : t('memories.film.make')}
        variant={film ? 'secondary' : 'primary'}
        onPress={generate}
        disabled={busy || !period || estimate?.entries === 0}
        loading={busy}
      />
    </Screen>
  );
}

/** Miniature previews of the two looks. */
function StyleCard({
  id,
  selected,
  onPress,
}: {
  id: FilmStyle;
  selected: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const film = id === 'film';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      aria-checked={selected}
      accessibilityLabel={t(`memories.film.styles.${id}.a11y` as const)}
      style={[
        styles.style,
        {
          borderColor: selected ? c.primary : c.border,
          backgroundColor: selected ? c.primarySoft : c.surface,
        },
      ]}
    >
      <View style={[styles.frame, { backgroundColor: film ? '#5b2440' : '#3a2230' }]}>
        {film ? (
          <>
            <View style={[styles.fill, { backgroundColor: '#e7a07f', opacity: 0.85 }]} />
            <View style={styles.filmCaption}>
              <View style={[styles.line, { width: '40%', backgroundColor: '#f7c6cf' }]} />
              <View
                style={[styles.line, { width: '70%', height: 5, backgroundColor: '#fff6ee' }]}
              />
            </View>
          </>
        ) : (
          <View style={styles.polaroid}>
            <View style={[styles.polaroidPhoto, { backgroundColor: '#e7a07f' }]} />
            <View
              style={[
                styles.line,
                { width: '60%', backgroundColor: '#3b2f2f', alignSelf: 'center' },
              ]}
            />
          </View>
        )}
      </View>
      <Text variant="bodyStrong">{t(`memories.film.styles.${id}.name` as const)}</Text>
      <Text variant="caption" color="textMuted" center>
        {t(`memories.film.styles.${id}.body` as const)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  style: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  frame: {
    width: 68,
    height: 118,
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: spacing.xs,
    justifyContent: 'center',
  },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  filmCaption: { position: 'absolute', left: 7, right: 7, bottom: 10, gap: 4 },
  polaroid: {
    marginHorizontal: 9,
    backgroundColor: '#fffdf9',
    padding: 4,
    paddingBottom: 6,
    gap: 5,
    transform: [{ rotate: '-4deg' }],
  },
  polaroidPhoto: { height: 52 },
  line: { height: 4, borderRadius: 2 },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  bar: { height: 8, borderRadius: radii.pill },
});
