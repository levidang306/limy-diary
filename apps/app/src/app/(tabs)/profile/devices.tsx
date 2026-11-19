import type { Session } from '@limy/contracts';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { sessionsApi } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { spacing } from '@/theme';

type T = ReturnType<typeof useI18n>['t'];

function since(t: T, iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 2) return t('settings.devices.activeNow');
  if (mins < 60) return t('settings.devices.activeMinutes', { count: mins });
  const hours = Math.round(mins / 60);
  if (hours < 48) return t('settings.devices.activeHours', { count: hours });
  return t('settings.devices.activeDays', { count: Math.round(hours / 24) });
}

export default function Devices() {
  const { t } = useI18n();
  const platformLabel = (p: Session['platform']) => t(`settings.devices.platform.${p}`);
  const [items, setItems] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    sessionsApi.list().then(
      (res) => !cancelled && setItems(res.items),
      (e) =>
        !cancelled && setError(e instanceof ApiError ? e.message : t('settings.devices.loadError')),
    );
    return () => {
      cancelled = true;
    };
  }, [version, t]);

  async function revoke(id: string) {
    setRevoking(id);
    try {
      await sessionsApi.revoke(id);
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('settings.devices.revokeError'));
    } finally {
      setRevoking(null);
    }
  }

  return (
    <Screen title={t('settings.devices.title')} subtitle={t('settings.devices.subtitle')}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {items === null && !error ? (
        <Text color="textMuted">{t('common.status.loading')}</Text>
      ) : null}
      {items?.map((s) => (
        <Card key={s.id}>
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{s.deviceName ?? platformLabel(s.platform)}</Text>
              <Text variant="caption" color="textMuted">
                {platformLabel(s.platform)} ·{' '}
                {s.current ? t('settings.devices.thisDevice') : since(t, s.lastUsedAt)}
              </Text>
            </View>
            {s.current ? null : (
              <Button
                label={t('settings.devices.signOut')}
                variant="secondary"
                loading={revoking === s.id}
                onPress={() => revoke(s.id)}
              />
            )}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
