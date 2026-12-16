import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDocumentTitle } from '@/lib/use-document-title';
import { maxContentWidth, maxWideContentWidth, spacing, useTheme } from '@/theme';

import { MaintenanceNotice } from './maintenance-notice';
import { Text } from './text';

/** Standard page: warm background, centred column (standard 740px or wide 1080px), optional title + subtitle. */
export function Screen({
  title,
  subtitle,
  children,
  right,
  wide = false,
  landmark,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  right?: ReactNode;
  /** Expand column to 1080px on desktop for multi-column editorial hubs (Home, Space, Memories). */
  wide?: boolean;
  /**
   * For screens outside the tab layout (which already provides `main`): mark this page as the
   * main landmark and let keyboard users focus the scroll area (long read-only pages).
   */
  landmark?: boolean;
}) {
  const { c } = useTheme();
  useDocumentTitle(title);
  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: c.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        contentInsetAdjustmentBehavior="automatic"
        focusable={landmark && Platform.OS === 'web'}
      >
        <View
          style={[styles.column, { maxWidth: wide ? maxWideContentWidth : maxContentWidth }]}
          role={landmark ? 'main' : undefined}
        >
          {title ? (
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text variant="title" heading={1}>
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
  column: { width: '100%', alignSelf: 'center', gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
});
