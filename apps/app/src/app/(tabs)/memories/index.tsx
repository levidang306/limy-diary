import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card } from '@/components/card';
import { CollageTile } from '@/components/collage-tile';
import { EmptyState } from '@/components/empty-state';
import { EntryCard } from '@/components/entry-card';
import { ListScreen } from '@/components/list-screen';
import { Notice } from '@/components/notice';
import { Segmented } from '@/components/segmented';
import { Text } from '@/components/text';
import { useCouple } from '@/couple/couple-store';
import {
  useDiary,
  type DiaryEntry,
  type ListScope,
  type TimelineBucket,
} from '@/diary/diary-store';
import { useI18n, type Locale } from '@/i18n';
import { ApiError } from '@/lib/api';
import { formatDay, fromDay, monthRange, today } from '@/lib/dates';
import { usePublicConfig } from '@/lib/public-config';
import { fonts, radii, spacing, useTheme } from '@/theme';
import { toggleState } from '@/lib/a11y';

type Zoom = 'day' | 'month' | 'year';
type Row =
  | { key: string; kind: 'heading'; label: string }
  | { key: string; kind: 'entry'; entry: DiaryEntry }
  | { key: string; kind: 'tiles'; heading?: string; buckets: TimelineBucket[] };

/** "tháng 3" → "Tháng 3" (Vietnamese month names are lowercase). */
const capitalize = (s: string, locale: Locale) =>
  s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);

/**
 * The memory timeline: a polaroid wall by month or year, or the day-by-day feed. Everything is
 * decrypted on this device; the server only knows dates and counts.
 */
