import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildVietQrPayload,
  computeSubscriptionExpiry,
  generateOrderCode,
  signHmacSha256,
  signVNPay,
  verifyHmacSha256,
  verifyVNPaySignature,
} from './billing.mjs';

test('generateOrderCode emits unique LIMY-XXXXXX codes', () => {
  const a = generateOrderCode();
  const b = generateOrderCode();
  assert.match(a, /^LIMY-[A-Z0-9]{6}$/);
  assert.notEqual(a, b);
});

test('VNPay HMAC-SHA512 verification accepts valid signature and rejects tampered amount', () => {
  const secret = 'test_vnpay_hash_secret_123';
  const payload = {
    vnp_Amount: '4900000',
    vnp_OrderInfo: 'LIMY-AB12CD',
    vnp_ResponseCode: '00',
    vnp_TxnRef: 'LIMY-AB12CD',
  };
  const sig = signVNPay(payload, secret);
  assert.equal(verifyVNPaySignature({ ...payload, vnp_SecureHash: sig }, secret), true);
  assert.equal(
    verifyVNPaySignature({ ...payload, vnp_Amount: '100', vnp_SecureHash: sig }, secret),
    false,
  );
  assert.equal(
    verifyVNPaySignature({ ...payload, vnp_SecureHash: 'bad' }, secret),
    false,
  );
});

test('MoMo / VietQR HMAC-SHA256 verification uses timing-safe comparison', () => {
  const secret = 'test_momo_secret_456';
  const raw = JSON.stringify({ orderCode: 'LIMY-XY98ZW', amountVnd: 99_000, status: 'PAID' });
  const sig = signHmacSha256(raw, secret);
  assert.equal(verifyHmacSha256(raw, sig, secret), true);
  assert.equal(verifyHmacSha256(raw.replace('99000', '1000'), sig, secret), false);
});

test('computeSubscriptionExpiry adds 30 days for MONTHLY and 365 days for YEARLY', () => {
  const base = new Date('2026-01-01T00:00:00.000Z');
  const m = computeSubscriptionExpiry(base, 'MONTHLY');
  const y = computeSubscriptionExpiry(base, 'YEARLY');
  assert.equal(m.toISOString(), '2026-01-31T00:00:00.000Z');
  assert.equal(y.toISOString(), '2027-01-01T00:00:00.000Z');
});

test('buildVietQrPayload embeds exact VND amount and transfer reference', () => {
  const qr = buildVietQrPayload('LIMY-9K4M2P', 349_000);
  assert.equal(qr.transferContent, 'LIMY-9K4M2P');
  assert.ok(qr.qrData.includes('349000'));
  assert.ok(qr.qrData.includes('LIMY-9K4M2P'));
});
