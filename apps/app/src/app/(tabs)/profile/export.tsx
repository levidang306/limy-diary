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
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { kindTitle, makeMemoryBook, type BookStage, type MadeBook } from '@/lib/memory-book';
import { usePublicConfig } from '@/lib/public-config';
import { clearSavedPdfs, savePdf } from '@/lib/save-file';
import { radii, spacing, useTheme } from '@/theme';

/** "Export our journey": a memory book PDF made on this device (PRD §5.8). */
export default function ExportScreen() {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const couple = useCouple();
  const diary = useDiary();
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
    invite: t('memories.book.invite'),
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
          title: title.trim() || kindTitle(effectiveKind, locale),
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
        setError(t('memories.keepsake.empty'));
        return;
      }
      setBook(made);
      await savePdf(made.bytes, made.filename).catch(() => undefined);
    } catch (e) {
      if (e instanceof BookCancelledError) return;
      if (__DEV__) console.warn('Book failed', e);
      setError(e instanceof ApiError ? e.message : t('memories.book.failed'));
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
    <Screen title={t('memories.book.title')} subtitle={t('memories.book.subtitle')}>
      <Notice>
        {paired
          ? `${t('memories.book.privacy')} ${t('memories.book.privacyPaired')}`
          : t('memories.book.privacy')}
      </Notice>

      {sections}

      <Section label={t('memories.book.template')}>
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

      <Section label={t('memories.keepsake.makeItYours')}>
        <TextField
          label={t('memories.book.coverTitle')}
          value={title}
          onChangeText={setTitle}
          placeholder={kindTitle(effectiveKind, locale)}
          maxLength={80}
        />
        <TextField
          label={t('memories.book.dedication')}
          value={dedication}
          onChangeText={setDedication}
          placeholder={t('memories.book.dedicationPlaceholder')}
          multiline
          maxLength={600}
          style={{ minHeight: 80, textAlignVertical: 'top' }}
        />
        <Toggle
          label={t('memories.book.includePhotos')}
          value={includePhotos}
          onChange={setIncludePhotos}
        />
        {paired && effectiveKind !== 'PERSONAL' && couple.profile.startDate ? (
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
            {stage.stage === 'entries'
              ? t('memories.keepsake.opening')
              : stage.stage === 'saving'
                ? t('memories.book.stage.saving')
                : t('memories.book.stage.layout', {
                    done: stage.progress.entriesDone,
                    total: stage.progress.entriesTotal,
                  }) +
                  (stage.progress.photosTotal
                    ? t('memories.book.stage.layoutPhotos', {
                        done: stage.progress.photosDone,
                        total: stage.progress.photosTotal,
                      })
                    : '')}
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
            label={t('common.actions.cancel')}
            variant="secondary"
            onPress={() => {
              signal.current.aborted = true;
            }}
          />
        </Card>
      ) : book ? (
        <Card>
          <Text variant="heading">{t('memories.book.ready')}</Text>
          <Text color="textMuted">
            {[
              t('common.count.pages', { count: book.pageCount }),
              t('common.count.memories', { count: book.entryCount }),
              book.photoCount ? t('common.count.photos', { count: book.photoCount }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {book.unreadable || book.skippedPhotos ? (
            <Text variant="caption" color="textMuted">
              {[
                book.unreadable
                  ? t('memories.keepsake.unreadable', { count: book.unreadable })
                  : null,
                book.skippedPhotos
                  ? t('memories.keepsake.skippedPhotos', { count: book.skippedPhotos })
                  : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </Text>
          ) : null}
          <Button
            label={
              Platform.OS === 'web'
                ? t('memories.book.downloadAgain')
                : t('memories.book.shareOrSave')
            }
            onPress={() => savePdf(book.bytes, book.filename).catch(() => undefined)}
          />
          <Text variant="caption" color="textMuted">
            {t('memories.book.notEncrypted')}
          </Text>
        </Card>
      ) : null}

      <Button
        label={book ? t('memories.book.makeAnother') : t('memories.book.make')}
        variant={book ? 'secondary' : 'primary'}
        onPress={generate}
        disabled={busy || !period || estimate?.entries === 0}
        loading={busy}
      />
      {films ? (
        <Pressable onPress={() => router.push('/memories/film')} accessibilityRole="link">
          <Text color="primary" center>
            {t('memories.book.orFilm')}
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
  const { t } = useI18n();
  const polaroid = id === 'polaroid';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      aria-checked={selected}
      accessibilityLabel={t(`memories.book.templates.${id}.a11y` as const)}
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
      <Text variant="bodyStrong">{t(`memories.book.templates.${id}.name` as const)}</Text>
      <Text variant="caption" color="textMuted" center>
        {t(`memories.book.templates.${id}.body` as const)}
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
