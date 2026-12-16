/**
 * Vietnam-first Subscription & Monetization Contracts (Free / Limy Plus / Limy Ultra).
 * Couple Pass rule: 1 partner subscribes -> both partners in the active CoupleSpace unlock the tier.
 */
import { z } from 'zod';

export const subscriptionTierSchema = z.enum(['FREE', 'PLUS', 'ULTRA']);
export type SubscriptionTier = z.infer<typeof subscriptionTierSchema>;

export const billingCycleSchema = z.enum(['MONTHLY', 'YEARLY']);
export type BillingCycle = z.infer<typeof billingCycleSchema>;

export const paymentProviderSchema = z.enum(['VIETQR', 'MOMO', 'VNPAY']);
export type PaymentProvider = z.infer<typeof paymentProviderSchema>;

export const subscriptionStatusSchema = z.enum(['ACTIVE', 'PAST_DUE', 'CANCELED', 'EXPIRED']);
export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;

export const paymentOrderStatusSchema = z.enum(['PENDING', 'PAID', 'FAILED', 'EXPIRED']);
export type PaymentOrderStatus = z.infer<typeof paymentOrderStatusSchema>;

export interface PlanLimits {
  maxPlaces: number | null; // null = unlimited
  maxMonthlyPlans: number | null;
  maxDailySpins: number | null;
  maxPartnerNotes: number | null;
  maxPhotosPerEntry: number | null;
  storageQuotaBytes: number;
  allCuratedSpots: boolean;
  allHandbookGuides: boolean;
  dateTemplates: boolean;
  allWidgets: boolean;
  premiumBookExport: boolean;
}

export interface PlanDefinition {
  tier: SubscriptionTier;
  monthlyVnd: number;
  yearlyVnd: number;
  yearlyDiscountPct: number;
  couplePassIncluded: boolean;
  limits: PlanLimits;
}

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const PLAN_CATALOG: Record<SubscriptionTier, PlanDefinition> = {
  FREE: {
    tier: 'FREE',
    monthlyVnd: 0,
    yearlyVnd: 0,
    yearlyDiscountPct: 0,
    couplePassIncluded: true,
    limits: {
      maxPlaces: 10,
      maxMonthlyPlans: 2,
      maxDailySpins: 3,
      maxPartnerNotes: 10,
      maxPhotosPerEntry: 3,
      storageQuotaBytes: 500 * MB,
      allCuratedSpots: false,
      allHandbookGuides: false,
      dateTemplates: false,
      allWidgets: false,
      premiumBookExport: false,
    },
  },
  PLUS: {
    tier: 'PLUS',
    monthlyVnd: 49_000,
    yearlyVnd: 349_000,
    yearlyDiscountPct: 40,
    couplePassIncluded: true,
    limits: {
      maxPlaces: null,
      maxMonthlyPlans: null,
      maxDailySpins: null,
      maxPartnerNotes: null,
      maxPhotosPerEntry: 10,
      storageQuotaBytes: 10 * GB,
      allCuratedSpots: true,
      allHandbookGuides: true,
      dateTemplates: false,
      allWidgets: true,
      premiumBookExport: false,
    },
  },
  ULTRA: {
    tier: 'ULTRA',
    monthlyVnd: 99_000,
    yearlyVnd: 699_000,
    yearlyDiscountPct: 41,
    couplePassIncluded: true,
    limits: {
      maxPlaces: null,
      maxMonthlyPlans: null,
      maxDailySpins: null,
      maxPartnerNotes: null,
      maxPhotosPerEntry: null,
      storageQuotaBytes: 100 * GB,
      allCuratedSpots: true,
      allHandbookGuides: true,
      dateTemplates: true,
      allWidgets: true,
      premiumBookExport: true,
    },
  },
};

const TIER_RANK: Record<SubscriptionTier, number> = {
  FREE: 0,
  PLUS: 1,
  ULTRA: 2,
};

export function tierAtLeast(current: SubscriptionTier, required: SubscriptionTier): boolean {
  return TIER_RANK[current] >= TIER_RANK[required];
}

/** Couple Pass rule: effective tier is the highest active tier between both partners. */
export function resolveCoupleEffectiveTier(
  myTier: SubscriptionTier,
  partnerTier: SubscriptionTier = 'FREE',
): SubscriptionTier {
  return TIER_RANK[partnerTier] > TIER_RANK[myTier] ? partnerTier : myTier;
}

export function getPlanLimits(tier: SubscriptionTier): PlanLimits {
  return PLAN_CATALOG[tier].limits;
}

