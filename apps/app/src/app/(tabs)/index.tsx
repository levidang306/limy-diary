import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { VerifyEmailBanner } from '@/components/verify-email-banner';
import { useAuth } from '@/auth/auth-context';
import { EntryCard } from '@/components/entry-card';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';
import { radii, spacing, useTheme } from '@/theme';

function greeting(d = new Date()): string {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function HomeScreen() {
  const { c } = useTheme();
  const { user } = useAuth();
  const diary = useDiary();
  const [recent, setRecent] = useState<DiaryEntry[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    diary.listRecent(3).then(
      (r) => !cancelled && setRecent(r),
      () => !cancelled && setRecent([]),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when the diary changes
  }, [diary.version]);
  const firstName = user?.displayName.split(' ')[0];
  return (
    <Screen
      title={firstName ? `${greeting()}, ${firstName}` : greeting()}
      subtitle="Your little diary for two"
    >
      <VerifyEmailBanner />
      <Card>
        <View style={styles.couple}>
          <View style={[styles.avatar, { backgroundColor: c.primarySoft }]}>
            <Text variant="heading">You</Text>
          </View>
          <Text variant="heading" color="primary">
            ♥
          </Text>
          <View style={[styles.avatar, styles.dashed, { borderColor: c.accent }]}>
            <Text variant="title" color="accent">
              ?
            </Text>
          </View>
        </View>
        <Text variant="heading" center>
          Invite your person
        </Text>
        <Text color="textMuted" center>
          Share a private link so you can keep memories together. Only the two of you can read them.
        </Text>
        <Button label="Invite partner" disabled />
        <Text variant="caption" color="textMuted" center>
          Couple spaces arrive in Milestone 5.
        </Text>
      </Card>

      {recent && recent.length > 0 ? (
        <>
          <Text variant="heading">Recently in your diary</Text>
          {recent.map((e) => (
            <EntryCard key={e.id} entry={e} />
          ))}
          <Button
            label="Write today’s entry"
            variant="secondary"
            onPress={() => router.push('/diary/write')}
          />
        </>
      ) : recent ? (
        <EmptyState
          emoji="📖"
          title="Nothing written yet"
          body="Your first entry will appear here. Private by default — always."
        >
          <Button
            label="Write today’s entry"
            variant="secondary"
            onPress={() => router.push('/diary/write')}
          />
        </EmptyState>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  couple: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    marginBottom: spacing.sm,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashed: { borderWidth: 2, borderStyle: 'dashed' },
});
