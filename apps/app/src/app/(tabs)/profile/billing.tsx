import {
  PLAN_CATALOG,
  formatVnd,
  getPlanPriceVnd,
  type BillingCycle,
  type PaymentOrder,
  type PaymentProvider,
  type SubscriptionTier,
} from '@limy/contracts';
import * as Clipboard from 'expo-clipboard';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useBilling } from '@/billing/billing-store';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Text } from '@/components/text';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/dates';
import { breakpoints, fonts, radii, spacing, useTheme } from '@/theme';

const PROVIDERS: PaymentProvider[] = ['VIETQR', 'MOMO', 'VNPAY'];
const TIERS: SubscriptionTier[] = ['FREE', 'PLUS', 'ULTRA'];

/** Deterministic visual QR matrix rendered from EMVCo VietQR payload (no fragile external URLs). */
function VietQrMatrix({ data, accent }: { data: string; accent: string }) {
  const size = 17;
  const cells = useMemo(() => {
    let h = 2166136261;
    for (let i = 0; i < data.length; i++) {
      h ^= data.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const grid: boolean[][] = [];
    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) {
        const inTopLeft = r < 5 && c < 5;
        const inTopRight = r < 5 && c >= size - 5;
        const inBottomLeft = r >= size - 5 && c < 5;
        if (inTopLeft || inTopRight || inBottomLeft) {
          const lr = inBottomLeft ? r - (size - 5) : r;
          const lc = inTopRight ? c - (size - 5) : c;
          const border = lr === 0 || lr === 4 || lc === 0 || lc === 4;
          const center = lr === 2 && lc === 2;
          row.push(border || center);
        } else {
          h ^= (r * 31 + c * 17) ^ data.charCodeAt((r * size + c) % Math.max(1, data.length));
          h = Math.imul(h, 16777619);
          row.push(((h >>> 0) & 3) !== 0 && ((h >>> 2) & 1) === 1);
        }
      }
      grid.push(row);
    }
    return grid;
  }, [data]);

  return (
    <View style={styles.qrFrame}>
      {cells.map((row, rIdx) => (
        <View key={rIdx} style={styles.qrRow}>
          {row.map((on, cIdx) => (
            <View
              key={cIdx}
              style={{
                width: 8,
                height: 8,
                backgroundColor: on ? '#1B1618' : '#FFFFFF',
                borderRadius: 1,
              }}
            />
          ))}
        </View>
      ))}
      <View style={[styles.qrBadgeDot, { backgroundColor: accent }]} />
    </View>
  );
}

