import { REACTION_EMOJI, type ReactionKind } from '@limy/contracts';
import { router } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuthorName } from '@/couple/couple-store';
import { entryHeadline, entrySnippet, type DiaryEntry } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/dates';
import { formatDuration } from '@/lib/voice';
import { spacing, useTheme } from '@/theme';

import { Card } from './card';
import { Icon } from './icon';
import { moodEmoji } from './mood-picker';
import { EncryptedImage } from './photo-thumb';
import { Text } from './text';

export const EntryCard = memo(function EntryCard({
  entry,
  onPress,
}: {
  entry: DiaryEntry;
  onPress?: () => void;
}) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const authorName = useAuthorName();
  const emoji = moodEmoji(entry.payload?.mood);
  const shared = entry.scope === 'SHARED';
  const kinds = [...new Set(entry.reactions.map((r) => r.kind))] as ReactionKind[];
  const photos = entry.media.filter((m) => m.kind !== 'AUDIO');
  const audios = entry.media.filter((m) => m.kind === 'AUDIO');
  const hasPartnerSide = entry.perspectives.length > 0;

  return (
    <Card
      onPress={onPress ?? (() => router.push(`/diary/entry/${entry.id}`))}
      accessibilityLabel={entryHeadline(entry, t)}
    >
      <View style={styles.top}>
        <Text variant="label" color="textMuted" upper style={{ flex: 1 }}>
          {formatDay(entry.occurredOn, locale)}
          {entry.status === 'DRAFT' ? ` · ${t('diary.entry.draft')}` : ''}
          {shared ? ` · ${authorName(entry.authorId)}` : ''}
          {hasPartnerSide ? ` · ${t('rituals.perspective.bothSidesBadge')}` : ''}
        </Text>
        {emoji ? <Text style={{ fontSize: 18, lineHeight: 22 }}>{emoji}</Text> : null}
      </View>

      <Text variant="heading" numberOfLines={2} color={entry.payload ? 'text' : 'textMuted'}>
        {entryHeadline(entry, t)}
      </Text>

      {entrySnippet(entry) ? (
        <Text color="textMuted" numberOfLines={2}>
          {entrySnippet(entry)}
        </Text>
      ) : null}

      {photos.length ? (
        <View style={styles.thumbs}>
          {photos.slice(0, 3).map((m) => (
            <EncryptedImage key={m.id} dek={entry.dek} media={m} style={styles.thumb} />
          ))}
          {photos.length > 3 ? (
            <Text variant="label" color="textMuted" style={styles.tabular}>
              +{photos.length - 3}
            </Text>
          ) : null}
        </View>
      ) : null}

      {audios.length ? (
        <View style={styles.audioRow}>
          <Icon name="mic" size={14} color={c.primary} />
          <Text variant="caption" color="textMuted" style={styles.tabular}>
            {t('rituals.voice.label')}
            {audios[0]?.durationMs ? ` · ${formatDuration(audios[0].durationMs)}` : ''}
          </Text>
        </View>
      ) : null}

      {shared && (kinds.length || entry.commentCount) ? (
        <Text variant="caption" color="textMuted">
          {kinds.map((k) => REACTION_EMOJI[k]).join(' ')}
          {kinds.length && entry.commentCount ? '  ·  ' : ''}
          {entry.commentCount ? t('common.count.notes', { count: entry.commentCount }) : ''}
        </Text>
      ) : null}
    </Card>
  );
});

const styles = StyleSheet.create({
  thumbs: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  thumb: { width: 72, height: 72 },
  audioRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  tabular: { fontVariant: ['tabular-nums'] },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
