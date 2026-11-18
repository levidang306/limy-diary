import { REACTION_EMOJI, type ReactionKind } from '@limy/contracts';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useAuthorName } from '@/couple/couple-store';
import { entryHeadline, entrySnippet, type DiaryEntry } from '@/diary/diary-store';
import { formatDay } from '@/lib/dates';
import { spacing } from '@/theme';

import { Card } from './card';
import { moodEmoji } from './mood-picker';
import { EncryptedImage } from './photo-thumb';
import { Text } from './text';

export function EntryCard({ entry, onPress }: { entry: DiaryEntry; onPress?: () => void }) {
  const { user } = useAuth();
  const authorName = useAuthorName();
  const emoji = moodEmoji(entry.payload?.mood);
  const shared = entry.scope === 'SHARED';
  const kinds = [...new Set(entry.reactions.map((r) => r.kind))] as ReactionKind[];
  return (
    <Card
      onPress={onPress ?? (() => router.push(`/diary/entry/${entry.id}`))}
      accessibilityLabel={entryHeadline(entry)}
    >
      <View style={styles.top}>
        <Text variant="label" color="textMuted">
          {formatDay(entry.occurredOn, user?.locale).toUpperCase()}
          {entry.status === 'DRAFT' ? ' · DRAFT' : ''}
          {shared ? ` · 💞 ${authorName(entry.authorId).toUpperCase()}` : ''}
        </Text>
        {emoji ? <Text style={{ fontSize: 18, lineHeight: 22 }}>{emoji}</Text> : null}
      </View>
      <Text variant="heading" numberOfLines={2} color={entry.payload ? 'text' : 'textMuted'}>
        {entryHeadline(entry)}
      </Text>
      {entrySnippet(entry) ? (
        <Text color="textMuted" numberOfLines={2}>
          {entrySnippet(entry)}
        </Text>
      ) : null}
      {entry.media.length ? (
        <View style={styles.thumbs}>
          {entry.media.slice(0, 3).map((m) => (
            <EncryptedImage key={m.id} dek={entry.dek} media={m} style={styles.thumb} />
          ))}
          {entry.media.length > 3 ? (
            <Text variant="label" color="textMuted">
              +{entry.media.length - 3}
            </Text>
          ) : null}
        </View>
      ) : null}
      {shared && (kinds.length || entry.commentCount) ? (
        <Text variant="caption" color="textMuted">
          {kinds.map((k) => REACTION_EMOJI[k]).join(' ')}
          {kinds.length && entry.commentCount ? '  ·  ' : ''}
          {entry.commentCount
            ? `${entry.commentCount} note${entry.commentCount === 1 ? '' : 's'}`
            : ''}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  thumbs: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  thumb: { width: 72, height: 72 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
