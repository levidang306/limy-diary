import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';

import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { EntryCard } from '@/components/entry-card';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useDiary, type DiaryEntry, type LocalDraft } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/dates';

export default function Drafts() {
  const { t, locale } = useI18n();
  const diary = useDiary();
  const [server, setServer] = useState<DiaryEntry[] | null>(null);
  const [local, setLocal] = useState<LocalDraft[]>([]);

  useEffect(() => {
    let cancelled = false;
    diary.listLocalDrafts().then((l) => !cancelled && setLocal(l));
    diary.listDrafts().then(
      (s) => !cancelled && setServer(s),
      () => !cancelled && setServer([]), // offline: still show device drafts
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload on cache changes
  }, [diary.version]);

  const back = (
    <Pressable onPress={() => router.replace('/diary')} accessibilityRole="button" hitSlop={12}>
      <Text color="primary" variant="bodyStrong">
        {t('common.nav.diary')}
      </Text>
    </Pressable>
  );

  return (
    <Screen title={t('diary.drafts.title')} subtitle={t('diary.drafts.subtitle')} right={back}>
      {local.length > 0 ? (
        <>
          <Text variant="label" color="textMuted">
            {t('diary.drafts.onDevice')}
          </Text>
          {local.map((d) => (
            <Card
              key={d.id}
              onPress={() => router.push(`/diary/write?id=${d.id}`)}
              accessibilityLabel={t('diary.drafts.continueWriting')}
            >
              <Text variant="label" color="textMuted">
                {formatDay(d.occurredOn, locale).toUpperCase()}
              </Text>
              <Text variant="heading" numberOfLines={1}>
                {d.payload.title || d.payload.body.split('\n')[0] || t('diary.untitled')}
              </Text>
              <Text variant="caption" color="primary">
                {t('diary.drafts.tapToContinue')}
              </Text>
            </Card>
          ))}
        </>
      ) : null}
      {server && server.length > 0 ? (
        <>
          <Text variant="label" color="textMuted">
            {t('diary.drafts.saved')}
          </Text>
          {server.map((e) => (
            <EntryCard
              key={e.id}
              entry={e}
              onPress={() => router.push(`/diary/write?id=${e.id}`)}
            />
          ))}
        </>
      ) : null}
      {server !== null && server.length === 0 && local.length === 0 ? (
        <EmptyState
          emoji="✍️"
          title={t('diary.drafts.emptyTitle')}
          body={t('diary.drafts.emptyBody')}
        />
      ) : null}
    </Screen>
  );
}
