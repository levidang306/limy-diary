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
import { passphraseHint, StrengthMeter } from '@/components/strength-meter';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';

/** Diary lock settings: change passphrase, new recovery code, forget the key on this device. */
export default function DiaryLock() {
  const { recovered } = useLocalSearchParams<{ recovered?: string }>();
  const { user } = useAuth();
  const { t } = useI18n();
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
    if (!assessment.ok) return setPassMsg({ tone: 'error', text: passphraseHint(assessment, t) });
    if (passphrase !== confirm)
      return setPassMsg({ tone: 'error', text: t('settings.diaryLock.mismatch') });
    setPassBusy(true);
    try {
      await changePassphrase(passphrase);
      setPassphrase('');
      setConfirm('');
      setPassMsg({
        tone: 'success',
        text: t('settings.diaryLock.changed'),
      });
    } catch (e) {
      setPassMsg({
        tone: 'error',
        text: e instanceof ApiError ? e.message : t('settings.diaryLock.changeError'),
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
        text: t('settings.diaryLock.recoverySaved'),
      });
    } catch (e) {
      setCodeMsg({
        tone: 'error',
        text: e instanceof ApiError ? e.message : t('settings.diaryLock.recoveryError'),
      });
    } finally {
      setCodeBusy(false);
    }
  }

  return (
    <Screen title={t('settings.diaryLock.title')} subtitle={t('settings.diaryLock.subtitle')}>
      {recovered ? <Notice tone="success">{t('settings.diaryLock.recovered')}</Notice> : null}

      <Card>
        <Text variant="heading">{t('settings.diaryLock.changeHeading')}</Text>
        <Text color="textMuted">{t('settings.diaryLock.changeBody')}</Text>
        {passMsg ? <Notice tone={passMsg.tone}>{passMsg.text}</Notice> : null}
        <TextField
          label={t('settings.diaryLock.newPassphrase')}
          value={passphrase}
          onChangeText={setPassphrase}
          secure
          autoComplete="new-password"
        />
        <StrengthMeter assessment={assessment} empty={passphrase.length === 0} />
        <TextField
          label={t('settings.diaryLock.typeAgain')}
          value={confirm}
          onChangeText={setConfirm}
          secure
          autoComplete="new-password"
        />
        <Button
          label={t('settings.diaryLock.changeButton')}
          onPress={savePassphrase}
          loading={passBusy}
          disabled={!passphrase || !confirm}
        />
      </Card>

      <Card>
        <Text variant="heading">{t('settings.diaryLock.recoveryHeading')}</Text>
        <Text color="textMuted">{t('settings.diaryLock.recoveryBody')}</Text>
        {codeMsg ? <Notice tone={codeMsg.tone}>{codeMsg.text}</Notice> : null}
        {code ? (
          <>
            <RecoveryCodeCard code={code.recoveryCode} />
            {codeSaved ? (
              <Button
                label={t('settings.diaryLock.useNewCode')}
                onPress={commitCode}
                loading={codeBusy}
              />
            ) : (
              <Button label={t('settings.diaryLock.savedIt')} onPress={() => setCodeSaved(true)} />
            )}
            <Button
              label={t('common.actions.cancel')}
              variant="secondary"
              onPress={() => setCode(null)}
            />
          </>
        ) : (
          <Button
            label={t('settings.diaryLock.createCode')}
            variant="secondary"
            onPress={newCode}
          />
        )}
      </Card>

      <Card muted>
        <Text variant="heading">
          {t(
            Platform.OS === 'web'
              ? 'settings.diaryLock.lockBrowserHeading'
              : 'settings.diaryLock.lockDeviceHeading',
          )}
        </Text>
        <Text color="textMuted">
          {t(
            Platform.OS === 'web'
              ? 'settings.diaryLock.lockBrowserBody'
              : 'settings.diaryLock.lockDeviceBody',
          )}
        </Text>
        <Button
          label={t('settings.diaryLock.lockNow')}
          variant="secondary"
          onPress={forgetOnThisDevice}
        />
      </Card>
    </Screen>
  );
}
