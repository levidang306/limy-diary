import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { EntryCard } from '@/components/entry-card';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useDiary, type DiaryEntry, type LocalDraft } from '@/diary/diary-store';
import { formatDay } from '@/lib/dates';

export default function Drafts() {
  const { user } = useAuth();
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
        Diary
      </Text>
    </Pressable>
  );

  return (
    <Screen title="Drafts" subtitle="Unfinished entries. Only you can see them." right={back}>
      {local.length > 0 ? (
        <>
          <Text variant="label" color="textMuted">
            ON THIS DEVICE · NOT UPLOADED YET
          </Text>
          {local.map((d) => (
            <Card
              key={d.id}
              onPress={() => router.push(`/diary/write?id=${d.id}`)}
              accessibilityLabel="Continue writing"
            >
              <Text variant="label" color="textMuted">
                {formatDay(d.occurredOn, user?.locale).toUpperCase()}
              </Text>
              <Text variant="heading" numberOfLines={1}>
                {d.payload.title || d.payload.body.split('\n')[0] || 'Untitled'}
              </Text>
              <Text variant="caption" color="primary">
                Tap to continue and save
              </Text>
            </Card>
          ))}
        </>
      ) : null}
      {server && server.length > 0 ? (
        <>
          <Text variant="label" color="textMuted">
            SAVED DRAFTS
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
          title="No drafts"
          body="Use “Save as draft” when you want to finish an entry later."
        />
      ) : null}
    </Screen>
  );
}
