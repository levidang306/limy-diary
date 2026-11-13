import { router } from 'expo-router';
import { keysResponseSchema } from '@limy/contracts';
import { createCoupleCrypto } from '@limy/crypto';
import { useEffect, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { useAuth } from '@/auth/auth-context';
import { daysTogether, useCouple } from '@/couple/couple-store';
import { api, ApiError } from '@/lib/api';
import { getCrypto } from '@/lib/crypto';
import { APP_URL } from '@/lib/config';
import { getPendingInvite } from '@/lib/pending-invite';
import { radii, spacing, useTheme } from '@/theme';

import { Button } from './button';
import { Card } from './card';
import { Notice } from './notice';
import { Text } from './text';

const initials = (name?: string) => (name ?? '?').trim().slice(0, 1).toUpperCase() || '?';

export function inviteLink(code: string): string {
  const origin =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : APP_URL;
  return `${origin}/join#code=${code}`;
}

function Avatars({ me, partner }: { me?: string; partner?: string | null }) {
  const { c } = useTheme();
  return (
    <View style={styles.couple}>
      <View style={[styles.avatar, { backgroundColor: c.primarySoft }]}>
        <Text variant="heading">{initials(me)}</Text>
      </View>
      <Text variant="heading" color="primary">
        ♥
      </Text>
      {partner ? (
        <View style={[styles.avatar, { backgroundColor: c.surfaceMuted }]}>
          <Text variant="heading">{initials(partner)}</Text>
        </View>
      ) : (
        <View style={[styles.avatar, styles.dashed, { borderColor: c.accent }]}>
          <Text variant="title" color="accent">
            ?
          </Text>
        </View>
      )}
    </View>
  );
}

/** Home's couple header: invite flow while alone, "together for N days" once paired. */
export function CoupleCard() {
  const { user } = useAuth();
  const couple = useCouple();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const pending = getPendingInvite();

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED'
          ? 'Confirm your email first (see above), then invite your partner.'
          : e instanceof Error
            ? e.message
            : 'Something went wrong.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function share(code: string) {
    const link = inviteLink(code);
    const message = `Join me on Limy — our little diary for two 💞\n${link}\n\nOr enter this code in the app: ${code}`;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !navigator.share) {
      await Clipboard.setStringAsync(link);
      setCopied(true);
      return;
    }
    await Share.share({ message });
  }

  // An invite link opened before sign-in: continue straight to the join screen.
  useEffect(() => {
    if (couple.status === 'none' && pending) router.push('/join');
  }, [couple.status, pending]);

  if (couple.status === 'loading') return null;

  if (couple.status === 'none') {
    return (
      <Card>
        <Avatars me={user?.displayName} />
        <Text variant="heading" center>
          Invite your person
        </Text>
        <Text color="textMuted" center>
          Share a private link so you can keep memories together. Only the two of you can read them.
        </Text>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          label="Invite my partner"
          loading={busy}
          onPress={() =>
            run(async () => {
              await couple.createSpace();
            })
          }
        />
        <Button label="I have a code" variant="secondary" onPress={() => router.push('/join')} />
      </Card>
    );
  }

  if (couple.status === 'waitingForKey') {
    return <WaitingForKey partnerName={couple.partner?.displayName ?? 'your partner'} />;
  }
  return <ActiveCouple busy={busy} error={error} copied={copied} run={run} share={share} />;
}

/** Shown after this person reset their diary: their own safety code, for the partner to compare. */
function WaitingForKey({ partnerName }: { partnerName: string }) {
  const { user } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.all([getCrypto(), api.request('GET', '/v1/keys', { schema: keysResponseSchema })]).then(
      ([c, keys]) =>
        !cancelled && setCode(createCoupleCrypto(c).safetyCode(c.fromB64(keys.publicKey))),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <Card>
      <Avatars me={user?.displayName} partner={partnerName} />
      <Text variant="heading" center>
        Waiting for {partnerName}
      </Text>
      <Text color="textMuted" center>
        You started a new diary, so this device can’t open your shared memories yet. When{' '}
        {partnerName} opens Limy, they’ll be asked to share your couple key again.
      </Text>
      {code ? (
        <Text variant="caption" color="textMuted" center>
          Your safety code: <Text variant="bodyStrong">{code}</Text> — {partnerName} should see the
          same code.
        </Text>
      ) : null}
    </Card>
  );
}

function ActiveCouple({
  busy,
  error,
  copied,
  run,
  share,
}: {
  busy: boolean;
  error: string | null;
  copied: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  share: (code: string) => Promise<void>;
}) {
  const { user } = useAuth();
  const couple = useCouple();
  if (!couple.partner) {
    const code = couple.myInviteCode;
    return (
      <Card>
        <Avatars me={user?.displayName} />
        <Text variant="heading" center>
          {code ? 'Send this to your partner' : 'Invite your person'}
        </Text>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {code ? (
          <>
            <Text
              variant="title"
              center
              selectable
              style={{ letterSpacing: 2 }}
              accessibilityLabel={`Invite code ${code.split('').join(' ')}`}
            >
              {code}
            </Text>
            <Text variant="caption" color="textMuted" center>
              Works once, for 7 days. The code itself is the key — only share it with your partner.
            </Text>
            <Button
              label={copied ? 'Link copied ✓' : 'Share invite link'}
              onPress={() => share(code)}
            />
            <Button
              label="Make a new code"
              variant="secondary"
              loading={busy}
              onPress={() => run(() => couple.createInvite())}
            />
          </>
        ) : (
          <>
            <Text color="textMuted" center>
              Create a private invite code to send to your partner.
            </Text>
            <Button
              label="Create invite code"
              loading={busy}
              onPress={() => run(() => couple.createInvite())}
            />
          </>
        )}
      </Card>
    );
  }

  const days = daysTogether(couple.profile.startDate);
  return (
    <Card>
      <Avatars me={user?.displayName} partner={couple.partner.displayName} />
      <Text variant="heading" center>
        {couple.profile.title || `${user?.displayName} & ${couple.partner.displayName}`}
      </Text>
      {days ? (
        <Text
          variant="display"
          color="primary"
          center
          accessibilityLabel={`Together for ${days} days`}
        >
          {days.toLocaleString(user?.locale)}
          <Text color="textMuted"> days together</Text>
        </Text>
      ) : (
        <Button
          label="Add the day you got together"
          variant="secondary"
          onPress={() => router.push('/profile/couple')}
        />
      )}
      {couple.partnerNeedsKey ? (
        <Notice>
          <View style={{ gap: spacing.sm }}>
            <Text variant="bodyStrong">{couple.partnerNeedsKey.name} started a new diary</Text>
            <Text color="textMuted">
              Share your couple key again so they can read your shared memories. If you can, check
              this safety code matches the one on their phone:{' '}
              <Text variant="bodyStrong">{couple.partnerNeedsKey.safetyCode}</Text>
            </Text>
            <Button
              label="Share our key"
              loading={busy}
              onPress={() => run(() => couple.reshareToPartner())}
            />
          </View>
        </Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  couple: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    marginBottom: spacing.sm,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashed: { borderWidth: 2, borderStyle: 'dashed' },
});
