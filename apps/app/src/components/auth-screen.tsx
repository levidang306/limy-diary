import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDocumentTitle } from '@/lib/use-document-title';
import { radii, shadows, spacing, useTheme } from '@/theme';

import { LanguageSwitch } from './language-switch';
import { MaintenanceNotice } from './maintenance-notice';
import { Text } from './text';

/** Centered, card-style layout for sign-in flows: works on phones and as a calm card on desktop web. */
export function AuthScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { c, scheme } = useTheme();
  useDocumentTitle(title);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View
            role="main"
            style={[
              styles.card,
              Platform.OS === 'web' && {
                backgroundColor: c.surface,
                borderColor: c.border,
                borderWidth: StyleSheet.hairlineWidth,
              },
              Platform.OS === 'web' && scheme === 'light' ? shadows.card : null,
            ]}
          >
            <Text
              variant="title"
              color="primary"
              style={{ marginBottom: spacing.xs }}
              accessibilityElementsHidden
              importantForAccessibility="no"
              aria-hidden
            >
              Limy
            </Text>
            <Text variant="display" heading={1}>
              {title}
            </Text>
            {subtitle ? <Text color="textMuted">{subtitle}</Text> : null}
            <View style={{ gap: spacing.lg, marginTop: spacing.lg }}>
              <MaintenanceNotice />
              {children}
            </View>
            <View style={{ marginTop: spacing.lg }}>
              <LanguageSwitch />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radii.xl,
  },
});
