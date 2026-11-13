import { assessPassphrase } from '@limy/crypto';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useKeys, type PendingSetup } from '@/auth/keys-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Notice } from '@/components/notice';
import { RecoveryCodeCard } from '@/components/recovery-code-card';
import { Screen } from '@/components/screen';
import { StrengthMeter } from '@/components/strength-meter';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { ApiError } from '@/lib/api';

/** Diary lock settings: change passphrase, new recovery code, forget the key on this device. */
export default function DiaryLock() {
  const { recovered } = useLocalSearchParams<{ recovered?: string }>();
  const { user } = useAuth();
  const { changePassphrase, regenerateRecoveryCode, forgetOnThisDevice } = useKeys();

  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passMsg, setPassMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [code, setCode] = useState<PendingSetup | null>(null);
  const [codeSaved, setCodeSaved] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeMsg, setCodeMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const assessment = useMemo(
    () => assessPassphrase(passphrase, { email: user?.email }),
    [passphrase, user?.email],
  );

  async function savePassphrase() {
    setPassMsg(null);
    if (!assessment.ok) return setPassMsg({ tone: 'error', text: assessment.hint });
    if (passphrase !== confirm)
      return setPassMsg({ tone: 'error', text: 'The two passphrases don’t match.' });
    setPassBusy(true);
    try {
      await changePassphrase(passphrase);
      setPassphrase('');
      setConfirm('');
      setPassMsg({
        tone: 'success',
        text: 'Diary passphrase changed. Use the new one on your next device.',
      });
    } catch (e) {
      setPassMsg({
        tone: 'error',
        text: e instanceof ApiError ? e.message : 'Could not change the passphrase.',
      });
    } finally {
      setPassBusy(false);
    }
  }

  async function newCode() {
    setCodeMsg(null);
    setCodeSaved(false);
    setCode(await regenerateRecoveryCode());
  }

  async function commitCode() {
    if (!code) return;
    setCodeBusy(true);
    try {
      await code.commit();
      setCode(null);
      setCodeMsg({
        tone: 'success',
        text: 'New recovery code saved. The old one no longer works.',
      });
    } catch (e) {
      setCodeMsg({
        tone: 'error',
        text: e instanceof ApiError ? e.message : 'Could not save the new code.',
      });
    } finally {
      setCodeBusy(false);
    }
  }

  return (
    <Screen
      title="Diary lock"
      subtitle="Your diary is end-to-end encrypted. These keys never leave your devices unencrypted."
    >
      {recovered ? (
        <Notice tone="success">
          Unlocked with your recovery code. If you’ve forgotten your passphrase, choose a new one
          below.
        </Notice>
      ) : null}

      <Card>
        <Text variant="heading">Change diary passphrase</Text>
        <Text color="textMuted">
          Needed when you sign in on a new device. Your entries don’t need to be re-encrypted.
        </Text>
        {passMsg ? <Notice tone={passMsg.tone}>{passMsg.text}</Notice> : null}
        <TextField
          label="New passphrase"
          value={passphrase}
          onChangeText={setPassphrase}
          secure
          autoComplete="new-password"
        />
        <StrengthMeter assessment={assessment} empty={passphrase.length === 0} />
        <TextField
          label="Type it again"
          value={confirm}
          onChangeText={setConfirm}
          secure
          autoComplete="new-password"
        />
        <Button
          label="Change passphrase"
          onPress={savePassphrase}
          loading={passBusy}
          disabled={!passphrase || !confirm}
        />
      </Card>

      <Card>
        <Text variant="heading">Recovery code</Text>
        <Text color="textMuted">
          Lost it, or think someone else has seen it? Make a new one — the old one stops working.
        </Text>
        {codeMsg ? <Notice tone={codeMsg.tone}>{codeMsg.text}</Notice> : null}
        {code ? (
          <>
            <RecoveryCodeCard code={code.recoveryCode} />
            {codeSaved ? (
              <Button label="Use this new code" onPress={commitCode} loading={codeBusy} />
            ) : (
              <Button label="I’ve saved it" onPress={() => setCodeSaved(true)} />
            )}
            <Button label="Cancel" variant="secondary" onPress={() => setCode(null)} />
          </>
        ) : (
          <Button label="Create a new recovery code" variant="secondary" onPress={newCode} />
        )}
      </Card>

      <Card muted>
        <Text variant="heading">
          {Platform.OS === 'web' ? 'Lock this browser' : 'Lock this device'}
        </Text>
        <Text color="textMuted">
          Removes the diary key from this {Platform.OS === 'web' ? 'browser' : 'device'}. You’ll
          need your passphrase to open the diary here again. Signing out does this automatically.
        </Text>
        <Button label="Lock now" variant="secondary" onPress={forgetOnThisDevice} />
      </Card>
    </Screen>
  );
}
