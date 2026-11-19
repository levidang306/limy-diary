import { LimyCryptoError } from '@limy/crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useKeys } from '@/auth/keys-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { translate, useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { radii, spacing, useTheme } from '@/theme';

type Mode = 'passphrase' | 'recovery' | 'reset';

function errorMessage(e: unknown, mode: Mode): string {
  if (e instanceof LimyCryptoError) {
    if (mode !== 'recovery') return translate('auth.unlock.wrongPassphrase');
    if (e.code !== 'INVALID_RECOVERY_CODE') return translate('auth.unlock.wrongRecoveryCode');
    // Malformed code: wrong length, or characters that can't be in a recovery code.
    return translate(/26/.test(e.message) ? 'auth.unlock.codeLength' : 'auth.unlock.codeInvalid');
  }
  if (e instanceof ApiError) return e.message;
  return translate('common.genericError');
}

/** Compare the typed confirmation phrase loosely: case, spacing and Unicode form (Vietnamese marks). */
const normalize = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleUpperCase();

/** New device / browser: the diary exists but its key isn't stored here yet (ENCRYPTION.md §6.2). */
export default function Unlock() {
  const { c } = useTheme();
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const { unlockWithPassphrase, unlockWithRecoveryCode, resetDiary } = useKeys();
  const [mode, setMode] = useState<Mode>('passphrase');
  const [value, setValue] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetText, setResetText] = useState('');
  const resetPhrase = t('auth.unlock.resetPhrase');

  async function unlock() {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'recovery') {
        await unlockWithRecoveryCode(value, { remember });
        // A used recovery code is a good moment to pick a new passphrase.
        router.replace('/profile/diary-lock?recovered=1');
      } else {
        await unlockWithPassphrase(value, { remember });
      }
    } catch (e) {
      setError(errorMessage(e, mode));
      setBusy(false);
    }
  }

  async function reset() {
    setBusy(true);
    setError(null);
    try {
      await resetDiary();
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === 'REAUTH_REQUIRED'
          ? t('auth.unlock.reauth')
          : errorMessage(e, 'reset'),
      );
      setBusy(false);
    }
  }

  const switchTo = (m: Mode) => {
    setMode(m);
    setValue('');
    setError(null);
  };

  if (mode === 'reset') {
    return (
      <AuthScreen title={t('auth.unlock.resetTitle')} subtitle={t('auth.unlock.resetSubtitle')}>
        <Notice tone="error">{t('auth.unlock.resetWarning')}</Notice>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <TextField
          label={t('auth.unlock.resetLabel', { phrase: resetPhrase })}
          value={resetText}
          onChangeText={setResetText}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <Button
          label={t('auth.unlock.resetSubmit')}
          onPress={reset}
          loading={busy}
          disabled={normalize(resetText) !== normalize(resetPhrase)}
        />
        <Button
          label={t('auth.unlock.goBack')}
          variant="secondary"
          onPress={() => switchTo('passphrase')}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title={t('auth.unlock.title')}
      subtitle={t(
        Platform.OS === 'web' ? 'auth.unlock.subtitleBrowser' : 'auth.unlock.subtitleDevice',
        { email: user?.email ?? '' },
      )}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {mode === 'passphrase' ? (
        <TextField
          label={t('auth.fields.diaryPassphrase')}
          value={value}
          onChangeText={setValue}
          secure
          autoComplete="current-password"
          onSubmitEditing={unlock}
        />
      ) : (
        <TextField
          label={t('auth.fields.recoveryCode')}
          value={value}
          onChangeText={setValue}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XX"
          onSubmitEditing={unlock}
        />
      )}
      {Platform.OS === 'web' ? (
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={remember}
          onPress={() => setRemember((r) => !r)}
          style={styles.check}
        >
          <View
            style={[
              styles.box,
              { borderColor: c.primary, backgroundColor: remember ? c.primary : 'transparent' },
            ]}
          >
            {remember ? <Text style={{ color: c.textInverse, lineHeight: 16 }}>✓</Text> : null}
          </View>
          <Text style={{ flex: 1 }}>{t('auth.unlock.remember')}</Text>
        </Pressable>
      ) : null}
      <Button label={t('auth.unlock.submit')} onPress={unlock} loading={busy} disabled={!value} />
      {mode === 'passphrase' ? (
        <Button
          label={t('auth.unlock.useRecoveryCode')}
          variant="secondary"
          onPress={() => switchTo('recovery')}
        />
      ) : (
        <Button
          label={t('auth.unlock.usePassphrase')}
          variant="secondary"
          onPress={() => switchTo('passphrase')}
        />
      )}
      <Pressable onPress={() => switchTo('reset')} accessibilityRole="button">
        <Text variant="caption" color="textMuted" center>
          {t('auth.unlock.lostBoth')}
        </Text>
      </Pressable>
      <Pressable onPress={signOut} accessibilityRole="button">
        <Text variant="caption" color="primary" center>
          {t('auth.unlock.signOut')}
        </Text>
      </Pressable>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  box: {
    width: 22,
    height: 22,
    borderRadius: radii.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
