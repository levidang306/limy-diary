import { PASSWORD_MIN } from '@limy/contracts';
import { useState } from 'react';

import { useAuth } from '@/auth/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { TextField } from '@/components/text-field';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { clearLinkTokenFromUrl, useLinkToken } from '@/lib/link-token';

/** Opened from the reset email. Reachable whether or not someone is signed in on this device. */
export default function ResetPassword() {
  const token = useLinkToken();
  const { status, signOut } = useAuth();
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<ApiError | string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!token) return;
    if (password.length < PASSWORD_MIN)
      return setError(t('auth.passwordMin', { min: PASSWORD_MIN }));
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
      setError(e instanceof ApiError ? e : t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }

  const apiError = error instanceof ApiError ? error : null;
  if (!token) {
    return (
      <AuthScreen title={t('auth.resetPassword.invalidTitle')}>
        <Notice tone="error">{t('auth.resetPassword.invalidBody')}</Notice>
        <LinkText href="/forgot-password">{t('auth.resetPassword.requestNew')}</LinkText>
      </AuthScreen>
    );
  }
  return (
    <AuthScreen title={t('auth.resetPassword.title')}>
      {done ? (
        <>
          <Notice tone="success">{t('auth.resetPassword.done')}</Notice>
          <LinkText href="/sign-in" replace>
            {t('auth.resetPassword.signIn')}
          </LinkText>
        </>
      ) : (
        <>
          {typeof error === 'string' || (apiError && !apiError.details) ? (
            <Notice tone="error">{typeof error === 'string' ? error : apiError!.message}</Notice>
          ) : null}
          <TextField
            label={t('auth.fields.newPassword')}
            value={password}
            onChangeText={setPassword}
            secure
            autoComplete="new-password"
            textContentType="newPassword"
            hint={t('auth.resetPassword.hint', { min: PASSWORD_MIN })}
            error={apiError?.fieldError('newPassword')}
            onSubmitEditing={submit}
          />
          <Button label={t('auth.resetPassword.submit')} onPress={submit} loading={busy} />
        </>
      )}
    </AuthScreen>
  );
}
