import type { ResurfacedMemory } from '@limy/contracts';
import { router } from 'expo-router';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useAuthorName } from '@/couple/couple-store';
import { entryHeadline, entrySnippet, type DiaryEntry } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/dates';
import { radii, spacing, useTheme } from '@/theme';

import { Button } from './button';
import { Card } from './card';
import { Icon } from './icon';
import { moodEmoji } from './mood-picker';
import { EncryptedImage } from './photo-thumb';
import { Text } from './text';

export interface OnThisDayCardProps {
  memory: ResurfacedMemory<DiaryEntry>;
  onPress?: () => void;
  style?: ViewStyle;
}

export function OnThisDayCard({ memory, onPress, style }: OnThisDayCardProps) {
  const { c, scheme } = useTheme();
  const { t, locale } = useI18n();
  const authorName = useAuthorName();

  const { entry, yearsAgo, monthsAgo, kind } = memory;
  const emoji = moodEmoji(entry.payload?.mood);
  const shared = entry.scope === 'SHARED';
  const photos = entry.media.filter((m) => m.kind !== 'AUDIO');

  const timeLabel =
    kind === 'year'
      ? t('settings.home.yearsAgo', { count: yearsAgo })
      : t('settings.home.monthsAgo', { count: monthsAgo ?? 1 });

  const handleOpen = onPress ?? (() => router.push(`/diary/entry/${entry.id}`));

  return (
    <Card
      onPress={handleOpen}
      style={{
        backgroundColor: scheme === 'light' ? c.primarySoft : c.surfaceMuted,
        borderColor: c.border,
        ...style,
      }}
      accessibilityLabel={`${t('settings.home.onThisDayTag')}: ${entryHeadline(entry, t)}`}
    >
      <View style={styles.headerRow}>
        <View style={styles.eyebrowRow}>
          <Icon name="sparkles" size={14} color={c.primary} />
          <Text variant="label" color="primary" upper>
            {t('settings.home.onThisDayTag')} · {timeLabel}
          </Text>
        </View>
        {emoji ? <Text style={{ fontSize: 18, lineHeight: 22 }}>{emoji}</Text> : null}
      </View>

      <Text variant="label" color="textMuted">
        {formatDay(entry.occurredOn, locale, {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })}
        {shared ? ` · ${authorName(entry.authorId)}` : ''}
      </Text>

      <Text variant="heading" numberOfLines={2}>
        {entryHeadline(entry, t)}
      </Text>

      {entrySnippet(entry) ? (
        <Text color="textMuted" numberOfLines={3} style={styles.bodySnippet}>
          {entrySnippet(entry)}
        </Text>
      ) : null}

      {photos.length ? (
        <View style={styles.thumbs}>
          {photos.slice(0, 3).map((m) => (
            <EncryptedImage key={m.id} dek={entry.dek} media={m} style={styles.thumb} />
          ))}
          {photos.length > 3 ? (
            <Text variant="label" color="textMuted" style={{ alignSelf: 'center' }}>
              +{photos.length - 3}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Button
        label={t('settings.home.reliveMemory')}
        variant="secondary"
        onPress={handleOpen}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  bodySnippet: {
    lineHeight: 22,
    fontStyle: 'italic',
  },
  thumbs: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radii.sm,
    overflow: 'hidden',
  },
});
