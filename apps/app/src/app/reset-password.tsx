import { PASSWORD_MIN } from '@limy/contracts';
import { useState } from 'react';

import { useAuth } from '@/auth/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { TextField } from '@/components/text-field';
import { api, ApiError } from '@/lib/api';
import { clearLinkTokenFromUrl, useLinkToken } from '@/lib/link-token';

/** Opened from the reset email. Reachable whether or not someone is signed in on this device. */
export default function ResetPassword() {
  const token = useLinkToken();
  const { status, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<ApiError | string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!token) return;
    if (password.length < PASSWORD_MIN)
      return setError(`Password must be at least ${PASSWORD_MIN} characters.`);
    setBusy(true);
    setError(null);
    try {
      await api.request('POST', '/v1/auth/password/reset', {
        body: { token, newPassword: password },
        auth: false,
      });
      // The API signed out every device; mirror that locally.
      clearLinkTokenFromUrl();
      if (status === 'signedIn') await signOut();
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiError ? e : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const apiError = error instanceof ApiError ? error : null;
  if (!token) {
    return (
      <AuthScreen title="Link not valid">
        <Notice tone="error">
          This reset link is incomplete. Open it again from the email, or request a new one.
        </Notice>
        <LinkText href="/forgot-password">Request a new link</LinkText>
      </AuthScreen>
    );
  }
  return (
    <AuthScreen title="Choose a new password">
      {done ? (
        <>
          <Notice tone="success">Your password was changed and every device was signed out.</Notice>
          <LinkText href="/sign-in" replace>
            Sign in
          </LinkText>
        </>
      ) : (
        <>
          {typeof error === 'string' || (apiError && !apiError.details) ? (
            <Notice tone="error">{typeof error === 'string' ? error : apiError!.message}</Notice>
          ) : null}
          <TextField
            label="New password"
            value={password}
            onChangeText={setPassword}
            secure
            autoComplete="new-password"
            textContentType="newPassword"
            hint={`At least ${PASSWORD_MIN} characters.`}
            error={apiError?.fieldError('newPassword')}
            onSubmitEditing={submit}
          />
          <Button label="Save new password" onPress={submit} loading={busy} />
        </>
      )}
    </AuthScreen>
  );
}
