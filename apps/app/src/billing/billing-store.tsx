import {
  PLAN_CATALOG,
  billingPlansResponseSchema,
  createCheckoutResponseSchema,
  subscriptionSnapshotSchema,
  tierAtLeast,
  type BillingCycle,
  type BillingPlansResponse,
  type PaymentOrder,
  type PaymentProvider,
  type SubscriptionSnapshot,
  type SubscriptionTier,
} from '@limy/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { today } from '@/lib/dates';

const DEFAULT_SNAPSHOT: SubscriptionSnapshot = {
  effectiveTier: 'FREE',
  myTier: 'FREE',
  partnerTier: 'FREE',
  unlockedByPartnerName: null,
  cycle: null,
  status: 'ACTIVE',
  provider: null,
  startsAt: null,
  expiresAt: null,
  limits: PLAN_CATALOG.FREE.limits,
  usage: {
    placesCount: 0,
    monthlyPlansCount: 0,
    partnerNotesCount: 0,
  },
  recentOrders: [],
};

const SPIN_STORAGE_PREFIX = 'limy.roulette.spins.';

function readTodaySpins(): number {
  const key = `${SPIN_STORAGE_PREFIX}${today()}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
    } catch {
      return 0;
    }
  }
  return 0;
}

function writeTodaySpins(count: number) {
  const key = `${SPIN_STORAGE_PREFIX}${today()}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, String(count));
    } catch {
      // ignore storage errors
    }
  }
}

export interface BillingContextValue {
  loading: boolean;
  snapshot: SubscriptionSnapshot;
  plansCatalog: BillingPlansResponse | null;
  tier: SubscriptionTier;
  hasTier: (required: SubscriptionTier) => boolean;
  spinsUsedToday: number;
  spinsRemainingToday: number | null;
  consumeSpin: () => boolean;
  refresh: () => Promise<void>;
  createCheckout: (input: {
    tier: 'PLUS' | 'ULTRA';
    cycle: BillingCycle;
    provider: PaymentProvider;
  }) => Promise<PaymentOrder>;
  confirmSandboxOrder: (orderCode: string) => Promise<SubscriptionSnapshot>;
  cancelSubscription: () => Promise<SubscriptionSnapshot>;
}

const BillingContext = createContext<BillingContextValue | null>(null);

export function BillingProvider({ children }: { children: ReactNode }) {
  const { status: authStatus } = useAuth();
  const [loading, setLoading] = useState(false);
  const [snapshot, setSnapshot] = useState<SubscriptionSnapshot>(DEFAULT_SNAPSHOT);
  const [plansCatalog, setPlansCatalog] = useState<BillingPlansResponse | null>(null);
  const [spinsUsedToday, setSpinsUsedToday] = useState<number>(() => readTodaySpins());

  const refresh = useCallback(async () => {
    if (authStatus !== 'signedIn') {
      setSnapshot(DEFAULT_SNAPSHOT);
      return;
    }
    setLoading(true);
    try {
      const [sub, plans] = await Promise.all([
        api.request('GET', '/v1/billing/subscription', { schema: subscriptionSnapshotSchema }),
        api
          .request('GET', '/v1/billing/plans', { schema: billingPlansResponseSchema, auth: false })
          .catch(() => null),
      ]);
      setSnapshot(sub);
      if (plans) setPlansCatalog(plans);
    } catch {
      // Keep last known snapshot on transient network hiccup
    } finally {
      setLoading(false);
    }
  }, [authStatus]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createCheckout = useCallback(
    async (input: { tier: 'PLUS' | 'ULTRA'; cycle: BillingCycle; provider: PaymentProvider }) => {
      const res = await api.request('POST', '/v1/billing/checkout', {
        body: input,
        schema: createCheckoutResponseSchema,
      });
      await refresh();
      return res.order;
    },
    [refresh],
  );

  const confirmSandboxOrder = useCallback(async (orderCode: string) => {
    const updated = await api.request(
      'POST',
      `/v1/billing/orders/${encodeURIComponent(orderCode)}/sandbox-confirm`,
      { schema: subscriptionSnapshotSchema },
    );
    setSnapshot(updated);
    return updated;
  }, []);

  const cancelSubscription = useCallback(async () => {
    const updated = await api.request('POST', '/v1/billing/subscription/cancel', {
      schema: subscriptionSnapshotSchema,
    });
    setSnapshot(updated);
    return updated;
  }, []);

  const tier = snapshot.effectiveTier;

  const hasTier = useCallback(
    (required: SubscriptionTier) => tierAtLeast(tier, required),
    [tier],
  );

  const spinsRemainingToday = useMemo(() => {
    const limit = snapshot.limits.maxDailySpins;
    if (limit === null) return null;
    return Math.max(0, limit - spinsUsedToday);
  }, [snapshot.limits.maxDailySpins, spinsUsedToday]);

  const consumeSpin = useCallback(() => {
    const limit = snapshot.limits.maxDailySpins;
    if (limit !== null && spinsUsedToday >= limit) return false;
    const next = spinsUsedToday + 1;
    setSpinsUsedToday(next);
    writeTodaySpins(next);
    return true;
  }, [snapshot.limits.maxDailySpins, spinsUsedToday]);

  const value = useMemo<BillingContextValue>(
    () => ({
      loading,
      snapshot,
      plansCatalog,
      tier,
      hasTier,
      spinsUsedToday,
      spinsRemainingToday,
      consumeSpin,
      refresh,
      createCheckout,
      confirmSandboxOrder,
      cancelSubscription,
    }),
    [
      loading,
      snapshot,
      plansCatalog,
      tier,
      hasTier,
      spinsUsedToday,
      spinsRemainingToday,
      consumeSpin,
      refresh,
      createCheckout,
      confirmSandboxOrder,
      cancelSubscription,
    ],
  );

  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}

export function useBilling(): BillingContextValue {
  const ctx = useContext(BillingContext);
  if (!ctx) throw new Error('useBilling must be used inside BillingProvider');
  return ctx;
}
