import type { ReactElement, ReactNode } from 'react';
import { FlatList, Platform, StyleSheet, View, type ListRenderItem } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDocumentTitle } from '@/lib/use-document-title';
import { maxContentWidth, maxWideContentWidth, spacing, useTheme } from '@/theme';

import { MaintenanceNotice } from './maintenance-notice';
import { Text } from './text';

/**
 * `Screen` for long lists: same chrome (title, centred column), but the body is a virtualized
 * FlatList so thousands of rows stay smooth on mid-range phones.
 */
export function ListScreen<T>({
  title,
  subtitle,
  right,
  wide = false,
  header,
  data,
  renderItem,
  keyExtractor,
  onEndReached,
  empty,
  footer,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  wide?: boolean;
  header?: ReactNode;
  data: readonly T[];
  renderItem: ListRenderItem<T>;
  keyExtractor: (item: T) => string;
  onEndReached?: () => void;
  empty?: ReactElement | null;
  footer?: ReactElement | null;
}) {
  const { c } = useTheme();
  useDocumentTitle(title);
  const colStyle = [styles.column, { maxWidth: wide ? maxWideContentWidth : maxContentWidth }];
  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: c.background }]}>
      <FlatList
        data={data}
        keyExtractor={keyExtractor}
        renderItem={(info) => <View style={colStyle}>{renderItem(info)}</View>}
        ListHeaderComponent={
          <View style={[...colStyle, styles.headerBlock]}>
            <View style={styles.headerRow}>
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
            <MaintenanceNotice />
            {header}
          </View>
        }
        ListEmptyComponent={empty ? <View style={colStyle}>{empty}</View> : undefined}
        ListFooterComponent={footer ? <View style={colStyle}>{footer}</View> : undefined}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={styles.scroll}
        contentInsetAdjustmentBehavior="automatic"
        onEndReached={onEndReached}
        onEndReachedThreshold={0.6}
        initialNumToRender={8}
        windowSize={9}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );
}

const Separator = () => <View style={{ height: spacing.md }} />;

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: Platform.OS === 'web' ? spacing.xxl : spacing.lg,
    paddingBottom: 120,
  },
  column: { width: '100%', alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  headerBlock: { gap: spacing.lg, marginBottom: spacing.lg },
});
