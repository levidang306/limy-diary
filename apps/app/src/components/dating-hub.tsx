import {
  buildGoogleMapsSearchUrl,
  formatVnd,
  type BudgetTier,
  type DatePlanOccasion,
  type DatePlanStop,
  type DateVibe,
  type VnCityCode,
} from '@limy/contracts';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { useBilling } from '@/billing/billing-store';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/notice';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useDating, type DecryptedPlace } from '@/dating/dating-store';
import { CURATED_VN_SPOTS, VN_CITIES, type CuratedSpot } from '@/dating/vn-catalog';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/dates';
import { ApiError } from '@/lib/api';
import { breakpoints, fonts, radii, spacing, useTheme } from '@/theme';

const VIBES: ('all' | DateVibe)[] = ['all', 'romantic', 'quiet', 'foodie', 'workshop', 'chill', 'night'];
const BUDGETS: ('all' | BudgetTier)[] = ['all', 'LOW', 'MID', 'HIGH'];
const OCCASIONS: DatePlanOccasion[] = [
  'weekend',
  'anniversary',
  'first_date',
  'surprise',
  'makeup',
  'ldr',
];

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface MapPinItem {
  id: string;
  name: string;
  district: string;
  address: string;
  x: number;
  y: number;
  kind: 'visited' | 'wishlist' | 'curated';
  tip?: string;
}