export default function MemoriesScreen() {
  const films = usePublicConfig().features.memoryFilms;
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const couple = useCouple();
  const diary = useDiary();
  const { width } = useWindowDimensions();
  const counts = (b: TimelineBucket) =>
    b.photoCount
      ? `${t('common.count.entries', { count: b.entryCount })} · ${t('common.count.photos', { count: b.photoCount })}`
      : t('common.count.entries', { count: b.entryCount });
  const inSpace = couple.status === 'active' || couple.status === 'waitingForKey';

  const [zoom, setZoom] = useState<Zoom>('month');
  const [filter, setFilter] = useState<ListScope>('ALL');
  const scope: ListScope = inSpace ? filter : 'PERSONAL';
  const [anchor, setAnchor] = useState<string | null>(null);
  const [yearFocus, setYearFocus] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DiaryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Month / year wall.
  const [buckets, setBuckets] = useState<TimelineBucket[] | null>(null);
  useEffect(() => {
    if (zoom === 'day') return;
    let cancelled = false;
    diary.timelineSummary(scope, zoom).then(
      (b) => {
        if (cancelled) return;
        setBuckets(b);
        setError(null);
      },
      (e) =>
        !cancelled &&
        setError(e instanceof ApiError ? e.message : t('memories.timeline.loadError')),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch on cache changes only
  }, [zoom, scope, diary.version]);

  // Day feed (paged).
  const [feed, setFeed] = useState<{
    items: DiaryEntry[];
    cursor: string | null;
    done: boolean;
  } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    if (zoom !== 'day') return;
    let cancelled = false;
    diary.listPage({ scope, to: anchor ?? undefined }).then(
      (p) => {
        if (cancelled) return;
        setFeed({ items: p.items, cursor: p.nextCursor, done: !p.nextCursor });
        setError(null);
      },
      (e) =>
        !cancelled &&
        setError(e instanceof ApiError ? e.message : t('memories.timeline.loadError')),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch on cache changes only
  }, [zoom, scope, anchor, diary.version]);

  async function loadMore() {
    if (!feed || feed.done || loadingMore || !feed.cursor) return;
    setLoadingMore(true);
    try {
      const p = await diary.listPage({ scope, to: anchor ?? undefined, cursor: feed.cursor });
      setFeed((f) => ({
        items: [...(f?.items ?? []), ...p.items],
        cursor: p.nextCursor,
        done: !p.nextCursor,
      }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('memories.timeline.loadMoreError'));
    } finally {
      setLoadingMore(false);
    }
  }

  // On-device search.
  useEffect(() => {
    if (!query.trim()) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      diary.search(query, scope).then(
        (r) => !cancelled && setResults(r),
        () => undefined,
      );
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, scope, diary]);
  const searching = query.trim().length > 0;

  const columns = width >= 900 ? 3 : 2;
  const monthName = (period: string) =>
    capitalize(
      new Intl.DateTimeFormat(locale, { month: 'long' }).format(fromDay(`${period}-01`)),
      locale,
    );
  const monthYear = (period: string) =>
    capitalize(
      new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
        fromDay(`${period}-01`),
      ),
      locale,
    );

  const rows: Row[] = useMemo(() => {
    if (searching) return (results ?? []).map((e) => ({ key: e.id, kind: 'entry', entry: e }));
    if (zoom === 'day') {
      const out: Row[] = [];
      let month = '';
      for (const e of feed?.items ?? []) {
        const m = e.occurredOn.slice(0, 7);
        if (m !== month) {
          month = m;
          out.push({ key: `h-${m}`, kind: 'heading', label: monthYear(m) });
        }
        out.push({ key: e.id, kind: 'entry', entry: e });
      }
      return out;
    }
    if (zoom === 'year') {
      return buckets?.length ? [{ key: 'years', kind: 'tiles', buckets }] : [];
    }
    const byYear = new Map<string, TimelineBucket[]>();
    for (const b of buckets ?? []) {
      const y = b.period.slice(0, 4);
      if (yearFocus && y !== yearFocus) continue;
      byYear.set(y, [...(byYear.get(y) ?? []), b]);
    }
    return [...byYear].map(([y, list]) => ({
      key: `y-${y}`,
      kind: 'tiles',
      heading: y,
      buckets: list,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- formatters depend on locale only
  }, [searching, results, zoom, feed, buckets, yearFocus, locale]);

  function openBucket(b: TimelineBucket) {
    if (b.period.length === 4) {
      setYearFocus(b.period);
      setZoom('month');
    } else {
      setAnchor(b.lastDay);
      setZoom('day');
    }
  }

  function jumpTo(day: string) {
    setPicking(false);
    setQuery('');
    setResults(null);
    setAnchor(day === today() ? null : day);
    setZoom('day');
  }

  const loading = !searching && !error && (zoom === 'day' ? feed === null : buckets === null);

  const header = (
    <>
      <Segmented
        options={[
          { value: 'day', label: t('memories.timeline.zoom.day') },
          { value: 'month', label: t('memories.timeline.zoom.month') },
          { value: 'year', label: t('memories.timeline.zoom.year') },
        ]}
        value={zoom}
        onChange={(z) => {
          setZoom(z);
          if (z !== 'month') setYearFocus(null);
        }}
      />
      {inSpace ? (
        <Segmented
          options={[
            { value: 'ALL', label: t('memories.timeline.filter.all') },
            { value: 'PERSONAL', label: t('memories.timeline.filter.mine') },
            { value: 'SHARED', label: t('memories.timeline.filter.ours') },
          ]}
          value={filter}
          onChange={setFilter}
        />
      ) : null}
      <View style={styles.tools}>
        <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text color="textMuted">⌕</Text>
          <TextInput
            value={query}
            onChangeText={(q) => {
              setQuery(q);
              if (!q.trim()) setResults(null);
            }}
            placeholder={t('memories.timeline.search')}
            placeholderTextColor={c.textMuted}
            accessibilityLabel={t('memories.timeline.search')}
            style={[styles.searchInput, { color: c.text, fontFamily: fonts.sans }]}
          />
        </View>
        <Pressable
          onPress={() => setPicking((p) => !p)}
          accessibilityRole="button"
          accessibilityLabel={t('memories.timeline.jumpA11y')}
          aria-expanded={picking}
          style={[
            styles.jump,
            { backgroundColor: picking ? c.primarySoft : c.surface, borderColor: c.border },
          ]}
        >
          <Text variant="label" color="primary">
            {t('memories.timeline.jump')}
          </Text>
        </Pressable>
        {films ? (
          <Pressable
            onPress={() => router.push('/memories/film')}
            accessibilityRole="button"
            accessibilityLabel={t('memories.timeline.filmA11y')}
            style={[styles.jump, { backgroundColor: c.surface, borderColor: c.border }]}
          >
            <Text variant="label" color="primary">
              {t('memories.timeline.film')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {picking ? <JumpPicker scope={scope} onPick={jumpTo} /> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {searching ? (
        <Text variant="caption" color="textMuted">
          {results === null
            ? t('memories.timeline.searching')
            : t('memories.timeline.searched', {
                results: t('common.count.results', { count: results.length }),
              })}
        </Text>
      ) : null}
      {!searching && zoom === 'day' && anchor ? (
        <Notice>
          <Text>
            {t('memories.timeline.fromDay', {
              date: formatDay(anchor, locale, { day: 'numeric', month: 'long', year: 'numeric' }),
            })}
            <Text
              color="primary"
              variant="bodyStrong"
              style={{ textDecorationLine: 'underline' }}
              onPress={() => setAnchor(null)}
              accessibilityRole="button"
            >
              {t('memories.timeline.backToToday')}
            </Text>
          </Text>
        </Notice>
      ) : null}
      {!searching && zoom === 'month' && yearFocus ? (
        <Notice>
          <Text>
            {yearFocus} ·{' '}
            <Text
              color="primary"
              variant="bodyStrong"
              style={{ textDecorationLine: 'underline' }}
              onPress={() => setYearFocus(null)}
              accessibilityRole="button"
            >
              {t('memories.timeline.allYears')}
            </Text>
          </Text>
        </Notice>
      ) : null}
      {loading ? <Text color="textMuted">{t('memories.keepsake.opening')}</Text> : null}
    </>
  );

  return (
    <ListScreen
      title={t('common.nav.memories')}
      subtitle={
        scope === 'SHARED'
          ? t('memories.timeline.subtitle.shared')
          : scope === 'PERSONAL'
            ? t('memories.timeline.subtitle.personal')
            : t('memories.timeline.subtitle.all')
      }
      header={header}
      data={rows}
      keyExtractor={(r) => r.key}
      onEndReached={zoom === 'day' && !searching ? loadMore : undefined}
      renderItem={({ item }) => {
        if (item.kind === 'heading') {
          return (
            <Text variant="heading" style={{ marginTop: spacing.sm }}>
              {item.label}
            </Text>
          );
        }
        if (item.kind === 'entry') return <EntryCard entry={item.entry} />;
        return (
          <View style={{ gap: spacing.md }}>
            {item.heading ? <Text variant="heading">{item.heading}</Text> : null}
            <View style={styles.grid}>
              {item.buckets.map((b) => {
                const isYear = b.period.length === 4;
                const label = isYear ? b.period : monthName(b.period);
                return (
                  <View
                    key={b.period}
                    style={[styles.cell, { width: `${100 / columns}%` as `${number}%` }]}
                  >
                    <CollageTile
                      label={label}
                      detail={counts(b)}
                      covers={b.covers}
                      onPress={() => openBucket(b)}
                      accessibilityLabel={`${isYear ? label : monthYear(b.period)}, ${counts(b)}`}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        );
      }}
      empty={
        loading || error ? null : searching ? (
          results ? (
            <Text color="textMuted" center>
              {t('memories.timeline.noMatch', { query: query.trim() })}
            </Text>
          ) : null
        ) : (
          <EmptyState
            emoji="🎞️"
            title={
              anchor ? t('memories.timeline.emptyBefore.title') : t('memories.timeline.empty.title')
            }
            body={
              anchor ? t('memories.timeline.emptyBefore.body') : t('memories.timeline.empty.body')
            }
          >
            {anchor ? null : (
              <Button
                label={t('memories.timeline.empty.write')}
                variant="secondary"
                onPress={() => router.push('/diary/write')}
              />
            )}
          </EmptyState>
        )
      }
      footer={
        zoom === 'day' && !searching && feed && !feed.done ? (
          <View style={styles.footer}>
            {loadingMore ? (
              <ActivityIndicator color={c.primary} />
            ) : (
              <Button
                label={t('memories.timeline.loadOlder')}
                variant="secondary"
                onPress={loadMore}
              />
            )}
          </View>
        ) : null
      }
    />
  );
}

/** Calendar with dots on days that have memories, plus quick year chips. */
function JumpPicker({ scope, onPick }: { scope: ListScope; onPick: (day: string) => void }) {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const diary = useDiary();
  const now = new Date();
  const [cal, setCal] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [years, setYears] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    diary.timelineSummary(scope, 'year').then(
      (b) => !cancelled && setYears(b.map((x) => x.period)),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [diary, scope]);

  useEffect(() => {
    let cancelled = false;
    const { from, to } = monthRange(cal.y, cal.m);
    diary.daysWithEntries(from, to, scope).then(
      (d) => !cancelled && setMarked(d),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [diary, scope, cal.y, cal.m]);

  return (
    <Card>
      {years.length > 1 ? (
        <View style={styles.years} accessibilityLabel={t('memories.timeline.yearsA11y')}>
          {years.map((y) => {
            const active = Number(y) === cal.y;
            return (
              <Pressable
                key={y}
                onPress={() =>
                  setCal({ y: Number(y), m: Number(y) === now.getFullYear() ? now.getMonth() : 11 })
                }
                accessibilityRole="button"
                {...toggleState(active)}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? c.primary : c.border,
                    backgroundColor: active ? c.primarySoft : c.surface,
                  },
                ]}
              >
                <Text variant="label" color={active ? 'primary' : 'textMuted'}>
                  {y}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <Calendar
        year={cal.y}
        month={cal.m}
        selected={null}
        marked={marked}
        locale={locale}
        onChangeMonth={(y, m) => setCal({ y, m })}
        onSelect={onPick}
      />
      <Text variant="caption" color="textMuted" center>
        {t('memories.timeline.pickHint')}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
  },
  searchInput: {
    flex: 1,
    paddingVertical: spacing.md,
    fontSize: 16,
    outlineStyle: 'none',
  } as never,
  jump: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    minHeight: 46,
    justifyContent: 'center',
  },
  // Padded cells instead of space-between, so a short last row stays left-aligned.
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.sm / 2 },
  cell: { paddingHorizontal: spacing.sm / 2, paddingBottom: spacing.md },
  footer: { paddingVertical: spacing.lg },
  years: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  chip: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
});
