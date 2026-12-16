import {
  getDailyPrompt,
  getRandomPrompt,
  getPromptText,
  type CouplePrompt,
  type PromptCategory,
} from '@limy/contracts';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { fonts, radii, spacing, useTheme } from '@/theme';

import { Card } from './card';
import { Text } from './text';

export interface DailyPromptCardProps {
  initialPrompt?: CouplePrompt;
  variant?: 'home' | 'writer';
  onUsePrompt?: (prompt: CouplePrompt) => void;
  onSelectPrompt?: (prompt: CouplePrompt) => void;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function DailyPromptCard({
  initialPrompt,
  variant = 'home',
  onUsePrompt,
  onSelectPrompt,
  onDismiss,
  style,
}: DailyPromptCardProps) {
  const { c, scheme } = useTheme();
  const { t, locale } = useI18n();

  const [prompt, setPrompt] = useState<CouplePrompt>(() => initialPrompt ?? getDailyPrompt());

  const handleShuffle = useCallback(() => {
    const next = getRandomPrompt({ excludeId: prompt.id });
    setPrompt(next);
    onSelectPrompt?.(next);
  }, [prompt.id, onSelectPrompt]);

  const categoryName = (cat: PromptCategory) => {
    const key = `diary.write.prompts.categories.${cat}` as const;
    try {
      return t(key);
    } catch {
      return cat;
    }
  };

  const promptText = getPromptText(prompt, locale);

  if (variant === 'writer') {
    return (
      <View
        style={[
          styles.writerContainer,
          {
            backgroundColor: scheme === 'light' ? c.primarySoft : c.surfaceMuted,
            borderColor: c.border,
          },
          style,
        ]}
      >
        <View style={styles.headerRow}>
          <View style={styles.tagBadge}>
            <Text variant="caption" color="primary" style={styles.tagText}>
              💡 {t('diary.write.prompts.tag')}
            </Text>
            <View style={[styles.categoryPill, { backgroundColor: c.surface }]}>
              <Text variant="caption" color="textMuted">
                {categoryName(prompt.category)}
              </Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={handleShuffle}
              accessibilityRole="button"
              accessibilityLabel={t('diary.write.prompts.anotherIdea')}
              hitSlop={8}
              style={({ pressed }) => [
                styles.iconButton,
                { backgroundColor: c.surface },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text variant="caption" color="primary">
                ↻ {t('diary.write.prompts.anotherIdea')}
              </Text>
            </Pressable>
            {onDismiss ? (
              <Pressable
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel={t('diary.write.prompts.hide')}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.dismissButton,
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Text variant="caption" color="textMuted">
                  ✕
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <Text
          variant="bodyStrong"
          style={[styles.writerPromptText, { fontFamily: fonts.serif, color: c.text }]}
        >
          “{promptText}”
        </Text>

        {onUsePrompt ? (
          <Pressable
            onPress={() => onUsePrompt(prompt)}
            accessibilityRole="button"
            accessibilityLabel={t('diary.write.prompts.useIdea')}
            style={({ pressed }) => [
              styles.useButton,
              { backgroundColor: c.primary },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text variant="caption" style={{ color: c.textInverse, fontWeight: '600' }}>
              ✍️ {t('diary.write.prompts.useIdea')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  // Home Screen variant
  return (
    <Card style={style as ViewStyle | undefined}>
      <View style={styles.headerRow}>
        <View style={styles.tagBadge}>
          <Text variant="label" color="primary" style={styles.tagText}>
            💡 {t('settings.home.dailyIdeaTag')}
          </Text>
          <View style={[styles.categoryPill, { backgroundColor: c.surfaceMuted }]}>
            <Text variant="caption" color="textMuted">
              {categoryName(prompt.category)}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={handleShuffle}
          accessibilityRole="button"
          accessibilityLabel={t('settings.home.anotherIdea')}
          hitSlop={8}
          style={({ pressed }) => [
            styles.iconButton,
            { backgroundColor: c.surfaceMuted },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text variant="caption" color="primary">
            ↻ {t('settings.home.anotherIdea')}
          </Text>
        </Pressable>
      </View>

      <Text
        variant="body"
        style={[styles.homePromptText, { fontFamily: fonts.serif, color: c.text }]}
      >
        “{promptText}”
      </Text>

      <View style={styles.footerRow}>
        <Pressable
          onPress={() => {
            if (onUsePrompt) {
              onUsePrompt(prompt);
            } else {
              router.push(`/diary/write?promptId=${prompt.id}`);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={t('settings.home.writeAboutIdea')}
          style={({ pressed }) => [
            styles.actionButton,
            { backgroundColor: c.primarySoft, borderColor: c.primary },
            pressed && { opacity: 0.8 },
          ]}
        >
          <Text variant="bodyStrong" color="primary">
            ✍️ {t('settings.home.writeAboutIdea')}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  writerContainer: {
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  tagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  tagText: {
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  categoryPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dismissButton: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  writerPromptText: {
    fontSize: 16,
    lineHeight: 22,
    fontStyle: 'italic',
  },
  homePromptText: {
    fontSize: 17,
    lineHeight: 24,
    fontStyle: 'italic',
    paddingVertical: spacing.xs,
  },
  useButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  actionButton: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
});
