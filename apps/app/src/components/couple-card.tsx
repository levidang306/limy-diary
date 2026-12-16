import {
  computeCountdownDays,
  formatPartnerLocalTime,
  getUpcomingMilestone,
  keysResponseSchema,
  type MemberAvatar,
} from '@limy/contracts';
import { createCoupleCrypto } from '@limy/crypto';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { daysTogether, useCouple } from '@/couple/couple-store';
import { formatNumber, useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { APP_URL } from '@/lib/config';
import { getCrypto } from '@/lib/crypto';
import { today } from '@/lib/dates';
import { getPendingInvite } from '@/lib/pending-invite';
import { useRituals } from '@/rituals/rituals-store';
import { spacing, useTheme } from '@/theme';

import { Button } from './button';
import { Card } from './card';
import { CoupleAvatar } from './couple-avatar';
import { Icon } from './icon';
import { moodEmoji } from './mood-picker';
import { Notice } from './notice';
import { SkeletonCard } from './skeleton';
import { Text } from './text';

export function inviteLink(code: string): string {
  const origin =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : APP_URL;
  return `${origin}/join#code=${code}`;
}

function Avatars({
  me,
  myAvatar,
  partner,
  partnerAvatar,
}: {
  me?: string;
  myAvatar?: MemberAvatar | null;
  partner?: string | null;
  partnerAvatar?: MemberAvatar | null;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.couple}>
      <CoupleAvatar name={me} avatar={myAvatar} size={72} tint="primary" />
      <Icon name="heartFilled" size={18} color={c.primary} />
      {partner ? (
        <CoupleAvatar name={partner} avatar={partnerAvatar} size={72} tint="muted" />
      ) : (
        <CoupleAvatar name="?" size={72} dashed />
      )}
    </View>
  );
}

/** Home's editorial couple hero: encrypted portraits, days together, partner mood/LDR clock, and pinned countdown. */
export function CoupleCard() {
  const { user } = useAuth();
  const { t } = useI18n();
  const couple = useCouple();
  const rituals = useRituals();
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

  if (couple.status === 'loading') return <SkeletonCard lines={2} />;

  if (couple.status === 'none') {
    return (
      <Card>
        <Avatars me={user?.displayName} myAvatar={rituals.myAvatar} />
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

  if (couple.status === 'error' || !couple.space) {
    return (
      <Card>
        <Avatars me={user?.displayName} myAvatar={rituals.myAvatar} />
        <Text variant="heading" center>
          {t('settings.couple.title')}
        </Text>
        <Notice tone="error">{couple.error || t('settings.coupleStore.loadError')}</Notice>
        <Button
          label={t('common.actions.retry')}
          loading={busy}
          onPress={() => run(() => couple.reload())}
        />
      </Card>
    );
  }

  return <ActiveCouple busy={busy} error={error} copied={copied} run={run} share={share} />;
}

/** Shown after this person reset their diary: their own safety code, for the partner to compare. */
function WaitingForKey({ partnerName }: { partnerName: string }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const rituals = useRituals();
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
      <Avatars
        me={user?.displayName}
        myAvatar={rituals.myAvatar}
        partner={partnerName}
        partnerAvatar={rituals.partnerAvatar}
      />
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
  const rituals = useRituals();

  if (!couple.partner) {
    const code = couple.myInviteCode;
    return (
      <Card>
        <Avatars me={user?.displayName} myAvatar={rituals.myAvatar} />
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

  const partnerPulse = rituals.partnerPulse?.payload ?? null;
  const partnerLocalClock =
    partnerPulse?.tzOffsetMinutes !== undefined
      ? formatPartnerLocalTime(partnerPulse.tzOffsetMinutes, Date.now(), locale)
      : null;

  const pinned = rituals.pinnedMilestone;
  const pinnedCountdown = pinned
    ? computeCountdownDays(pinned.targetDate, pinned.recurrence, today())
    : null;

  return (
    <Card>
      <Avatars
        me={user?.displayName}
        myAvatar={rituals.myAvatar}
        partner={couple.partner.displayName}
        partnerAvatar={rituals.partnerAvatar}
      />
      <Text variant="heading" center>
        {couple.profile.title ||
          t('settings.coupleName', {
            me: user?.displayName ?? '',
            partner: couple.partner.displayName,
          })}
      </Text>

      {days ? (
        <View style={styles.counterBlock}>
          <Text
            variant="display"
            color="primary"
            center
            style={styles.tabular}
            accessibilityLabel={t('settings.coupleCard.togetherA11y', { count: days })}
          >
            {formatNumber(days, locale)}
            <Text color="textMuted">{t('settings.coupleCard.daysTogether', { count: days })}</Text>
          </Text>
          {milestone?.isToday ? (
            <Text variant="caption" color="primary" center style={{ fontWeight: '600' }}>
              {t('settings.home.milestones.reachedToday', { milestone: milestoneLabel ?? '' })}
            </Text>
          ) : milestone && milestone.daysRemaining <= 30 ? (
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
          ) : null}
        </View>
      ) : (
        <Button
          label={t('settings.coupleCard.addStartDate')}
          variant="secondary"
          onPress={() => router.push('/profile/couple')}
        />
      )}

      {/* Editorial unboxed metadata hairline: live partner mood/LDR clock + pinned reunion countdown */}
      {(partnerPulse || pinned) ? (
        <View style={[styles.metaStrip, { borderTopColor: c.hairline ?? c.border }]}>
          {partnerPulse ? (
            <View style={styles.metaRow}>
              <Text style={{ fontSize: 16, lineHeight: 20 }}>{moodEmoji(partnerPulse.mood)}</Text>
              <Text variant="caption" color="text" style={{ flex: 1 }} numberOfLines={2}>
                <Text variant="caption" style={{ fontWeight: '600' }}>
                  {couple.partner.displayName}
                </Text>
                {partnerLocalClock ? ` · ${t('rituals.pulse.localTime', { time: partnerLocalClock })}` : ''}
                {partnerPulse.note ? ` · ${partnerPulse.note}` : ''}
              </Text>
            </View>
          ) : null}

          {pinned && pinnedCountdown && pinned.payload ? (
            <Pressable
              onPress={() => router.push('/space' as never)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.metaRow, pressed && { opacity: 0.7 }]}
            >
              <Icon name="calendar" size={15} color={c.primary} />
              <Text variant="caption" color="text" style={{ flex: 1 }} numberOfLines={1}>
                {pinned.payload.title}
              </Text>
              <Text variant="caption" color="primary" style={[styles.tabular, { fontWeight: '600' }]}>
                {pinnedCountdown.isToday
                  ? t('rituals.milestones.today')
                  : pinnedCountdown.daysDelta > 0
                    ? t('rituals.milestones.daysLeft', { count: pinnedCountdown.daysDelta })
                    : t('rituals.milestones.daysAgo', {
                        count: Math.abs(pinnedCountdown.daysDelta),
                      })}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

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
    marginBottom: spacing.xs,
  },
  counterBlock: {
    gap: spacing.xs,
    alignItems: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  metaStrip: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
