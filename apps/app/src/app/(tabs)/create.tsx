import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { spacing } from '@/theme';

function Choice({ emoji, title, body }: { emoji: string; title: string; body: string }) {
  return (
    <Card onPress={() => {}} accessibilityLabel={title}>
      <View style={styles.row}>
        <Text style={styles.emoji}>{emoji}</Text>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text variant="heading">{title}</Text>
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
      />
      <Choice
        emoji="💞"
        title="Shared memory"
        body="For both of you — photos, a few words, a feeling."
      />
      <Text variant="caption" color="textMuted" center>
        Writing arrives in Milestone 3.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  emoji: { fontSize: 32, lineHeight: 40 },
});
