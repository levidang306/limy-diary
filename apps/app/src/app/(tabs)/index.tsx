import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { VerifyEmailBanner } from '@/components/verify-email-banner';
import { useAuth } from '@/auth/auth-context';
import { CoupleCard } from '@/components/couple-card';
import { EntryCard } from '@/components/entry-card';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';

function greeting(d = new Date()): string {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function HomeScreen() {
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
      <CoupleCard />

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
