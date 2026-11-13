import type { PassphraseAssessment } from '@limy/crypto';
import { StyleSheet, View } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

import { Text } from './text';

const LABELS = ['Too weak', 'Weak', 'Okay', 'Strong', 'Very strong'] as const;

export function StrengthMeter({
  assessment,
  empty,
}: {
  assessment: PassphraseAssessment;
  empty: boolean;
}) {
  const { c } = useTheme();
  const colors = [c.danger, c.danger, c.warning, c.success, c.success];
  const filled = empty ? 0 : assessment.score + 1;
  return (
    <View
      style={{ gap: spacing.xs }}
      accessibilityLabel={empty ? undefined : `Passphrase strength: ${LABELS[assessment.score]}`}
    >
      <View style={styles.bars}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={[
              styles.bar,
              { backgroundColor: i < filled ? colors[assessment.score] : c.surfaceMuted },
            ]}
          />
        ))}
      </View>
      {!empty ? (
        <Text variant="caption" color={assessment.ok ? 'textMuted' : 'danger'}>
          {LABELS[assessment.score]} · {assessment.hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', gap: spacing.xs },
  bar: { flex: 1, height: 6, borderRadius: radii.pill },
});
