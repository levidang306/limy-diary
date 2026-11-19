import { useState } from 'react';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { TextField } from '@/components/text-field';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';

export default function ForgotPassword() {
  const { t } = useI18n();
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
      setError(e instanceof ApiError ? e.message : t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title={t('auth.forgotPassword.title')} subtitle={t('auth.forgotPassword.subtitle')}>
      {sent ? (
        <Notice tone="success">{t('auth.forgotPassword.sent')}</Notice>
      ) : (
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <TextField
            label={t('auth.fields.email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            returnKeyType="send"
            onSubmitEditing={submit}
          />
          <Button
            label={t('auth.forgotPassword.submit')}
            onPress={submit}
            loading={busy}
            disabled={!email}
          />
        </>
      )}
      <Notice>{t('auth.forgotPassword.passphraseNote')}</Notice>
      <LinkText href="/sign-in" replace>
        {t('auth.forgotPassword.backToSignIn')}
      </LinkText>
    </AuthScreen>
  );
}
