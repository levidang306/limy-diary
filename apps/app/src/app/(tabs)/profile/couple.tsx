import { LEAVE_CONFIRMATION } from '@limy/contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card } from '@/components/card';
import { CoupleAvatar } from '@/components/couple-avatar';
import { CoupleCard } from '@/components/couple-card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { daysTogether, useCouple } from '@/couple/couple-store';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { formatDay, fromDay, today } from '@/lib/dates';
import { pickAvatarPhoto } from '@/lib/photos';
import { useRituals } from '@/rituals/rituals-store';
import { spacing } from '@/theme';

/** Couple space settings: names, encrypted portrait, the day you got together, invites, leaving. */
export default function CoupleSettings() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const couple = useCouple();
  const rituals = useRituals();
  const [title, setTitle] = useState(couple.profile.title ?? '');
  const [startDate, setStartDate] = useState(couple.profile.startDate ?? null);
  const [picking, setPicking] = useState(false);
  const [cal, setCal] = useState(() => {
    const d = fromDay(couple.profile.startDate ?? today());
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [confirm, setConfirm] = useState('');

  if (couple.status !== 'active' || !couple.space) {
    return (
      <Screen title={t('settings.couple.title')}>
        <CoupleCard />
      </Screen>
    );
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await couple.updateProfile({
        ...(title.trim() ? { title: title.trim() } : {}),
        ...(startDate ? { startDate } : {}),
      });
      setMsg({ tone: 'success', text: t('settings.couple.saved') });
    } catch (e) {
      setMsg({
        tone: 'error',
        text: e instanceof ApiError ? e.message : t('settings.couple.saveError'),
      });
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    try {
      await couple.leave();
      router.replace('/');
    } catch (e) {
      setMsg({
        tone: 'error',
        text: e instanceof ApiError ? e.message : t('settings.couple.leaveError'),
      });
      setBusy(false);
    }
  }

  async function updatePortrait() {
    setMsg(null);
    try {
      const picked = await pickAvatarPhoto();
      if (!picked) return;
      setAvatarBusy(true);
      await rituals.uploadMyAvatar(picked);
    } catch (e) {
      setMsg({
        tone: 'error',
        text: e instanceof Error ? e.message : t('common.genericError'),
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  const days = daysTogether(startDate ?? undefined);
  const longDate = (d: string) =>
    formatDay(d, locale, { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <Screen title={t('settings.couple.title')} subtitle={t('settings.couple.subtitle')}>
      <CoupleCard />

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <CoupleAvatar name={user?.displayName} avatar={rituals.myAvatar} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="heading">{t('rituals.avatar.title')}</Text>
            <Text variant="caption" color="textMuted">
              {t('rituals.avatar.hint')}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button
              label={
                avatarBusy
                  ? t('rituals.avatar.uploading')
                  : rituals.myAvatar
                    ? t('rituals.avatar.change')
                    : t('rituals.avatar.upload')
              }
              variant="secondary"
              loading={avatarBusy}
              onPress={updatePortrait}
            />
          </View>
          {rituals.myAvatar ? (
            <Button
              label={t('rituals.avatar.remove')}
              variant="secondary"
              disabled={avatarBusy}
              onPress={async () => {
                setAvatarBusy(true);
                try {
                  await rituals.removeMyAvatar();
                } finally {
                  setAvatarBusy(false);
                }
              }}
            />
          ) : null}
        </View>
      </Card>

      {couple.partner ? (
        <Card>
          <Text variant="heading">{t('settings.couple.detailsHeading')}</Text>
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
          <TextField
            label={t('settings.couple.nameLabel')}
            value={title}
            onChangeText={setTitle}
            maxLength={60}
            placeholder={t('settings.coupleName', {
              me: user?.displayName ?? '',
              partner: couple.partner.displayName,
            })}
          />
          <View style={{ gap: spacing.xs }}>
            <Text variant="label" color="textMuted">
              {t('settings.couple.startLabel')}
            </Text>
            <Button
              label={
                startDate
                  ? days
                    ? t('settings.couple.dateWithDays', {
                        date: longDate(startDate),
                        days: t('common.count.days', { count: days }),
                      })
                    : longDate(startDate)
                  : t('settings.couple.chooseDate')
              }
              variant="secondary"
              onPress={() => setPicking((p) => !p)}
            />
          </View>
          {picking ? (
            <Calendar
              year={cal.y}
              month={cal.m}
              selected={startDate}
              locale={locale}
              onChangeMonth={(y, m) => setCal({ y, m })}
              onSelect={(d) => {
                if (d > today()) return;
                setStartDate(d);
                setPicking(false);
              }}
            />
          ) : null}
          <Button label={t('common.actions.save')} onPress={save} loading={busy && !leaving} />
        </Card>
      ) : null}

      <Card muted>
        <Text variant="heading">{t('settings.couple.leaveHeading')}</Text>
        <Text color="textMuted">
          {[
            t('settings.couple.leaveBody'),
            couple.partner
              ? t('settings.couple.leavePartnerKeeps', { name: couple.partner.displayName })
              : null,
            t('settings.couple.leaveBodyEnd'),
          ]
            .filter(Boolean)
            .join(' ')}
        </Text>
        {leaving ? (
          <>
            <TextField
              label={t('settings.typeToConfirm', { word: LEAVE_CONFIRMATION })}
              value={confirm}
              onChangeText={setConfirm}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <Button
              label={t('settings.couple.leave')}
              onPress={leave}
              loading={busy}
              disabled={confirm.trim() !== LEAVE_CONFIRMATION}
            />
            <Button
              label={t('settings.couple.stay')}
              variant="secondary"
              onPress={() => setLeaving(false)}
            />
          </>
        ) : (
          <Button
            label={t('settings.couple.leaveStart')}
            variant="secondary"
            onPress={() => setLeaving(true)}
          />
        )}
      </Card>
    </Screen>
  );
}
