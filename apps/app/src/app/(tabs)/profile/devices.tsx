import type { Session } from '@limy/contracts';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { sessionsApi } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { ApiError } from '@/lib/api';
import { spacing } from '@/theme';

const PLATFORM_LABEL = { IOS: 'iPhone / iPad', ANDROID: 'Android', WEB: 'Web browser' } as const;

function since(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 2) return 'active now';
  if (mins < 60) return `active ${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `active ${hours} h ago`;
  return `active ${Math.round(hours / 24)} days ago`;
}

export default function Devices() {
  const [items, setItems] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    sessionsApi.list().then(
      (res) => !cancelled && setItems(res.items),
      (e) => !cancelled && setError(e instanceof ApiError ? e.message : 'Could not load devices.'),
    );
    return () => {
      cancelled = true;
    };
  }, [version]);

  async function revoke(id: string) {
    setRevoking(id);
    try {
      await sessionsApi.revoke(id);
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not sign out that device.');
    } finally {
      setRevoking(null);
    }
  }

  return (
    <Screen title="Signed-in devices" subtitle="Sign out any device you don’t recognise.">
      {error ? <Notice tone="error">{error}</Notice> : null}
      {items === null && !error ? <Text color="textMuted">Loading…</Text> : null}
      {items?.map((s) => (
        <Card key={s.id}>
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{s.deviceName ?? PLATFORM_LABEL[s.platform]}</Text>
              <Text variant="caption" color="textMuted">
                {PLATFORM_LABEL[s.platform]} · {s.current ? 'this device' : since(s.lastUsedAt)}
              </Text>
            </View>
            {s.current ? null : (
              <Button
                label="Sign out"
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
