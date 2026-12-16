import { PASSWORD_MIN } from '@limy/contracts';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { SsoButtons } from '@/components/sso-buttons';
import { Text } from '@/components/text';
import { TextField, type TextFieldHandle } from '@/components/text-field';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { usePublicConfig } from '@/lib/public-config';

export default function SignUp() {
  const { signUp } = useAuth();
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<ApiError | string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<TextFieldHandle>(null);
  const passwordRef = useRef<TextFieldHandle>(null);

  async function submit() {
    if (password.length < PASSWORD_MIN)
      return setError(t('auth.passwordMin', { min: PASSWORD_MIN }));
    setBusy(true);
    setError(null);
    try {
      await signUp({ email, password, displayName: name });
    } catch (e) {
      setError(e instanceof ApiError ? e : t('common.genericError'));
      setBusy(false);
    }
  }

  const { signupsOpen } = usePublicConfig();
  const apiError = error instanceof ApiError ? error : null;
  const formMessage =
    typeof error === 'string' ? error : apiError && !apiError.details ? apiError.message : null;

  return (
    <AuthScreen title={t('auth.signUp.title')} subtitle={t('auth.signUp.subtitle')}>
      {!signupsOpen && !formMessage ? <Notice>{t('auth.signUp.closed')}</Notice> : null}
      {formMessage ? <Notice tone="error">{formMessage}</Notice> : null}
      <SsoButtons disabled={busy || !signupsOpen} onError={setError} />
      <TextField
        label={t('auth.fields.yourName')}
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
        label={t('auth.fields.email')}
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
        label={t('auth.fields.password')}
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        hint={t('auth.signUp.passwordHint', { min: PASSWORD_MIN })}
        error={apiError?.fieldError('password')}
        onSubmitEditing={submit}
      />
      <Text variant="caption" color="textMuted" center>
        {t('auth.signUp.agreeBefore')}
        <Text
          variant="caption"
          color="primary"
          style={styles.inlineLink}
          onPress={() => router.push('/terms')}
          accessibilityRole="link"
        >
          {t('auth.signUp.terms')}
        </Text>
        {t('auth.signUp.agreeBetween')}
        <Text
          variant="caption"
          color="primary"
          style={styles.inlineLink}
          onPress={() => router.push('/privacy')}
          accessibilityRole="link"
        >
          {t('auth.signUp.privacy')}
        </Text>
        {t('auth.signUp.agreeAfter')}
      </Text>
      <Button label={t('auth.signUp.submit')} onPress={submit} loading={busy} />
      <Text variant="caption" color="textMuted" center>
        {t('auth.signUp.passwordNote')}
      </Text>
      <LinkText href="/sign-in" replace>
        {t('auth.signUp.haveAccount')}
      </LinkText>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  inlineLink: { textDecorationLine: 'underline' },
});
