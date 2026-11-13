import { PASSWORD_MIN } from '@limy/contracts';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { api, ApiError } from '@/lib/api';

export default function ChangePassword() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<ApiError | string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (next.length < PASSWORD_MIN)
      return setError(`New password must be at least ${PASSWORD_MIN} characters.`);
    setBusy(true);
    setError(null);
    try {
      await api.request('POST', '/v1/auth/password/change', {
        body: { currentPassword: current, newPassword: next },
      });
      setDone(true);
      setCurrent('');
      setNext('');
    } catch (e) {
      setError(e instanceof ApiError ? e : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const apiError = error instanceof ApiError ? error : null;
  return (
    <Screen
      title="Change password"
      subtitle="Other devices will be signed out. Your diary passphrase doesn’t change."
    >
      {done ? (
        <Notice tone="success">Password changed. Other devices were signed out.</Notice>
      ) : null}
      {typeof error === 'string' || (apiError && !apiError.details) ? (
        <Notice tone="error">{typeof error === 'string' ? error : apiError!.message}</Notice>
      ) : null}
      <TextField
        label="Current password"
        value={current}
        onChangeText={setCurrent}
        secure
        autoComplete="current-password"
      />
      <TextField
        label="New password"
        value={next}
        onChangeText={setNext}
        secure
        autoComplete="new-password"
        error={apiError?.fieldError('newPassword')}
        hint={`At least ${PASSWORD_MIN} characters.`}
      />
      <Button
        label="Change password"
        onPress={submit}
        loading={busy}
        disabled={!current || !next}
      />
    </Screen>
  );
}
