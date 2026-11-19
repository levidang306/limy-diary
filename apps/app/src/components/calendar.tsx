import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useI18n } from '@/i18n';
import { formatDay, formatMonth, toDay, today } from '@/lib/dates';
import { radii, spacing, useTheme } from '@/theme';
import { toggleState } from '@/lib/a11y';

import { Text } from './text';

/** Narrow weekday names, Monday first, in the given language (e.g. M T W… / T2 T3 T4…). */
function weekdays(locale: string): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
  // 1 January 2024 was a Monday.
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2024, 0, 1 + i)));
}

/** Month grid (Monday first) with dots for days that have entries. */
export function Calendar({
  year,
  month,
  selected,
  marked,
  onSelect,
  onChangeMonth,
  locale: localeProp,
}: {
  year: number;
  month: number;
  selected?: string | null;
  marked?: Set<string>;
  onSelect: (day: string) => void;
  onChangeMonth: (year: number, month: number) => void;
  /** Defaults to the app language. */
  locale?: string;
}) {
  const { c } = useTheme();
  const { t, locale: appLocale } = useI18n();
  const locale = localeProp ?? appLocale;
  const weekdayNames = useMemo(() => weekdays(locale), [locale]);
  const cells = useMemo(() => {
    const first = new Date(year, month, 1);
    const lead = (first.getDay() + 6) % 7; // Monday = 0
    const count = new Date(year, month + 1, 0).getDate();
    const out: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= count; d++) out.push(toDay(new Date(year, month, d)));
    while (out.length % 7) out.push(null);
    return out;
  }, [year, month]);
  const todayStr = today();
  const label = (day: string) =>
    formatDay(day, locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const shift = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    onChangeMonth(d.getFullYear(), d.getMonth());
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.header}>
        <Pressable
          onPress={() => shift(-1)}
          accessibilityRole="button"
          accessibilityLabel={t('diary.calendar.previousMonth')}
          hitSlop={12}
          style={styles.nav}
        >
          <Text variant="heading" color="primary">
            ‹
          </Text>
        </Pressable>
        <Text variant="heading" accessibilityRole="header">
          {formatMonth(year, month, locale)}
        </Text>
        <Pressable
          onPress={() => shift(1)}
          accessibilityRole="button"
          accessibilityLabel={t('diary.calendar.nextMonth')}
          hitSlop={12}
          style={styles.nav}
        >
          <Text variant="heading" color="primary">
            ›
          </Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {weekdayNames.map((w, i) => (
          <Text
            key={i}
            variant="label"
            color="textMuted"
            style={styles.cellText}
            maxFontSizeMultiplier={1.6}
          >
            {w}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((day, i) => {
          if (!day) return <View key={i} style={styles.cell} />;
          const isSelected = day === selected;
          const isToday = day === todayStr;
          const hasEntry = marked?.has(day);
          return (
            <Pressable
              key={day}
              onPress={() => onSelect(day)}
              accessibilityRole="button"
              {...toggleState(isSelected)}
              accessibilityLabel={
                hasEntry ? t('diary.calendar.dayWithEntries', { date: label(day) }) : label(day)
              }
              style={styles.cell}
            >
              <View
                style={[
                  styles.dayBubble,
                  isSelected && { backgroundColor: c.primary },
                  !isSelected && isToday && { borderWidth: 1.5, borderColor: c.primary },
                ]}
              >
                <Text
                  variant={isToday ? 'bodyStrong' : 'body'}
                  style={{ color: isSelected ? c.textInverse : c.text }}
                  // Seven columns have to fit across a phone: grow with the system text size, but
                  // not past the point where the month no longer fits.
                  maxFontSizeMultiplier={1.6}
                >
                  {Number(day.slice(8))}
                </Text>
              </View>
              <View
                style={[styles.dot, { backgroundColor: hasEntry ? c.accent : 'transparent' }]}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nav: { paddingHorizontal: spacing.md },
  row: { flexDirection: 'row' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 2 },
  cellText: { width: `${100 / 7}%`, textAlign: 'center' },
  dayBubble: {
    minWidth: 36,
    minHeight: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
});
