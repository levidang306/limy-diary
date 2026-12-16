import { findOnThisDayEntries, type ResurfacedMemory } from '@limy/contracts';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { CoupleCard } from '@/components/couple-card';
import { DailyPromptCard } from '@/components/daily-prompt-card';
import { EmptyState } from '@/components/empty-state';
import { EntryCard } from '@/components/entry-card';
import { Icon } from '@/components/icon';
import { OnThisDayCard } from '@/components/on-this-day-card';
import { QuickTouchBar } from '@/components/quick-touch-bar';
import { Screen } from '@/components/screen';
import { SkeletonCard } from '@/components/skeleton';
import { Text } from '@/components/text';
import { VerifyEmailBanner } from '@/components/verify-email-banner';
import { useDiary, type DiaryEntry } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { today } from '@/lib/dates';
import { useRituals } from '@/rituals/rituals-store';
import { breakpoints, spacing, useTheme } from '@/theme';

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
  const { c } = useTheme();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const diary = useDiary();
  const rituals = useRituals();
  const [recent, setRecent] = useState<DiaryEntry[] | null>(null);
  const [onThisDayMemory, setOnThisDayMemory] = useState<ResurfacedMemory<DiaryEntry> | null>(null);

  useEffect(() => {
    let cancelled = false;
    const todayStr = today();
    diary.listRecent(4, 'ALL').then(
      (r) => !cancelled && setRecent(r),
      () => !cancelled && setRecent([]),
    );
    // O(1) indexed query for "On this day" memories instead of scanning every entry
    diary.listOnThisDay(todayStr, 'ALL').then(
      (matches) => {
        if (!cancelled) setOnThisDayMemory(findOnThisDayEntries(matches, todayStr)[0] ?? null);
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
  const isDesktop = width >= breakpoints.desktop;

  const readyCapsulesBanner =
    rituals.readyCapsulesCount > 0 ? (
      <Pressable
        onPress={() => router.push('/space?tab=capsules' as never)}
        accessibilityRole="button"
      >
        <Card style={{ backgroundColor: c.primarySoft, borderColor: c.primary }}>
          <View style={styles.capsuleBanner}>
            <Icon name="mailOpen" size={20} color={c.primary} />
            <Text variant="bodyStrong" color="primary" style={{ flex: 1 }}>
              {t('rituals.capsules.unlockNotice', { count: rituals.readyCapsulesCount })}
            </Text>
            <Icon name="chevronRight" size={18} color={c.primary} />
          </View>
        </Card>
      </Pressable>
    ) : null;

  const recentSection = (
    <View style={styles.section}>
      <View style={styles.recentHeader}>
        <Text variant="heading">{t('settings.home.recently')}</Text>
        {recent && recent.length > 0 ? (
          <Pressable
            onPress={() => router.push('/diary')}
            accessibilityRole="link"
            hitSlop={8}
          >
            <Text variant="caption" color="primary">
              {t('common.nav.diary')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {recent === null ? (
        <View style={styles.section}>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </View>
      ) : recent.length > 0 ? (
        <View style={styles.section}>
          {recent.map((e) => (
            <EntryCard key={e.id} entry={e} />
          ))}
        </View>
      ) : (
        <EmptyState
          title={t('settings.home.emptyTitle')}
          body={t('settings.home.emptyBody')}
        >
          <Button
            label={t('settings.home.writeToday')}
            variant="secondary"
            onPress={() => router.push('/diary/write')}
          />
        </EmptyState>
      )}
    </View>
  );

  return (
    <Screen
      title={firstName ? t('settings.home.greetingName', { greeting, name: firstName }) : greeting}
      subtitle={t('settings.home.subtitle')}
      wide
    >
      <VerifyEmailBanner />

      {isDesktop ? (
        <View style={styles.desktopGrid}>
          <View style={styles.leftCol}>
            <CoupleCard />
            <QuickTouchBar />
            {readyCapsulesBanner}
            {onThisDayMemory ? <OnThisDayCard memory={onThisDayMemory} /> : null}
          </View>
          <View style={styles.rightCol}>
            <DailyPromptCard />
            {recentSection}
          </View>
        </View>
      ) : (
        <View style={styles.section}>
          <CoupleCard />
          <QuickTouchBar />
          {readyCapsulesBanner}
          <DailyPromptCard />
          {onThisDayMemory ? <OnThisDayCard memory={onThisDayMemory} /> : null}
          {recentSection}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.lg },
  desktopGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xl,
  },
  leftCol: {
    flex: 5,
    gap: spacing.lg,
  },
  rightCol: {
    flex: 6,
    gap: spacing.lg,
  },
  capsuleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
