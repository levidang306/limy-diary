import { BookCancelledError, type TemplateId } from '@limy/pdf';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card } from '@/components/card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useCouple } from '@/couple/couple-store';
import { useDiary, type TimelineBucket } from '@/diary/diary-store';
import { ApiError } from '@/lib/api';
import { formatDay, fromDay, today } from '@/lib/dates';
import {
  KIND_TITLES,
  makeMemoryBook,
  type BookKind,
  type BookPeriod,
  type BookStage,
  type MadeBook,
} from '@/lib/memory-book';
import { clearSavedPdfs, savePdf } from '@/lib/save-file';
import { radii, spacing, useTheme } from '@/theme';

type PeriodType = BookPeriod['type'];

const KIND_INFO: Record<BookKind, { emoji: string; body: string }> = {
  ALL: { emoji: '💞', body: 'Your own diary and your shared memories, together.' },
  SHARED: { emoji: '💌', body: 'Only the memories you share with each other.' },
  PERSONAL: { emoji: '🔒', body: 'Just your personal diary.' },
};

/** "Export our journey": a memory book PDF made on this device (PRD §5.8). */
export default function ExportScreen() {
  const { c } = useTheme();
  const { user } = useAuth();
  const couple = useCouple();
  const diary = useDiary();
  const locale = user?.locale ?? 'en';
  const paired = couple.status === 'active' && !!couple.partner;
  const kinds: BookKind[] = paired ? ['ALL', 'SHARED', 'PERSONAL'] : ['PERSONAL'];

  const [kind, setKind] = useState<BookKind>(paired ? 'ALL' : 'PERSONAL');
  const effectiveKind = kinds.includes(kind) ? kind : 'PERSONAL';
  const [periodType, setPeriodType] = useState<PeriodType>('all');
  const [year, setYear] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [range, setRange] = useState<{ from: string; to: string }>(() => ({
    from: `${today().slice(0, 4)}-01-01`,
    to: today(),
  }));
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [template, setTemplate] = useState<TemplateId>('polaroid');
  const [title, setTitle] = useState('');
  const [dedication, setDedication] = useState('');
  const [includePhotos, setIncludePhotos] = useState(true);
  const [showDuration, setShowDuration] = useState(true);

  const [stage, setStage] = useState<BookStage | null>(null);
  const [book, setBook] = useState<MadeBook | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signal = useRef({ aborted: false });

  // Months/years that have memories (for the pickers and the size estimate).
  const [months, setMonths] = useState<TimelineBucket[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    diary.timelineSummary(effectiveKind, 'month').then(
      (b) => !cancelled && setMonths(b),
      () => !cancelled && setMonths([]),
    );
    return () => {
      cancelled = true;
    };
  }, [diary, effectiveKind]);
  const years = useMemo(
    () => [...new Set((months ?? []).map((b) => b.period.slice(0, 4)))],
    [months],
  );
  const selectedYear = year && years.includes(year) ? year : (years[0] ?? null);
  const selectedMonth =
    month && months?.some((b) => b.period === month) ? month : (months?.[0]?.period ?? null);

  const period = useMemo<BookPeriod | null>(
    () =>
      periodType === 'all'
        ? { type: 'all' }
        : periodType === 'year'
          ? selectedYear
            ? { type: 'year', year: selectedYear }
            : null
          : periodType === 'month'
            ? selectedMonth
              ? { type: 'month', month: selectedMonth }
              : null
            : range.from <= range.to
              ? { type: 'range', from: range.from, to: range.to }
              : null,
    [periodType, selectedYear, selectedMonth, range.from, range.to],
  );

  const estimate = useMemo(() => {
    if (!months || !period || period.type === 'range') return null;
    const inPeriod = months.filter((b) =>
      period.type === 'all'
        ? true
        : period.type === 'year'
          ? b.period.startsWith(period.year)
          : b.period === period.month,
    );
    return {
      entries: inPeriod.reduce((n, b) => n + b.entryCount, 0),
      photos: inPeriod.reduce((n, b) => n + b.photoCount, 0),
    };
  }, [months, period]);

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

      <Section label="WHAT GOES IN">
        {kinds.map((k) => (
          <Choice
            key={k}
            selected={effectiveKind === k}
            onPress={() => setKind(k)}
            emoji={KIND_INFO[k].emoji}
            title={KIND_TITLES[k]}
            body={KIND_INFO[k].body}
          />
        ))}
        {!paired ? (
          <Text variant="caption" color="textMuted">
            Invite your partner to make books of your shared memories too.
          </Text>
        ) : null}
      </Section>

      <Section label="PERIOD">
        <Segmented
          options={[
            { value: 'all', label: 'All time' },
            { value: 'year', label: 'A year' },
            { value: 'month', label: 'A month' },
            { value: 'range', label: 'Dates' },
          ]}
          value={periodType}
          onChange={(v) => {
            setPeriodType(v);
            setPicking(null);
          }}
        />
        {periodType === 'year' ? (
          <Chips
            items={years.map((y) => ({ value: y, label: y }))}
            value={selectedYear}
            onChange={setYear}
            empty={months ? 'No memories yet.' : 'Loading…'}
          />
        ) : null}
        {periodType === 'month' ? (
          <Chips
            items={(months ?? []).map((b) => ({
              value: b.period,
              label: new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(
                fromDay(`${b.period}-01`),
              ),
            }))}
            value={selectedMonth}
            onChange={setMonth}
            empty={months ? 'No memories yet.' : 'Loading…'}
          />
        ) : null}
        {periodType === 'range' ? (
          <>
            <View style={styles.row}>
              {(['from', 'to'] as const).map((side) => (
                <Pressable
                  key={side}
                  onPress={() => setPicking((p) => (p === side ? null : side))}
                  accessibilityRole="button"
                  accessibilityLabel={`${side === 'from' ? 'From' : 'To'} ${range[side]}`}
                  style={[
                    styles.dateBox,
                    {
                      borderColor: picking === side ? c.primary : c.border,
                      backgroundColor: c.surface,
                    },
                  ]}
                >
                  <Text variant="label" color="textMuted">
                    {side === 'from' ? 'FROM' : 'TO'}
                  </Text>
                  <Text variant="bodyStrong">
                    {formatDay(range[side], locale, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>
                </Pressable>
              ))}
            </View>
            {picking ? (
              <Card>
                <Calendar
                  year={fromDay(range[picking]).getFullYear()}
                  month={fromDay(range[picking]).getMonth()}
                  selected={range[picking]}
                  locale={locale}
                  onChangeMonth={(y, m) =>
                    setRange((r) => ({
                      ...r,
                      [picking]: `${y}-${String(m + 1).padStart(2, '0')}-${picking === 'from' ? '01' : String(new Date(y, m + 1, 0).getDate()).padStart(2, '0')}`,
                    }))
                  }
                  onSelect={(d) => {
                    setRange((r) => ({ ...r, [picking]: d }));
                    setPicking(null);
                  }}
                />
              </Card>
            ) : null}
            {range.from > range.to ? (
              <Text variant="caption" color="danger">
                The start date is after the end date.
              </Text>
            ) : null}
          </>
        ) : null}
        {estimate ? (
          <Text variant="caption" color="textMuted">
            {estimate.entries} {estimate.entries === 1 ? 'memory' : 'memories'}
            {includePhotos && estimate.photos
              ? ` · ${estimate.photos} ${estimate.photos === 1 ? 'photo' : 'photos'}`
              : ''}
          </Text>
        ) : null}
      </Section>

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
    </Screen>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      {children}
    </View>
  );
}

