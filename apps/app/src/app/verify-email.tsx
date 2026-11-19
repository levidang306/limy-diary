import { useEffect, useState } from 'react';

import { useAuth } from '@/auth/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { LinkText } from '@/components/link-text';
import { Notice } from '@/components/notice';
import { Text } from '@/components/text';
import { translate, useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { clearLinkTokenFromUrl, useLinkToken } from '@/lib/link-token';

export default function VerifyEmail() {
  const token = useLinkToken();
  const { status, reloadUser } = useAuth();
  const { t } = useI18n();
  const [state, setState] = useState<'working' | 'done' | 'failed'>(token ? 'working' : 'failed');
  // null: the link is incomplete (no token).
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .request('POST', '/v1/auth/verify-email', { body: { token }, auth: false })
      .then(() => setState('done'))
      .catch((e) => {
        clearLinkTokenFromUrl();
        setMessage(e instanceof ApiError ? e.message : translate('common.genericError'));
        setState('failed');
      });
  }, [token]);

  useEffect(() => {
    if (state !== 'working') clearLinkTokenFromUrl();
    if (state === 'done' && status === 'signedIn') reloadUser().catch(() => {});
  }, [state, status, reloadUser]);

  return (
    <AuthScreen title={t('auth.verifyEmail.title')}>
      {state === 'working' ? <Text color="textMuted">{t('auth.verifyEmail.working')}</Text> : null}
      {state === 'done' ? <Notice tone="success">{t('auth.verifyEmail.done')}</Notice> : null}
      {state === 'failed' ? (
        <Notice tone="error">
          {t('auth.verifyEmail.failed', {
            message: message ?? t('auth.verifyEmail.incomplete'),
          })}
        </Notice>
      ) : null}
      <LinkText href="/" replace>
        {t(status === 'signedIn' ? 'auth.verifyEmail.openLimy' : 'auth.verifyEmail.goToSignIn')}
      </LinkText>
    </AuthScreen>
  );
}
