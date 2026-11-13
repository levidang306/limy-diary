import { useEffect, useState } from 'react';

import { useAuth } from '@/auth/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { Text } from '@/components/text';
import { api, ApiError } from '@/lib/api';
import { clearLinkTokenFromUrl, useLinkToken } from '@/lib/link-token';

export default function VerifyEmail() {
  const token = useLinkToken();
  const { status, reloadUser } = useAuth();
  const [state, setState] = useState<'working' | 'done' | 'failed'>(token ? 'working' : 'failed');
  const [message, setMessage] = useState('This link is incomplete.');

  useEffect(() => {
    if (!token) return;
    api
      .request('POST', '/v1/auth/verify-email', { body: { token }, auth: false })
      .then(() => setState('done'))
      .catch((e) => {
        clearLinkTokenFromUrl();
        setMessage(e instanceof ApiError ? e.message : 'Something went wrong.');
        setState('failed');
      });
  }, [token]);

  useEffect(() => {
    if (state !== 'working') clearLinkTokenFromUrl();
    if (state === 'done' && status === 'signedIn') reloadUser().catch(() => {});
  }, [state, status, reloadUser]);

  return (
    <AuthScreen title="Confirm your email">
      {state === 'working' ? <Text color="textMuted">Confirming…</Text> : null}
      {state === 'done' ? (
        <Notice tone="success">Thank you — your email is confirmed.</Notice>
      ) : null}
      {state === 'failed' ? (
        <Notice tone="error">{`${message} You can send a new link from your profile.`}</Notice>
      ) : null}
      <LinkText href="/" replace>
        {status === 'signedIn' ? 'Open Limy' : 'Go to sign in'}
      </LinkText>
    </AuthScreen>
  );
}
