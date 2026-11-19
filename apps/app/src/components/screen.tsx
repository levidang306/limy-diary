import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { maxContentWidth, spacing, useTheme } from '@/theme';

import { MaintenanceNotice } from './maintenance-notice';
import { Text } from './text';

/** Standard page: warm background, centred column, optional title + subtitle. */
export function Screen({
  title,
  subtitle,
  children,
  right,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  right?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={styles.scroll} contentInsetAdjustmentBehavior="automatic">
        <View style={styles.column}>
          {title ? (
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text variant="title" accessibilityRole="header">
                  {title}
                </Text>
                {subtitle ? (
                  <Text color="textMuted" style={{ marginTop: spacing.xs }}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              {right}
            </View>
          ) : null}
          <MaintenanceNotice />
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: Platform.OS === 'web' ? spacing.xxl : spacing.lg,
    paddingBottom: 120,
  },
  column: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
});
