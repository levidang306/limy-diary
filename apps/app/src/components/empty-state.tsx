import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';

import { Card } from './card';
import { Text } from './text';

export function EmptyState({
  emoji,
  title,
  body,
  children,
}: {
  emoji: string;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <Card muted style={styles.card}>
      <Text style={styles.emoji} accessibilityElementsHidden importantForAccessibility="no">
        {emoji}
      </Text>
      <Text variant="heading" center>
        {title}
      </Text>
      <Text color="textMuted" center>
        {body}
      </Text>
      {children ? (
        <View style={{ marginTop: spacing.sm, alignSelf: 'stretch' }}>{children}</View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.sm },
  emoji: { fontSize: 44, lineHeight: 54 },
});
