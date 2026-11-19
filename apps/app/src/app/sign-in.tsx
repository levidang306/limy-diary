import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { useAuth } from '@/auth/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { TextField, type TextFieldHandle } from '@/components/text-field';
import { ApiError } from '@/lib/api';

export default function SignIn() {
  const { signIn } = useAuth();
  const { deleted } = useLocalSearchParams<{ deleted?: string }>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextFieldHandle>(null);

  async function submit() {
    if (!email || !password) return setError('Enter your email and password.');
    setBusy(true);
    setError(null);
    try {
      await signIn({ email, password });
      // Navigation happens automatically: the protected (tabs) group becomes available.
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  return (
    <AuthScreen
      title="A little diary for two"
      subtitle="Write privately, share what you choose, and keep your story together."
    >
      {deleted && !error ? (
        <Notice tone="success">
          Your account and diary are deleted. Thank you for writing with Limy.
        </Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label="Sign in" onPress={submit} loading={busy} />
      <LinkText href="/forgot-password">Forgot your password?</LinkText>
      <Button
        label="Create an account"
        variant="secondary"
        onPress={() => router.push('/sign-up')}
      />
    </AuthScreen>
  );
}
