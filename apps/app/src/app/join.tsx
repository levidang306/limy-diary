import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useCouple, type InvitePreview } from '@/couple/couple-store';
import { translate, useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { getPendingInvite, setPendingInvite } from '@/lib/pending-invite';
import { spacing } from '@/theme';

function message(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'EMAIL_NOT_VERIFIED') return translate('auth.join.emailNotVerified');
    return e.message;
  }
  return e instanceof Error ? e.message : translate('common.genericError');
}

/** Join your partner's couple space with an invite link or code (ENCRYPTION.md §6.5). */
export default function Join() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const couple = useCouple();
  const [code, setCode] = useState(() => getPendingInvite() ?? '');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [busy, setBusy] = useState<'check' | 'accept' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  async function check(input = code) {
    setBusy('check');
    setError(null);
    try {
      setPreview(await couple.previewInvite(input));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  }

  // A code from a link is checked straight away.
  useEffect(() => {
    const pending = getPendingInvite();
    if (pending && couple.status !== 'loading') void Promise.resolve().then(() => check(pending));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once the couple state is known
  }, [couple.status === 'loading']);

  async function accept() {
    if (!preview) return;
    setBusy('accept');
    setError(null);
    try {
      await couple.acceptInvite(preview);
      setPendingInvite(null);
      router.replace('/');
    } catch (e) {
      setError(message(e));
      setBusy(null);
    }
  }

  async function decline() {
    if (!preview) return;
    setBusy('decline');
    try {
      await couple.declineInvite(preview);
      setPendingInvite(null);
      setDeclined(true);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  }

  const close = (
    <Button
      label={t('auth.join.backToDiary')}
      variant="secondary"
      onPress={() => {
        setPendingInvite(null);
        router.replace('/');
      }}
    />
  );

  if (couple.status === 'active' || couple.status === 'waitingForKey') {
    return (
      <AuthScreen title={t('auth.join.pairedTitle')} subtitle={t('auth.join.pairedSubtitle')}>
        <Notice>{t('auth.join.pairedNote')}</Notice>
        {close}
      </AuthScreen>
    );
  }

  if (declined) {
    return (
      <AuthScreen title={t('auth.join.declinedTitle')}>
        <Text color="textMuted">{t('auth.join.declinedBody')}</Text>
        {close}
      </AuthScreen>
    );
  }

  if (preview) {
    return (
      <AuthScreen
        title={t('auth.join.invitedTitle', { name: preview.info.inviterName })}
        subtitle={t('auth.join.invitedSubtitle')}
      >
        {error ? <Notice tone="error">{error}</Notice> : null}
        <View style={{ gap: spacing.sm }}>
          <Text>{t('auth.join.pointShared')}</Text>
          <Text>{t('auth.join.pointPrivate', { name: preview.info.inviterName })}</Text>
          <Text>{t('auth.join.pointEncrypted')}</Text>
        </View>
        <Text variant="caption" color="textMuted">
          {t('auth.join.expires', {
            email: user?.email ?? '',
            date: new Date(preview.info.expiresAt).toLocaleDateString(locale),
          })}
        </Text>
        <Button
          label={t('auth.join.accept', { name: preview.info.inviterName })}
          onPress={accept}
          loading={busy === 'accept'}
          disabled={busy !== null}
        />
        <Button
          label={t('auth.join.decline')}
          variant="secondary"
          onPress={decline}
          loading={busy === 'decline'}
          disabled={busy !== null}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title={t('auth.join.title')} subtitle={t('auth.join.subtitle')}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <TextField
        label={t('auth.fields.inviteCode')}
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="XXXX-XXXX-XXXX-XXXX"
        onSubmitEditing={() => check()}
      />
      <Button
        label={t('common.actions.continue')}
        onPress={() => check()}
        loading={busy === 'check'}
        disabled={code.replace(/[\s-]/g, '').length < 16}
      />
      {close}
    </AuthScreen>
  );
}