export function getPlanPriceVnd(tier: SubscriptionTier, cycle: BillingCycle): number {
  const plan = PLAN_CATALOG[tier];
  return cycle === 'YEARLY' ? plan.yearlyVnd : plan.monthlyVnd;
}

export function formatVnd(amount: number): string {
  const rounded = Math.max(0, Math.round(amount));
  const formatted = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formatted}đ`;
}

export type QuotaResource = 'places' | 'monthlyPlans' | 'partnerNotes';

export function checkQuota(
  tier: SubscriptionTier,
  resource: QuotaResource,
  currentCount: number,
): { allowed: boolean; limit: number | null; remaining: number | null } {
  const limits = getPlanLimits(tier);
  const limit =
    resource === 'places'
      ? limits.maxPlaces
      : resource === 'monthlyPlans'
        ? limits.maxMonthlyPlans
        : limits.maxPartnerNotes;
  if (limit === null) return { allowed: true, limit: null, remaining: null };
  return {
    allowed: currentCount < limit,
    limit,
    remaining: Math.max(0, limit - currentCount),
  };
}

// ---- API Request / Response Schemas -----------------------------------------------------

export const planLimitsSchema = z.object({
  maxPlaces: z.number().int().nullable(),
  maxMonthlyPlans: z.number().int().nullable(),
  maxDailySpins: z.number().int().nullable(),
  maxPartnerNotes: z.number().int().nullable(),
  maxPhotosPerEntry: z.number().int().nullable(),
  storageQuotaBytes: z.number().int(),
  allCuratedSpots: z.boolean(),
  allHandbookGuides: z.boolean(),
  dateTemplates: z.boolean(),
  allWidgets: z.boolean(),
  premiumBookExport: z.boolean(),
});

export const billingUsageSchema = z.object({
  placesCount: z.number().int().min(0),
  monthlyPlansCount: z.number().int().min(0),
  partnerNotesCount: z.number().int().min(0),
});
export type BillingUsage = z.infer<typeof billingUsageSchema>;

export const paymentOrderSchema = z.object({
  id: z.uuid(),
  orderCode: z.string(),
  tier: subscriptionTierSchema,
  cycle: billingCycleSchema,
  amountVnd: z.number().int(),
  provider: paymentProviderSchema,
  status: paymentOrderStatusSchema,
  sandboxMode: z.boolean(),
  /** VietQR payment info when provider === 'VIETQR'. */
  vietqr: z
    .object({
      bankName: z.string(),
      bankBin: z.string(),
      accountNo: z.string(),
      accountName: z.string(),
      transferContent: z.string(),
      qrData: z.string(),
    })
    .nullable(),
  checkoutUrl: z.string().nullable(),
  expiresAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type PaymentOrder = z.infer<typeof paymentOrderSchema>;

export const subscriptionSnapshotSchema = z.object({
  effectiveTier: subscriptionTierSchema,
  myTier: subscriptionTierSchema,
  partnerTier: subscriptionTierSchema,
  unlockedByPartnerName: z.string().nullable(),
  cycle: billingCycleSchema.nullable(),
  status: subscriptionStatusSchema,
  provider: paymentProviderSchema.nullable(),
  startsAt: z.iso.datetime().nullable(),
  expiresAt: z.iso.datetime().nullable(),
  limits: planLimitsSchema,
  usage: billingUsageSchema,
  recentOrders: z.array(paymentOrderSchema),
});
export type SubscriptionSnapshot = z.infer<typeof subscriptionSnapshotSchema>;

export const createCheckoutRequestSchema = z.strictObject({
  tier: z.enum(['PLUS', 'ULTRA']),
  cycle: billingCycleSchema,
  provider: paymentProviderSchema,
});
export type CreateCheckoutRequest = z.infer<typeof createCheckoutRequestSchema>;

export const createCheckoutResponseSchema = z.object({
  order: paymentOrderSchema,
});
export type CreateCheckoutResponse = z.infer<typeof createCheckoutResponseSchema>;

export const billingPlansResponseSchema = z.object({
  currency: z.literal('VND'),
  couplePass: z.literal(true),
  providers: z.array(
    z.object({
      id: paymentProviderSchema,
      liveConfigured: z.boolean(),
    }),
  ),
  plans: z.array(
    z.object({
      tier: subscriptionTierSchema,
      monthlyVnd: z.number().int(),
      yearlyVnd: z.number().int(),
      yearlyDiscountPct: z.number().int(),
      limits: planLimitsSchema,
    }),
  ),
});
export type BillingPlansResponse = z.infer<typeof billingPlansResponseSchema>;
