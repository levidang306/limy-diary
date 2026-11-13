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
import { ApiError } from '@/lib/api';
import { getPendingInvite, setPendingInvite } from '@/lib/pending-invite';
import { spacing } from '@/theme';

function message(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'EMAIL_NOT_VERIFIED')
      return 'Please confirm your email first — check your inbox, then come back to this link.';
    return e.message;
  }
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.';
}

/** Join your partner's couple space with an invite link or code (ENCRYPTION.md §6.5). */
export default function Join() {
  const { user } = useAuth();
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
      label="Back to my diary"
      variant="secondary"
      onPress={() => {
        setPendingInvite(null);
        router.replace('/');
      }}
    />
  );

  if (couple.status === 'active' || couple.status === 'waitingForKey') {
    return (
      <AuthScreen
        title="You’re already paired"
        subtitle="Limy is for two — you can be in one couple space at a time."
      >
        <Notice>
          To join someone else, leave your current couple space first (Settings → Couple space).
        </Notice>
        {close}
      </AuthScreen>
    );
  }

  if (declined) {
    return (
      <AuthScreen title="Invite declined">
        <Text color="textMuted">We’ve let the invite go. Nothing was shared.</Text>
        {close}
      </AuthScreen>
    );
  }

  if (preview) {
    return (
      <AuthScreen
        title={`${preview.info.inviterName} invited you`}
        subtitle="Share a little diary together."
      >
        {error ? <Notice tone="error">{error}</Notice> : null}
        <View style={{ gap: spacing.sm }}>
          <Text>💞 You’ll both see shared memories, photos and notes.</Text>
          <Text>
            🔒 Your personal diary stays yours — {preview.info.inviterName} never sees it unless you
            share an entry.
          </Text>
          <Text>🗝️ The shared key is end-to-end encrypted between your devices.</Text>
        </View>
        <Text variant="caption" color="textMuted">
          Signed in as {user?.email}. This invite expires{' '}
          {new Date(preview.info.expiresAt).toLocaleDateString(user?.locale)}.
        </Text>
        <Button
          label={`Join ${preview.info.inviterName}`}
          onPress={accept}
          loading={busy === 'accept'}
          disabled={busy !== null}
        />
        <Button
          label="Decline"
          variant="secondary"
          onPress={decline}
          loading={busy === 'decline'}
          disabled={busy !== null}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Join your partner"
      subtitle="Enter the 16-character code your partner shared with you."
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <TextField
        label="Invite code"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="XXXX-XXXX-XXXX-XXXX"
        onSubmitEditing={() => check()}
      />
      <Button
        label="Continue"
        onPress={() => check()}
        loading={busy === 'check'}
        disabled={code.replace(/[\s-]/g, '').length < 16}
      />
      {close}
    </AuthScreen>
  );
}
