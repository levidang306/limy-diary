import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useCouple } from '@/couple/couple-store';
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
  const couple = useCouple();
  const paired = couple.status === 'active' && !!couple.partner;
  return (
    <Screen title="New entry" subtitle="What would you like to keep?">
      <Choice
        emoji="🔒"
        title="Personal entry"
        body="Just for you. Your partner never sees it unless you choose to share."
        onPress={() => router.push('/diary/write')}
      />
      {paired ? (
        <Choice
          emoji="💞"
          title="Shared memory"
          body={`For both of you. ${couple.partner!.displayName} can read it, react and leave notes.`}
          onPress={() => router.push('/diary/write?scope=shared')}
        />
      ) : (
        <Choice
          emoji="💞"
          title="Shared memory"
          body="For both of you — invite your partner from Profile › Couple space to start."
          muted
          onPress={() => router.push('/profile/couple')}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  emoji: { fontSize: 32, lineHeight: 40 },
});
