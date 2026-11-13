import { assessPassphrase } from '@limy/crypto';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useKeys, type PendingSetup } from '@/auth/keys-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { RecoveryCodeCard } from '@/components/recovery-code-card';
import { StrengthMeter } from '@/components/strength-meter';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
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
    if (!assessment.ok) return setError(assessment.hint);
    if (passphrase !== confirm) return setError('The two passphrases don’t match.');
    setBusy(true);
    try {
      setPending(await prepareSetup(passphrase));
      setStep('code');
    } catch {
      setError('Something went wrong creating your keys. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (!pending) return;
    if (check.trim().toUpperCase().replace(/O/g, '0') !== expectedGroup) {
      return setError('That doesn’t match. Check the code you saved.');
    }
    setBusy(true);
    setError(null);
    try {
      await pending.commit(); // navigation follows automatically once unlocked
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save your keys. Please try again.');
      setBusy(false);
    }
  }

  if (step === 'passphrase') {
    return (
      <AuthScreen
        title="Lock your diary"
        subtitle="Choose a diary passphrase. Your entries and photos are encrypted with it before they leave this device — not even Limy can read them."
      >
        {error ? <Notice tone="error">{error}</Notice> : null}
        <TextField
          label="Diary passphrase"
          value={passphrase}
          onChangeText={setPassphrase}
          secure
          autoComplete="new-password"
          textContentType="newPassword"
          hint="A short sentence of 3–4 unrelated words is strong and easy to remember."
        />
        <StrengthMeter assessment={assessment} empty={passphrase.length === 0} />
        <TextField
          label="Type it again"
          value={confirm}
          onChangeText={setConfirm}
          secure
          autoComplete="new-password"
          onSubmitEditing={createKeys}
          error={confirm.length > 0 && confirm !== passphrase ? 'Doesn’t match yet' : undefined}
        />
        <Notice>
          This is different from your login password, and you’ll rarely need it — only when you sign
          in on a new device.
        </Notice>
        <Button
          label="Continue"
          onPress={createKeys}
          loading={busy}
          disabled={!passphrase || !confirm}
        />
        <Button label="Sign out" variant="secondary" onPress={signOut} />
      </AuthScreen>
    );
  }

  if (step === 'code' && pending) {
    return (
      <AuthScreen
        title="Save your recovery code"
        subtitle="If you ever forget your passphrase, this code is the only other way into your diary. Limy can’t reset it for you."
      >
        <RecoveryCodeCard code={pending.recoveryCode} />
        <View style={{ gap: spacing.xs }}>
          <Text>• Write it down, or save it in your password manager.</Text>
          <Text>• Don’t send it to anyone — including your partner.</Text>
        </View>
        <Button label="I’ve saved it" onPress={() => setStep('confirm')} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Quick check"
      subtitle={`Type group ${askIndex + 1} of your recovery code (four characters).`}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <TextField
        label={`Group ${askIndex + 1}`}
        value={check}
        onChangeText={setCheck}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={4}
        onSubmitEditing={finish}
      />
      <Button label="Finish" onPress={finish} loading={busy} disabled={check.length < 4} />
      <Button label="Show the code again" variant="secondary" onPress={() => setStep('code')} />
    </AuthScreen>
  );
}
