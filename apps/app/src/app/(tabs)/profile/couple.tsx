import { LEAVE_CONFIRMATION } from '@limy/contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card } from '@/components/card';
import { CoupleCard } from '@/components/couple-card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { daysTogether, useCouple } from '@/couple/couple-store';
import { ApiError } from '@/lib/api';
import { formatDay, fromDay, today } from '@/lib/dates';
import { spacing } from '@/theme';

/** Couple space settings: names, the day you got together, invites, leaving. */
export default function CoupleSettings() {
  const { user } = useAuth();
  const couple = useCouple();
  const [title, setTitle] = useState(couple.profile.title ?? '');
  const [startDate, setStartDate] = useState(couple.profile.startDate ?? null);
  const [picking, setPicking] = useState(false);
  const [cal, setCal] = useState(() => {
    const d = fromDay(couple.profile.startDate ?? today());
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [confirm, setConfirm] = useState('');

  if (couple.status !== 'active' || !couple.space) {
    return (
      <Screen title="Couple space">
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
      setMsg({ tone: 'success', text: 'Saved. Only the two of you can read this.' });
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'Could not save.' });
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
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'Could not leave.' });
      setBusy(false);
    }
  }

  const days = daysTogether(startDate ?? undefined);
  return (
    <Screen title="Couple space" subtitle="Shared between the two of you · end-to-end encrypted">
      <CoupleCard />

      {couple.partner ? (
        <Card>
          <Text variant="heading">Our details</Text>
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
          <TextField
            label="Name for the two of you (optional)"
            value={title}
            onChangeText={setTitle}
            maxLength={60}
            placeholder={`${user?.displayName} & ${couple.partner.displayName}`}
          />
          <View style={{ gap: spacing.xs }}>
            <Text variant="label" color="textMuted">
              THE DAY YOU GOT TOGETHER
            </Text>
            <Button
              label={
                startDate
                  ? `${formatDay(startDate, user?.locale, { day: 'numeric', month: 'long', year: 'numeric' })}${days ? ` · ${days} days` : ''}`
                  : 'Choose a date'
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
              locale={user?.locale}
              onChangeMonth={(y, m) => setCal({ y, m })}
              onSelect={(d) => {
                if (d > today()) return;
                setStartDate(d);
                setPicking(false);
              }}
            />
          ) : null}
          <Button label="Save" onPress={save} loading={busy && !leaving} />
        </Card>
      ) : null}

      <Card muted>
        <Text variant="heading">Leave couple space</Text>
        <Text color="textMuted">
          You’ll lose access to your shared memories straight away, on every device.{' '}
          {couple.partner ? `${couple.partner.displayName} keeps them.` : ''} Your personal diary
          isn’t affected. What has already been seen can’t be “unseen”.
        </Text>
        {leaving ? (
          <>
            <TextField
              label={`Type ${LEAVE_CONFIRMATION} to confirm`}
              value={confirm}
              onChangeText={setConfirm}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <Button
              label="Leave"
              onPress={leave}
              loading={busy}
              disabled={confirm.trim() !== LEAVE_CONFIRMATION}
            />
            <Button label="Stay" variant="secondary" onPress={() => setLeaving(false)} />
          </>
        ) : (
          <Button
            label="Leave couple space…"
            variant="secondary"
            onPress={() => setLeaving(true)}
          />
        )}
      </Card>
    </Screen>
  );
}
