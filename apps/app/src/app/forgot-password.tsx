import { useState } from 'react';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { TextField } from '@/components/text-field';
import { api, ApiError } from '@/lib/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api.request('POST', '/v1/auth/password/forgot', { body: { email }, auth: false });
      setSent(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Reset your password" subtitle="We’ll email you a link to choose a new one.">
      {sent ? (
        <Notice tone="success">
          If an account exists for that address, a reset link is on its way. It works for 30
          minutes.
        </Notice>
      ) : (
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            returnKeyType="send"
            onSubmitEditing={submit}
          />
          <Button label="Send reset link" onPress={submit} loading={busy} disabled={!email} />
        </>
      )}
      <Notice>Resetting your login password doesn’t change your diary passphrase.</Notice>
      <LinkText href="/sign-in" replace>
        Back to sign in
      </LinkText>
    </AuthScreen>
  );
}
