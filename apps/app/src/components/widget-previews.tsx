import type {
  WidgetQuickAction,
  WidgetSize,
  WidgetSnapshot,
  WidgetTheme,
} from '@limy/contracts';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { formatNumber, useI18n } from '@/i18n';
import { radii, spacing } from '@/theme';

interface WidgetPalette {
  bg: string;
  surface: string;
  surfaceSoft: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
}

export function widgetPalette(theme: WidgetTheme): WidgetPalette {
  if (theme === 'dark') {
    return {
      bg: '#1F1A19',
      surface: '#2A2322',
      surfaceSoft: '#352C2A',
      border: 'rgba(245, 236, 230, 0.12)',
      text: '#F5ECE6',
      muted: '#BBAEA8',
      accent: '#F2A7B5',
      accentSoft: 'rgba(242, 167, 181, 0.16)',
    };
  }
  if (theme === 'photo') {
    return {
      bg: '#2A2124',
      surface: 'rgba(255, 252, 248, 0.14)',
      surfaceSoft: 'rgba(255, 252, 248, 0.2)',
      border: 'rgba(255, 252, 248, 0.22)',
      text: '#FFFCF8',
      muted: 'rgba(255, 248, 241, 0.8)',
      accent: '#F7C6CF',
      accentSoft: 'rgba(247, 198, 207, 0.2)',
    };
  }
  return {
    bg: '#FFFCF8',
    surface: '#FFF8F1',
    surfaceSoft: '#F6EDE3',
    border: '#EADBCB',
    text: '#3B2F2F',
    muted: '#76655F',
    accent: '#B5475F',
    accentSoft: '#FCE3E8',
  };
}

function sizeBoxStyle(size: WidgetSize) {
  switch (size) {
    case 'small':
      return { width: 174, minHeight: 174 };
    case 'medium':
      return { width: '100%' as const, maxWidth: 420, minHeight: 170 };
    case 'large':
      return { width: '100%' as const, maxWidth: 420, minHeight: 332 };
    case 'lock_circular':
      return { width: 82, height: 82, borderRadius: 41 };
    case 'lock_rectangular':
      return { width: '100%' as const, maxWidth: 232, minHeight: 74, borderRadius: 16 };
  }
}

interface CommonProps {
  snapshot: WidgetSnapshot;
  size: WidgetSize;
  onPress?: () => void;
}

