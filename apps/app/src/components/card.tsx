import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { radii, shadows, spacing, useTheme } from '@/theme';

export function Card({
  children,
  onPress,
  muted,
  style,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  muted?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
}) {
  const { c, scheme } = useTheme();
  const base = [
    styles.card,
    { backgroundColor: muted ? c.surfaceMuted : c.surface, borderColor: c.border },
    scheme === 'light' && !muted ? shadows.card : null,
    style,
  ];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
});
