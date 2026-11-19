import { moods, type MoodId } from '@limy/design';
import { Pressable, StyleSheet, View } from 'react-native';

import { useI18n, type MessageKey } from '@/i18n';
import { radii, spacing, useTheme } from '@/theme';

import { Text } from './text';

export function MoodPicker({
  value,
  onChange,
}: {
  value?: MoodId;
  onChange: (m: MoodId | undefined) => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View
      style={styles.row}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('diary.moods.label')}
    >
      {moods.map((m) => {
        const active = value === m.id;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="radio"
            aria-checked={active}
            accessibilityLabel={moodLabel(t, m.id)}
            onPress={() => onChange(active ? undefined : m.id)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? c.primarySoft : c.surfaceMuted,
                borderColor: active ? c.primary : 'transparent',
              },
            ]}
          >
            <Text style={styles.emoji}>{m.emoji}</Text>
            <Text variant="label" color={active ? 'text' : 'textMuted'}>
              {moodLabel(t, m.id)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const moodEmoji = (id?: string) => moods.find((m) => m.id === id)?.emoji;

/** The mood's name in the current language (pass `t` from `useI18n()`). */
export const moodLabel = (t: (key: MessageKey) => string, id: MoodId) =>
  t(`diary.moods.${id}` as const);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1.5,
  },
  emoji: { fontSize: 18, lineHeight: 22 },
});
