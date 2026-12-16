import type { WidgetKind, WidgetQuickAction, WidgetSize, WidgetTheme } from '@limy/contracts';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Text } from '@/components/text';
import {
  DailyPromptWidgetTile,
  DaysCountdownWidgetTile,
  PartnerStatusWidgetTile,
  PhotoFrameWidgetTile,
  QuickTapWidgetTile,
} from '@/components/widget-previews';
import { useCouple } from '@/couple/couple-store';
import { useI18n } from '@/i18n';
import { useRituals } from '@/rituals/rituals-store';
import { breakpoints, radii, spacing, useTheme } from '@/theme';
import { useWidgets } from '@/widgets/widget-store';

type WidgetSelection = WidgetKind | 'all';
type PreviewSizeTab = 'small' | 'medium' | 'large' | 'lock';
type PlatformGuide = 'ios' | 'android';

const WIDGET_TABS: Array<{ id: WidgetSelection; icon: IconName; labelKey: string }> = [
  { id: 'days_countdown', icon: 'heartFilled', labelKey: 'widgets.shortLabels.daysCountdown' },
  { id: 'partner_status', icon: 'clock', labelKey: 'widgets.shortLabels.partnerStatus' },
  { id: 'photo_frame', icon: 'camera', labelKey: 'widgets.shortLabels.photoFrame' },
  { id: 'daily_prompt', icon: 'sparkles', labelKey: 'widgets.shortLabels.dailyPrompt' },
  { id: 'quick_tap', icon: 'send', labelKey: 'widgets.shortLabels.quickTap' },
  { id: 'all', icon: 'list', labelKey: 'widgets.shortLabels.all' },
];

const THEME_SWATCHES: Array<{
  id: WidgetTheme;
  bg: string;
  card: string;
  accent: string;
  labelKey: string;
}> = [
  { id: 'warm', bg: '#EFE5DA', card: '#FFFCF8', accent: '#B5475F', labelKey: 'widgets.themes.warm' },
  { id: 'dark', bg: '#161212', card: '#2A2322', accent: '#F2A7B5', labelKey: 'widgets.themes.dark' },
  { id: 'photo', bg: '#4E313A', card: '#69414D', accent: '#F7C6CF', labelKey: 'widgets.themes.photo' },
];

