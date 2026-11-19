import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useI18n } from '@/i18n';
import { LEGAL } from '@/legal/content';
import { spacing } from '@/theme';

import { Screen } from './screen';
import { Text } from './text';

/** Renders the privacy policy / terms in the reader's language. Reachable signed in or out. */
export function LegalScreen({ kind }: { kind: 'privacy' | 'terms' }) {
  const { t, locale } = useI18n();
  const doc = LEGAL[locale][kind];
  return (
    <Screen
      title={doc.title}
      subtitle={t('settings.legal.updated', { date: doc.updated })}
      right={
        router.canGoBack() ? (
          <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={12}>
            <Text color="primary" variant="bodyStrong">
              {t('common.actions.close')}
            </Text>
          </Pressable>
        ) : undefined
      }
    >
      <Text>{doc.intro}</Text>
      {doc.sections.map((s) => (
        <View key={s.heading} style={{ gap: spacing.sm }}>
          <Text variant="heading" accessibilityRole="header">
            {s.heading}
          </Text>
          {s.paragraphs.map((p, i) => (
            <Text key={i}>{p}</Text>
          ))}
        </View>
      ))}
    </Screen>
  );
}
