import { assessPassphrase } from '@limy/crypto';
import { useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useKeys, type PendingSetup } from '@/auth/keys-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { RecoveryCodeCard } from '@/components/recovery-code-card';
import { passphraseHint, StrengthMeter } from '@/components/strength-meter';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { radii, spacing, useTheme } from '@/theme';

type Step = 'passphrase' | 'code' | 'confirm';

const PASSPHRASE_WORDS = [
  'amber', 'apricot', 'autumn', 'bamboo', 'breeze', 'candle', 'canyon', 'cedar',
  'cherry', 'cinder', 'clover', 'cobalt', 'compass', 'copper', 'coral', 'cotton',
  'cradle', 'creek', 'cricket', 'cypress', 'daisy', 'drizzle', 'ember', 'feather',
  'fern', 'fiddle', 'flannel', 'forest', 'garden', 'ginger', 'glacier', 'harbor',
  'hazel', 'heather', 'honey', 'indigo', 'island', 'ivory', 'jasmine', 'juniper',
  'kettle', 'lagoon', 'lantern', 'laurel', 'lavender', 'lemon', 'linen', 'lotus',
  'maple', 'meadow', 'melody', 'mint', 'misty', 'monsoon', 'mossy', 'nectar',
  'nutmeg', 'olive', 'orchard', 'origami', 'oyster', 'pebble', 'peony', 'petal',
  'picnic', 'pillow', 'pinecone', 'plum', 'pocket', 'poplar', 'porch', 'puddle',
  'quartz', 'quilt', 'raindrop', 'ribbon', 'ripple', 'river', 'rosemary', 'saffron',
  'sailing', 'sandal', 'scarlet', 'sequoia', 'shell', 'shimmer', 'sienna', 'silver',
  'skylark', 'solstice', 'sparrow', 'spruce', 'starlight', 'sundial', 'sunset', 'sycamore',
  'tangerine', 'teacup', 'thistle', 'timber', 'topaz', 'tulip', 'twilight', 'umbrella',
  'valley', 'vanilla', 'velvet', 'veranda', 'violet', 'walnut', 'waterfall', 'willow',
  'windchime', 'wisteria', 'woodland', 'yarrow', 'zenith', 'zephyr', 'acorn', 'almond',
  'balcony', 'blossom', 'brook', 'buttercup', 'camellia', 'cardamom', 'chestnut', 'cinnamon',
];

function generateMemorablePassphrase(): string {
  const bytes = new Uint32Array(4);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 0xffffffff);
  }
  const picked = new Set<string>();
  const words: string[] = [];
  for (let i = 0; i < 4; i++) {
    let idx = bytes[i] % PASSPHRASE_WORDS.length;
    while (picked.has(PASSPHRASE_WORDS[idx])) idx = (idx + 1) % PASSPHRASE_WORDS.length;
    picked.add(PASSPHRASE_WORDS[idx]);
    words.push(PASSPHRASE_WORDS[idx]);
  }
  return words.join(' ');
}

