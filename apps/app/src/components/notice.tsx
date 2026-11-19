import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

import { Text } from './text';

/** Inline banner for form errors and gentle notices. */
export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error' | 'success';
  children: ReactNode;
}) {
  const { c } = useTheme();
  const color = tone === 'error' ? c.danger : tone === 'success' ? c.success : c.primary;
  return (
    <View
      role={tone === 'error' ? 'alert' : tone === 'success' ? 'status' : undefined}
      style={[styles.box, { borderColor: color, backgroundColor: c.surface }]}
    >
      {typeof children === 'string' ? (
        <Text style={{ color: tone === 'error' ? c.danger : c.text }}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderLeftWidth: 4, borderRadius: radii.sm, padding: spacing.md, gap: spacing.sm },
});
