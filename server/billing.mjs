import crypto from 'node:crypto';

/**
 * Vietnam Payment & Subscription Engine (VietQR / MoMo / VNPay).
 * Keeps all merchant secrets strictly in server-side process.env.
 * Falls back transparently to sandbox mode when merchant env vars are not yet configured.
 */

const SANDBOX_SECRET = crypto.randomBytes(32).toString('hex');

export const VND_PRICES = {
  PLUS: { MONTHLY: 49_000, YEARLY: 349_000 },
  ULTRA: { MONTHLY: 99_000, YEARLY: 699_000 },
};

export const FREE_LIMITS = {
  places: 10,
  monthlyPlans: 2,
  partnerNotes: 10,
};

export function generateOrderCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `LIMY-${suffix}`;
}

export function computeSubscriptionExpiry(baseDate, cycle) {
  const start = baseDate instanceof Date ? baseDate : new Date(baseDate);
  const days = cycle === 'YEARLY' ? 365 : 30;
  return new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
}

export function getProviderConfigStatus() {
  const vietqrLive = !!(
    process.env.VIETQR_BANK_BIN &&
    process.env.VIETQR_ACCOUNT_NO &&
    process.env.VIETQR_WEBHOOK_SECRET
  );
  const momoLive = !!(
    process.env.MOMO_PARTNER_CODE &&
    process.env.MOMO_ACCESS_KEY &&
    process.env.MOMO_SECRET_KEY
  );
  const vnpayLive = !!(process.env.VNPAY_TMN_CODE && process.env.VNPAY_HASH_SECRET);
  return {
    VIETQR: { id: 'VIETQR', liveConfigured: vietqrLive },
    MOMO: { id: 'MOMO', liveConfigured: momoLive },
    VNPAY: { id: 'VNPAY', liveConfigured: vnpayLive },
  };
}

export function getWebhookSecret(provider) {
  if (provider === 'VNPAY') return process.env.VNPAY_HASH_SECRET || SANDBOX_SECRET;
  if (provider === 'MOMO') return process.env.MOMO_SECRET_KEY || SANDBOX_SECRET;
  return process.env.VIETQR_WEBHOOK_SECRET || SANDBOX_SECRET;
}

/**
 * Builds deterministic canonical string for VNPay HMAC-SHA512 (keys sorted alphabetically,
 * excluding vnp_SecureHash and vnp_SecureHashType).
 */
export function buildVNPaySignData(params) {
  const entries = Object.entries(params)
    .filter(([k, v]) => k !== 'vnp_SecureHash' && k !== 'vnp_SecureHashType' && v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  return new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
}

export function signVNPay(params, secret) {
  const signData = buildVNPaySignData(params);
  return crypto.createHmac('sha512', secret).update(Buffer.from(signData, 'utf8')).digest('hex');
}

export function verifyVNPaySignature(params, secret) {
  const incoming = String(params?.vnp_SecureHash || '');
  if (!incoming || !secret) return false;
  const expected = signVNPay(params, secret);
  const a = Buffer.from(incoming.toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Builds and verifies HMAC-SHA256 webhook signatures for MoMo and VietQR aggregators.
 */
export function signHmacSha256(payloadString, secret) {
  return crypto.createHmac('sha256', secret).update(Buffer.from(payloadString, 'utf8')).digest('hex');
}

export function verifyHmacSha256(payloadString, signature, secret) {
  const incoming = String(signature || '');
  if (!incoming || !secret) return false;
  const expected = signHmacSha256(payloadString, secret);
  const a = Buffer.from(incoming.toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Generates NAPAS 247 VietQR transfer instructions and EMVCo-style QR payload string.
 */
export function buildVietQrPayload(orderCode, amountVnd) {
  const bankBin = process.env.VIETQR_BANK_BIN || '970436';
  const bankName = process.env.VIETQR_BANK_NAME || 'Vietcombank (NAPAS 247)';
  const accountNo = process.env.VIETQR_ACCOUNT_NO || '0123456789 (Sandbox)';
  const accountName = process.env.VIETQR_ACCOUNT_NAME || 'LIMY COUPLE VIETNAM';
  const transferContent = orderCode.replace(/[^A-Z0-9-]/g, '');
  // Deterministic EMVCo-structured payload string for QR rendering & inspection
  const qrData = `00020101021238570010A00000072701270006${bankBin}0113${accountNo.replace(/\D/g, '').slice(0, 13) || '0123456789'}0208QRIBFTTA5303704540${String(amountVnd).length}${amountVnd}5802VN62${String(transferContent.length + 4).padStart(2, '0')}08${String(transferContent.length).padStart(2, '0')}${transferContent}6304`;
  return {
    bankName,
    bankBin,
    accountNo,
    accountName,
    transferContent,
    qrData,
  };
}
