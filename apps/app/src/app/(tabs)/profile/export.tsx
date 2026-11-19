import { BookCancelledError, type TemplateId } from '@limy/pdf';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Notice } from '@/components/notice';
import { Section, Toggle, useScope } from '@/components/scope-picker';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useCouple } from '@/couple/couple-store';
import { useDiary } from '@/diary/diary-store';
import { ApiError } from '@/lib/api';
import { KIND_TITLES, makeMemoryBook, type BookStage, type MadeBook } from '@/lib/memory-book';
import { usePublicConfig } from '@/lib/public-config';
import { clearSavedPdfs, savePdf } from '@/lib/save-file';
import { radii, spacing, useTheme } from '@/theme';

/** "Export our journey": a memory book PDF made on this device (PRD §5.8). */
export default function ExportScreen() {
  const { c } = useTheme();
  const { user } = useAuth();
  const couple = useCouple();
  const diary = useDiary();
  const locale = user?.locale ?? 'en';
  const films = usePublicConfig().features.memoryFilms;
  const [includePhotos, setIncludePhotos] = useState(true);
  const {
    kind: effectiveKind,
    period,
    estimate,
    paired,
    sections,
  } = useScope({
    countPhotos: includePhotos,
    invite: 'Invite your partner to make books of your shared memories too.',
  });
  const [template, setTemplate] = useState<TemplateId>('polaroid');
  const [title, setTitle] = useState('');
  const [dedication, setDedication] = useState('');
  const [showDuration, setShowDuration] = useState(true);

  const [stage, setStage] = useState<BookStage | null>(null);
  const [book, setBook] = useState<MadeBook | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signal = useRef({ aborted: false });

  // Generated books are plaintext: drop them from memory/cache when leaving the screen.
  useEffect(() => {
    const s = signal.current;
    return () => {
      s.aborted = true;
      clearSavedPdfs();
    };
  }, []);

  async function generate() {
    if (!period || !user) return;
    signal.current = { aborted: false };
    setBook(null);
    setError(null);
    clearSavedPdfs();
    try {
      const made = await makeMemoryBook(
        {
          kind: effectiveKind,
          period,
          template,
          title: title.trim() || KIND_TITLES[effectiveKind],
          dedication,
          includePhotos,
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
      if (made.entryCount === 0) {
        setError('There are no memories in this period yet. Try another one.');
        return;
      }
      setBook(made);
      await savePdf(made.bytes, made.filename).catch(() => undefined);
    } catch (e) {
      if (e instanceof BookCancelledError) return;
      if (__DEV__) console.warn('Book failed', e);
      setError(
        e instanceof ApiError
          ? e.message
          : 'Something went wrong while making your book. Please try again.',
      );
    } finally {
      setStage(null);
    }
  }

  const busy = stage !== null;
  const fraction =
    stage?.stage === 'layout'
      ? (stage.progress.entriesDone + stage.progress.photosDone) /
        Math.max(1, stage.progress.entriesTotal + stage.progress.photosTotal)
      : stage?.stage === 'saving'
        ? 1
        : 0;

  return (
    <Screen title="Export our journey" subtitle="A memory book, made on your device">
      <Notice>
        {`Your book is made right here on this device from your encrypted diary — it never passes through Limy’s servers.${
          paired
            ? ' Only entries you can open are included, so your partner’s private diary never is.'
            : ''
        }`}
      </Notice>

      {sections}

      <Section label="TEMPLATE">
        <View style={styles.row}>
          <TemplateCard
            id="polaroid"
            selected={template === 'polaroid'}
            onPress={() => setTemplate('polaroid')}
          />
          <TemplateCard
            id="classic"
            selected={template === 'classic'}
            onPress={() => setTemplate('classic')}
          />
        </View>
      </Section>

      <Section label="MAKE IT YOURS">
        <TextField
          label="Cover title"
          value={title}
          onChangeText={setTitle}
          placeholder={KIND_TITLES[effectiveKind]}
          maxLength={80}
        />
        <TextField
          label="A message on the first page (optional)"
          value={dedication}
          onChangeText={setDedication}
          placeholder="For you — for every rainy Sunday…"
          multiline
          maxLength={600}
          style={{ minHeight: 80, textAlignVertical: 'top' }}
        />
        <Toggle label="Include photos" value={includePhotos} onChange={setIncludePhotos} />
        {paired && effectiveKind !== 'PERSONAL' && couple.profile.startDate ? (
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
            {stage.stage === 'entries'
              ? 'Opening your memories…'
              : stage.stage === 'saving'
                ? 'Putting the pages together…'
                : `Laying out ${stage.progress.entriesDone} of ${stage.progress.entriesTotal} memories${
                    stage.progress.photosTotal
                      ? ` · ${stage.progress.photosDone} of ${stage.progress.photosTotal} photos`
                      : ''
                  }`}
          </Text>
          <View style={[styles.track, { backgroundColor: c.surfaceMuted }]}>
            <View
              style={[
                styles.bar,
                { backgroundColor: c.primary, width: `${Math.round(fraction * 100)}%` },
              ]}
            />
          </View>
          <Button
            label="Cancel"
            variant="secondary"
            onPress={() => {
              signal.current.aborted = true;
            }}
          />
        </Card>
      ) : book ? (
        <Card>
          <Text variant="heading">Your book is ready 📚</Text>
          <Text color="textMuted">
            {book.pageCount} pages · {book.entryCount}{' '}
            {book.entryCount === 1 ? 'memory' : 'memories'}
            {book.photoCount ? ` · ${book.photoCount} photos` : ''}
          </Text>
          {book.unreadable || book.skippedPhotos ? (
            <Text variant="caption" color="textMuted">
              {book.unreadable
                ? `${book.unreadable} ${book.unreadable === 1 ? 'entry' : 'entries'} couldn’t be opened on this device and ${book.unreadable === 1 ? 'was' : 'were'} left out. `
                : ''}
              {book.skippedPhotos
                ? `${book.skippedPhotos} ${book.skippedPhotos === 1 ? 'photo' : 'photos'} couldn’t be loaded.`
                : ''}
            </Text>
          ) : null}
          <Button
            label={Platform.OS === 'web' ? 'Download again' : 'Share or save'}
            onPress={() => savePdf(book.bytes, book.filename).catch(() => undefined)}
          />
          <Text variant="caption" color="textMuted">
            The PDF isn’t encrypted — keep it somewhere private.
          </Text>
        </Card>
      ) : null}

      <Button
        label={book ? 'Make another book' : 'Make my book'}
        variant={book ? 'secondary' : 'primary'}
        onPress={generate}
        disabled={busy || !period || estimate?.entries === 0}
        loading={busy}
      />
      {films ? (
        <Pressable onPress={() => router.push('/memories/film')} accessibilityRole="link">
          <Text color="primary" center>
            Or make a memory film 🎬
          </Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}

/** Miniature page previews of the two templates. */
function TemplateCard({
  id,
  selected,
  onPress,
}: {
  id: TemplateId;
  selected: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const polaroid = id === 'polaroid';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      aria-checked={selected}
      accessibilityLabel={polaroid ? 'Polaroid template' : 'Classic template'}
      style={[
        styles.template,
        {
          borderColor: selected ? c.primary : c.border,
          backgroundColor: selected ? c.primarySoft : c.surface,
        },
      ]}
    >
      <View style={[styles.page, { backgroundColor: polaroid ? '#FFF8F1' : '#FFFFFF' }]}>
        {polaroid ? (
          <>
            <View style={styles.polaroidFrame}>
              <View style={[styles.photo, { backgroundColor: '#F2A7B5' }]} />
            </View>
            <View
              style={[
                styles.line,
                { width: '60%', alignSelf: 'center', backgroundColor: '#C8566E' },
              ]}
            />
            <View
              style={[
                styles.line,
                { width: '40%', alignSelf: 'center', backgroundColor: '#D9CBC4' },
              ]}
            />
          </>
        ) : (
          <>
            <View style={[styles.rule, { backgroundColor: '#8E3B4D' }]} />
            <View style={[styles.photo, { backgroundColor: '#C9B8D8', height: 44 }]} />
            <View style={[styles.line, { width: '70%', backgroundColor: '#222' }]} />
            <View style={[styles.line, { width: '45%', backgroundColor: '#BBB' }]} />
          </>
        )}
      </View>
      <Text variant="bodyStrong">{polaroid ? 'Polaroid' : 'Classic'}</Text>
      <Text variant="caption" color="textMuted" center>
        {polaroid ? 'Warm pages, framed photos' : 'Clean white pages'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  template: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  page: {
    width: 84,
    height: 118,
    borderRadius: 4,
    padding: 8,
    gap: 5,
    marginBottom: spacing.xs,
    shadowColor: '#3B2F2F',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  polaroidFrame: { backgroundColor: '#FFFFFF', padding: 4, paddingBottom: 10, borderRadius: 2 },
  photo: { height: 46, borderRadius: 1 },
  line: { height: 4, borderRadius: 2 },
  rule: { height: 2, width: '100%' },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  bar: { height: 8, borderRadius: radii.pill },
});
