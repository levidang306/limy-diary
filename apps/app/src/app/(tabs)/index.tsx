import { router } from 'expo-router';
import { findOnThisDayEntries, type ResurfacedMemory } from '@limy/contracts';
import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { VerifyEmailBanner } from '@/components/verify-email-banner';
import { useAuth } from '@/auth/auth-context';
import { CoupleCard } from '@/components/couple-card';
import { DailyPromptCard } from '@/components/daily-prompt-card';
import { EntryCard } from '@/components/entry-card';
import { OnThisDayCard } from '@/components/on-this-day-card';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { today } from '@/lib/dates';

function greetingKey(d = new Date()) {
  const h = d.getHours();
  return h < 12
    ? 'settings.home.greeting.morning'
    : h < 18
      ? 'settings.home.greeting.afternoon'
      : 'settings.home.greeting.evening';
}

export default function HomeScreen() {
  const { user } = useAuth();
  const { t } = useI18n();
  const diary = useDiary();
  const [recent, setRecent] = useState<DiaryEntry[] | null>(null);
  const [onThisDayMemory, setOnThisDayMemory] = useState<ResurfacedMemory<DiaryEntry> | null>(null);

  useEffect(() => {
    let cancelled = false;
    diary.listRecent(3, 'ALL').then(
      (r) => !cancelled && setRecent(r),
      () => !cancelled && setRecent([]),
    );
    diary.listAll('ALL').then(
      (all) => {
        if (cancelled) return;
        const matches = findOnThisDayEntries(all, today());
        setOnThisDayMemory(matches[0] ?? null);
      },
      () => {
        if (!cancelled) setOnThisDayMemory(null);
      },
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when the diary changes
  }, [diary.version]);
  const firstName = user?.displayName.split(' ')[0];
  const greeting = t(greetingKey());
  return (
    <Screen
      title={firstName ? t('settings.home.greetingName', { greeting, name: firstName }) : greeting}
      subtitle={t('settings.home.subtitle')}
    >
      <VerifyEmailBanner />
      <CoupleCard />
      {onThisDayMemory ? <OnThisDayCard memory={onThisDayMemory} /> : null}
      <DailyPromptCard />

      {recent && recent.length > 0 ? (
        <>
          <Text variant="heading">{t('settings.home.recently')}</Text>
          {recent.map((e) => (
            <EntryCard key={e.id} entry={e} />
          ))}
          <Button
            label={t('settings.home.writeToday')}
            variant="secondary"
            onPress={() => router.push('/diary/write')}
          />
        </>
      ) : recent ? (
        <EmptyState
          emoji="📖"
          title={t('settings.home.emptyTitle')}
          body={t('settings.home.emptyBody')}
        >
          <Button
            label={t('settings.home.writeToday')}
            variant="secondary"
            onPress={() => router.push('/diary/write')}
          />
        </EmptyState>
      ) : null}
    </Screen>
  );
}
