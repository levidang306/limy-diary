import { PASSPHRASE_MIN_LENGTH, type PassphraseAssessment } from '@limy/crypto';
import { StyleSheet, View } from 'react-native';

import { useI18n, type MessageKey, type Params } from '@/i18n';
import { radii, spacing, useTheme } from '@/theme';

import { Text } from './text';

const LEVELS = ['tooWeak', 'weak', 'okay', 'strong', 'veryStrong'] as const;

type T = (key: MessageKey, params?: Params) => string;

/**
 * The assessment's hint in the reader's language (`assessment.hint` from @limy/crypto is English
 * only). Use it wherever the hint is shown, e.g. as a form error.
 */
export function passphraseHint(a: PassphraseAssessment, t: T): string {
  switch (a.problem) {
    case 'too-short':
      return t('auth.passphrase.hints.tooShort', { min: PASSPHRASE_MIN_LENGTH });
    case 'same-as-password':
      return t('auth.passphrase.hints.sameAsPassword');
    case 'contains-email':
      return t('auth.passphrase.hints.containsEmail');
    case 'too-common':
      return t('auth.passphrase.hints.tooCommon');
    case 'too-predictable':
      // Repeated / sequential characters fail outright (0 bits); otherwise it's just too few words.
      return t(a.bits === 0 ? 'auth.passphrase.hints.repeated' : 'auth.passphrase.hints.addWord');
    default:
      return t(a.score >= 3 ? 'auth.passphrase.hints.strong' : 'auth.passphrase.hints.okay');
  }
}

export function StrengthMeter({
  assessment,
  empty,
}: {
  assessment: PassphraseAssessment;
  empty: boolean;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const level = t(`auth.passphrase.levels.${LEVELS[assessment.score]}`);
  const colors = [c.danger, c.danger, c.warning, c.success, c.success];
  const filled = empty ? 0 : assessment.score + 1;
  return (
    <View
      style={{ gap: spacing.xs }}
      accessibilityLabel={empty ? undefined : t('auth.passphrase.strengthLabel', { level })}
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
          {level} · {passphraseHint(assessment, t)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', gap: spacing.xs },
  bar: { flex: 1, height: 6, borderRadius: radii.pill },
});
