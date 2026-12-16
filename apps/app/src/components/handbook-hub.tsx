import type { PartnerNoteCategory } from '@limy/contracts';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useBilling } from '@/billing/billing-store';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/notice';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useDating } from '@/dating/dating-store';
import { HANDBOOK_GUIDES, type HandbookGuide } from '@/dating/vn-catalog';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { breakpoints, fonts, radii, spacing, useTheme } from '@/theme';

const NOTE_CATEGORIES: PartnerNoteCategory[] = ['FOOD', 'SIZES', 'DISLIKES', 'WISHLIST', 'CARE'];
const GUIDE_CATEGORIES = ['all', 'ideas', 'communication', 'ldr', 'gifts', 'deep_talk'] as const;

function nextWeekendIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function HandbookHub({ onSwitchToDating }: { onSwitchToDating: () => void }) {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const isWide = width >= breakpoints.tablet;
  const isVi = locale.startsWith('vi');

  const billing = useBilling();
  const dating = useDating();

  // Partner Notes state
  const [noteFilter, setNoteFilter] = useState<'ALL' | PartnerNoteCategory>('ALL');
  const [addingNote, setAddingNote] = useState(false);
  const [noteCategory, setNoteCategory] = useState<PartnerNoteCategory>('FOOD');
  const [noteLabel, setNoteLabel] = useState('');
  const [noteDetail, setNoteDetail] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  // Handbook Guides state
  const [guideFilter, setGuideFilter] = useState<(typeof GUIDE_CATEGORIES)[number]>('all');
  const [openGuideId, setOpenGuideId] = useState<string | null>(HANDBOOK_GUIDES[0]?.id ?? null);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [paywallMsg, setPaywallMsg] = useState<string | null>(null);

  const visibleNotes = useMemo(
    () =>
      noteFilter === 'ALL'
        ? dating.partnerNotes
        : dating.partnerNotes.filter((n) => n.category === noteFilter),
    [dating.partnerNotes, noteFilter],
  );

  const visibleGuides = useMemo(
    () =>
      guideFilter === 'all'
        ? HANDBOOK_GUIDES
        : HANDBOOK_GUIDES.filter((g) => g.category === guideFilter),
    [guideFilter],
  );

  async function savePartnerNote() {
    if (!noteLabel.trim() || !noteDetail.trim()) return;
    setNoteBusy(true);
    setPaywallMsg(null);
    setFeedback(null);
    try {
      await dating.addPartnerNote({
        category: noteCategory,
        payload: { v: 1, label: noteLabel.trim(), detail: noteDetail.trim() },
      });
      setNoteLabel('');
      setNoteDetail('');
      setAddingNote(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PLAN_LIMIT_REACHED') {
        setPaywallMsg(t('dating.billing.paywall.limitBody'));
      } else {
        setFeedback(err instanceof Error ? err.message : t('common.genericError'));
      }
    } finally {
      setNoteBusy(false);
    }
  }

  async function applyTemplate(guide: HandbookGuide) {
    if (!guide.template) return;
    setApplyingId(guide.id);
    setPaywallMsg(null);
    setFeedback(null);
    try {
      const rawStops = isVi ? guide.template.stopsVi : guide.template.stopsEn;
      await dating.addDatePlan({
        plannedDate: nextWeekendIso(),
        payload: {
          v: 1,
          title: isVi ? guide.titleVi : guide.titleEn,
          occasion: guide.template.occasion,
          cityCode: guide.template.cityCode,
          budgetVnd: guide.template.budgetVnd,
          stops: rawStops.map((s, idx) => ({
            id: `tpl-${idx}`,
            time: s.time,
            title: s.title,
            ...(s.costVnd ? { costVnd: s.costVnd } : {}),
          })),
          checklist: [],
        },
      });
      setFeedback(
        isVi
          ? 'Đã tạo kế hoạch buổi hẹn từ cẩm nang! Đang chuyển sang tab Hẹn hò...'
          : 'Date plan created from guide!',
      );
      onSwitchToDating();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PLAN_LIMIT_REACHED') {
        setPaywallMsg(t('dating.billing.paywall.limitBody'));
      } else {
        setFeedback(err instanceof Error ? err.message : t('common.genericError'));
      }
    } finally {
      setApplyingId(null);
    }
  }

  const noteQuotaText =
    billing.snapshot.limits.maxPartnerNotes === null
      ? t('dating.spots.unlimited')
      : t('dating.notes.quotaCount', {
          used: String(billing.snapshot.usage.partnerNotesCount),
          limit: String(billing.snapshot.limits.maxPartnerNotes),
        });

  return (
    <View style={styles.root}>
      {paywallMsg ? (
        <Card>
          <View style={styles.paywallRow}>
            <Icon name="crown" size={22} color={c.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{t('dating.billing.paywall.limitTitle')}</Text>
              <Text variant="caption" color="textMuted">
                {paywallMsg}
              </Text>
            </View>
          </View>
          <View style={styles.inlineActions}>
            <Button
              label={t('dating.billing.paywall.cta')}
              onPress={() => router.push('/profile/billing' as never)}
            />
            <Button
              label={t('dating.billing.paywall.dismiss')}
              variant="secondary"
              onPress={() => setPaywallMsg(null)}
            />
          </View>
        </Card>
      ) : null}

      {feedback ? <Notice>{feedback}</Notice> : null}

      {/* Section 1: Partner "Forget-me-not" Cheat Sheet */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{t('dating.notes.title')}</Text>
          <Text variant="caption" color="textMuted">
            {t('dating.notes.subtitle')} · {noteQuotaText}
          </Text>
        </View>
        <Button
          label={addingNote ? t('common.actions.cancel') : t('dating.notes.addCta')}
          variant={addingNote ? 'secondary' : 'primary'}
          onPress={() => setAddingNote((v) => !v)}
        />
      </View>

      {addingNote ? (
        <Card>
          <View style={styles.wrapRow}>
            {NOTE_CATEGORIES.map((cat) => {
              const active = noteCategory === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setNoteCategory(cat)}
                  accessibilityRole="button"
                  style={[
                    styles.filterBtn,
                    {
                      backgroundColor: active ? c.primary : c.surfaceMuted,
                      borderColor: active ? c.primary : c.border,
                    },
                  ]}
                >
                  <Text variant="caption" style={{ color: active ? c.textInverse : c.text }}>
                    {t(`dating.notes.categories.${cat}` as const)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label={t('dating.notes.labelField')}
            value={noteLabel}
            onChangeText={setNoteLabel}
            placeholder={t('dating.notes.labelPlaceholder')}
          />
          <TextField
            label={t('dating.notes.detailField')}
            value={noteDetail}
            onChangeText={setNoteDetail}
            placeholder={t('dating.notes.detailPlaceholder')}
          />
          <Button
            label={t('dating.notes.addCta')}
            loading={noteBusy}
            disabled={!noteLabel.trim() || !noteDetail.trim()}
            onPress={savePartnerNote}
          />
        </Card>
      ) : null}

      <View style={styles.wrapRow}>
        <Pressable
          onPress={() => setNoteFilter('ALL')}
          accessibilityRole="button"
          style={[
            styles.filterBtn,
            {
              backgroundColor: noteFilter === 'ALL' ? c.primarySoft : c.surface,
              borderColor: noteFilter === 'ALL' ? c.primary : c.border,
            },
          ]}
        >
          <Text
            variant="caption"
            style={{ color: noteFilter === 'ALL' ? c.primary : c.textMuted }}
          >
            {t('dating.handbook.categories.all')}
          </Text>
        </Pressable>
        {NOTE_CATEGORIES.map((cat) => {
          const active = noteFilter === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => setNoteFilter(cat)}
              accessibilityRole="button"
              style={[
                styles.filterBtn,
                {
                  backgroundColor: active ? c.primarySoft : c.surface,
                  borderColor: active ? c.primary : c.border,
                },
              ]}
            >
              <Text variant="caption" style={{ color: active ? c.primary : c.textMuted }}>
                {t(`dating.notes.categories.${cat}` as const)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {visibleNotes.length === 0 ? (
        <EmptyState title={t('dating.notes.emptyTitle')} body={t('dating.notes.emptyBody')} />
      ) : (
        <View style={isWide ? styles.gridTwo : styles.stackGap}>
          {visibleNotes.map((n) => {
            if (!n.payload) return null;
            return (
              <View key={n.id} style={isWide ? styles.gridCell : undefined}>
                <Card>
                  <View style={styles.cardTopRow}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="caption" color="primary" style={{ fontFamily: fonts.sansStrong }}>
                        {t(`dating.notes.categories.${n.category}` as const)}
                      </Text>
                      <Text variant="bodyStrong">{n.payload.label}</Text>
                      <Text variant="caption" color="textMuted">
                        {n.payload.detail}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => void dating.deletePartnerNote(n.id)}
                      accessibilityRole="button"
                      style={styles.iconBtn}
                    >
                      <Icon name="trash" size={16} color={c.textMuted} />
                    </Pressable>
                  </View>
                </Card>
              </View>
            );
          })}
        </View>
      )}

      {/* Section 2: Vietnam Dating Handbook */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{t('dating.handbook.title')}</Text>
          <Text variant="caption" color="textMuted">
            {t('dating.handbook.subtitle')}
          </Text>
        </View>
      </View>

      <View style={styles.wrapRow}>
        {GUIDE_CATEGORIES.map((cat) => {
          const active = guideFilter === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => setGuideFilter(cat)}
              accessibilityRole="button"
              style={[
                styles.filterBtn,
                {
                  backgroundColor: active ? c.primary : c.surface,
                  borderColor: active ? c.primary : c.border,
                },
              ]}
            >
              <Text
                variant="caption"
                style={{
                  color: active ? c.textInverse : c.text,
                  fontFamily: active ? fonts.sansStrong : fonts.sans,
                }}
              >
                {t(`dating.handbook.categories.${cat}` as const)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={isWide ? styles.gridTwo : styles.stackGap}>
        {visibleGuides.map((guide) => {
          const locked = !billing.hasTier(guide.minTier);
          const expanded = openGuideId === guide.id && !locked;
          const steps = isVi ? guide.stepsVi : guide.stepsEn;
          const tierLabel =
            guide.minTier === 'ULTRA'
              ? t('dating.handbook.lockedUltra')
              : guide.minTier === 'PLUS'
                ? t('dating.handbook.lockedPlus')
                : null;

          return (
            <View key={guide.id} style={isWide ? styles.gridCell : undefined}>
              <Card muted={locked}>
                <Pressable
                  onPress={() => {
                    if (locked) {
                      router.push('/profile/billing' as never);
                    } else {
                      setOpenGuideId((cur) => (cur === guide.id ? null : guide.id));
                    }
                  }}
                  accessibilityRole="button"
                  style={{ gap: spacing.xs }}
                >
                  <View style={styles.cardTopRow}>
                    <Text variant="caption" color="textMuted">
                      {[
                        t(`dating.handbook.categories.${guide.category}` as const),
                        t('dating.handbook.readMins', { n: String(guide.readMins) }),
                        tierLabel,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    <Icon
                      name={locked ? 'lock' : 'chevronRight'}
                      size={16}
                      color={locked ? c.primary : c.textMuted}
                    />
                  </View>
                  <Text variant="bodyStrong">{isVi ? guide.titleVi : guide.titleEn}</Text>
                  <Text variant="caption" color="textMuted">
                    {isVi ? guide.summaryVi : guide.summaryEn}
                  </Text>
                </Pressable>

                {expanded ? (
                  <View style={[styles.stepsWrap, { borderTopColor: c.border }]}>
                    {steps.map((st, idx) => (
                      <Text key={idx} variant="caption" style={{ lineHeight: 20 }}>
                        {`${idx + 1}. ${st}`}
                      </Text>
                    ))}
                    {guide.template ? (
                      <Button
                        label={t('dating.handbook.applyTemplate')}
                        variant="secondary"
                        loading={applyingId === guide.id}
                        onPress={() => void applyTemplate(guide)}
                      />
                    ) : null}
                  </View>
                ) : locked ? (
                  <Button
                    label={t('dating.handbook.unlockCta')}
                    variant="secondary"
                    onPress={() => router.push('/profile/billing' as never)}
                  />
                ) : null}
              </Card>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  stackGap: { gap: spacing.md },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  filterBtn: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridTwo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  gridCell: {
    width: '48.5%',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  iconBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepsWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
    gap: spacing.sm,
  },
  paywallRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  inlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
});
