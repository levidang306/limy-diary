import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { entryHeadline, entrySnippet, type DiaryEntry } from '@/diary/diary-store';
import { formatDay } from '@/lib/dates';
import { spacing } from '@/theme';

import { Card } from './card';
import { moodEmoji } from './mood-picker';
import { Text } from './text';

export function EntryCard({ entry, onPress }: { entry: DiaryEntry; onPress?: () => void }) {
  const { user } = useAuth();
  const emoji = moodEmoji(entry.payload?.mood);
  return (
    <Card
      onPress={onPress ?? (() => router.push(`/diary/entry/${entry.id}`))}
      accessibilityLabel={entryHeadline(entry)}
    >
      <View style={styles.top}>
        <Text variant="label" color="textMuted">
          {formatDay(entry.occurredOn, user?.locale).toUpperCase()}
          {entry.status === 'DRAFT' ? ' · DRAFT' : ''}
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
    </Card>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
