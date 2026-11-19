import { TRASH_RETENTION_DAYS } from '@limy/contracts';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { EntryCard } from '@/components/entry-card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { spacing } from '@/theme';

function daysLeft(deletedAt: string): number {
  const left =
    TRASH_RETENTION_DAYS - Math.floor((Date.now() - new Date(deletedAt).getTime()) / 86_400_000);
  return Math.max(0, left);
}

export default function Trash() {
  const { t } = useI18n();
  const diary = useDiary();
  const [items, setItems] = useState<DiaryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmPurge, setConfirmPurge] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    diary.listTrash().then(
      (t) => !cancelled && setItems(t),
      (e) => !cancelled && setError(e instanceof ApiError ? e.message : t('diary.trash.loadError')),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload on cache changes
  }, [diary.version]);

  async function act(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('common.genericError'));
    }
  }

  return (
    <Screen
      title={t('diary.trash.title')}
      subtitle={t('diary.trash.subtitle', { count: TRASH_RETENTION_DAYS })}
      right={
        <Pressable onPress={() => router.replace('/diary')} accessibilityRole="button" hitSlop={12}>
          <Text color="primary" variant="bodyStrong">
            {t('common.nav.diary')}
          </Text>
        </Pressable>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {items?.length === 0 ? (
        <EmptyState
          emoji="🍃"
          title={t('diary.trash.emptyTitle')}
          body={t('diary.trash.emptyBody', { count: TRASH_RETENTION_DAYS })}
        />
      ) : null}
      {items?.map((e) => (
        <View key={e.id} style={{ gap: spacing.sm }}>
          <EntryCard entry={e} onPress={() => undefined} />
          <Text variant="caption" color="textMuted">
            {t('diary.trash.daysLeft', { count: daysLeft(e.deletedAt!) })}
          </Text>
          {confirmPurge === e.id ? (
            <Card muted>
              <Text>{t('diary.trash.confirm')}</Text>
              <Button
                label={t('diary.trash.deleteForever')}
                onPress={() => act(() => diary.purge(e.id))}
              />
              <Button
                label={t('common.actions.cancel')}
                variant="secondary"
                onPress={() => setConfirmPurge(null)}
              />
            </Card>
          ) : (
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button
                  label={t('diary.trash.restore')}
                  variant="secondary"
                  onPress={() => act(() => diary.restore(e.id))}
                />
              </View>
              <Pressable
                onPress={() => setConfirmPurge(e.id)}
                accessibilityRole="button"
                style={styles.purge}
              >
                <Text color="danger">{t('diary.trash.deleteForever')}</Text>
              </Pressable>
            </View>
          )}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  purge: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
});
