import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { api, ApiError } from '@/lib/api';
import { spacing } from '@/theme';

import { Button } from './button';
import { Notice } from './notice';
import { Text } from './text';

/** Gentle reminder until the email is confirmed (needed before creating or joining a couple space). */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | string>('idle');
  if (!user || user.emailVerified) return null;

  async function resend() {
    setState('sending');
    try {
      await api.request('POST', '/v1/auth/resend-verification');
      setState('sent');
    } catch (e) {
      setState(e instanceof ApiError ? e.message : 'Could not send the email.');
    }
  }

  return (
    <Notice>
      <View style={{ gap: spacing.sm }}>
        <Text variant="bodyStrong">Please confirm your email</Text>
        <Text color="textMuted">
          {state === 'sent'
            ? `We sent a new link to ${user.email}.`
            : `We sent a link to ${user.email}. You’ll need it before inviting your partner.`}
        </Text>
        {state !== 'idle' && state !== 'sending' && state !== 'sent' ? (
          <Text color="danger">{state}</Text>
        ) : null}
        {state !== 'sent' ? (
          <Button
            label="Send it again"
            variant="secondary"
            loading={state === 'sending'}
            onPress={resend}
          />
        ) : null}
      </View>
    </Notice>
  );
}
