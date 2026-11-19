import { PASSWORD_MIN } from '@limy/contracts';
import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { useAuth } from '@/auth/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { Text } from '@/components/text';
import { TextField, type TextFieldHandle } from '@/components/text-field';
import { ApiError } from '@/lib/api';
import { usePublicConfig } from '@/lib/public-config';

export default function SignUp() {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<ApiError | string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<TextFieldHandle>(null);
  const passwordRef = useRef<TextFieldHandle>(null);

  async function submit() {
    if (password.length < PASSWORD_MIN)
      return setError(`Password must be at least ${PASSWORD_MIN} characters.`);
    setBusy(true);
    setError(null);
    try {
      await signUp({ email, password, displayName: name });
    } catch (e) {
      setError(e instanceof ApiError ? e : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  const { signupsOpen } = usePublicConfig();
  const apiError = error instanceof ApiError ? error : null;
  const formMessage =
    typeof error === 'string' ? error : apiError && !apiError.details ? apiError.message : null;

  return (
    <AuthScreen
      title="Create your account"
      subtitle="It takes a minute. Your partner can join later."
    >
      {!signupsOpen && !formMessage ? (
        <Notice>Limy isn’t taking new sign-ups right now. Please check back soon.</Notice>
      ) : null}
      {formMessage ? <Notice tone="error">{formMessage}</Notice> : null}
      <TextField
        label="Your name"
        value={name}
        onChangeText={setName}
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType="next"
        maxLength={50}
        error={apiError?.fieldError('displayName')}
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <TextField
        ref={emailRef}
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        error={apiError?.fieldError('email')}
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        hint={`At least ${PASSWORD_MIN} characters. A short sentence is easy to remember.`}
        error={apiError?.fieldError('password')}
        onSubmitEditing={submit}
      />
      <Text variant="caption" color="textMuted" center>
        By creating an account you agree to the{' '}
        <Text
          variant="caption"
          color="primary"
          onPress={() => router.push('/terms')}
          accessibilityRole="link"
        >
          Terms of use
        </Text>{' '}
        and the{' '}
        <Text
          variant="caption"
          color="primary"
          onPress={() => router.push('/privacy')}
          accessibilityRole="link"
        >
          Privacy policy
        </Text>
        . You must be 16 or older.
      </Text>
      <Button label="Create account" onPress={submit} loading={busy} />
      <Text variant="caption" color="textMuted" center>
        This password signs you in. You’ll also set a separate diary passphrase that only you know.
      </Text>
      <LinkText href="/sign-in" replace>
        Already have an account? Sign in
      </LinkText>
    </AuthScreen>
  );
}