function Choice(props: {
  selected: boolean;
  onPress: () => void;
  emoji: string;
  title: string;
  body: string;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: props.selected }}
      accessibilityLabel={`${props.title}. ${props.body}`}
      style={[
        styles.choice,
        {
          borderColor: props.selected ? c.primary : c.border,
          backgroundColor: props.selected ? c.primarySoft : c.surface,
        },
      ]}
    >
      <Text style={{ fontSize: 22, lineHeight: 28 }}>{props.emoji}</Text>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{props.title}</Text>
        <Text variant="caption" color="textMuted">
          {props.body}
        </Text>
      </View>
    </Pressable>
  );
}

function Chips(props: {
  items: { value: string; label: string }[];
  value: string | null;
  onChange: (v: string) => void;
  empty: string;
}) {
  const { c } = useTheme();
  if (props.items.length === 0)
    return (
      <Text variant="caption" color="textMuted">
        {props.empty}
      </Text>
    );
  return (
    <View style={styles.chips}>
      {props.items.map((i) => {
        const on = i.value === props.value;
        return (
          <Pressable
            key={i.value}
            onPress={() => props.onChange(i.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[
              styles.chip,
              {
                borderColor: on ? c.primary : c.border,
                backgroundColor: on ? c.primarySoft : c.surface,
              },
            ]}
          >
            <Text variant="label" color={on ? 'primary' : 'textMuted'}>
              {i.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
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
      accessibilityState={{ selected }}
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

function Toggle(props: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={styles.toggle}>
      <Text style={{ flex: 1 }}>{props.label}</Text>
      <Switch
        value={props.value}
        onValueChange={props.onChange}
        accessibilityLabel={props.label}
        trackColor={{ true: c.primary, false: c.surfaceMuted }}
        thumbColor={Platform.OS === 'ios' ? undefined : c.surface}
        {...(Platform.OS === 'web' ? { activeThumbColor: c.surface } : {})}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  dateBox: { flex: 1, borderWidth: 1, borderRadius: radii.md, padding: spacing.md, gap: 2 },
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
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  bar: { height: 8, borderRadius: radii.pill },
});
