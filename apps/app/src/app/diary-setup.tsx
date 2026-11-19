import { assessPassphrase } from '@limy/crypto';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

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
import { spacing } from '@/theme';

type Step = 'passphrase' | 'code' | 'confirm';

/**
 * E2EE onboarding (ENCRYPTION.md §6.1): choose a diary passphrase → see the recovery code →
 * prove it was saved → keys are uploaded (wrapped) and the diary unlocks on this device.
 */
export default function DiarySetup() {
  const { user, signOut } = useAuth();
  const { prepareSetup } = useKeys();
  const { t } = useI18n();
  const [step, setStep] = useState<Step>('passphrase');
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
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
        {error ? <Notice tone="error">{error}</Notice> : null}
        <TextField
          label={t('auth.fields.diaryPassphrase')}
          value={passphrase}
          onChangeText={setPassphrase}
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
