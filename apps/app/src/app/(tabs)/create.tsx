import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useCouple } from '@/couple/couple-store';
import { useI18n } from '@/i18n';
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
  const { t } = useI18n();
  const couple = useCouple();
  const paired = couple.status === 'active' && !!couple.partner;
  return (
    <Screen title={t('diary.write.titleNew')} subtitle={t('diary.create.subtitle')}>
      <Choice
        emoji="🔒"
        title={t('diary.create.personalTitle')}
        body={t('diary.create.personalBody')}
        onPress={() => router.push('/diary/write')}
      />
      {paired ? (
        <Choice
          emoji="💞"
          title={t('diary.create.sharedTitle')}
          body={t('diary.create.sharedBody', { name: couple.partner!.displayName })}
          onPress={() => router.push('/diary/write?scope=shared')}
        />
      ) : (
        <Choice
          emoji="💞"
          title={t('diary.create.sharedTitle')}
          body={t('diary.create.sharedBodyUnpaired')}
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
