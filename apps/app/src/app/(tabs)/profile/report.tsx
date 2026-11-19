import {
  createReportResponseSchema,
  REPORT_DETAILS_MAX,
  type ReportReason,
  type ReportTargetType,
} from '@limy/contracts';
import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Choice, Section } from '@/components/scope-picker';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useCouple } from '@/couple/couple-store';
import { api, ApiError } from '@/lib/api';

const REASONS: { value: ReportReason; emoji: string; title: string; body: string }[] = [
  {
    value: 'BUG',
    emoji: '🐞',
    title: 'Something isn’t working',
    body: 'A bug, a crash, something slow',
  },
  { value: 'ACCOUNT', emoji: '🔑', title: 'My account', body: 'Signing in, email, my diary lock' },
  { value: 'PRIVACY', emoji: '🔒', title: 'Privacy', body: 'A question or worry about my data' },
  {
    value: 'SAFETY',
    emoji: '🫶',
    title: 'I don’t feel safe',
    body: 'Something about my relationship',
  },
  { value: 'OTHER', emoji: '💬', title: 'Something else', body: 'Ideas and anything else' },
];

/**
 * "Report a problem" (PRD §5.9, SECURITY §10). What's written here is sent as plain text to the
 * Limy team, and the screen says so: nothing from the diary is attached.
 */
export default function ReportScreen() {
  const couple = useCouple();
  const paired = couple.status === 'active' && !!couple.partner;
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [aboutPartner, setAboutPartner] = useState(false);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function send() {
    if (!reason) return;
    setBusy(true);
    setError(null);
    const targetType: ReportTargetType = aboutPartner && paired ? 'PARTNER' : 'APP';
    try {
      await api.request('POST', '/v1/reports', {
        body: { targetType, reason, details: details.trim() },
        schema: createReportResponseSchema,
      });
      setSent(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <Screen title="Thank you" subtitle="Your message reached the Limy team.">
        <Notice tone="success">
          {reason === 'SAFETY'
            ? 'We’ll look at it as soon as we can. If you are in danger right now, please contact your local emergency number.'
            : 'We read every message. If we need more details, we’ll email you.'}
        </Notice>
        <Button label="Done" onPress={() => router.back()} />
      </Screen>
    );

  return (
    <Screen title="Report a problem" subtitle="Tell the Limy team what’s going on">
      <Notice>
        What you write here is sent to the Limy team as plain text so we can read it. Nothing from
        your diary is included — please don’t paste anything you want to keep private.
      </Notice>
      <Section label="WHAT IS IT ABOUT?">
        {REASONS.map((r) => (
          <Choice
            key={r.value}
            selected={reason === r.value}
            onPress={() => {
              setReason(r.value);
              if (r.value === 'SAFETY' && paired) setAboutPartner(true);
            }}
            emoji={r.emoji}
            title={r.title}
            body={r.body}
          />
        ))}
      </Section>
      {paired && (reason === 'SAFETY' || reason === 'OTHER') ? (
        <Section label="WHO IS IT ABOUT?">
          <Choice
            selected={aboutPartner}
            onPress={() => setAboutPartner(true)}
            emoji="💞"
            title={`About ${couple.partner?.displayName ?? 'my partner'}`}
            body="The team can see which account it’s about. Your partner isn’t told."
          />
          <Choice
            selected={!aboutPartner}
            onPress={() => setAboutPartner(false)}
            emoji="📱"
            title="About the app"
            body="Not about a person"
          />
        </Section>
      ) : null}
      <TextField
        label="Tell us more"
        value={details}
        onChangeText={setDetails}
        placeholder="What happened? What did you expect?"
        multiline
        maxLength={REPORT_DETAILS_MAX}
        style={{ minHeight: 120, textAlignVertical: 'top' }}
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        label="Send to the Limy team"
        onPress={send}
        loading={busy}
        disabled={!reason || !details.trim()}
      />
    </Screen>
  );
}
