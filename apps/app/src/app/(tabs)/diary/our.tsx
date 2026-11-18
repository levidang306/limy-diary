import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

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
import { useCouple } from '@/couple/couple-store';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';
import { ApiError } from '@/lib/api';
import { formatDay, monthRange, today } from '@/lib/dates';
import { spacing } from '@/theme';

/** Shared memories in the couple space — written by either of you, readable by both. */
export default function OurDiaryScreen() {
  const { user } = useAuth();
  const couple = useCouple();
  const diary = useDiary();
  const now = new Date();
  const [cal, setCal] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState<string | null>(null);
  const [entries, setEntries] = useState<DiaryEntry[] | null>(null);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const inSpace = couple.status === 'active' || couple.status === 'waitingForKey';

  useEffect(() => {
    if (!inSpace) return;
    let cancelled = false;
    const { from, to } = monthRange(cal.y, cal.m);
    Promise.all([
      diary.listRange(from, to, 'SHARED'),
      diary.daysWithEntries(from, to, 'SHARED'),
    ]).then(
      ([list, days]) => {
        if (cancelled) return;
        setEntries(list);
        setMarked(days);
        setError(null);
      },
      (e) =>
        !cancelled &&
        setError(e instanceof ApiError ? e.message : 'Could not load your shared memories.'),
    );
    return () => {
      cancelled = true;
    };
  }, [cal.y, cal.m, diary, diary.version, inSpace]);

  const shown = useMemo(
    () => (entries ?? []).filter((e) => (selected ? e.occurredOn === selected : true)),
    [entries, selected],
  );
  const partner = couple.partner?.displayName;

  return (
    <Screen
      title="Our Diary"
      subtitle={
        partner ? `Shared between you and ${partner} 💞` : 'Shared between the two of you 💞'
      }
    >
      <Segmented
        options={[
          { value: 'mine', label: 'Mine' },
          { value: 'ours', label: 'Ours' },
        ]}
        value="ours"
        onChange={(v) => {
          if (v !== 'mine') return;
          if (Platform.OS !== 'web' && router.canGoBack()) router.back();
          else router.replace('/diary');
        }}
      />

      {couple.status === 'loading' ? <Text color="textMuted">Opening…</Text> : null}
      {couple.status === 'none' || couple.status === 'error' ? (
        <EmptyState
          emoji="💌"
          title="Just you for now"
          body="Invite your partner to start a shared diary — memories you share appear here for both of you, with reactions and little notes."
        >
          <Button
            label="Invite your partner"
            variant="secondary"
            onPress={() => router.push('/profile/couple')}
          />
        </EmptyState>
      ) : null}
      {couple.status === 'waitingForKey' ? (
        <Notice>
          Your shared memories are locked on this device until your partner shares the couple key
          with you again. They’ll see a prompt in their app.
        </Notice>
      ) : null}

      {inSpace ? (
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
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
            {couple.status === 'active' ? (
              <Button
                label="Share a memory"
                onPress={() => router.push(`/diary/write?scope=shared&date=${selected ?? today()}`)}
              />
            ) : null}
          </View>

          {entries === null && !error ? <Text color="textMuted">Loading…</Text> : null}
          {entries !== null && shown.length === 0 ? (
            <EmptyState
              emoji={selected ? '🌙' : '💞'}
              title={selected ? 'Nothing shared that day' : 'No shared memories yet'}
              body={
                partner
                  ? `Write one together, or share an entry from your own diary with ${partner}.`
                  : 'Once your partner joins, memories you share appear here for both of you.'
              }
            />
          ) : null}
          {shown.map((e) => (
            <EntryCard key={e.id} entry={e} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
});
