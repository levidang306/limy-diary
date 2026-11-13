import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { EntryCard } from '@/components/entry-card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Text } from '@/components/text';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';
import { ApiError } from '@/lib/api';
import { formatDay, monthRange, today } from '@/lib/dates';
import { fonts, radii, spacing, useTheme } from '@/theme';

export default function MyDiaryScreen() {
  const { c } = useTheme();
  const { user } = useAuth();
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
      (e) =>
        !cancelled && setError(e instanceof ApiError ? e.message : 'Could not load your diary.'),
    );
    return () => {
      cancelled = true;
    };
    // `diary.version` refreshes after saves/deletes elsewhere.
  }, [cal.y, cal.m, diary, diary.version]);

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
    const t = setTimeout(() => {
      diary.search(query).then(
        (r) => !cancelled && setResults(r),
        () => undefined,
      );
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, diary]);

  const shown = useMemo(
    () => (entries ?? []).filter((e) => (selected ? e.occurredOn === selected : true)),
    [entries, selected],
  );
  const searching = query.trim().length > 0;

  return (
    <Screen title="My Diary" subtitle="Only you can read these 🔒">
      <Segmented
        options={[
          { value: 'mine', label: 'Mine' },
          { value: 'ours', label: 'Ours' },
        ]}
        value="mine"
        onChange={(v) => v === 'ours' && router.push('/diary/our')}
      />

      <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Text color="textMuted">⌕</Text>
        <TextInput
          value={query}
          onChangeText={(q) => {
            setQuery(q);
            if (!q.trim()) setResults(null);
          }}
          placeholder="Search your diary"
          placeholderTextColor={c.textMuted}
          accessibilityLabel="Search your diary"
          style={[styles.searchInput, { color: c.text, fontFamily: fonts.sans }]}
        />
      </View>

      {error ? <Notice tone="error">{error}</Notice> : null}

      {searching ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="caption" color="textMuted">
            {results === null
              ? 'Searching on this device…'
              : `${results.length} result${results.length === 1 ? '' : 's'} · searched on this device`}
          </Text>
          {results?.map((e) => (
            <EntryCard key={e.id} entry={e} />
          ))}
        </View>
      ) : (
        <>
          <Card>
            <Calendar
              year={cal.y}
              month={cal.m}
              selected={selected}
              marked={marked}
              locale={user?.locale}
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
                  {pending.local > 0 ? `${pending.local} not uploaded yet · ` : ''}
                  {pending.drafts > 0
                    ? `${pending.drafts} draft${pending.drafts === 1 ? '' : 's'} · `
                    : ''}
                  <Text color="primary" variant="bodyStrong">
                    Open drafts ›
                  </Text>
                </Text>
              </Notice>
            </Pressable>
          ) : null}

          <View style={styles.listHeader}>
            <Text variant="heading">
              {selected
                ? formatDay(selected, user?.locale, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })
                : 'This month'}
            </Text>
            <Button
              label="Write"
              onPress={() => router.push(`/diary/write?date=${selected ?? today()}`)}
            />
          </View>

          {entries === null && !error ? <Text color="textMuted">Loading…</Text> : null}
          {entries !== null && shown.length === 0 ? (
            <EmptyState
              emoji={selected ? '🌙' : '📖'}
              title={selected ? 'Nothing written that day' : 'A blank page'}
              body={
                selected
                  ? 'Want to write about it now?'
                  : 'Entries you write this month will gather here.'
              }
            />
          ) : null}
          {shown.map((e) => (
            <EntryCard key={e.id} entry={e} />
          ))}

          <Pressable onPress={() => router.push('/diary/trash')} accessibilityRole="link">
            <Text variant="caption" color="textMuted" center>
              Recently deleted
            </Text>
          </Pressable>
        </>
      )}
    </Screen>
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
