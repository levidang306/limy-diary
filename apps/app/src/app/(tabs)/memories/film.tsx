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
import { ApiError } from '@/lib/api';
import { KIND_TITLES } from '@/lib/memory-book';
import { canMakeFilmsHere, makeFilm } from '@/lib/memory-film';
import { usePublicConfig } from '@/lib/public-config';
import type { FilmStage, MadeFilm } from '@/lib/memory-film-types';
import { saveFile } from '@/lib/save-file';
import { radii, spacing, useTheme } from '@/theme';

const LENGTHS: { value: FilmLength; label: string }[] = [
  { value: 'short', label: '~30 sec' },
  { value: 'medium', label: '~1 min' },
  { value: 'long', label: '~2 min' },
];
const SHAPES: { value: FilmShape; label: string }[] = [
  { value: 'vertical', label: 'Stories 9:16' },
  { value: 'square', label: 'Square' },
  { value: 'landscape', label: 'Wide 16:9' },
];

const mmss = (s: number) => {
  const total = Math.round(s);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** "Memory film": a little romantic movie of your memories, made on this device. */
export default function FilmScreen() {
  const { c } = useTheme();
  const { user } = useAuth();
  const couple = useCouple();
  const diary = useDiary();
  const supported = canMakeFilmsHere();
  const enabled = usePublicConfig().features.memoryFilms;
  const { kind, period, estimate, paired, sections } = useScope({
    countPhotos: true,
    invite: 'Invite your partner to make films of your shared memories too.',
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
          title: title.trim() || KIND_TITLES[kind],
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
          locale: user.locale ?? 'en',
        },
        setStage,
        signal.current,
      );
      if (!made) return;
      if (made.memoryCount === 0) {
        setError('There are no memories in this period yet. Try another one.');
        return;
      }
      madeUrl.current = made.url;
      setFilm(made);
    } catch (e) {
      if (e instanceof Error && e.name === 'FilmCancelledError') return;
      if (__DEV__) console.warn('Film failed', e);
      setError(
        e instanceof Error && e.name === 'FilmUnsupportedError'
          ? 'This browser can’t make videos. Try a recent Chrome, Edge or Safari.'
          : e instanceof ApiError
            ? e.message
            : 'Something went wrong while making your film. Please try again.',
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
        Back
      </Text>
    </Pressable>
  );

  if (!enabled) {
    return (
      <Screen title="Memory film" subtitle="A little movie of your story" right={back}>
        <Notice>Memory films are paused for a little while. Please try again later.</Notice>
      </Screen>
    );
  }

  if (!supported) {
    return (
      <Screen title="Memory film" subtitle="A little movie of your story" right={back}>
        <Notice>
          Memory films are made in the Limy web app for now — your phone will get them soon. Open
          Limy in a browser on your computer to make one.
        </Notice>
      </Screen>
    );
  }

  return (
    <Screen
      title="Memory film 🎬"
      subtitle="A little movie of your story, made on this device"
      right={back}
    >
      <Notice>
        {`Your film is made right here in this browser from your encrypted diary: the music, every frame and the video file. Nothing is uploaded.${
          paired
            ? ' Only memories you can open are used, so your partner’s private diary never is.'
            : ''
        }`}
      </Notice>

      {sections}

      <Section label="STYLE">
        <View style={styles.row}>
          <StyleCard id="film" selected={style === 'film'} onPress={() => setStyle('film')} />
          <StyleCard
            id="polaroid"
            selected={style === 'polaroid'}
            onPress={() => setStyle('polaroid')}
          />
        </View>
      </Section>

      <Section label="SHAPE">
        <Segmented options={SHAPES} value={shape} onChange={setShape} />
      </Section>

      <Section label="LENGTH">
        <Segmented options={LENGTHS} value={length} onChange={setLength} />
        <Text variant="caption" color="textMuted">
          {estimate && estimate.entries > 0
            ? `Picks the most photo-worthy moments from ${estimate.entries} ${estimate.entries === 1 ? 'memory' : 'memories'}, spread across the whole period.`
            : 'Picks moments spread across the whole period.'}
        </Text>
      </Section>

      <Section label="MAKE IT YOURS">
        <TextField
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder={KIND_TITLES[kind]}
          maxLength={60}
        />
        <Toggle
          label="Music"
          hint="Soft piano, composed on your device for this film"
          value={music}
          onChange={setMusic}
        />
        {paired && kind !== 'PERSONAL' && couple.profile.startDate ? (
          <Toggle
            label="Show how long you’ve been together"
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
              ? 'Opening your memories…'
              : p?.phase === 'music'
                ? 'Composing your music…'
                : p?.phase === 'finishing'
                  ? 'Wrapping it up…'
                  : `Filming… ${Math.round(fraction * 100)}%`}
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
            Keep this tab open while your film is being made.
          </Text>
          <Button
            label="Cancel"
            variant="secondary"
            onPress={() => (signal.current.aborted = true)}
          />
        </Card>
      ) : film ? (
        <Card>
          <Text variant="heading">Your film is ready 💞</Text>
          <VideoPlayer
            uri={film.url}
            aspectRatio={film.width / film.height}
            label="Your memory film"
          />
          <Text color="textMuted">
            {mmss(film.duration)} · made from {film.memoryCount}{' '}
            {film.memoryCount === 1 ? 'memory' : 'memories'} ·{' '}
            {film.mimeType === 'video/mp4' ? 'MP4' : 'WebM'}
            {film.hasAudio ? '' : ' · no music (this browser can’t encode audio)'}
          </Text>
          {film.unreadable || film.skippedPhotos ? (
            <Text variant="caption" color="textMuted">
              {film.unreadable
                ? `${film.unreadable} ${film.unreadable === 1 ? 'entry' : 'entries'} couldn’t be opened on this device and ${film.unreadable === 1 ? 'was' : 'were'} left out. `
                : ''}
              {film.skippedPhotos
                ? `${film.skippedPhotos} ${film.skippedPhotos === 1 ? 'photo' : 'photos'} couldn’t be loaded.`
                : ''}
            </Text>
          ) : null}
          <Button
            label="Download"
            onPress={() =>
              saveFile(film.bytes, film.filename, film.mimeType).catch(() => undefined)
            }
          />
          <Text variant="caption" color="textMuted">
            The video isn’t encrypted — keep it somewhere private.
          </Text>
        </Card>
      ) : null}

      <Button
        label={film ? 'Make another film' : 'Make our film 🎬'}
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
  const film = id === 'film';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      aria-checked={selected}
      accessibilityLabel={film ? 'Warm film style' : 'Polaroid style'}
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
      <Text variant="bodyStrong">{film ? 'Warm film' : 'Polaroid'}</Text>
      <Text variant="caption" color="textMuted" center>
        {film ? 'Full-screen photos, slow camera moves' : 'Framed photos on a soft backdrop'}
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
