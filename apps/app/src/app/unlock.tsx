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
import { ApiError } from '@/lib/api';
import { radii, spacing, useTheme } from '@/theme';

type Mode = 'passphrase' | 'recovery' | 'reset';

function errorMessage(e: unknown, mode: Mode): string {
  if (e instanceof LimyCryptoError) {
    return mode === 'recovery'
      ? e.code === 'INVALID_RECOVERY_CODE'
        ? e.message.replace(/^recovery code/, 'The recovery code')
        : 'That recovery code doesn’t unlock this diary.'
      : 'That passphrase doesn’t unlock this diary.';
  }
  if (e instanceof ApiError) return e.message;
  return 'Something went wrong. Please try again.';
}

/** New device / browser: the diary exists but its key isn't stored here yet (ENCRYPTION.md §6.2). */
export default function Unlock() {
  const { c } = useTheme();
  const { user, signOut } = useAuth();
  const { unlockWithPassphrase, unlockWithRecoveryCode, resetDiary } = useKeys();
  const [mode, setMode] = useState<Mode>('passphrase');
  const [value, setValue] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetText, setResetText] = useState('');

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
          ? 'For your safety, sign out and sign in again, then come back here within 10 minutes.'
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
      <AuthScreen
        title="Start a new diary?"
        subtitle="Only if you’ve lost both your passphrase and your recovery code."
      >
        <Notice tone="error">
          Your encrypted diary entries and photos can’t be recovered without them — by anyone,
          including Limy. Starting over creates new keys; everything written with the old ones is
          lost.
        </Notice>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <TextField
          label="Type RESET MY DIARY to confirm"
          value={resetText}
          onChangeText={setResetText}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <Button
          label="Start over"
          onPress={reset}
          loading={busy}
          disabled={resetText.trim() !== 'RESET MY DIARY'}
        />
        <Button label="Go back" variant="secondary" onPress={() => switchTo('passphrase')} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Unlock your diary"
      subtitle={`Signed in as ${user?.email ?? ''}. Enter your diary passphrase to read it on this ${Platform.OS === 'web' ? 'browser' : 'device'}.`}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {mode === 'passphrase' ? (
        <TextField
          label="Diary passphrase"
          value={value}
          onChangeText={setValue}
          secure
          autoComplete="current-password"
          onSubmitEditing={unlock}
        />
      ) : (
        <TextField
          label="Recovery code"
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
          accessibilityState={{ checked: remember }}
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
          <Text style={{ flex: 1 }}>Remember on this browser (untick on shared computers)</Text>
        </Pressable>
      ) : null}
      <Button label="Unlock" onPress={unlock} loading={busy} disabled={!value} />
      {mode === 'passphrase' ? (
        <Button
          label="Use my recovery code instead"
          variant="secondary"
          onPress={() => switchTo('recovery')}
        />
      ) : (
        <Button
          label="Use my passphrase instead"
          variant="secondary"
          onPress={() => switchTo('passphrase')}
        />
      )}
      <Pressable onPress={() => switchTo('reset')} accessibilityRole="button">
        <Text variant="caption" color="textMuted" center>
          Lost both? Start a new diary
        </Text>
      </Pressable>
      <Pressable onPress={signOut} accessibilityRole="button">
        <Text variant="caption" color="primary" center>
          Sign out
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