function StepBar({ current }: { current: 1 | 2 | 3 }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.stepWrap}>
      <Text variant="label" color="textMuted">
        {t('auth.setup.stepProgress', { current })}
      </Text>
      <View style={styles.stepTrack}>
        {[1, 2, 3].map((n) => (
          <View
            key={n}
            style={[
              styles.stepDot,
              { backgroundColor: n <= current ? c.primary : c.border },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

/**
 * E2EE onboarding (ENCRYPTION.md §6.1): choose a diary passphrase → see the recovery code →
 * prove it was saved → keys are uploaded (wrapped) and the diary unlocks on this device.
 */
export default function DiarySetup() {
  const { user, signOut } = useAuth();
  const { prepareSetup } = useKeys();
  const { t } = useI18n();
  const { c } = useTheme();
  const [step, setStep] = useState<Step>('passphrase');
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [suggestedPhrase, setSuggestedPhrase] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingSetup | null>(null);
  const [check, setCheck] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assessment = useMemo(
    () => assessPassphrase(passphrase, { email: user?.email }),
    [passphrase, user?.email],
  );
  // Ask for the 3rd group back: proves the code was actually written down, not just scrolled past.
  const askIndex = 2;
  const expectedGroup = pending?.recoveryCode.split('-')[askIndex] ?? '';

  function applySuggestion() {
    const phrase = generateMemorablePassphrase();
    setPassphrase(phrase);
    setConfirm(phrase);
    setSuggestedPhrase(phrase);
    setError(null);
  }

  async function createKeys() {
    setError(null);
    if (!assessment.ok) return setError(passphraseHint(assessment, t));
    if (passphrase !== confirm) return setError(t('auth.setup.noMatch'));
    setBusy(true);
    try {
      setPending(await prepareSetup(passphrase));
      setStep('code');
    } catch {
      setError(t('auth.setup.keysFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (!pending) return;
    if (check.trim().toUpperCase().replace(/O/g, '0') !== expectedGroup) {
      return setError(t('auth.setup.checkMismatch'));
    }
    setBusy(true);
    setError(null);
    try {
      await pending.commit(); // navigation follows automatically once unlocked
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('auth.setup.saveFailed'));
      setBusy(false);
    }
  }

  if (step === 'passphrase') {
    return (
      <AuthScreen
        title={t('auth.setup.passphraseTitle')}
        subtitle={t('auth.setup.passphraseSubtitle')}
      >
        <StepBar current={1} />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          label={t('auth.setup.suggestPassphrase')}
          variant="secondary"
          onPress={applySuggestion}
          disabled={busy}
        />
        {suggestedPhrase ? (
          <View
            style={[
              styles.suggestedBox,
              { backgroundColor: c.surfaceMuted, borderColor: c.border },
            ]}
          >
            <Text variant="caption" color="textMuted">
              {t('auth.setup.suggestedNote')}
            </Text>
            <Text variant="bodyStrong" selectable style={styles.suggestedPhrase}>
              {suggestedPhrase}
            </Text>
          </View>
        ) : null}
        <TextField
          label={t('auth.fields.diaryPassphrase')}
          value={passphrase}
          onChangeText={(v) => {
            setPassphrase(v);
            if (suggestedPhrase && v !== suggestedPhrase) setSuggestedPhrase(null);
          }}
          secure
          autoComplete="new-password"
          textContentType="newPassword"
          hint={t('auth.setup.passphraseHint')}
        />
        <StrengthMeter assessment={assessment} empty={passphrase.length === 0} />
        <TextField
          label={t('auth.setup.typeAgain')}
          value={confirm}
          onChangeText={setConfirm}
          secure
          autoComplete="new-password"
          onSubmitEditing={createKeys}
          error={
            confirm.length > 0 && confirm !== passphrase ? t('auth.setup.noMatchYet') : undefined
          }
        />
        <Notice>{t('auth.setup.differentFromLogin')}</Notice>
        <Button
          label={t('common.actions.continue')}
          onPress={createKeys}
          loading={busy}
          disabled={!passphrase || !confirm}
        />
        <Button label={t('auth.setup.signOut')} variant="secondary" onPress={signOut} />
      </AuthScreen>
    );
  }

  if (step === 'code' && pending) {
    return (
      <AuthScreen title={t('auth.setup.codeTitle')} subtitle={t('auth.setup.codeSubtitle')}>
        <StepBar current={2} />
        <RecoveryCodeCard code={pending.recoveryCode} />
        <View style={{ gap: spacing.xs }}>
          <Text>{t('auth.setup.codeTipSave')}</Text>
          <Text>{t('auth.setup.codeTipPrivate')}</Text>
        </View>
        <Button label={t('auth.setup.saved')} onPress={() => setStep('confirm')} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title={t('auth.setup.checkTitle')}
      subtitle={t('auth.setup.checkSubtitle', { n: askIndex + 1 })}
    >
      <StepBar current={3} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <TextField
        label={t('auth.setup.groupLabel', { n: askIndex + 1 })}
        value={check}
        onChangeText={setCheck}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={4}
        onSubmitEditing={finish}
      />
      <Button
        label={t('auth.setup.finish')}
        onPress={finish}
        loading={busy}
        disabled={check.length < 4}
      />
      <Button
        label={t('auth.setup.showAgain')}
        variant="secondary"
        onPress={() => setStep('code')}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  stepWrap: {
    gap: spacing.xs,
  },
  stepTrack: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  stepDot: {
    flex: 1,
    height: 4,
    borderRadius: radii.pill,
  },
  suggestedBox: {
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: 4,
  },
  suggestedPhrase: {
    fontFamily: Platform.select({ web: 'monospace', default: undefined }),
  },
});
