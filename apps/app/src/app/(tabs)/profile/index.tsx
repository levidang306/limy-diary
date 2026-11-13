import { router, type Href } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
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
  return (
    <Screen title={Platform.OS === 'web' ? 'Settings' : 'Profile'}>
      <Card style={{ paddingVertical: spacing.xs }}>
        <Row
          title="Export our journey"
          detail="Turn your memories into a PDF book"
          href="/profile/export"
        />
        <Row title="Diary lock" detail="Passphrase & recovery code (Milestone 2)" />
        <Row title="Couple space" detail="Invite or manage your partner (Milestone 5)" />
        <Row title="Account" detail="Email, devices, sign out (Milestone 1)" />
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
