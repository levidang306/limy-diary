import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { EntryCard } from '@/components/entry-card';
import { Icon } from '@/components/icon';
import { ListScreen } from '@/components/list-screen';
import { Notice } from '@/components/notice';
import { Segmented } from '@/components/segmented';
import { SkeletonCard } from '@/components/skeleton';
import { Text } from '@/components/text';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { formatDay, monthRange, today } from '@/lib/dates';
import { fonts, radii, spacing, useTheme } from '@/theme';

export default function MyDiaryScreen() {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const diary = useDiary();
  const now = new Date();
  const [cal, setCal] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState<string | null>(null);
  const [entries, setEntries] = useState<DiaryEntry[] | null>(null);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DiaryEntry[] | null>(null);
  const [pending, setPending] = useState({ drafts: 0, local: 0 });
  const [error, setError] = useState<string | null>(null);

  // Month view: entries + calendar dots.
  useEffect(() => {
    let cancelled = false;
    const { from, to } = monthRange(cal.y, cal.m);
    Promise.all([diary.listRange(from, to), diary.daysWithEntries(from, to)]).then(
      ([list, days]) => {
        if (cancelled) return;
        setEntries(list);
        setMarked(days);
        setError(null);
      },
      (e) => !cancelled && setError(e instanceof ApiError ? e.message : t('diary.my.loadError')),
    );
    return () => {
      cancelled = true;
    };
  }, [cal.y, cal.m, diary, diary.version, t]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([diary.listDrafts(), diary.listLocalDrafts()]).then(
      ([drafts, local]) => !cancelled && setPending({ drafts: drafts.length, local: local.length }),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh on cache changes only
  }, [diary.version]);

  // Debounced on-device search.
  useEffect(() => {
    if (!query.trim()) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      diary.search(query).then(
        (r) => !cancelled && setResults(r),
        () => undefined,
      );
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, diary]);

  const shown = useMemo(
    () => (entries ?? []).filter((e) => (selected ? e.occurredOn === selected : true)),
    [entries, selected],
  );
  const searching = query.trim().length > 0;
  const listData = searching ? (results ?? []) : shown;

  const header = (
    <>
      <Segmented
        options={[
          { value: 'mine', label: t('diary.tabs.mine') },
          { value: 'ours', label: t('diary.tabs.ours') },
        ]}
        value="mine"
        onChange={(v) => v === 'ours' && router.push('/diary/our')}
      />

      <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Icon name="search" size={18} color={c.textMuted} />
        <TextInput
          value={query}
          onChangeText={(q) => {
            setQuery(q);
            if (!q.trim()) setResults(null);
          }}
          placeholder={t('diary.my.search')}
          placeholderTextColor={c.textMuted}
          accessibilityLabel={t('diary.my.search')}
          style={[styles.searchInput, { color: c.text, fontFamily: fonts.sans }]}
        />
      </View>

      {error ? <Notice tone="error">{error}</Notice> : null}

      {searching ? (
        <Text variant="caption" color="textMuted">
          {results === null
            ? t('diary.my.searching')
            : `${t('common.count.results', { count: results.length })} · ${t('diary.my.searchedOnDevice')}`}
        </Text>
      ) : (
        <>
          <Card>
            <Calendar
              year={cal.y}
              month={cal.m}
              selected={selected}
              marked={marked}
              locale={locale}
              onChangeMonth={(y, m) => {
                setCal({ y, m });
                setSelected(null);
              }}
              onSelect={(d) => setSelected((s) => (s === d ? null : d))}
            />
          </Card>

          {pending.drafts + pending.local > 0 ? (
            <Pressable onPress={() => router.push('/diary/drafts')} accessibilityRole="link">
              <Notice>
                <Text>
                  {pending.local > 0
                    ? `${t('diary.my.notUploaded', { count: pending.local })} · `
                    : ''}
                  {pending.drafts > 0
                    ? `${t('diary.my.drafts', { count: pending.drafts })} · `
                    : ''}
                  <Text color="primary" variant="bodyStrong">
                    {t('diary.my.openDrafts')}
                  </Text>
                </Text>
              </Notice>
            </Pressable>
          ) : null}

          <View style={styles.listHeader}>
            <Text variant="heading">
              {selected
                ? formatDay(selected, locale, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })
                : t('diary.thisMonth')}
            </Text>
            <Button
              label={t('common.nav.write')}
              onPress={() => router.push(`/diary/write?date=${selected ?? today()}`)}
            />
          </View>

          {entries === null && !error ? (
            <View style={{ gap: spacing.md }}>
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
            </View>
          ) : null}
        </>
      )}
    </>
  );

  return (
    <ListScreen
      title={t('common.nav.myDiary')}
      subtitle={t('diary.my.subtitle')}
      header={header}
      data={listData}
      keyExtractor={(e) => e.id}
      renderItem={({ item }) => <EntryCard entry={item} />}
      empty={
        searching || entries === null || error ? null : (
          <EmptyState
            title={selected ? t('diary.my.emptyDayTitle') : t('diary.my.emptyMonthTitle')}
            body={selected ? t('diary.my.emptyDayBody') : t('diary.my.emptyMonthBody')}
          />
        )
      }
      footer={
        searching ? null : (
          <Pressable
            onPress={() => router.push('/diary/trash')}
            accessibilityRole="link"
            style={{ paddingVertical: spacing.md }}
          >
            <Text variant="caption" color="textMuted" center>
              {t('diary.trash.title')}
            </Text>
          </Pressable>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  search: {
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
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
});
