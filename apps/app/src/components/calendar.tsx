import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatMonth, toDay, today } from '@/lib/dates';
import { radii, spacing, useTheme } from '@/theme';

import { Text } from './text';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Month grid (Monday first) with dots for days that have entries. */
export function Calendar({
  year,
  month,
  selected,
  marked,
  onSelect,
  onChangeMonth,
  locale = 'en',
}: {
  year: number;
  month: number;
  selected?: string | null;
  marked?: Set<string>;
  onSelect: (day: string) => void;
  onChangeMonth: (year: number, month: number) => void;
  locale?: string;
}) {
  const { c } = useTheme();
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
          accessibilityLabel="Previous month"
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
          accessibilityLabel="Next month"
          hitSlop={12}
          style={styles.nav}
        >
          <Text variant="heading" color="primary">
            ›
          </Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {WEEKDAYS.map((w, i) => (
          <Text key={i} variant="label" color="textMuted" style={styles.cellText}>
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
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${day}${hasEntry ? ', has entries' : ''}`}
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
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
});
