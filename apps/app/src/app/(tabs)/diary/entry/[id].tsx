import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { moodEmoji } from '@/components/mood-picker';
import { Notice } from '@/components/notice';
import { EncryptedImage } from '@/components/photo-thumb';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useDiary } from '@/diary/diary-store';
import { ApiError } from '@/lib/api';
import { formatDay } from '@/lib/dates';
import { moods, spacing } from '@/theme';

export default function EntryView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const diary = useDiary();
  const [entry, setEntry] = useState(() => diary.get(id));
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    diary.fetchEntry(id).then(
      (e) => !cancelled && setEntry(e),
      (e) =>
        !cancelled &&
        setError(
          e instanceof ApiError && e.status === 404
            ? 'This entry no longer exists.'
            : 'Could not load this entry.',
        ),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh once per id
  }, [id]);

  async function remove() {
    setBusy(true);
    try {
      await diary.remove(id);
      router.replace('/diary');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete.');
      setBusy(false);
    }
  }

  const back = (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/diary'))}
      accessibilityRole="button"
      hitSlop={12}
    >
      <Text color="primary" variant="bodyStrong">
        Back
      </Text>
    </Pressable>
  );

  if (!entry) {
    return (
      <Screen title="Entry" right={back}>
        {error ? <Notice tone="error">{error}</Notice> : <Text color="textMuted">Opening…</Text>}
      </Screen>
    );
  }

  const mood = moods.find((m) => m.id === entry.payload?.mood);
  return (
    <Screen
      title={
        entry.payload?.title ||
        formatDay(entry.occurredOn, user?.locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })
      }
      right={back}
    >
      <View style={styles.meta}>
        <Text variant="label" color="textMuted">
          {formatDay(entry.occurredOn, user?.locale, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }).toUpperCase()}
        </Text>
        {mood ? (
          <Text variant="label" color="textMuted">
            {moodEmoji(mood.id)} {mood.label.toUpperCase()}
          </Text>
        ) : null}
        {entry.status === 'DRAFT' ? (
          <Text variant="label" color="primary">
            DRAFT
          </Text>
        ) : null}
      </View>
      {entry.deletedAt ? <Notice>This entry is in Recently deleted.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {entry.media.length ? (
        <View style={styles.photos}>
          {entry.media.map((m, i) => (
            <Pressable
              key={m.id}
              onPress={() => router.push(`/diary/photos/${entry.id}?i=${i}`)}
              accessibilityRole="button"
              accessibilityLabel={`Open photo ${i + 1} of ${entry.media.length}`}
              style={entry.media.length === 1 ? styles.single : styles.tile}
            >
              <EncryptedImage
                dek={entry.dek}
                media={m}
                variant={entry.media.length === 1 ? 'photo' : 'thumb'}
                style={StyleSheet.absoluteFill}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
      <Card>
        {entry.payload ? (
          <Text selectable style={{ lineHeight: 26 }}>
            {entry.payload.body}
          </Text>
        ) : (
          <Text color="textMuted">
            This entry can’t be opened on this device — it was encrypted with a different diary key.
          </Text>
        )}
      </Card>
      {!entry.deletedAt && entry.payload ? (
        <>
          <Button
            label="Edit"
            variant="secondary"
            onPress={() => router.push(`/diary/write?id=${entry.id}`)}
          />
          {confirming ? (
            <Card muted>
              <Text>Move this entry to Recently deleted? You can restore it for 30 days.</Text>
              <Button label="Delete" onPress={remove} loading={busy} />
              <Button label="Keep it" variant="secondary" onPress={() => setConfirming(false)} />
            </Card>
          ) : (
            <Pressable onPress={() => setConfirming(true)} accessibilityRole="button">
              <Text color="danger" center>
                Delete entry
              </Text>
            </Pressable>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: '31.5%', aspectRatio: 1 },
  single: { width: '100%', aspectRatio: 4 / 3 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
