import { TRASH_RETENTION_DAYS } from '@limy/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EntrySocial } from '@/components/entry-social';
import { moodEmoji, moodLabel } from '@/components/mood-picker';
import { Notice } from '@/components/notice';
import { EncryptedImage } from '@/components/photo-thumb';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useAuthorName, useCouple } from '@/couple/couple-store';
import { useDiary } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { formatDay } from '@/lib/dates';
import { moods, spacing } from '@/theme';

export default function EntryView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const diary = useDiary();
  const couple = useCouple();
  const authorName = useAuthorName();
  const [entry, setEntry] = useState(() => diary.get(id));
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<'delete' | 'share' | 'unshare' | null>(null);
  const [busy, setBusy] = useState(false);

  // Reactions and notes update the cached copy; pick those up.
  useEffect(() => {
    const cached = diary.get(id);
    if (cached) Promise.resolve().then(() => setEntry(cached));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follow cache changes
  }, [diary.version, id]);

  useEffect(() => {
    let cancelled = false;
    diary.fetchEntry(id).then(
      (e) => !cancelled && setEntry(e),
      (e) =>
        !cancelled &&
        setError(
          e instanceof ApiError && e.status === 404
            ? t('diary.entry.notFound')
            : t('diary.entry.loadError'),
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
      router.replace(entry?.scope === 'SHARED' ? '/diary/our' : '/diary');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('diary.entry.deleteError'));
      setBusy(false);
    }
  }

  async function changeSharing(to: 'share' | 'unshare') {
    setBusy(true);
    setError(null);
    try {
      setEntry(to === 'share' ? await diary.share(id) : await diary.unshare(id));
      setConfirming(null);
    } catch (e) {
      setError(
        e instanceof ApiError || e instanceof Error ? e.message : t('diary.entry.shareError'),
      );
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <Pressable
      onPress={() =>
        router.canGoBack()
          ? router.back()
          : router.replace(entry?.scope === 'SHARED' ? '/diary/our' : '/diary')
      }
      accessibilityRole="button"
      hitSlop={12}
    >
      <Text color="primary" variant="bodyStrong">
        {t('common.actions.back')}
      </Text>
    </Pressable>
  );

  if (!entry) {
    return (
      <Screen title={t('diary.entry.title')} right={back}>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <Text color="textMuted">{t('diary.opening')}</Text>
        )}
      </Screen>
    );
  }

  const mood = moods.find((m) => m.id === entry.payload?.mood);
  const mine = entry.authorId === user?.id;
  const shared = entry.scope === 'SHARED';
  const partnerName = couple.partner?.displayName ?? t('diary.entry.yourPartner');
  const canShare =
    mine && !shared && entry.status === 'PUBLISHED' && couple.status === 'active' && !!couple.csk;
  return (
    <Screen
      title={
        entry.payload?.title ||
        formatDay(entry.occurredOn, locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })
      }
      right={back}
    >
      <View style={styles.meta}>
        <Text variant="label" color="textMuted">
          {formatDay(entry.occurredOn, locale, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }).toUpperCase()}
        </Text>
        {mood ? (
          <Text variant="label" color="textMuted">
            {moodEmoji(mood.id)} {moodLabel(t, mood.id).toUpperCase()}
          </Text>
        ) : null}
        {entry.status === 'DRAFT' ? (
          <Text variant="label" color="primary">
            {t('diary.entry.draft')}
          </Text>
        ) : null}
        <Text variant="label" color={shared ? 'primary' : 'textMuted'}>
          {shared
            ? t('diary.entry.sharedBy', { name: authorName(entry.authorId).toUpperCase() })
            : t('diary.entry.onlyYou')}
        </Text>
      </View>
      {entry.deletedAt ? <Notice>{t('diary.entry.inTrash')}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {entry.media.length ? (
        <View style={styles.photos}>
          {entry.media.map((m, i) => (
            <Pressable
              key={m.id}
              onPress={() => router.push(`/diary/photos/${entry.id}?i=${i}`)}
              accessibilityRole="button"
              accessibilityLabel={t('diary.entry.openPhoto', {
                n: i + 1,
                total: entry.media.length,
              })}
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
            {shared ? t('diary.entry.sharedLocked') : t('diary.entry.privateLocked')}
          </Text>
        )}
      </Card>
      {shared && entry.status === 'PUBLISHED' && !entry.deletedAt && entry.payload ? (
        <EntrySocial entry={entry} />
      ) : null}
      {mine && !entry.deletedAt && entry.payload ? (
        <>
          <Button
            label={t('common.actions.edit')}
            variant="secondary"
            onPress={() => router.push(`/diary/write?id=${entry.id}`)}
          />
          {confirming === 'share' ? (
            <Card muted>
              <Text>{t('diary.entry.shareConfirm', { name: partnerName })}</Text>
              <Button
                label={t('diary.entry.shareIt')}
                onPress={() => changeSharing('share')}
                loading={busy}
              />
              <Button
                label={t('diary.entry.notNow')}
                variant="secondary"
                onPress={() => setConfirming(null)}
              />
            </Card>
          ) : canShare ? (
            <Button
              label={t('diary.entry.shareWith', { name: partnerName })}
              variant="secondary"
              onPress={() => setConfirming('share')}
            />
          ) : null}
          {confirming === 'unshare' ? (
            <Card muted>
              <Text>{t('diary.entry.unshareConfirm', { name: partnerName })}</Text>
              <Button
                label={t('diary.entry.makeItPrivate')}
                onPress={() => changeSharing('unshare')}
                loading={busy}
              />
              <Button
                label={t('diary.entry.keepSharing')}
                variant="secondary"
                onPress={() => setConfirming(null)}
              />
            </Card>
          ) : shared ? (
            <Pressable onPress={() => setConfirming('unshare')} accessibilityRole="button">
              <Text color="primary" center>
                {t('diary.entry.makePrivate')}
              </Text>
            </Pressable>
          ) : null}
          {confirming === 'delete' ? (
            <Card muted>
              <Text>
                {shared
                  ? t('diary.entry.deleteConfirmShared', {
                      name: partnerName,
                      count: TRASH_RETENTION_DAYS,
                    })
                  : t('diary.entry.deleteConfirm', { count: TRASH_RETENTION_DAYS })}
              </Text>
              <Button label={t('common.actions.delete')} onPress={remove} loading={busy} />
              <Button
                label={t('diary.entry.keepIt')}
                variant="secondary"
                onPress={() => setConfirming(null)}
              />
            </Card>
          ) : (
            <Pressable onPress={() => setConfirming('delete')} accessibilityRole="button">
              <Text color="danger" center>
                {t('diary.entry.deleteEntry')}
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
