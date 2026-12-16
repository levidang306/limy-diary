import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { useAuth } from '@/auth/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { SsoButtons } from '@/components/sso-buttons';
import { TextField, type TextFieldHandle } from '@/components/text-field';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';

export default function SignIn() {
  const { signIn } = useAuth();
  const { t } = useI18n();
  const { deleted } = useLocalSearchParams<{ deleted?: string }>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextFieldHandle>(null);

  async function submit() {
    if (!email || !password) return setError(t('auth.signIn.missingFields'));
    setBusy(true);
    setError(null);
    try {
      await signIn({ email, password });
      // Navigation happens automatically: the protected (tabs) group becomes available.
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('common.genericError'));
      setBusy(false);
    }
  }

  return (
    <AuthScreen title={t('auth.signIn.title')} subtitle={t('auth.signIn.subtitle')}>
      {deleted && !error ? <Notice tone="success">{t('auth.signIn.accountDeleted')}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <SsoButtons disabled={busy} onError={setError} />
      <TextField
        label={t('auth.fields.email')}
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
        label={t('auth.fields.password')}
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label={t('auth.signIn.submit')} onPress={submit} loading={busy} />
      <LinkText href="/forgot-password">{t('auth.signIn.forgotPassword')}</LinkText>
      <Button
        label={t('auth.signIn.createAccount')}
        variant="secondary"
        onPress={() => router.push('/sign-up')}
      />
    </AuthScreen>
  );
}
