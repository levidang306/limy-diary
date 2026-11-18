import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useCouple } from '@/couple/couple-store';
import { useDiary, type TimelineBucket } from '@/diary/diary-store';
import { formatDay, fromDay, today } from '@/lib/dates';
import { KIND_TITLES, type BookKind, type BookPeriod } from '@/lib/memory-book';
import { radii, spacing, useTheme } from '@/theme';

import { Calendar } from './calendar';
import { Card } from './card';
import { Segmented } from './segmented';
import { Text } from './text';

const KIND_INFO: Record<BookKind, { emoji: string; body: string }> = {
  ALL: { emoji: '💞', body: 'Your own diary and your shared memories, together.' },
  SHARED: { emoji: '💌', body: 'Only the memories you share with each other.' },
  PERSONAL: { emoji: '🔒', body: 'Just your personal diary.' },
};

/**
 * "What goes in" + "Period" for keepsakes (PDF books, memory films): state, the size estimate
 * from the timeline summary, and the UI for both sections.
 */
export function useScope(opts: { countPhotos: boolean; invite: string }) {
  const { c } = useTheme();
  const { user } = useAuth();
  const couple = useCouple();
  const diary = useDiary();
  const locale = user?.locale ?? 'en';
  const paired = couple.status === 'active' && !!couple.partner;
  const kinds: BookKind[] = paired ? ['ALL', 'SHARED', 'PERSONAL'] : ['PERSONAL'];

  // No fixed default: the couple space may still be loading on the first render.
  const [chosenKind, setKind] = useState<BookKind | null>(null);
  const kind: BookKind =
    chosenKind && kinds.includes(chosenKind) ? chosenKind : paired ? 'ALL' : 'PERSONAL';
  const [periodType, setPeriodType] = useState<BookPeriod['type']>('all');
  const [year, setYear] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [range, setRange] = useState(() => ({ from: `${today().slice(0, 4)}-01-01`, to: today() }));
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);

  // Months that have memories (for the pickers and the size estimate).
  const [months, setMonths] = useState<TimelineBucket[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    diary.timelineSummary(kind, 'month').then(
      (b) => !cancelled && setMonths(b),
      () => !cancelled && setMonths([]),
    );
    return () => {
      cancelled = true;
    };
  }, [diary, kind]);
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

  const sections = (
    <>
      <Section label="WHAT GOES IN">
        {kinds.map((k) => (
          <Choice
            key={k}
            selected={kind === k}
            onPress={() => setKind(k)}
            emoji={KIND_INFO[k].emoji}
            title={KIND_TITLES[k]}
            body={KIND_INFO[k].body}
          />
        ))}
        {!paired ? (
          <Text variant="caption" color="textMuted">
            {opts.invite}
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
                      [picking]: `${y}-${String(m + 1).padStart(2, '0')}-${
                        picking === 'from'
                          ? '01'
                          : String(new Date(y, m + 1, 0).getDate()).padStart(2, '0')
                      }`,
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
            {opts.countPhotos && estimate.photos
              ? ` · ${estimate.photos} ${estimate.photos === 1 ? 'photo' : 'photos'}`
              : ''}
          </Text>
        ) : null}
      </Section>
    </>
  );

  return { kind, period, estimate, paired, sections };
}

export function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      {children}
    </View>
  );
}

export function Choice(props: {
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
      aria-checked={props.selected}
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

export function Chips(props: {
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
            aria-checked={on}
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

export function Toggle(props: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Text>{props.label}</Text>
        {props.hint ? (
          <Text variant="caption" color="textMuted">
            {props.hint}
          </Text>
        ) : null}
      </View>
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
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
});