/** Visual-first Mobile Widget Studio: focused phone showcase, minimal scannable copy, visual theme swatches, collapsible setup. */
export default function WidgetStudioScreen() {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const couple = useCouple();
  const rituals = useRituals();
  const {
    preferences,
    snapshot,
    lastSyncedAt,
    syncing,
    updatePreferences,
    syncNow,
    sendQuickAction,
  } = useWidgets();

  const [selected, setSelected] = useState<WidgetSelection>('days_countdown');
  const [sizeTab, setSizeTab] = useState<PreviewSizeTab>('medium');
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<PlatformGuide>('ios');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const isDesktop = width >= breakpoints.desktop;
  const paired = couple.status === 'active' && !!couple.partner;

  const previewSnapshot = useMemo(() => {
    if (snapshot.paired) return snapshot;
    const sampleNote = t('widgets.sample.note');
    const sampleCaption = t('widgets.sample.photoCaption');
    return {
      ...snapshot,
      couple: {
        ...snapshot.couple,
        title: `${snapshot.couple.myName} & ${t('widgets.sample.partnerName')}`,
        partnerName: t('widgets.sample.partnerName'),
        partnerInitial: t('widgets.sample.partnerInitial'),
        daysTogether: snapshot.couple.daysTogether ?? 365,
      },
      countdown: snapshot.countdown ?? {
        id: 'sample-reunion',
        title: t('widgets.sample.reunionTitle'),
        kind: 'REUNION' as const,
        targetDate: '2027-01-14',
        daysDelta: 14,
        isToday: false,
      },
      partnerStatus: snapshot.partnerStatus ?? {
        mood: 'great' as const,
        moodEmoji: '🥰',
        note: snapshot.privacyBlur ? null : sampleNote,
        noteRedacted: snapshot.privacyBlur,
        localTime: '21:30',
        tzOffsetMinutes: 420,
        updatedAt: snapshot.updatedAt,
      },
      latestPhoto: snapshot.latestPhoto ?? {
        entryId: '',
        photoUri: null,
        authorName: t('widgets.sample.partnerName'),
        occurredOn: snapshot.updatedAt.slice(0, 10),
        caption: snapshot.privacyBlur ? null : sampleCaption,
        captionRedacted: snapshot.privacyBlur,
        blurred: snapshot.privacyBlur,
      },
    };
  }, [snapshot, t]);

  const syncedClock = useMemo(() => {
    if (!lastSyncedAt) return null;
    try {
      return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
        new Date(lastSyncedAt),
      );
    } catch {
      return null;
    }
  }, [lastSyncedAt, locale]);

  async function handleQuickTap(action: WidgetQuickAction) {
    setFeedback(null);
    if (!paired) {
      setFeedback({ tone: 'error', text: t('widgets.studio.pairRequiredForQuickTap') });
      return;
    }
    setSendingId(action.id);
    try {
      await sendQuickAction({ mood: action.mood, note: action.note });
      setFeedback({
        tone: 'success',
        text: t('widgets.studio.quickTapSent', { emoji: action.emoji, label: action.label }),
      });
    } catch (e) {
      setFeedback({
        tone: 'error',
        text: e instanceof Error ? e.message : t('common.genericError'),
      });
    } finally {
      setSendingId(null);
    }
  }

  async function handleSync() {
    setFeedback(null);
    try {
      await syncNow();
      setFeedback({ tone: 'success', text: t('widgets.studio.syncedNotice') });
    } catch (e) {
      setFeedback({
        tone: 'error',
        text: e instanceof Error ? e.message : t('common.genericError'),
      });
    }
  }

  const effectiveSize: WidgetSize = sizeTab === 'lock' ? 'lock_rectangular' : sizeTab;
  const isDarkWallpaper = preferences.theme !== 'warm';
  const wallpaperBg =
    preferences.theme === 'dark'
      ? '#171313'
      : preferences.theme === 'photo'
        ? '#422B33'
        : '#EDE3D7';

  function renderSingleWidget(kind: WidgetKind) {
    switch (kind) {
      case 'days_countdown':
        return (
          <DaysCountdownWidgetTile
            snapshot={previewSnapshot}
            size={effectiveSize}
            onPress={() => router.push('/space?tab=countdowns' as never)}
          />
        );
      case 'partner_status':
        return (
          <PartnerStatusWidgetTile
            snapshot={previewSnapshot}
            size={effectiveSize}
            onPress={() => router.push('/' as never)}
          />
        );
      case 'photo_frame':
        return (
          <PhotoFrameWidgetTile
            snapshot={previewSnapshot}
            size={effectiveSize}
            onPress={() =>
              router.push(
                (previewSnapshot.latestPhoto?.entryId
                  ? `/diary/entry/${previewSnapshot.latestPhoto.entryId}`
                  : '/diary/write') as never,
              )
            }
          />
        );
      case 'daily_prompt':
        return (
          <DailyPromptWidgetTile
            snapshot={previewSnapshot}
            size={effectiveSize}
            onPress={() => router.push('/' as never)}
          />
        );
      case 'quick_tap':
        return (
          <QuickTapWidgetTile
            snapshot={previewSnapshot}
            size={effectiveSize === 'small' ? 'medium' : effectiveSize}
            sendingId={sendingId}
            onQuickTap={handleQuickTap}
          />
        );
    }
  }

  const pickerTabs = WIDGET_TABS.map((tab) => {
    const active = selected === tab.id;
    return (
      <Pressable
        key={tab.id}
        onPress={() => setSelected(tab.id)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          styles.pickerItem,
          {
            backgroundColor: active ? c.primary : c.surface,
            borderColor: active ? c.primary : c.border,
          },
          pressed && { opacity: 0.85 },
        ]}
      >
        <Icon name={tab.icon} size={15} color={active ? c.textInverse : c.textMuted} />
        <Text
          variant="caption"
          style={{
            color: active ? c.textInverse : c.text,
            fontWeight: active ? '600' : '400',
          }}
        >
          {t(tab.labelKey as never)}
        </Text>
      </Pressable>
    );
  });

  const phoneShowcase = (
    <View style={styles.stageCol}>
      {/* Compact 5-widget + All picker: wraps cleanly on desktop, scrolls cleanly on mobile */}
      {isDesktop ? (
        <View style={styles.widgetPickerWrap}>{pickerTabs}</View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.widgetPickerScroll}
          contentContainerStyle={styles.widgetPickerRow}
        >
          {pickerTabs}
        </ScrollView>
      )}

      {feedback ? <Notice tone={feedback.tone}>{feedback.text}</Notice> : null}

      {/* Sleek phone wallpaper stage */}
      <View
        style={[
          styles.phoneCanvas,
          { backgroundColor: wallpaperBg, borderColor: c.border },
        ]}
      >
        {/* Minimal phone status bar */}
        <View style={styles.phoneStatusBar}>
          <Text
            variant="caption"
            style={[
              styles.tabular,
              {
                color: isDarkWallpaper ? 'rgba(255,248,241,0.88)' : '#4E3F3B',
                fontWeight: '600',
              },
            ]}
          >
            09:41
          </Text>
          <Text
            variant="caption"
            style={{
              color: isDarkWallpaper ? 'rgba(255,248,241,0.7)' : '#76655F',
            }}
          >
            {sizeTab === 'lock'
              ? t('widgets.studio.lockPreviewLabel')
              : preferences.privacyBlur
                ? t('widgets.studio.privacyBlurOn')
                : t('widgets.studio.homePreviewLabel')}
          </Text>
        </View>

        {/* Active preview content */}
        {sizeTab === 'lock' ? (
          <View style={styles.lockShowcase}>
            <Text
              variant="display"
              style={[styles.tabular, { color: '#FFFCF8', fontSize: 52, lineHeight: 56 }]}
            >
              09:41
            </Text>
            <View style={styles.lockWidgetsRow}>
              <DaysCountdownWidgetTile
                snapshot={previewSnapshot}
                size="lock_circular"
                onPress={() => router.push('/space?tab=countdowns' as never)}
              />
              <View style={{ flex: 1, gap: spacing.sm }}>
                <DaysCountdownWidgetTile
                  snapshot={previewSnapshot}
                  size="lock_rectangular"
                  onPress={() => router.push('/space?tab=countdowns' as never)}
                />
                <PartnerStatusWidgetTile
                  snapshot={previewSnapshot}
                  size="lock_rectangular"
                  onPress={() => router.push('/' as never)}
                />
              </View>
            </View>
          </View>
        ) : selected === 'all' ? (
          <View style={styles.allGrid}>
            <View style={styles.smallPairRow}>
              <DaysCountdownWidgetTile
                snapshot={previewSnapshot}
                size="small"
                onPress={() => setSelected('days_countdown')}
              />
              <PhotoFrameWidgetTile
                snapshot={previewSnapshot}
                size="small"
                onPress={() => setSelected('photo_frame')}
              />
            </View>
            <PartnerStatusWidgetTile
              snapshot={previewSnapshot}
              size="medium"
              onPress={() => setSelected('partner_status')}
            />
            <DailyPromptWidgetTile
              snapshot={previewSnapshot}
              size="medium"
              onPress={() => setSelected('daily_prompt')}
            />
            <QuickTapWidgetTile
              snapshot={previewSnapshot}
              size="medium"
              sendingId={sendingId}
              onQuickTap={handleQuickTap}
            />
          </View>
        ) : (
          <View style={styles.focusedStage}>
            {renderSingleWidget(selected)}
            {/* Subtle app-icon row silhouette to ground the widget on a real Home Screen */}
            <View style={styles.dockSilhouette} accessibilityElementsHidden>
              {[0, 1, 2, 3].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.ghostAppIcon,
                    {
                      backgroundColor: isDarkWallpaper
                        ? 'rgba(255,248,241,0.1)'
                        : 'rgba(59,47,47,0.08)',
                    },
                  ]}
                />
              ))}
            </View>
          </View>
        )}

        {/* Compact size switcher centered cleanly at the bottom of the stage */}
        <View style={styles.stageFooter}>
          <View style={styles.sizeBarWrap}>
            <Segmented
              options={[
                { value: 'small' as PreviewSizeTab, label: t('widgets.sizes.small') },
                { value: 'medium' as PreviewSizeTab, label: t('widgets.sizes.medium') },
                { value: 'large' as PreviewSizeTab, label: t('widgets.sizes.large') },
                { value: 'lock' as PreviewSizeTab, label: t('widgets.sizes.lock') },
              ]}
              value={sizeTab}
              onChange={setSizeTab}
            />
          </View>
          {!snapshot.paired ? (
            <Text
              variant="caption"
              center
              style={{
                color: isDarkWallpaper ? 'rgba(255,248,241,0.68)' : '#76655F',
              }}
            >
              {t('widgets.studio.sampleModeBanner')}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );

  const controlsPanel = (
    <View style={styles.inspectorCol}>
      {/* Single unified, quiet control card — zero walls of text */}
      <Card>
        {/* 1. Visual Theme Swatches */}
        <View style={styles.sectionBlock}>
          <Text variant="bodyStrong">{t('widgets.studio.themeTitle')}</Text>
          <View style={styles.swatchRow}>
            {THEME_SWATCHES.map((swatch) => {
              const active = preferences.theme === swatch.id;
              return (
                <Pressable
                  key={swatch.id}
                  onPress={() => void updatePreferences({ theme: swatch.id })}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={t(swatch.labelKey as never)}
                  style={({ pressed }) => [
                    styles.swatchBtn,
                    {
                      borderColor: active ? c.primary : c.border,
                      backgroundColor: c.surface,
                    },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <View style={[styles.swatchPreview, { backgroundColor: swatch.bg }]}>
                    <View style={[styles.swatchMiniCard, { backgroundColor: swatch.card }]}>
                      <View style={[styles.swatchDot, { backgroundColor: swatch.accent }]} />
                      <View
                        style={[
                          styles.swatchLine,
                          { backgroundColor: swatch.accent, opacity: 0.35 },
                        ]}
                      />
                    </View>
                  </View>
                  <Text
                    variant="caption"
                    style={{
                      color: active ? c.primary : c.text,
                      fontWeight: active ? '600' : '400',
                    }}
                  >
                    {t(swatch.labelKey as never)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: c.hairline ?? c.border }]} />

        {/* 2. Single-row Privacy Blur Switch */}
        <View style={styles.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong">{t('widgets.studio.privacyTitle')}</Text>
            <Text variant="caption" color="textMuted">
              {t('widgets.studio.privacyBody')}
            </Text>
          </View>
          <Pressable
            onPress={() => void updatePreferences({ privacyBlur: !preferences.privacyBlur })}
            accessibilityRole="switch"
            accessibilityState={{ checked: preferences.privacyBlur }}
            accessibilityLabel={t('widgets.studio.privacyTitle')}
            style={({ pressed }) => [styles.toggleHitbox, pressed && { opacity: 0.85 }]}
          >
            <View
              style={[
                styles.toggleTrack,
                {
                  backgroundColor: preferences.privacyBlur ? c.primary : c.border,
                  justifyContent: preferences.privacyBlur ? 'flex-end' : 'flex-start',
                },
              ]}
            >
              <View style={[styles.toggleThumb, { backgroundColor: c.textInverse }]} />
            </View>
          </Pressable>
        </View>

        {/* 3. Pinned Countdown (only if couple has milestones) */}
        {rituals.milestones.length > 0 ? (
          <>
            <View style={[styles.divider, { backgroundColor: c.hairline ?? c.border }]} />
            <View style={styles.sectionBlock}>
              <Text variant="bodyStrong">{t('widgets.studio.countdownTitle')}</Text>
              <View style={{ gap: spacing.xs }}>
                {rituals.milestones.map((m) => {
                  const active =
                    preferences.pinnedMilestoneId === m.id ||
                    (!preferences.pinnedMilestoneId && m.pinned);
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => void updatePreferences({ pinnedMilestoneId: m.id })}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.milestoneRow,
                        {
                          borderColor: active ? c.primary : c.border,
                          backgroundColor: active ? c.primarySoft : c.surfaceMuted,
                        },
                        pressed && { opacity: 0.78 },
                      ]}
                    >
                      <Icon
                        name={active ? 'checkCircle' : 'circle'}
                        size={16}
                        color={active ? c.primary : c.textMuted}
                      />
                      <Text variant="caption" style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>
                        {m.payload?.title ?? m.targetDate}
                      </Text>
                      <Text variant="caption" color="textMuted" style={styles.tabular}>
                        {m.targetDate}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        ) : null}

        <View style={[styles.divider, { backgroundColor: c.hairline ?? c.border }]} />

        {/* 4. Primary Sync CTA + Quiet Timestamp */}
        <View style={{ gap: spacing.xs }}>
          <Button label={t('widgets.studio.syncNow')} loading={syncing} onPress={handleSync} />
          <Text variant="caption" color="textMuted" center style={styles.tabular}>
            {syncedClock
              ? `${t('widgets.studio.lastSynced', { time: syncedClock })} · ${t('widgets.studio.e2eeFootnote')}`
              : t('widgets.studio.e2eeFootnote')}
          </Text>
        </View>
      </Card>

      {/* Collapsible Setup Disclosure — hidden by default to keep screen ultra-clean */}
      <Card muted>
        <Pressable
          onPress={() => setGuideOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: guideOpen }}
          style={({ pressed }) => [styles.disclosureRow, pressed && { opacity: 0.75 }]}
        >
          <Text variant="bodyStrong" style={{ flex: 1 }}>
            {t('widgets.studio.setupTitle')}
          </Text>
          <Text variant="caption" color="primary" style={{ fontWeight: '600' }}>
            {guideOpen ? t('common.actions.hide') : t('common.actions.show')}
          </Text>
        </Pressable>

        {guideOpen ? (
          <View style={styles.guideBody}>
            <Segmented
              options={[
                { value: 'ios' as PlatformGuide, label: 'iOS' },
                { value: 'android' as PlatformGuide, label: 'Android' },
              ]}
              value={guideTab}
              onChange={setGuideTab}
            />
            {(guideTab === 'ios'
              ? [t('widgets.guide.ios1'), t('widgets.guide.ios2'), t('widgets.guide.ios3')]
              : [t('widgets.guide.android1'), t('widgets.guide.android2'), t('widgets.guide.android3')]
            ).map((step, idx) => (
              <View key={idx} style={styles.guideStep}>
                <Text variant="label" color="primary" style={styles.tabular}>
                  {idx + 1}.
                </Text>
                <Text variant="caption" color="text" style={{ flex: 1 }}>
                  {step}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>
    </View>
  );

  return (
    <Screen title={t('widgets.studio.title')} subtitle={t('widgets.studio.subtitle')} wide>
      {isDesktop ? (
        <View style={styles.desktopGrid}>
          {phoneShowcase}
          {controlsPanel}
        </View>
      ) : (
        <View style={styles.mobileStack}>
          {phoneShowcase}
          {controlsPanel}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  desktopGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xl,
  },
  mobileStack: {
    gap: spacing.lg,
  },
  stageCol: {
    flex: 7,
    gap: spacing.md,
  },
  inspectorCol: {
    flex: 5,
    gap: spacing.md,
  },
  widgetPickerWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  widgetPickerScroll: {
    flexGrow: 0,
  },
  widgetPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingVertical: 2,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  phoneCanvas: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  phoneStatusBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  focusedStage: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.sm,
  },
  dockSilhouette: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    paddingTop: spacing.xs,
  },
  ghostAppIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
  },
  allGrid: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: spacing.md,
  },
  smallPairRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.md,
  },
  lockShowcase: {
    backgroundColor: '#2B2226',
    borderRadius: radii.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.lg,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  lockWidgetsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    width: '100%',
    maxWidth: 340,
  },
  stageFooter: {
    gap: spacing.sm,
    alignItems: 'center',
    width: '100%',
  },
  sizeBarWrap: {
    alignSelf: 'center',
  },
  sectionBlock: {
    gap: spacing.sm,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  swatchBtn: {
    flex: 1,
    borderRadius: radii.md,
    borderWidth: 1.5,
    padding: 8,
    alignItems: 'center',
    gap: 6,
    minHeight: 78,
  },
  swatchPreview: {
    width: '100%',
    height: 44,
    borderRadius: radii.sm,
    padding: 6,
    justifyContent: 'center',
  },
  swatchMiniCard: {
    width: '72%',
    height: 24,
    borderRadius: 6,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  swatchDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  swatchLine: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  toggleHitbox: {
    minWidth: 52,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleTrack: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 3,
    flexDirection: 'row',
    alignItems: 'center',
  },
  toggleThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  disclosureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    gap: spacing.sm,
  },
  guideBody: {
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  guideStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