/** 1. Days Together & Reunion Countdown Widget */
export function DaysCountdownWidgetTile({ snapshot, size, onPress }: CommonProps) {
  const { t, locale } = useI18n();
  const pal = widgetPalette(snapshot.theme);
  const days = snapshot.couple.daysTogether;
  const cd = snapshot.countdown;

  if (size === 'lock_circular') {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t('widgets.kinds.daysCountdown')}
        style={({ pressed }) => [
          styles.lockCircular,
          { backgroundColor: 'rgba(31, 26, 25, 0.72)', borderColor: 'rgba(255,252,248,0.28)' },
          pressed && styles.pressed,
        ]}
      >
        <Icon name="heartFilled" size={14} color="#F7C6CF" />
        <Text
          variant="heading"
          style={[styles.tabular, { color: '#FFFCF8', fontSize: 18, lineHeight: 20 }]}
        >
          {days ? formatNumber(days, locale) : '—'}
        </Text>
        <Text style={{ color: 'rgba(255,248,241,0.78)', fontSize: 10 }}>
          {t('widgets.preview.daysShort')}
        </Text>
      </Pressable>
    );
  }

  if (size === 'lock_rectangular') {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t('widgets.kinds.daysCountdown')}
        style={({ pressed }) => [
          styles.lockRect,
          { backgroundColor: 'rgba(31, 26, 25, 0.72)', borderColor: 'rgba(255,252,248,0.24)' },
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.rowBetween}>
          <Text variant="caption" style={{ color: '#F7C6CF', fontWeight: '600' }} numberOfLines={1}>
            {snapshot.couple.title}
          </Text>
          <Icon name="heartFilled" size={12} color="#F7C6CF" />
        </View>
        <Text variant="bodyStrong" style={[styles.tabular, { color: '#FFFCF8' }]} numberOfLines={1}>
          {days
            ? t('widgets.preview.daysCount', { count: formatNumber(days, locale) })
            : t('widgets.preview.setAnniversary')}
        </Text>
        {cd ? (
          <Text variant="caption" style={[styles.tabular, { color: 'rgba(255,248,241,0.82)' }]} numberOfLines={1}>
            {cd.isToday
              ? `${cd.title} · ${t('rituals.milestones.today')}`
              : `${cd.title} · ${t('rituals.milestones.daysLeft', { count: Math.abs(cd.daysDelta) })}`}
          </Text>
        ) : null}
      </Pressable>
    );
  }

  const box = sizeBoxStyle(size);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('widgets.kinds.daysCountdown')}
      style={({ pressed }) => [
        styles.tile,
        box,
        { backgroundColor: pal.bg, borderColor: pal.border },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.rowBetween}>
        <Text variant="caption" style={{ color: pal.muted, fontWeight: '600', flex: 1 }} numberOfLines={1}>
          {snapshot.couple.title}
        </Text>
        <View style={styles.monogramPair}>
          <View style={[styles.miniAvatar, { backgroundColor: pal.accentSoft }]}>
            <Text variant="label" style={{ color: pal.accent }}>
              {snapshot.couple.myInitial}
            </Text>
          </View>
          <View style={[styles.miniAvatar, { backgroundColor: pal.surfaceSoft }]}>
            <Text variant="label" style={{ color: pal.text }}>
              {snapshot.couple.partnerInitial ?? '?'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.metricArea}>
        <Text
          variant="display"
          style={[styles.tabular, { color: pal.accent, fontSize: size === 'small' ? 34 : 42, lineHeight: size === 'small' ? 38 : 46 }]}
        >
          {days ? formatNumber(days, locale) : '—'}
        </Text>
        <Text variant="caption" style={{ color: pal.muted }}>
          {days ? t('widgets.preview.daysTogetherLabel') : t('widgets.preview.setAnniversary')}
        </Text>
      </View>

      <View style={[styles.footerHairline, { borderTopColor: pal.border }]}>
        {cd ? (
          <View style={styles.rowBetween}>
            <Text variant="caption" style={{ color: pal.text, flex: 1 }} numberOfLines={1}>
              {cd.title}
            </Text>
            <Text variant="caption" style={[styles.tabular, { color: pal.accent, fontWeight: '600' }]}>
              {cd.isToday
                ? t('rituals.milestones.today')
                : cd.daysDelta >= 0
                  ? t('rituals.milestones.daysLeft', { count: cd.daysDelta })
                  : t('rituals.milestones.daysAgo', { count: Math.abs(cd.daysDelta) })}
            </Text>
          </View>
        ) : (
          <Text variant="caption" style={{ color: pal.muted }} numberOfLines={1}>
            {t('widgets.preview.pinMilestoneHint')}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** 2. Partner Mood, Quick Love Note & Local Time Widget */
export function PartnerStatusWidgetTile({ snapshot, size, onPress }: CommonProps) {
  const { t } = useI18n();
  const pal = widgetPalette(snapshot.theme);
  const status = snapshot.partnerStatus;
  const partnerName = snapshot.couple.partnerName ?? t('common.people.yourPartner');
  const blurred = snapshot.privacyBlur;

  if (size === 'lock_rectangular') {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t('widgets.kinds.partnerStatus')}
        style={({ pressed }) => [
          styles.lockRect,
          { backgroundColor: 'rgba(31, 26, 25, 0.72)', borderColor: 'rgba(255,252,248,0.24)' },
          pressed && styles.pressed,
        ]}
      >
        <Text variant="caption" style={{ color: '#FFFCF8', fontWeight: '600' }} numberOfLines={1}>
          {(status?.moodEmoji ?? '💌') + ' ' + partnerName}
          {status?.localTime ? ` · ${status.localTime}` : ''}
        </Text>
        <Text
          variant="caption"
          style={{ color: blurred ? 'rgba(255,248,241,0.65)' : 'rgba(255,248,241,0.9)' }}
          numberOfLines={1}
        >
          {blurred
            ? t('widgets.preview.noteHidden')
            : status?.note ?? t('widgets.preview.noNoteYet')}
        </Text>
      </Pressable>
    );
  }

  const box = sizeBoxStyle(size === 'lock_circular' ? 'small' : size);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('widgets.kinds.partnerStatus')}
      style={({ pressed }) => [
        styles.tile,
        box,
        { backgroundColor: pal.bg, borderColor: pal.border },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.partnerHeader}>
        <View style={[styles.moodCircle, { backgroundColor: pal.accentSoft }]}>
          <Text style={{ fontSize: 22, lineHeight: 26 }}>{status?.moodEmoji ?? '💌'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" style={{ color: pal.text }} numberOfLines={1}>
            {partnerName}
          </Text>
          <Text variant="caption" style={[styles.tabular, { color: pal.muted }]} numberOfLines={1}>
            {status?.localTime
              ? t('rituals.pulse.localTime', { time: status.localTime })
              : t('widgets.preview.localTimeFallback')}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.noteBox,
          { backgroundColor: pal.surface, borderColor: pal.border },
          blurred && styles.blurredBox,
        ]}
      >
        {blurred ? (
          <View style={styles.redactedRow}>
            <Icon name="lock" size={14} color={pal.muted} />
            <Text variant="caption" style={{ color: pal.muted, flex: 1 }} numberOfLines={2}>
              {t('widgets.preview.noteHidden')}
            </Text>
          </View>
        ) : (
          <Text
            variant="caption"
            style={{ color: status?.note ? pal.text : pal.muted, lineHeight: 19 }}
            numberOfLines={size === 'small' ? 3 : 4}
          >
            {status?.note ?? t('widgets.preview.noNoteYet')}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** 3. Shared Photo Frame (Locket Style) Widget */
export function PhotoFrameWidgetTile({ snapshot, size, onPress }: CommonProps) {
  const { t } = useI18n();
  const photo = snapshot.latestPhoto;
  const blurred = snapshot.privacyBlur || !!photo?.blurred;
  const effectiveSize: WidgetSize =
    size === 'lock_circular' || size === 'lock_rectangular' ? 'small' : size;
  const box = sizeBoxStyle(effectiveSize);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('widgets.kinds.photoFrame')}
      style={({ pressed }) => [
        styles.photoTile,
        box,
        { backgroundColor: '#3A282D', borderColor: 'rgba(59, 47, 47, 0.14)' },
        pressed && styles.pressed,
      ]}
    >
      {photo?.photoUri ? (
        <Image
          source={{ uri: photo.photoUri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          blurRadius={blurred ? 22 : 0}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.editorialPhotoFallback]}>
          <View style={styles.photoBackdropOrbA} />
          <View style={styles.photoBackdropOrbB} />
          {!blurred ? (
            <View style={styles.photoFallbackCenter}>
              <Icon name="camera" size={26} color="rgba(255, 248, 241, 0.85)" />
              <Text variant="caption" style={{ color: 'rgba(255, 248, 241, 0.88)', textAlign: 'center' }}>
                {t('widgets.preview.photoEmpty')}
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {blurred ? (
        <View style={styles.photoPrivacyVeil}>
          <Icon name="lock" size={18} color="#FFFCF8" />
          <Text variant="caption" style={{ color: '#FFFCF8', fontWeight: '600' }}>
            {t('widgets.preview.photoBlurred')}
          </Text>
        </View>
      ) : null}

      {/* Measured contrast scrim >= 4.5:1 */}
      <View style={styles.photoScrim}>
        <Text variant="caption" style={{ color: '#FFFCF8', fontWeight: '600' }} numberOfLines={1}>
          {photo ? `${photo.authorName} · ${photo.occurredOn}` : snapshot.couple.title}
        </Text>
        <Text
          variant="caption"
          style={{ color: 'rgba(255, 248, 241, 0.9)' }}
          numberOfLines={effectiveSize === 'large' ? 2 : 1}
        >
          {blurred
            ? t('widgets.preview.tapToOpenMemory')
            : photo?.caption ?? t('widgets.preview.photoTapHint')}
        </Text>
      </View>
    </Pressable>
  );
}

/** 4. Daily Couple Question Prompt Widget */
export function DailyPromptWidgetTile({ snapshot, size, onPress }: CommonProps) {
  const { t } = useI18n();
  const pal = widgetPalette(snapshot.theme);
  const prompt = snapshot.dailyPrompt;
  const blurred = snapshot.privacyBlur;
  const effectiveSize: WidgetSize =
    size === 'lock_circular' || size === 'lock_rectangular' ? 'medium' : size;
  const box = sizeBoxStyle(effectiveSize);

  const statusText =
    prompt?.state === 'revealed'
      ? t('widgets.preview.promptRevealed')
      : prompt?.state === 'waiting_partner'
        ? t('widgets.preview.promptWaiting')
        : t('widgets.preview.promptUnanswered');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('widgets.kinds.dailyPrompt')}
      style={({ pressed }) => [
        styles.tile,
        box,
        { backgroundColor: pal.bg, borderColor: pal.border },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.rowBetween}>
        <Text variant="caption" style={{ color: pal.accent, fontWeight: '600' }}>
          {t('widgets.preview.dailyPromptKicker')}
        </Text>
        <Text variant="caption" style={{ color: pal.muted }} numberOfLines={1}>
          {statusText}
        </Text>
      </View>

      <Text
        variant="heading"
        style={{ color: pal.text, fontSize: effectiveSize === 'small' ? 15 : 18, lineHeight: effectiveSize === 'small' ? 20 : 24 }}
        numberOfLines={effectiveSize === 'small' ? 3 : 3}
      >
        {prompt?.promptText ?? t('widgets.preview.promptFallback')}
      </Text>

      <View style={[styles.footerHairline, { borderTopColor: pal.border }]}>
        {prompt?.state === 'revealed' ? (
          blurred ? (
            <View style={styles.redactedRow}>
              <Icon name="lock" size={14} color={pal.muted} />
              <Text variant="caption" style={{ color: pal.muted }}>
                {t('widgets.preview.answersHidden')}
              </Text>
            </View>
          ) : (
            <Text variant="caption" style={{ color: pal.text }} numberOfLines={2}>
              {prompt.partnerAnswerPreview ?? prompt.myAnswerPreview}
            </Text>
          )
        ) : (
          <Text variant="caption" style={{ color: pal.muted }} numberOfLines={1}>
            {t('widgets.preview.promptTapHint')}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** 5. Interactive Quick-Tap Mood & Love-Note Sender Widget */
export function QuickTapWidgetTile({
  snapshot,
  size,
  sendingId,
  onQuickTap,
}: {
  snapshot: WidgetSnapshot;
  size: WidgetSize;
  sendingId: string | null;
  onQuickTap: (action: WidgetQuickAction) => void;
}) {
  const { t } = useI18n();
  const pal = widgetPalette(snapshot.theme);
  const effectiveSize: WidgetSize =
    size === 'lock_circular' || size === 'lock_rectangular' ? 'medium' : size;
  const box = sizeBoxStyle(effectiveSize);

  return (
    <View style={[styles.tile, box, { backgroundColor: pal.bg, borderColor: pal.border }]}>
      <View style={styles.rowBetween}>
        <Text variant="caption" style={{ color: pal.muted, fontWeight: '600' }}>
          {t('widgets.preview.quickTapHeader')}
        </Text>
        <Text variant="caption" style={{ color: pal.accent }}>
          {snapshot.couple.partnerName ?? t('common.people.yourPartner')}
        </Text>
      </View>

      <View style={[styles.quickGrid, effectiveSize === 'small' && styles.quickGridCompact]}>
        {snapshot.quickActions.slice(0, 4).map((action) => {
          const isSending = sendingId === action.id;
          return (
            <Pressable
              key={action.id}
              onPress={() => onQuickTap(action)}
              disabled={sendingId !== null}
              accessibilityRole="button"
              accessibilityLabel={`${action.label} — ${action.note}`}
              style={({ pressed }) => [
                styles.quickButton,
                {
                  backgroundColor: isSending ? pal.accentSoft : pal.surface,
                  borderColor: isSending ? pal.accent : pal.border,
                },
                pressed && styles.pressed,
              ]}
            >
              <Text style={{ fontSize: 20, lineHeight: 24 }}>{action.emoji}</Text>
              <Text
                variant="caption"
                style={{ color: pal.text, fontWeight: '600', fontSize: 11 }}
                numberOfLines={1}
              >
                {t(`widgets.quickLabels.${action.id}` as never, undefined) || action.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    justifyContent: 'space-between',
    gap: 10,
    overflow: 'hidden',
  },
  photoTile: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  lockCircular: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  lockRect: {
    width: '100%',
    maxWidth: 232,
    minHeight: 76,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    gap: 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  monogramPair: {
    flexDirection: 'row',
    gap: 4,
  },
  miniAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricArea: {
    gap: 2,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  footerHairline: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  partnerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  moodCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteBox: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: 12,
    minHeight: 60,
    justifyContent: 'center',
  },
  blurredBox: {
    opacity: 0.9,
  },
  redactedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editorialPhotoFallback: {
    backgroundColor: '#5A3A43',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  photoBackdropOrbA: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(242, 167, 181, 0.24)',
    top: -30,
    right: -20,
  },
  photoBackdropOrbB: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(226, 166, 81, 0.2)',
    bottom: 24,
    left: -24,
  },
  photoFallbackCenter: {
    alignItems: 'center',
    gap: 6,
    marginBottom: 34,
  },
  photoPrivacyVeil: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(31, 26, 25, 0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingBottom: 42,
  },
  photoScrim: {
    backgroundColor: 'rgba(24, 18, 19, 0.72)',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 2,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickGridCompact: {
    gap: 6,
  },
  quickButton: {
    flexGrow: 1,
    flexBasis: '44%',
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 4,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.985 }],
  },
});
