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
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';

/** Titles and bodies live under `settings.report.reason.<value>`. */
const REASONS: { value: ReportReason; emoji: string }[] = [
  { value: 'BUG', emoji: '🐞' },
  { value: 'ACCOUNT', emoji: '🔑' },
  { value: 'PRIVACY', emoji: '🔒' },
  { value: 'SAFETY', emoji: '🫶' },
  { value: 'OTHER', emoji: '💬' },
];

/**
 * "Report a problem" (PRD §5.9, SECURITY §10). What's written here is sent as plain text to the
 * Limy team, and the screen says so: nothing from the diary is attached.
 */
export default function ReportScreen() {
  const { t } = useI18n();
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
      setError(e instanceof ApiError ? e.message : t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <Screen
        title={t('settings.report.thanksTitle')}
        subtitle={t('settings.report.thanksSubtitle')}
      >
        <Notice tone="success">
          {reason === 'SAFETY'
            ? t('settings.report.thanksSafety')
            : t('settings.report.thanksDefault')}
        </Notice>
        <Button label={t('common.actions.done')} onPress={() => router.back()} />
      </Screen>
    );

  return (
    <Screen title={t('settings.report.title')} subtitle={t('settings.report.subtitle')}>
      <Notice>{t('settings.report.notice')}</Notice>
      <Section label={t('settings.report.whatAbout')}>
        {REASONS.map((r) => (
          <Choice
            key={r.value}
            selected={reason === r.value}
            onPress={() => {
              setReason(r.value);
              if (r.value === 'SAFETY' && paired) setAboutPartner(true);
            }}
            emoji={r.emoji}
            title={t(`settings.report.reason.${r.value}.title`)}
            body={t(`settings.report.reason.${r.value}.body`)}
          />
        ))}
      </Section>
      {paired && (reason === 'SAFETY' || reason === 'OTHER') ? (
        <Section label={t('settings.report.whoAbout')}>
          <Choice
            selected={aboutPartner}
            onPress={() => setAboutPartner(true)}
            emoji="💞"
            title={
              couple.partner
                ? t('settings.report.aboutPartner', { name: couple.partner.displayName })
                : t('settings.report.aboutMyPartner')
            }
            body={t('settings.report.aboutPartnerBody')}
          />
          <Choice
            selected={!aboutPartner}
            onPress={() => setAboutPartner(false)}
            emoji="📱"
            title={t('settings.report.aboutApp')}
            body={t('settings.report.aboutAppBody')}
          />
        </Section>
      ) : null}
      <TextField
        label={t('settings.report.detailsLabel')}
        value={details}
        onChangeText={setDetails}
        placeholder={t('settings.report.detailsPlaceholder')}
        multiline
        maxLength={REPORT_DETAILS_MAX}
        style={{ minHeight: 120, textAlignVertical: 'top' }}
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        label={t('settings.report.send')}
        onPress={send}
        loading={busy}
        disabled={!reason || !details.trim()}
      />
    </Screen>
  );
}
