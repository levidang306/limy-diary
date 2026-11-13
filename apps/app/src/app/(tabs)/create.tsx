import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { spacing } from '@/theme';

function Choice({
  emoji,
  title,
  body,
  onPress,
  muted,
}: {
  emoji: string;
  title: string;
  body: string;
  onPress?: () => void;
  muted?: boolean;
}) {
  return (
    <Card onPress={onPress} muted={muted} accessibilityLabel={title}>
      <View style={styles.row}>
        <Text style={styles.emoji}>{emoji}</Text>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text variant="heading" color={muted ? 'textMuted' : 'text'}>
            {title}
          </Text>
          <Text color="textMuted">{body}</Text>
        </View>
      </View>
    </Card>
  );
}

export default function CreateScreen() {
  return (
    <Screen title="New entry" subtitle="What would you like to keep?">
      <Choice
        emoji="🔒"
        title="Personal entry"
        body="Just for you. Your partner never sees it unless you choose to share."
        onPress={() => router.push('/diary/write')}
      />
      <Choice
        emoji="💞"
        title="Shared memory"
        body="For both of you — available once your partner has joined (coming soon)."
        muted
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  emoji: { fontSize: 32, lineHeight: 40 },
});
