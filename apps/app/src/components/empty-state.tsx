import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

import { Card } from './card';
import { Icon, type IconName } from './icon';
import { Text } from './text';

export function EmptyState({
  emoji,
  icon = 'sparkles',
  title,
  body,
  children,
}: {
  emoji?: string;
  icon?: IconName;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <Card muted style={styles.card}>
      {emoji ? (
        <Text style={styles.emoji} accessibilityElementsHidden importantForAccessibility="no">
          {emoji}
        </Text>
      ) : (
        <View
          style={[styles.iconBadge, { backgroundColor: c.primarySoft, borderColor: c.border }]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          <Icon name={icon} size={24} color={c.primary} />
        </View>
      )}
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
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
});
