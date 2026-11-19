import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { spacing } from '@/theme';

import { Button } from './button';
import { Notice } from './notice';
import { Text } from './text';

/** Gentle reminder until the email is confirmed (needed before creating or joining a couple space). */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | string>('idle');
  if (!user || user.emailVerified) return null;

  async function resend() {
    setState('sending');
    try {
      await api.request('POST', '/v1/auth/resend-verification');
      setState('sent');
    } catch (e) {
      setState(e instanceof ApiError ? e.message : t('auth.verifyBanner.sendFailed'));
    }
  }

  return (
    <Notice>
      <View style={{ gap: spacing.sm }}>
        <Text variant="bodyStrong">{t('auth.verifyBanner.title')}</Text>
        <Text color="textMuted">
          {state === 'sent'
            ? t('auth.verifyBanner.sentAgain', { email: user.email })
            : t('auth.verifyBanner.sent', { email: user.email })}
        </Text>
        {state !== 'idle' && state !== 'sending' && state !== 'sent' ? (
          <Text color="danger">{state}</Text>
        ) : null}
        {state !== 'sent' ? (
          <Button
            label={t('auth.verifyBanner.resend')}
            variant="secondary"
            loading={state === 'sending'}
            onPress={resend}
          />
        ) : null}
      </View>
    </Notice>
  );
}
