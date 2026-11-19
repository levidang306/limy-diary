import { router, type Href } from 'expo-router';
import { storageUsageSchema, type StorageUsage } from '@limy/contracts';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { VerifyEmailBanner } from '@/components/verify-email-banner';
import { api } from '@/lib/api';
import { spacing, useTheme } from '@/theme';

const LABS_ENABLED = __DEV__ || process.env.EXPO_PUBLIC_ENABLE_LABS === '1';

function Row({ title, detail, href }: { title: string; detail: string; href?: Href }) {
  const { c } = useTheme();
  return (
    <Pressable
      disabled={!href}
      onPress={() => href && router.push(href)}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: c.border },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" color="textMuted">
          {detail}
        </Text>
      </View>
      {href ? <Text color="textMuted">›</Text> : null}
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [storage, setStorage] = useState<StorageUsage | null>(null);
  useEffect(() => {
    let cancelled = false;
    api.request('GET', '/v1/me/storage', { schema: storageUsageSchema }).then(
      (s) => !cancelled && setStorage(s),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);
  if (!user) return null;
  const mb = (b: number) =>
    b >= 1024 ** 3
      ? `${(b / 1024 ** 3).toFixed(1)} GB`
      : `${Math.max(0.1, b / 1024 ** 2).toFixed(1)} MB`;

  return (
    <Screen title={Platform.OS === 'web' ? 'Settings' : 'Profile'}>
      <Card>
        <Text variant="heading">{user.displayName}</Text>
        <Text color="textMuted">{user.email}</Text>
      </Card>
      <VerifyEmailBanner />
      <Card style={{ paddingVertical: spacing.xs }}>
        <Row
          title="Export our journey"
          detail="Turn your memories into a PDF book"
          href="/profile/export"
        />
        <Row
          title="Diary lock"
          detail="Passphrase, recovery code, lock this device"
          href="/profile/diary-lock"
        />
        <Row
          title="Couple space"
          detail="Your partner, the day you met, invites"
          href="/profile/couple"
        />
        <Row
          title="Photo storage"
          detail={
            storage
              ? `${mb(storage.usedBytes)} of ${mb(storage.quotaBytes)} used · encrypted`
              : 'Checking…'
          }
        />
      </Card>
      <Card style={{ paddingVertical: spacing.xs }}>
        <Row
          title="Signed-in devices"
          detail="See where you’re signed in and sign out remotely"
          href="/profile/devices"
        />
        {user.hasPassword ? (
          <Row title="Change password" detail="Your login password" href="/profile/password" />
        ) : null}
        <Row
          title="Delete account"
          detail="Remove your account and diary for good"
          href="/profile/delete-account"
        />
        <Row
          title="Report a problem"
          detail="Tell the Limy team about a bug, your account or your safety"
          href="/profile/report"
        />
      </Card>
      <Card style={{ paddingVertical: spacing.xs }}>
        <Row title="Privacy policy" detail="What Limy can and can’t see" href="/privacy" />
        <Row title="Terms of use" detail="The agreement between you and Limy" href="/terms" />
      </Card>
      {LABS_ENABLED ? (
        <Card muted style={{ paddingVertical: spacing.xs }}>
          <Row
            title="Crypto lab"
            detail="Self-test & Argon2id benchmark for this device"
            href="/lab/crypto"
          />
        </Card>
      ) : null}
      <Button
        label="Sign out"
        variant="secondary"
        loading={signingOut}
        onPress={async () => {
          setSigningOut(true);
          await signOut();
        }}
      />
      <Text variant="caption" color="textMuted" center>
        Limy 0.1.0 · made with care for two
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
});