export function DatingHub() {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const isWide = width >= breakpoints.tablet;
  const isVi = locale.startsWith('vi');

  const billing = useBilling();
  const dating = useDating();

  // Filters
  const [city, setCity] = useState<VnCityCode>('HCM');
  const [vibe, setVibe] = useState<'all' | DateVibe>('all');
  const [budget, setBudget] = useState<'all' | BudgetTier>('all');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  // Paywall notice state
  const [paywallMsg, setPaywallMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Add custom place form
  const [addingPlace, setAddingPlace] = useState(false);
  const [placeName, setPlaceName] = useState('');
  const [placeDistrict, setPlaceDistrict] = useState('');
  const [placeAddress, setPlaceAddress] = useState('');
  const [placeVibe, setPlaceVibe] = useState<DateVibe>('romantic');
  const [placeBudget, setPlaceBudget] = useState<BudgetTier>('MID');
  const [placeNote, setPlaceNote] = useState('');
  const [placeBusy, setPlaceBusy] = useState(false);

  // Roulette
  const [spinning, setSpinning] = useState(false);
  const [rouletteWinner, setRouletteWinner] = useState<{
    name: string;
    district: string;
    address: string;
    cityCode: VnCityCode;
    tip?: string;
  } | null>(null);

  // Date Itinerary Planner form
  const [addingPlan, setAddingPlan] = useState(false);
  const [planTitle, setPlanTitle] = useState('');
  const [planDate, setPlanDate] = useState(() => addDaysIso(2));
  const [planOccasion, setPlanOccasion] = useState<DatePlanOccasion>('weekend');
  const [planStops, setPlanStops] = useState<DatePlanStop[]>([
    { id: 's1', time: '16:30', title: '', costVnd: 150_000 },
    { id: 's2', time: '19:00', title: '', costVnd: 350_000 },
  ]);
  const [planBusy, setPlanBusy] = useState(false);

  const hasPlus = billing.hasTier('PLUS');

  const savedCuratedIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of dating.places) {
      if (p.payload?.curatedSpotId) set.add(p.payload.curatedSpotId);
    }
    return set;
  }, [dating.places]);

  const filteredCurated = useMemo(() => {
    if (city === 'OTHER') return [];
    return CURATED_VN_SPOTS.filter((s) => {
      if (s.cityCode !== city) return false;
      if (vibe !== 'all' && s.vibe !== vibe) return false;
      if (budget !== 'all' && s.budgetTier !== budget) return false;
      return true;
    });
  }, [city, vibe, budget]);

  const filteredSaved = useMemo(() => {
    return dating.places.filter((p) => {
      if (city !== 'OTHER' && p.cityCode !== city) return false;
      if (vibe !== 'all' && p.payload?.vibe !== vibe) return false;
      if (budget !== 'all' && p.payload?.budgetTier !== budget) return false;
      return true;
    });
  }, [dating.places, city, vibe, budget]);

  // Combine map pins for the Couple Memory Map
  const mapPins = useMemo<MapPinItem[]>(() => {
    const pins: MapPinItem[] = [];
    filteredSaved.forEach((p, idx) => {
      if (!p.payload) return;
      pins.push({
        id: `saved:${p.id}`,
        name: p.payload.name,
        district: p.payload.district || '',
        address: p.payload.address || p.payload.name,
        x: p.payload.mapX ?? 20 + ((idx * 19) % 62),
        y: p.payload.mapY ?? 24 + ((idx * 23) % 54),
        kind: p.status === 'VISITED' ? 'visited' : 'wishlist',
        tip: p.payload.note,
      });
    });
    filteredCurated.forEach((s) => {
      if (!hasPlus && s.minTier !== 'FREE') return;
      if (savedCuratedIds.has(s.id)) return;
      pins.push({
        id: `curated:${s.id}`,
        name: s.name,
        district: s.district,
        address: s.address,
        x: s.mapX,
        y: s.mapY,
        kind: 'curated',
        tip: isVi ? s.tipVi : s.tipEn,
      });
    });
    return pins;
  }, [filteredSaved, filteredCurated, hasPlus, savedCuratedIds, isVi]);

  const activePin = useMemo(
    () => mapPins.find((p) => p.id === selectedPinId) ?? mapPins[0] ?? null,
    [mapPins, selectedPinId],
  );

  function openMaps(name: string, address?: string) {
    const url = buildGoogleMapsSearchUrl(name, address);
    void Linking.openURL(url).catch(() => undefined);
  }

  function prefillPlanWithSpot(name: string, address?: string) {
    setAddingPlan(true);
    setPlanTitle(isVi ? `Buổi hẹn tại ${name}` : `Date at ${name}`);
    setPlanStops([
      { id: 's1', time: '17:30', title: name, address, costVnd: 250_000 },
      {
        id: 's2',
        time: '20:00',
        title: isVi ? 'Dạo phố & trà tối' : 'Evening stroll & dessert',
        costVnd: 120_000,
      },
    ]);
    setActionMsg(null);
  }

  async function saveCuratedSpot(spot: CuratedSpot) {
    setPaywallMsg(null);
    setActionMsg(null);
    if (!hasPlus && spot.minTier !== 'FREE') {
      setPaywallMsg(t('dating.spots.curatedLocked'));
      return;
    }
    try {
      await dating.addPlace({
        cityCode: spot.cityCode,
        status: 'WISHLIST',
        payload: {
          v: 1,
          name: spot.name,
          district: spot.district,
          address: spot.address,
          vibe: spot.vibe,
          budgetTier: spot.budgetTier,
          mapX: spot.mapX,
          mapY: spot.mapY,
          note: isVi ? spot.tipVi : spot.tipEn,
          curatedSpotId: spot.id,
        },
      });
      setActionMsg(isVi ? `Đã lưu "${spot.name}" vào danh sách đôi.` : `Saved "${spot.name}".`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PLAN_LIMIT_REACHED') {
        setPaywallMsg(t('dating.billing.paywall.limitBody'));
      } else {
        setActionMsg(err instanceof Error ? err.message : t('common.genericError'));
      }
    }
  }

  async function saveCustomPlace() {
    if (!placeName.trim()) return;
    setPlaceBusy(true);
    setPaywallMsg(null);
    try {
      await dating.addPlace({
        cityCode: city,
        status: 'WISHLIST',
        payload: {
          v: 1,
          name: placeName.trim(),
          ...(placeDistrict.trim() ? { district: placeDistrict.trim() } : {}),
          ...(placeAddress.trim() ? { address: placeAddress.trim() } : {}),
          vibe: placeVibe,
          budgetTier: placeBudget,
          mapX: Math.round(20 + Math.random() * 60),
          mapY: Math.round(20 + Math.random() * 58),
          ...(placeNote.trim() ? { note: placeNote.trim() } : {}),
        },
      });
      setPlaceName('');
      setPlaceDistrict('');
      setPlaceAddress('');
      setPlaceNote('');
      setAddingPlace(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PLAN_LIMIT_REACHED') {
        setPaywallMsg(t('dating.billing.paywall.limitBody'));
      } else {
        setActionMsg(err instanceof Error ? err.message : t('common.genericError'));
      }
    } finally {
      setPlaceBusy(false);
    }
  }

  function spinRoulette() {
    setPaywallMsg(null);
    const pool: {
      name: string;
      district: string;
      address: string;
      cityCode: VnCityCode;
      tip?: string;
    }[] = [
      ...filteredSaved
        .filter((p) => p.payload)
        .map((p) => ({
          name: p.payload!.name,
          district: p.payload!.district || '',
          address: p.payload!.address || p.payload!.name,
          cityCode: p.cityCode,
          tip: p.payload!.note,
        })),
      ...filteredCurated
        .filter((s) => hasPlus || s.minTier === 'FREE')
        .map((s) => ({
          name: s.name,
          district: s.district,
          address: s.address,
          cityCode: s.cityCode as VnCityCode,
          tip: isVi ? s.tipVi : s.tipEn,
        })),
    ];
    if (pool.length === 0) return;

    if (!billing.consumeSpin()) {
      setPaywallMsg(t('dating.roulette.spinLimitReached'));
      return;
    }

    setSpinning(true);
    let ticks = 0;
    const timer = setInterval(() => {
      ticks += 1;
      const pick = pool[Math.floor(Math.random() * pool.length)]!;
      setRouletteWinner(pick);
      if (ticks >= 8) {
        clearInterval(timer);
        setSpinning(false);
      }
    }, 120);
  }

  async function saveDatePlan() {
    if (!planTitle.trim()) return;
    const cleanedStops = planStops.filter((s) => s.title.trim().length > 0);
    if (cleanedStops.length === 0) return;
    setPlanBusy(true);
    setPaywallMsg(null);
    try {
      const budgetVnd = cleanedStops.reduce((acc, s) => acc + (s.costVnd || 0), 0);
      await dating.addDatePlan({
        plannedDate: /^\d{4}-\d{2}-\d{2}$/.test(planDate.trim()) ? planDate.trim() : addDaysIso(2),
        payload: {
          v: 1,
          title: planTitle.trim(),
          occasion: planOccasion,
          cityCode: city,
          budgetVnd,
          stops: cleanedStops.map((s) => ({
            ...s,
            title: s.title.trim(),
            time: s.time.trim() || '19:00',
          })),
          checklist: [],
        },
      });
      setPlanTitle('');
      setPlanStops([
        { id: 's1', time: '16:30', title: '', costVnd: 150_000 },
        { id: 's2', time: '19:00', title: '', costVnd: 350_000 },
      ]);
      setAddingPlan(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PLAN_LIMIT_REACHED') {
        setPaywallMsg(t('dating.billing.paywall.limitBody'));
      } else {
        setActionMsg(err instanceof Error ? err.message : t('common.genericError'));
      }
    } finally {
      setPlanBusy(false);
    }
  }

  const placeQuotaText =
    billing.snapshot.limits.maxPlaces === null
      ? t('dating.spots.unlimited')
      : t('dating.spots.quotaCount', {
          used: String(billing.snapshot.usage.placesCount),
          limit: String(billing.snapshot.limits.maxPlaces),
        });

  const planQuotaText =
    billing.snapshot.limits.maxMonthlyPlans === null
      ? t('dating.spots.unlimited')
      : t('dating.planner.quotaCount', {
          used: String(billing.snapshot.usage.monthlyPlansCount),
          limit: String(billing.snapshot.limits.maxMonthlyPlans),
        });

  const cityTabs = VN_CITIES.map((item) => {
    const active = city === item.code;
    return (
      <Pressable
        key={item.code}
        onPress={() => {
          setCity(item.code);
          setSelectedPinId(null);
        }}
        accessibilityRole="button"
        style={[
          styles.filterBtn,
          {
            backgroundColor: active ? c.primary : c.surface,
            borderColor: active ? c.primary : c.border,
          },
        ]}
      >
        <Text variant="caption" style={{ color: active ? c.textInverse : c.text, fontFamily: fonts.sansStrong }}>
          {isVi ? item.labelVi : item.labelEn}
        </Text>
      </Pressable>
    );
  });

  return (
    <View style={styles.root}>
      {/* Soft Paywall Card when limit hit */}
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

      {actionMsg ? <Notice>{actionMsg}</Notice> : null}

      {/* City + Vibe + Budget Filter Bar */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{t('dating.spots.title')}</Text>
          <Text variant="caption" color="textMuted">
            {t('dating.spots.subtitle')} · {placeQuotaText}
          </Text>
        </View>
        <Button
          label={addingPlace ? t('common.actions.cancel') : t('dating.spots.addSpot')}
          variant={addingPlace ? 'secondary' : 'primary'}
          onPress={() => setAddingPlace((v) => !v)}
        />
      </View>

      {isWide ? (
        <View style={styles.wrapRow}>{cityTabs}</View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={styles.scrollRow}
        >
          {cityTabs}
        </ScrollView>
      )}

      <View style={styles.filterSubRow}>
        {VIBES.map((v) => {
          const active = vibe === v;
          return (
            <Pressable
              key={v}
              onPress={() => setVibe(v)}
              accessibilityRole="button"
              style={[
                styles.subFilterBtn,
                {
                  backgroundColor: active ? c.primarySoft : 'transparent',
                  borderColor: active ? c.primary : c.border,
                },
              ]}
            >
              <Text
                variant="caption"
                style={{ color: active ? c.primary : c.textMuted, fontFamily: active ? fonts.sansStrong : fonts.sans }}
              >
                {v === 'all' ? t('dating.spots.allVibes') : t(`dating.spots.vibes.${v}` as const)}
              </Text>
            </Pressable>
          );
        })}
        {BUDGETS.map((b) => {
          const active = budget === b;
          return (
            <Pressable
              key={b}
              onPress={() => setBudget(b)}
              accessibilityRole="button"
              style={[
                styles.subFilterBtn,
                {
                  backgroundColor: active ? c.primarySoft : 'transparent',
                  borderColor: active ? c.primary : c.border,
                },
              ]}
            >
              <Text
                variant="caption"
                style={{ color: active ? c.primary : c.textMuted, fontFamily: active ? fonts.sansStrong : fonts.sans }}
              >
                {b === 'all' ? t('dating.spots.allBudgets') : t(`dating.spots.budgets.${b}` as const)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Add Private Place Composer */}
      {addingPlace ? (
        <Card>
          <Text variant="bodyStrong">{t('dating.spots.addTitle')}</Text>
          <TextField
            label={t('dating.spots.nameLabel')}
            value={placeName}
            onChangeText={setPlaceName}
            placeholder={t('dating.spots.namePlaceholder')}
          />
          <View style={isWide ? styles.twoCol : styles.stackGap}>
            <View style={{ flex: 1 }}>
              <TextField
                label={t('dating.spots.districtLabel')}
                value={placeDistrict}
                onChangeText={setPlaceDistrict}
                placeholder={t('dating.spots.districtPlaceholder')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                label={t('dating.spots.addressLabel')}
                value={placeAddress}
                onChangeText={setPlaceAddress}
                placeholder={t('dating.spots.addressPlaceholder')}
              />
            </View>
          </View>
          <View style={styles.wrapRow}>
            {(['romantic', 'quiet', 'foodie', 'workshop', 'chill', 'night'] as DateVibe[]).map((v) => {
              const active = placeVibe === v;
              return (
                <Pressable
                  key={v}
                  onPress={() => setPlaceVibe(v)}
                  accessibilityRole="button"
                  style={[
                    styles.subFilterBtn,
                    {
                      backgroundColor: active ? c.primarySoft : c.surfaceMuted,
                      borderColor: active ? c.primary : c.border,
                    },
                  ]}
                >
                  <Text variant="caption" style={{ color: active ? c.primary : c.text }}>
                    {t(`dating.spots.vibes.${v}` as const)}
                  </Text>
                </Pressable>
              );
            })}
            {(['LOW', 'MID', 'HIGH'] as BudgetTier[]).map((b) => {
              const active = placeBudget === b;
              return (
                <Pressable
                  key={b}
                  onPress={() => setPlaceBudget(b)}
                  accessibilityRole="button"
                  style={[
                    styles.subFilterBtn,
                    {
                      backgroundColor: active ? c.primarySoft : c.surfaceMuted,
                      borderColor: active ? c.primary : c.border,
                    },
                  ]}
                >
                  <Text variant="caption" style={{ color: active ? c.primary : c.text }}>
                    {t(`dating.spots.budgets.${b}` as const)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label={t('dating.spots.noteLabel')}
            value={placeNote}
            onChangeText={setPlaceNote}
            placeholder={t('dating.spots.notePlaceholder')}
          />
          <Button
            label={t('dating.spots.saveToOurs')}
            loading={placeBusy}
            disabled={!placeName.trim()}
            onPress={saveCustomPlace}
          />
        </Card>
      ) : null}

      {/* Top Split: Couple Memory Map + Date Roulette */}
      <View style={isWide ? styles.twoCol : styles.stackGap}>
        {/* Couple Memory Map */}
        <View style={{ flex: 1.3 }}>
          <Card>
            <View style={styles.cardTopRow}>
              <Text variant="bodyStrong">{t('dating.spots.mapTitle')}</Text>
              <Text variant="caption" color="textMuted">
                {t('dating.spots.mapLegendVisited')} · {t('dating.spots.mapLegendWishlist')} ·{' '}
                {t('dating.spots.mapLegendCurated')}
              </Text>
            </View>
            <View
              style={[
                styles.mapCanvas,
                { backgroundColor: c.surfaceMuted, borderColor: c.border },
              ]}
            >
              {/* Subtle topographic reference lines */}
              <View style={[styles.mapGridH, { top: '33%', borderColor: c.border }]} />
              <View style={[styles.mapGridH, { top: '66%', borderColor: c.border }]} />
              <View style={[styles.mapGridV, { left: '33%', borderColor: c.border }]} />
              <View style={[styles.mapGridV, { left: '66%', borderColor: c.border }]} />

              {mapPins.map((pin) => {
                const selected = activePin?.id === pin.id;
                const pinColor =
                  pin.kind === 'visited'
                    ? c.primary
                    : pin.kind === 'wishlist'
                      ? '#B86B35'
                      : c.textMuted;
                return (
                  <Pressable
                    key={pin.id}
                    onPress={() => setSelectedPinId(pin.id)}
                    accessibilityRole="button"
                    accessibilityLabel={pin.name}
                    style={[
                      styles.mapPin,
                      {
                        left: `${pin.x}%`,
                        top: `${pin.y}%`,
                        backgroundColor: selected ? pinColor : c.surface,
                        borderColor: pinColor,
                        transform: [{ translateX: -14 }, { translateY: -14 }, { scale: selected ? 1.15 : 1 }],
                      },
                    ]}
                  >
                    <Icon
                      name={pin.kind === 'visited' ? 'heartFilled' : 'mapPin'}
                      size={14}
                      color={selected ? c.textInverse : pinColor}
                    />
                  </Pressable>
                );
              })}
            </View>
            {activePin ? (
              <View style={styles.pinDetailRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {activePin.name}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {[activePin.district, activePin.tip].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Pressable
                  onPress={() => openMaps(activePin.name, activePin.address)}
                  accessibilityRole="button"
                  style={[styles.miniBtn, { borderColor: c.border, backgroundColor: c.surface }]}
                >
                  <Icon name="externalLink" size={14} color={c.primary} />
                  <Text variant="caption" style={{ color: c.primary, fontFamily: fonts.sansStrong }}>
                    {t('dating.spots.openMaps')}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </Card>
        </View>

        {/* Date Roulette Card */}
        <View style={{ flex: 1 }}>
          <Card>
            <View style={{ gap: 2 }}>
              <Text variant="bodyStrong">{t('dating.roulette.title')}</Text>
              <Text variant="caption" color="textMuted">
                {billing.spinsRemainingToday === null
                  ? t('dating.roulette.subtitle')
                  : t('dating.roulette.spinsLeft', { n: String(billing.spinsRemainingToday) })}
              </Text>
            </View>
            <View
              style={[
                styles.rouletteBox,
                { backgroundColor: c.surfaceMuted, borderColor: c.border },
              ]}
            >
              {rouletteWinner ? (
                <View style={{ gap: 4 }}>
                  <Text variant="caption" color="primary" style={{ fontFamily: fonts.sansStrong }}>
                    {t('dating.roulette.winner')}
                  </Text>
                  <Text variant="heading" numberOfLines={2}>
                    {rouletteWinner.name}
                  </Text>
                  <Text variant="caption" color="textMuted" numberOfLines={2}>
                    {[rouletteWinner.district, rouletteWinner.tip].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              ) : (
                <Text variant="caption" color="textMuted" center>
                  {t('dating.roulette.subtitle')}
                </Text>
              )}
            </View>
            <View style={styles.inlineActions}>
              <View style={{ flex: 1 }}>
                <Button
                  label={spinning ? t('dating.roulette.spinning') : t('dating.roulette.spin')}
                  loading={spinning}
                  onPress={spinRoulette}
                />
              </View>
              {rouletteWinner ? (
                <Button
                  label={t('dating.roulette.useInPlan')}
                  variant="secondary"
                  onPress={() => prefillPlanWithSpot(rouletteWinner.name, rouletteWinner.address)}
                />
              ) : null}
            </View>
          </Card>
        </View>
      </View>

      {/* Saved Couple Places */}
      {filteredSaved.length > 0 ? (
        <View style={styles.stackGap}>
          <Text variant="bodyStrong">
            {isVi ? 'Địa điểm hai đứa đã lưu' : 'Your saved places'} ({filteredSaved.length})
          </Text>
          <View style={isWide ? styles.gridTwo : styles.stackGap}>
            {filteredSaved.map((p: DecryptedPlace) => {
              if (!p.payload) return null;
              const visited = p.status === 'VISITED';
              return (
                <View key={p.id} style={isWide ? styles.gridCell : undefined}>
                  <Card>
                    <View style={styles.cardTopRow}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text variant="bodyStrong">{p.payload.name}</Text>
                        <Text variant="caption" color="textMuted">
                          {[
                            p.payload.district,
                            t(`dating.spots.budgets.${p.payload.budgetTier}` as const),
                            t(`dating.spots.vibes.${p.payload.vibe}` as const),
                            t(`dating.spots.status.${p.status}` as const),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => void dating.deletePlace(p.id)}
                        accessibilityRole="button"
                        style={styles.iconBtn}
                      >
                        <Icon name="trash" size={16} color={c.textMuted} />
                      </Pressable>
                    </View>
                    {p.payload.note ? (
                      <Text variant="caption" color="textMuted" numberOfLines={2}>
                        {p.payload.note}
                      </Text>
                    ) : null}
                    <View style={styles.spotActionBar}>
                      <Pressable
                        onPress={() =>
                          void dating.togglePlaceStatus(p.id, visited ? 'WISHLIST' : 'VISITED')
                        }
                        accessibilityRole="button"
                        style={[
                          styles.miniBtn,
                          {
                            backgroundColor: visited ? c.primarySoft : c.surfaceMuted,
                            borderColor: visited ? c.primary : c.border,
                          },
                        ]}
                      >
                        <Icon
                          name={visited ? 'checkCircle' : 'heart'}
                          size={14}
                          color={visited ? c.primary : c.text}
                        />
                        <Text variant="caption" style={{ color: visited ? c.primary : c.text }}>
                          {visited ? t('dating.spots.markWishlist') : t('dating.spots.markVisited')}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => openMaps(p.payload!.name, p.payload!.address)}
                        accessibilityRole="button"
                        style={[styles.miniBtn, { borderColor: c.border, backgroundColor: c.surface }]}
                      >
                        <Icon name="externalLink" size={14} color={c.textMuted} />
                        <Text variant="caption" color="textMuted">
                          {t('dating.spots.openMaps')}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => prefillPlanWithSpot(p.payload!.name, p.payload!.address)}
                        accessibilityRole="button"
                        style={[styles.miniBtn, { borderColor: c.border, backgroundColor: c.surface }]}
                      >
                        <Icon name="calendar" size={14} color={c.textMuted} />
                        <Text variant="caption" color="textMuted">
                          {t('dating.spots.planWithSpot')}
                        </Text>
                      </Pressable>
                    </View>
                  </Card>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Curated Vietnam Spots */}
      {filteredCurated.length > 0 ? (
        <View style={styles.stackGap}>
          <Text variant="bodyStrong">
            {isVi ? 'Gợi ý chọn lọc từ Limy' : 'Curated Limy picks'} ({filteredCurated.length})
          </Text>
          <View style={isWide ? styles.gridTwo : styles.stackGap}>
            {filteredCurated.map((spot) => {
              const locked = !hasPlus && spot.minTier !== 'FREE';
              const alreadySaved = savedCuratedIds.has(spot.id);
              return (
                <View key={spot.id} style={isWide ? styles.gridCell : undefined}>
                  <Card muted={locked}>
                    <View style={styles.cardTopRow}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text variant="bodyStrong">{spot.name}</Text>
                        <Text variant="caption" color="textMuted">
                          {[
                            spot.district,
                            isVi ? spot.priceRangeVi : spot.priceRangeEn,
                            t(`dating.spots.vibes.${spot.vibe}` as const),
                            isVi ? spot.bestTimeVi : spot.bestTimeEn,
                          ].join(' · ')}
                        </Text>
                      </View>
                      {locked ? <Icon name="lock" size={16} color={c.primary} /> : null}
                    </View>
                    <Text variant="caption" color="textMuted" numberOfLines={2}>
                      {locked ? t('dating.spots.curatedLocked') : isVi ? spot.tipVi : spot.tipEn}
                    </Text>
                    <View style={styles.spotActionBar}>
                      {locked ? (
                        <Pressable
                          onPress={() => router.push('/profile/billing' as never)}
                          accessibilityRole="button"
                          style={[styles.miniBtn, { backgroundColor: c.primarySoft, borderColor: c.primary }]}
                        >
                          <Icon name="crown" size={14} color={c.primary} />
                          <Text variant="caption" style={{ color: c.primary, fontFamily: fonts.sansStrong }}>
                            {t('dating.handbook.lockedPlus')}
                          </Text>
                        </Pressable>
                      ) : (
                        <>
                          <Pressable
                            disabled={alreadySaved}
                            onPress={() => void saveCuratedSpot(spot)}
                            accessibilityRole="button"
                            style={[
                              styles.miniBtn,
                              {
                                backgroundColor: alreadySaved ? c.primarySoft : c.surfaceMuted,
                                borderColor: alreadySaved ? c.primary : c.border,
                              },
                            ]}
                          >
                            <Icon
                              name={alreadySaved ? 'check' : 'plus'}
                              size={14}
                              color={alreadySaved ? c.primary : c.text}
                            />
                            <Text variant="caption" style={{ color: alreadySaved ? c.primary : c.text }}>
                              {alreadySaved ? t('dating.spots.saved') : t('dating.spots.saveToOurs')}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => openMaps(spot.name, spot.address)}
                            accessibilityRole="button"
                            style={[styles.miniBtn, { borderColor: c.border, backgroundColor: c.surface }]}
                          >
                            <Icon name="externalLink" size={14} color={c.textMuted} />
                            <Text variant="caption" color="textMuted">
                              {t('dating.spots.openMaps')}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => prefillPlanWithSpot(spot.name, spot.address)}
                            accessibilityRole="button"
                            style={[styles.miniBtn, { borderColor: c.border, backgroundColor: c.surface }]}
                          >
                            <Icon name="calendar" size={14} color={c.textMuted} />
                            <Text variant="caption" color="textMuted">
                              {t('dating.spots.planWithSpot')}
                            </Text>
                          </Pressable>
                        </>
                      )}
                    </View>
                  </Card>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Date Itinerary Planner */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{t('dating.planner.title')}</Text>
          <Text variant="caption" color="textMuted">
            {planQuotaText}
          </Text>
        </View>
        <Button
          label={addingPlan ? t('common.actions.cancel') : t('dating.planner.addCta')}
          variant={addingPlan ? 'secondary' : 'primary'}
          onPress={() => setAddingPlan((v) => !v)}
        />
      </View>

      {addingPlan ? (
        <Card>
          <View style={isWide ? styles.twoCol : styles.stackGap}>
            <View style={{ flex: 1.4 }}>
              <TextField
                label={t('dating.planner.planTitle')}
                value={planTitle}
                onChangeText={setPlanTitle}
                placeholder={t('dating.planner.planTitlePlaceholder')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                label={t('dating.planner.dateLabel')}
                value={planDate}
                onChangeText={setPlanDate}
                placeholder="2026-12-20"
              />
            </View>
          </View>
          <View style={styles.wrapRow}>
            {OCCASIONS.map((occ) => {
              const active = planOccasion === occ;
              return (
                <Pressable
                  key={occ}
                  onPress={() => setPlanOccasion(occ)}
                  accessibilityRole="button"
                  style={[
                    styles.subFilterBtn,
                    {
                      backgroundColor: active ? c.primarySoft : c.surfaceMuted,
                      borderColor: active ? c.primary : c.border,
                    },
                  ]}
                >
                  <Text variant="caption" style={{ color: active ? c.primary : c.text }}>
                    {t(`dating.planner.occasions.${occ}` as const)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text variant="bodyStrong">{t('dating.planner.stopsTitle')}</Text>
          {planStops.map((stop, idx) => (
            <View key={stop.id} style={styles.stopEditRow}>
              <View style={{ width: 84 }}>
                <TextField
                  label={idx === 0 ? t('dating.planner.stopTime') : ''}
                  value={stop.time}
                  onChangeText={(v) =>
                    setPlanStops((prev) =>
                      prev.map((s) => (s.id === stop.id ? { ...s, time: v } : s)),
                    )
                  }
                  placeholder="17:00"
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextField
                  label={idx === 0 ? t('dating.planner.stopName') : ''}
                  value={stop.title}
                  onChangeText={(v) =>
                    setPlanStops((prev) =>
                      prev.map((s) => (s.id === stop.id ? { ...s, title: v } : s)),
                    )
                  }
                  placeholder={t('dating.planner.stopName')}
                />
              </View>
              <View style={{ width: 108 }}>
                <TextField
                  label={idx === 0 ? t('dating.planner.stopCost') : ''}
                  value={stop.costVnd ? String(stop.costVnd) : ''}
                  onChangeText={(v) =>
                    setPlanStops((prev) =>
                      prev.map((s) =>
                        s.id === stop.id
                          ? { ...s, costVnd: parseInt(v.replace(/\D/g, ''), 10) || 0 }
                          : s,
                      ),
                    )
                  }
                  placeholder="200000"
                />
              </View>
            </View>
          ))}
          <View style={styles.inlineActions}>
            <Button
              label={t('dating.planner.addStop')}
              variant="secondary"
              onPress={() =>
                setPlanStops((prev) => [
                  ...prev,
                  { id: `s${Date.now()}`, time: '20:30', title: '', costVnd: 0 },
                ])
              }
            />
            <View style={{ flex: 1 }}>
              <Button
                label={t('dating.planner.savePlan')}
                loading={planBusy}
                disabled={!planTitle.trim()}
                onPress={saveDatePlan}
              />
            </View>
          </View>
        </Card>
      ) : null}

      {dating.plans.length === 0 ? (
        <EmptyState
          title={t('dating.planner.emptyTitle')}
          body={t('dating.planner.emptyBody')}
        />
      ) : (
        <View style={isWide ? styles.gridTwo : styles.stackGap}>
          {dating.plans.map((plan) => {
            if (!plan.payload) return null;
            const done = plan.status === 'DONE';
            const totalBudget =
              plan.payload.budgetVnd ??
              plan.payload.stops.reduce((acc, s) => acc + (s.costVnd || 0), 0);
            return (
              <View key={plan.id} style={isWide ? styles.gridCell : undefined}>
                <Card muted={done}>
                  <View style={styles.cardTopRow}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        variant="bodyStrong"
                        style={done ? { textDecorationLine: 'line-through', opacity: 0.7 } : undefined}
                      >
                        {plan.payload.title}
                      </Text>
                      <Text variant="caption" color="textMuted">
                        {[
                          formatDay(plan.plannedDate, locale),
                          t(`dating.planner.occasions.${plan.payload.occasion}` as const),
                          totalBudget > 0
                            ? t('dating.planner.totalBudget', { amount: formatVnd(totalBudget) })
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => void dating.deleteDatePlan(plan.id)}
                      accessibilityRole="button"
                      style={styles.iconBtn}
                    >
                      <Icon name="trash" size={16} color={c.textMuted} />
                    </Pressable>
                  </View>

                  <View style={styles.stopsTimeline}>
                    {plan.payload.stops.map((st) => (
                      <View key={st.id} style={styles.stopLine}>
                        <Text
                          variant="caption"
                          color="primary"
                          style={{
                            width: 48,
                            fontFamily: fonts.sansStrong,
                            fontVariant: ['tabular-nums'],
                          }}
                        >
                          {st.time}
                        </Text>
                        <Text variant="caption" style={{ flex: 1 }}>
                          {st.title}
                        </Text>
                        {st.costVnd ? (
                          <Text
                            variant="caption"
                            color="textMuted"
                            style={{ fontVariant: ['tabular-nums'] }}
                          >
                            {formatVnd(st.costVnd)}
                          </Text>
                        ) : null}
                      </View>
                    ))}
                  </View>

                  <View style={styles.spotActionBar}>
                    <Pressable
                      onPress={() =>
                        void dating.toggleDatePlanStatus(plan.id, done ? 'PLANNED' : 'DONE')
                      }
                      accessibilityRole="button"
                      style={[
                        styles.miniBtn,
                        {
                          backgroundColor: done ? c.primarySoft : c.surfaceMuted,
                          borderColor: done ? c.primary : c.border,
                        },
                      ]}
                    >
                      <Icon
                        name={done ? 'checkCircle' : 'circle'}
                        size={14}
                        color={done ? c.primary : c.text}
                      />
                      <Text variant="caption" style={{ color: done ? c.primary : c.text }}>
                        {done ? t('dating.planner.reopen') : t('dating.planner.markDone')}
                      </Text>
                    </Pressable>
                  </View>
                </Card>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  stackGap: { gap: spacing.md },
  twoCol: { flexDirection: 'row', gap: spacing.lg, alignItems: 'stretch' },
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
  scrollRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingVertical: 2,
  },
  filterBtn: {
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterSubRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  subFilterBtn: {
    minHeight: 36,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapCanvas: {
    height: 196,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
    overflow: 'hidden',
  },
  mapGridH: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    opacity: 0.45,
  },
  mapGridV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderLeftWidth: StyleSheet.hairlineWidth,
    opacity: 0.45,
  },
  mapPin: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rouletteBox: {
    minHeight: 112,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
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
  spotActionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 2,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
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
  stopEditRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  stopsTimeline: {
    gap: 6,
    paddingVertical: 4,
  },
  stopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
