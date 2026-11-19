import { PASSWORD_MIN } from '@limy/contracts';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';

export default function ChangePassword() {
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<ApiError | string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (next.length < PASSWORD_MIN)
      return setError(t('settings.password.tooShort', { min: PASSWORD_MIN }));
    setBusy(true);
    setError(null);
    try {
      await api.request('POST', '/v1/auth/password/change', {
        body: { currentPassword: current, newPassword: next },
      });
      setDone(true);
      setCurrent('');
      setNext('');
    } catch (e) {
      setError(e instanceof ApiError ? e : t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }

  const apiError = error instanceof ApiError ? error : null;
  return (
    <Screen title={t('settings.password.title')} subtitle={t('settings.password.subtitle')}>
      {done ? <Notice tone="success">{t('settings.password.done')}</Notice> : null}
      {typeof error === 'string' || (apiError && !apiError.details) ? (
        <Notice tone="error">{typeof error === 'string' ? error : apiError!.message}</Notice>
      ) : null}
      <TextField
        label={t('settings.password.current')}
        value={current}
        onChangeText={setCurrent}
        secure
        autoComplete="current-password"
      />
      <TextField
        label={t('settings.password.new')}
        value={next}
        onChangeText={setNext}
        secure
        autoComplete="new-password"
        error={apiError?.fieldError('newPassword')}
        hint={t('settings.password.hint', { min: PASSWORD_MIN })}
      />
      <Button
        label={t('settings.password.button')}
        onPress={submit}
        loading={busy}
        disabled={!current || !next}
      />
    </Screen>
  );
}
