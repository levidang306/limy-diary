import { router } from 'expo-router';
import { getUpcomingMilestone, keysResponseSchema } from '@limy/contracts';
import { createCoupleCrypto } from '@limy/crypto';
import { useEffect, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { useAuth } from '@/auth/auth-context';
import { daysTogether, useCouple } from '@/couple/couple-store';
import { formatNumber, useI18n } from '@/i18n';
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
  const { t } = useI18n();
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
          ? t('settings.coupleCard.verifyEmailFirst')
          : e instanceof Error
            ? e.message
            : t('common.genericError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function share(code: string) {
    const link = inviteLink(code);
    const message = t('settings.coupleCard.shareMessage', { link, code });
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
          {t('settings.coupleCard.inviteHeading')}
        </Text>
        <Text color="textMuted" center>
          {t('settings.coupleCard.inviteBody')}
        </Text>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          label={t('settings.coupleCard.invitePartner')}
          loading={busy}
          onPress={() =>
            run(async () => {
              await couple.createSpace();
            })
          }
        />
        <Button
          label={t('settings.coupleCard.haveCode')}
          variant="secondary"
          onPress={() => router.push('/join')}
        />
      </Card>
    );
  }

  if (couple.status === 'waitingForKey') {
    return (
      <WaitingForKey
        partnerName={couple.partner?.displayName ?? t('settings.coupleCard.yourPartner')}
      />
    );
  }
  return <ActiveCouple busy={busy} error={error} copied={copied} run={run} share={share} />;
}

/** Shown after this person reset their diary: their own safety code, for the partner to compare. */
function WaitingForKey({ partnerName }: { partnerName: string }) {
  const { user } = useAuth();
  const { t } = useI18n();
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
        {t('settings.coupleCard.waitingHeading', { name: partnerName })}
      </Text>
      <Text color="textMuted" center>
        {t('settings.coupleCard.waitingBody', { name: partnerName })}
      </Text>
      {code ? (
        <Text variant="caption" color="textMuted" center>
          {t('settings.coupleCard.safetyCodeBefore')}
          <Text variant="bodyStrong">{code}</Text>
          {t('settings.coupleCard.safetyCodeAfter', { name: partnerName })}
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
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const couple = useCouple();
  if (!couple.partner) {
    const code = couple.myInviteCode;
    return (
      <Card>
        <Avatars me={user?.displayName} />
        <Text variant="heading" center>
          {code ? t('settings.coupleCard.sendToPartner') : t('settings.coupleCard.inviteHeading')}
        </Text>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {code ? (
          <>
            <Text
              variant="title"
              center
              selectable
              style={{ letterSpacing: 2 }}
              accessibilityLabel={t('settings.coupleCard.inviteCodeA11y', {
                code: code.split('').join(' '),
              })}
            >
              {code}
            </Text>
            <Text variant="caption" color="textMuted" center>
              {t('settings.coupleCard.codeNote')}
            </Text>
            <Button
              label={
                copied ? t('settings.coupleCard.linkCopied') : t('settings.coupleCard.shareLink')
              }
              onPress={() => share(code)}
            />
            <Button
              label={t('settings.coupleCard.newCode')}
              variant="secondary"
              loading={busy}
              onPress={() => run(() => couple.createInvite())}
            />
          </>
        ) : (
          <>
            <Text color="textMuted" center>
              {t('settings.coupleCard.createNote')}
            </Text>
            <Button
              label={t('settings.coupleCard.createCode')}
              loading={busy}
              onPress={() => run(() => couple.createInvite())}
            />
          </>
        )}
      </Card>
    );
  }

  const days = daysTogether(couple.profile.startDate);
  const milestone = days ? getUpcomingMilestone(days) : null;
  const milestoneLabel = locale.toLowerCase().startsWith('vi')
    ? milestone?.labelVi
    : milestone?.labelEn;

  return (
    <Card>
      <Avatars me={user?.displayName} partner={couple.partner.displayName} />
      <Text variant="heading" center>
        {couple.profile.title ||
          t('settings.coupleName', {
            me: user?.displayName ?? '',
            partner: couple.partner.displayName,
          })}
      </Text>
      {days ? (
        <>
          <Text
            variant="display"
            color="primary"
            center
            accessibilityLabel={t('settings.coupleCard.togetherA11y', { count: days })}
          >
            {formatNumber(days, locale)}
            <Text color="textMuted">{t('settings.coupleCard.daysTogether', { count: days })}</Text>
          </Text>
          {milestone?.isToday ? (
            <View style={[styles.milestonePill, { backgroundColor: c.primarySoft }]}>
              <Text variant="caption" color="primary" style={{ fontWeight: '600' }} center>
                {t('settings.home.milestones.reachedToday', { milestone: milestoneLabel ?? '' })}
              </Text>
            </View>
          ) : milestone && milestone.daysRemaining <= 30 ? (
            <View style={[styles.milestonePill, { backgroundColor: c.surfaceMuted }]}>
              <Text variant="caption" color="textMuted" center>
                {milestone.daysRemaining === 1
                  ? t('settings.home.milestones.upcomingTomorrow', {
                      milestone: milestoneLabel ?? '',
                    })
                  : t('settings.home.milestones.upcoming', {
                      count: milestone.daysRemaining,
                      milestone: milestoneLabel ?? '',
                    })}
              </Text>
            </View>
          ) : null}
        </>
      ) : (
        <Button
          label={t('settings.coupleCard.addStartDate')}
          variant="secondary"
          onPress={() => router.push('/profile/couple')}
        />
      )}
      {couple.partnerNeedsKey ? (
        <Notice>
          <View style={{ gap: spacing.sm }}>
            <Text variant="bodyStrong">
              {t('settings.coupleCard.partnerNewDiary', { name: couple.partnerNeedsKey.name })}
            </Text>
            <Text color="textMuted">
              {t('settings.coupleCard.partnerNewDiaryBody')}
              <Text variant="bodyStrong">{couple.partnerNeedsKey.safetyCode}</Text>
            </Text>
            <Button
              label={t('settings.coupleCard.shareKey')}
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
  milestonePill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    alignSelf: 'center',
    marginTop: spacing.xs,
  },
});
