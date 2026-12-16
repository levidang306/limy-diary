import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { EntryCard } from '@/components/entry-card';
import { ListScreen } from '@/components/list-screen';
import { Notice } from '@/components/notice';
import { Segmented } from '@/components/segmented';
import { SkeletonCard } from '@/components/skeleton';
import { Text } from '@/components/text';
import { useCouple } from '@/couple/couple-store';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { formatDay, monthRange, today } from '@/lib/dates';
import { spacing } from '@/theme';

/** Shared memories in the couple space — written by either of you, readable by both. */
export default function OurDiaryScreen() {
  const { t, locale } = useI18n();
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
      (e) => !cancelled && setError(e instanceof ApiError ? e.message : t('diary.our.loadError')),
    );
    return () => {
      cancelled = true;
    };
  }, [cal.y, cal.m, diary, diary.version, inSpace, t]);

  const shown = useMemo(
    () => (entries ?? []).filter((e) => (selected ? e.occurredOn === selected : true)),
    [entries, selected],
  );
  const partner = couple.partner?.displayName;

  const header = (
    <>
      <Segmented
        options={[
          { value: 'mine', label: t('diary.tabs.mine') },
          { value: 'ours', label: t('diary.tabs.ours') },
        ]}
        value="ours"
        onChange={(v) => {
          if (v !== 'mine') return;
          if (Platform.OS !== 'web' && router.canGoBack()) router.back();
          else router.replace('/diary');
        }}
      />

      {couple.status === 'loading' ? <SkeletonCard lines={2} /> : null}
      {couple.status === 'none' || couple.status === 'error' ? (
        <EmptyState title={t('diary.our.aloneTitle')} body={t('diary.our.aloneBody')}>
          <Button
            label={t('diary.our.invite')}
            variant="secondary"
            onPress={() => router.push('/profile/couple')}
          />
        </EmptyState>
      ) : null}
      {couple.status === 'waitingForKey' ? <Notice>{t('diary.our.waitingForKey')}</Notice> : null}

      {inSpace ? (
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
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
            {couple.status === 'active' ? (
              <Button
                label={t('diary.our.shareMemory')}
                onPress={() => router.push(`/diary/write?scope=shared&date=${selected ?? today()}`)}
              />
            ) : null}
          </View>

          {entries === null && !error ? (
            <View style={{ gap: spacing.md }}>
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
            </View>
          ) : null}
        </>
      ) : null}
    </>
  );

  return (
    <ListScreen
      title={t('common.nav.ourDiary')}
      subtitle={
        partner ? t('diary.our.subtitleWithName', { name: partner }) : t('diary.our.subtitle')
      }
      header={header}
      data={inSpace ? shown : []}
      keyExtractor={(e) => e.id}
      renderItem={({ item }) => <EntryCard entry={item} />}
      empty={
        inSpace && entries !== null && !error ? (
          <EmptyState
            title={selected ? t('diary.our.emptyDayTitle') : t('diary.our.emptyTitle')}
            body={
              partner
                ? t('diary.our.emptyBodyWithName', { name: partner })
                : t('diary.our.emptyBody')
            }
          />
        ) : null
      }
    />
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
