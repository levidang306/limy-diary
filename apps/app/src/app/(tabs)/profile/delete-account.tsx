import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useCouple } from '@/couple/couple-store';
import { api, ApiError } from '@/lib/api';
import { spacing } from '@/theme';

const CONFIRM_WORD = 'DELETE';

/** Settings → Delete account (GDPR erasure). Immediate and permanent; the password is the re-auth. */
export default function DeleteAccountScreen() {
  const { user, signOut } = useAuth();
  const couple = useCouple();
  const partner = couple.status === 'active' ? couple.partner : null;
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;

  const ready =
    typed.trim().toUpperCase() === CONFIRM_WORD && (!user.hasPassword || password.length > 0);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.request('DELETE', '/v1/me', { body: user!.hasPassword ? { password } : {} });
      await signOut();
      router.replace('/sign-in?deleted=1');
    } catch (e) {
      setBusy(false);
      setError(
        e instanceof ApiError && e.code === 'INVALID_CREDENTIALS'
          ? 'That password isn’t right.'
          : e instanceof ApiError && e.code === 'REAUTH_REQUIRED'
            ? 'For your safety, sign out and sign in again, then come back here within 10 minutes.'
            : e instanceof ApiError
              ? e.message
              : 'Something went wrong. Please try again.',
      );
    }
  }

  return (
    <Screen title="Delete account" subtitle="This can’t be undone">
      <Card>
        <Text variant="bodyStrong">Deleting your account removes, right away:</Text>
        <View style={{ gap: spacing.xs }}>
          <Text>• your personal diary, drafts and photos</Text>
          <Text>
            • the memories you shared{partner ? ` with ${partner.displayName}` : ''}, and your notes
            and reactions
          </Text>
          <Text>• your account, devices and diary keys</Text>
        </View>
        {partner ? (
          <Text color="textMuted">
            {partner.displayName} keeps the memories they wrote. You’ll leave your couple space, and
            their app will renew your shared key.
          </Text>
        ) : null}
        <Text color="textMuted">Limy can’t bring any of it back afterwards.</Text>
      </Card>
      <Pressable onPress={() => router.push('/profile/export')} accessibilityRole="link">
        <Text color="primary">Make a memory book of your diary first →</Text>
      </Pressable>
      {user.hasPassword ? (
        <TextField
          label="Your password"
          value={password}
          onChangeText={setPassword}
          secure
          autoComplete="current-password"
          textContentType="password"
        />
      ) : null}
      <TextField
        label={`Type ${CONFIRM_WORD} to confirm`}
        value={typed}
        onChangeText={setTyped}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        label="Delete my account forever"
        variant="danger"
        onPress={remove}
        disabled={!ready}
        loading={busy}
      />
      <Button label="Keep my account" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}
