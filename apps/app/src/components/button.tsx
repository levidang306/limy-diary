import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

import { Text } from './text';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
}) {
  const { c } = useTheme();
  const primary = variant !== 'secondary';
  const fill = variant === 'danger' ? c.danger : c.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      // Keeps its name while the label is swapped for a spinner.
      accessibilityLabel={label}
      aria-disabled={!!disabled}
      aria-busy={!!loading}
      style={({ pressed }) => [
        styles.button,
        primary
          ? {
              backgroundColor: variant === 'danger' ? fill : pressed ? c.primaryPressed : c.primary,
              opacity: variant === 'danger' && pressed ? 0.85 : 1,
            }
          : { backgroundColor: 'transparent', borderColor: c.primary, borderWidth: 1.5 },
        (disabled || loading) && { opacity: 0.5 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? c.textInverse : c.primary} />
      ) : (
        <Text variant="bodyStrong" style={{ color: primary ? c.textInverse : c.primary }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
