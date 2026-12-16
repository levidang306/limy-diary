import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PLAN_CATALOG,
  buildGoogleMapsSearchUrl,
  checkQuota,
  formatVnd,
  getPlanPriceVnd,
  resolveCoupleEffectiveTier,
  tierAtLeast,
} from './index.js';

test('Couple Pass resolves the highest active tier between both partners', () => {
  assert.equal(resolveCoupleEffectiveTier('FREE', 'FREE'), 'FREE');
  assert.equal(resolveCoupleEffectiveTier('FREE', 'PLUS'), 'PLUS');
  assert.equal(resolveCoupleEffectiveTier('PLUS', 'ULTRA'), 'ULTRA');
  assert.equal(resolveCoupleEffectiveTier('ULTRA', 'FREE'), 'ULTRA');
  assert.equal(tierAtLeast('PLUS', 'FREE'), true);
  assert.equal(tierAtLeast('PLUS', 'ULTRA'), false);
  assert.equal(tierAtLeast('ULTRA', 'PLUS'), true);
});

test('Vietnam VND pricing catalog matches Free / Plus 49k / Ultra 99k with ~40% yearly discount', () => {
  assert.equal(getPlanPriceVnd('FREE', 'MONTHLY'), 0);
  assert.equal(getPlanPriceVnd('PLUS', 'MONTHLY'), 49_000);
  assert.equal(getPlanPriceVnd('PLUS', 'YEARLY'), 349_000);
  assert.equal(getPlanPriceVnd('ULTRA', 'MONTHLY'), 99_000);
  assert.equal(getPlanPriceVnd('ULTRA', 'YEARLY'), 699_000);
  assert.equal(formatVnd(49_000), '49.000đ');
  assert.equal(formatVnd(699_000), '699.000đ');
  assert.equal(PLAN_CATALOG.PLUS.yearlyDiscountPct, 40);
});

test('checkQuota enforces Free limits and unlocks unlimited for Plus and Ultra', () => {
  assert.deepEqual(checkQuota('FREE', 'places', 9), { allowed: true, limit: 10, remaining: 1 });
  assert.deepEqual(checkQuota('FREE', 'places', 10), { allowed: false, limit: 10, remaining: 0 });
  assert.deepEqual(checkQuota('FREE', 'monthlyPlans', 2), {
    allowed: false,
    limit: 2,
    remaining: 0,
  });
  assert.deepEqual(checkQuota('FREE', 'partnerNotes', 10), {
    allowed: false,
    limit: 10,
    remaining: 0,
  });
  assert.deepEqual(checkQuota('PLUS', 'places', 250), {
    allowed: true,
    limit: null,
    remaining: null,
  });
  assert.deepEqual(checkQuota('ULTRA', 'monthlyPlans', 50), {
    allowed: true,
    limit: null,
    remaining: null,
  });
});

test('buildGoogleMapsSearchUrl encodes place name and address safely over HTTPS', () => {
  const url = buildGoogleMapsSearchUrl('Cà Phê Trứng Giảng', '39 Nguyễn Hữu Huân, Hoàn Kiếm');
  assert.ok(url.startsWith('https://www.google.com/maps/search/?api=1&query='));
  assert.ok(url.includes('C%C3%A0%20Ph%C3%AA'));
  assert.ok(!url.includes('javascript:'));
});