export default function BillingScreen() {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const isWide = width >= breakpoints.tablet;

  const billing = useBilling();
  const [cycle, setCycle] = useState<BillingCycle>('YEARLY');
  const [selectedTier, setSelectedTier] = useState<'PLUS' | 'ULTRA' | null>(null);
  const [provider, setProvider] = useState<PaymentProvider>('VIETQR');
  const [activeOrder, setActiveOrder] = useState<PaymentOrder | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successTier, setSuccessTier] = useState<SubscriptionTier | null>(null);

  const currentTier = billing.tier;
  const snap = billing.snapshot;

  async function startCheckout(targetTier: 'PLUS' | 'ULTRA', selectedProvider = provider) {
    setError(null);
    setSuccessTier(null);
    setSelectedTier(targetTier);
    setCreating(true);
    try {
      const order = await billing.createCheckout({
        tier: targetTier,
        cycle,
        provider: selectedProvider,
      });
      setActiveOrder(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.genericError'));
    } finally {
      setCreating(false);
    }
  }

  async function simulateConfirm() {
    if (!activeOrder) return;
    setError(null);
    setConfirming(true);
    try {
      const updated = await billing.confirmSandboxOrder(activeOrder.orderCode);
      setSuccessTier(updated.effectiveTier);
      setActiveOrder((prev) => (prev ? { ...prev, status: 'PAID' } : null));
      setSelectedTier(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.genericError'));
    } finally {
      setConfirming(false);
    }
  }

  async function copyText(key: string, value: string) {
    try {
      await Clipboard.setStringAsync(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  const featureLists: Record<SubscriptionTier, string[]> = {
    FREE: [
      t('dating.billing.features.free.f1'),
      t('dating.billing.features.free.f2'),
      t('dating.billing.features.free.f3'),
      t('dating.billing.features.free.f4'),
    ],
    PLUS: [
      t('dating.billing.features.plus.f1'),
      t('dating.billing.features.plus.f2'),
      t('dating.billing.features.plus.f3'),
      t('dating.billing.features.plus.f4'),
    ],
    ULTRA: [
      t('dating.billing.features.ultra.f1'),
      t('dating.billing.features.ultra.f2'),
      t('dating.billing.features.ultra.f3'),
      t('dating.billing.features.ultra.f4'),
    ],
  };

  return (
    <Screen title={t('dating.billing.title')} subtitle={t('dating.billing.subtitle')} wide>
      {/* Active Couple Pass Status Strip */}
      <Card>
        <View style={[styles.statusRow, !isWide && { flexDirection: 'column', alignItems: 'flex-start' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 }}>
            <Icon name="crown" size={24} color={c.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="caption" color="textMuted">
                {t('dating.billing.currentPlan')} · {t('dating.billing.couplePassNote')}
              </Text>
              <Text variant="heading">
                {t(`dating.billing.tiers.${currentTier}.name` as const)}
              </Text>
              {snap.unlockedByPartnerName ? (
                <Text variant="caption" color="primary">
                  {t('dating.billing.unlockedBy', { name: snap.unlockedByPartnerName })}
                </Text>
              ) : snap.expiresAt ? (
                <Text variant="caption" color="textMuted">
                  {t('dating.billing.expiresOn', {
                    date: formatDay(snap.expiresAt.slice(0, 10), locale),
                  })}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={[styles.usageCluster, !isWide && { alignItems: 'flex-start' }]}>
            <Text variant="caption" color="textMuted" style={{ fontVariant: ['tabular-nums'] }}>
              {t('dating.spots.quotaCount', {
                used: String(snap.usage.placesCount),
                limit: snap.limits.maxPlaces === null ? '∞' : String(snap.limits.maxPlaces),
              })}
            </Text>
            <Text variant="caption" color="textMuted" style={{ fontVariant: ['tabular-nums'] }}>
              {t('dating.planner.quotaCount', {
                used: String(snap.usage.monthlyPlansCount),
                limit:
                  snap.limits.maxMonthlyPlans === null
                    ? '∞'
                    : String(snap.limits.maxMonthlyPlans),
              })}
            </Text>
          </View>
        </View>
      </Card>

      {successTier ? (
        <Notice>
          {t('dating.billing.checkout.successTitle')}{' '}
          {t('dating.billing.checkout.successBody', {
            tier: t(`dating.billing.tiers.${successTier}.name` as const),
          })}
        </Notice>
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}

      {/* Billing Cycle Switcher */}
      <View style={{ maxWidth: 420 }}>
        <Segmented
          options={[
            { value: 'MONTHLY' as BillingCycle, label: t('dating.billing.monthly') },
            { value: 'YEARLY' as BillingCycle, label: t('dating.billing.yearly') },
          ]}
          value={cycle}
          onChange={(next) => {
            setCycle(next);
            setActiveOrder(null);
          }}
        />
      </View>

      {/* 3-Tier Plan Comparison Grid */}
      <View style={isWide ? styles.tierGrid : styles.tierStack}>
        {TIERS.map((tier) => {
          const plan = PLAN_CATALOG[tier];
          const price = getPlanPriceVnd(tier, cycle);
          const monthlyEq = cycle === 'YEARLY' ? Math.round(plan.yearlyVnd / 12) : plan.monthlyVnd;
          const isCurrent = currentTier === tier;
          const isPopular = tier === 'PLUS';
          const isUltra = tier === 'ULTRA';

          return (
            <View key={tier} style={isWide ? styles.tierCell : undefined}>
              <Card
                style={{
                  ...styles.tierCard,
                  ...(isPopular
                    ? { borderColor: c.primary, borderWidth: 1.5 }
                    : isUltra
                      ? { borderColor: '#B8894B', borderWidth: 1.2 }
                      : {}),
                }}
              >
                <View style={{ gap: 4 }}>
                  <View style={styles.tierHeadRow}>
                    <Text variant="heading">
                      {t(`dating.billing.tiers.${tier}.name` as const)}
                    </Text>
                    {isPopular ? (
                      <Text
                        variant="caption"
                        color="primary"
                        style={{ fontFamily: fonts.sansStrong }}
                      >
                        {t('dating.billing.popularBadge')}
                      </Text>
                    ) : null}
                  </View>
                  <Text variant="caption" color="textMuted">
                    {t(`dating.billing.tiers.${tier}.tagline` as const)}
                  </Text>
                </View>

                <View style={styles.priceBlock}>
                  <Text
                    style={[
                      styles.priceValue,
                      {
                        color: isPopular ? c.primary : c.text,
                        fontFamily: fonts.serif,
                      },
                    ]}
                  >
                    {formatVnd(price)}
                  </Text>
                  <View style={{ gap: 1 }}>
                    <Text variant="caption" color="textMuted">
                      {tier === 'FREE'
                        ? t('dating.billing.included')
                        : cycle === 'YEARLY'
                          ? t('dating.billing.perYear')
                          : t('dating.billing.perMonth')}
                    </Text>
                    {tier !== 'FREE' && cycle === 'YEARLY' ? (
                      <Text
                        variant="caption"
                        color="primary"
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        {t('dating.billing.equivalentMonth', { price: formatVnd(monthlyEq) })}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={[styles.featureList, { borderTopColor: c.border }]}>
                  {featureLists[tier].map((feat, idx) => (
                    <View key={idx} style={styles.featureRow}>
                      <Icon
                        name="check"
                        size={15}
                        color={isPopular ? c.primary : isUltra ? '#B8894B' : c.textMuted}
                      />
                      <Text variant="caption" style={{ flex: 1, lineHeight: 19 }}>
                        {feat}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={{ marginTop: 'auto' as never }}>
                  {tier === 'FREE' ? (
                    <Button
                      label={isCurrent ? t('dating.billing.currentBtn') : t('dating.billing.included')}
                      variant="secondary"
                      disabled
                      onPress={() => undefined}
                    />
                  ) : (
                    <Button
                      label={
                        isCurrent
                          ? t('dating.billing.currentBtn')
                          : t('dating.billing.choosePlan', {
                              plan: t(`dating.billing.tiers.${tier}.name` as const),
                            })
                      }
                      variant={isPopular ? 'primary' : 'secondary'}
                      disabled={isCurrent}
                      loading={creating && selectedTier === tier}
                      onPress={() => void startCheckout(tier)}
                    />
                  )}
                </View>
              </Card>
            </View>
          );
        })}
      </View>

      {/* Vietnam Payment Checkout Panel (VietQR / MoMo / VNPay) */}
      {selectedTier ? (
        <Card>
          <View style={styles.checkoutHead}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="heading">{t('dating.billing.checkout.title')}</Text>
              <Text variant="caption" color="textMuted">
                {t(`dating.billing.tiers.${selectedTier}.name` as const)} ·{' '}
                {cycle === 'YEARLY' ? t('dating.billing.yearly') : t('dating.billing.monthly')} ·{' '}
                {formatVnd(getPlanPriceVnd(selectedTier, cycle))}
              </Text>
            </View>
          </View>

          {/* Payment Method Selector */}
          <View style={{ gap: spacing.xs }}>
            <Text variant="caption" color="textMuted">
              {t('dating.billing.checkout.providerLabel')}
            </Text>
            <View style={styles.providerRow}>
              {PROVIDERS.map((p) => {
                const active = provider === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => {
                      setProvider(p);
                      void startCheckout(selectedTier, p);
                    }}
                    accessibilityRole="button"
                    style={[
                      styles.providerBtn,
                      {
                        backgroundColor: active ? c.primarySoft : c.surfaceMuted,
                        borderColor: active ? c.primary : c.border,
                      },
                    ]}
                  >
                    <Icon
                      name={p === 'VIETQR' ? 'qrCode' : 'sparkles'}
                      size={16}
                      color={active ? c.primary : c.textMuted}
                    />
                    <Text
                      variant="caption"
                      style={{
                        color: active ? c.primary : c.text,
                        fontFamily: active ? fonts.sansStrong : fonts.sans,
                      }}
                    >
                      {t(`dating.billing.checkout.providers.${p}` as const)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {activeOrder ? (
            <View style={isWide ? styles.checkoutBodyWide : styles.checkoutBodyStack}>
              {activeOrder.vietqr ? (
                <View style={styles.qrCol}>
                  <VietQrMatrix data={activeOrder.vietqr.qrData} accent={c.primary} />
                  <Text variant="caption" color="textMuted" center>
                    {t('dating.billing.checkout.scanTitle')}
                  </Text>
                </View>
              ) : null}

              <View style={{ flex: 1, gap: spacing.sm }}>
                {activeOrder.vietqr ? (
                  <View style={[styles.transferBox, { borderColor: c.border, backgroundColor: c.surfaceMuted }]}>
                    <TransferRow
                      label={t('dating.billing.checkout.bankLabel')}
                      value={activeOrder.vietqr.bankName}
                    />
                    <TransferRow
                      label={t('dating.billing.checkout.accountLabel')}
                      value={activeOrder.vietqr.accountNo}
                      onCopy={() => void copyText('acc', activeOrder.vietqr!.accountNo)}
                      copied={copiedField === 'acc'}
                      copyLabel={t('dating.billing.checkout.copy')}
                      copiedLabel={t('dating.billing.checkout.copied')}
                    />
                    <TransferRow
                      label={t('dating.billing.checkout.ownerLabel')}
                      value={activeOrder.vietqr.accountName}
                    />
                    <TransferRow
                      label={t('dating.billing.checkout.amountLabel')}
                      value={formatVnd(activeOrder.amountVnd)}
                      strong
                    />
                    <TransferRow
                      label={t('dating.billing.checkout.contentLabel')}
                      value={activeOrder.vietqr.transferContent}
                      strong
                      onCopy={() => void copyText('memo', activeOrder.vietqr!.transferContent)}
                      copied={copiedField === 'memo'}
                      copyLabel={t('dating.billing.checkout.copy')}
                      copiedLabel={t('dating.billing.checkout.copied')}
                    />
                  </View>
                ) : (
                  <View style={[styles.transferBox, { borderColor: c.border, backgroundColor: c.surfaceMuted }]}>
                    <TransferRow
                      label={t('dating.billing.checkout.providerLabel')}
                      value={t(`dating.billing.checkout.providers.${activeOrder.provider}` as const)}
                    />
                    <TransferRow
                      label={t('dating.billing.checkout.contentLabel')}
                      value={activeOrder.orderCode}
                      strong
                    />
                    <TransferRow
                      label={t('dating.billing.checkout.amountLabel')}
                      value={formatVnd(activeOrder.amountVnd)}
                      strong
                    />
                  </View>
                )}

                {activeOrder.sandboxMode && activeOrder.status !== 'PAID' ? (
                  <View style={{ gap: spacing.xs }}>
                    <Text variant="caption" color="textMuted">
                      {t('dating.billing.checkout.sandboxHint')}
                    </Text>
                    <Button
                      label={
                        confirming
                          ? t('dating.billing.checkout.confirming')
                          : t('dating.billing.checkout.sandboxConfirm')
                      }
                      loading={confirming}
                      onPress={() => void simulateConfirm()}
                    />
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* Recent Payment Orders */}
      <Card>
        <Text variant="bodyStrong">{t('dating.billing.checkout.historyTitle')}</Text>
        {snap.recentOrders.length === 0 ? (
          <Text variant="caption" color="textMuted">
            {t('dating.billing.checkout.noOrders')}
          </Text>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {snap.recentOrders.map((ord) => (
              <View
                key={ord.id}
                style={[styles.orderRow, { borderBottomColor: c.border }]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>
                    {ord.orderCode} · {t(`dating.billing.tiers.${ord.tier}.name` as const)}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {ord.provider} · {formatDay(ord.createdAt.slice(0, 10), locale)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>
                    {formatVnd(ord.amountVnd)}
                  </Text>
                  <Text
                    variant="caption"
                    style={{
                      color: ord.status === 'PAID' ? c.primary : c.textMuted,
                      fontFamily: ord.status === 'PAID' ? fonts.sansStrong : fonts.sans,
                    }}
                  >
                    {ord.status === 'PAID'
                      ? t('dating.billing.checkout.statusPaid')
                      : t('dating.billing.checkout.statusPending')}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </Card>
    </Screen>
  );
}

function TransferRow({
  label,
  value,
  strong,
  onCopy,
  copied,
  copyLabel,
  copiedLabel,
}: {
  label: string;
  value: string;
  strong?: boolean;
  onCopy?: () => void;
  copied?: boolean;
  copyLabel?: string;
  copiedLabel?: string;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.transferRow}>
      <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Text
          variant={strong ? 'bodyStrong' : 'caption'}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {value}
        </Text>
        {onCopy ? (
          <Pressable
            onPress={onCopy}
            accessibilityRole="button"
            style={[styles.copyBtn, { borderColor: c.border, backgroundColor: c.surface }]}
          >
            <Text variant="caption" style={{ color: c.primary }}>
              {copied ? copiedLabel : copyLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  usageCluster: {
    gap: 4,
    alignItems: 'flex-end',
  },
  tierGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.md,
  },
  tierStack: {
    gap: spacing.md,
  },
  tierCell: {
    flex: 1,
  },
  tierCard: {
    flex: 1,
    gap: spacing.md,
  },
  tierHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  priceBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  priceValue: {
    fontSize: 30,
    lineHeight: 36,
    fontVariant: ['tabular-nums'],
  },
  featureList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    gap: spacing.xs + 2,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  checkoutHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  providerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  providerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  checkoutBodyWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.lg,
  },
  checkoutBodyStack: {
    gap: spacing.md,
  },
  qrCol: {
    alignItems: 'center',
    gap: spacing.xs,
    width: 180,
    alignSelf: 'center',
  },
  qrFrame: {
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5DDD5',
    position: 'relative',
  },
  qrRow: {
    flexDirection: 'row',
  },
  qrBadgeDot: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    top: '50%',
    left: '50%',
    transform: [{ translateX: -9 }, { translateY: -9 }],
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  transferBox: {
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.sm,
  },
  transferRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  copyBtn: {
    minHeight: 28,
    paddingHorizontal: 8,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
});
