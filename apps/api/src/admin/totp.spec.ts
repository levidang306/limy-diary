import { describe, expect, it } from 'vitest';

import {
  base32Decode,
  base32Encode,
  generateTotpSecret,
  otpauthUri,
  timeStep,
  totpAt,
  verifyTotp,
} from './totp.js';

// RFC 6238 Appendix B, SHA-1 seed "12345678901234567890" (8-digit values).
const SEED = Buffer.from('12345678901234567890');
const VECTORS: [number, string][] = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1111111111, '14050471'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
  [20000000000, '65353130'],
];

describe('totp', () => {
  it('matches the RFC 6238 test vectors', () => {
    for (const [t, code] of VECTORS) expect(totpAt(SEED, Math.floor(t / 30), 8)).toBe(code);
  });

  it('base32 round-trips and matches RFC 4648', () => {
    expect(base32Encode(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(base32Decode('MZXW6YTBOI').toString()).toBe('foobar');
    const s = generateTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(s))).toBe(s);
  });

  it('accepts ±1 step, rejects replays and wrong codes', () => {
    const secret = generateTotpSecret();
    const now = Date.UTC(2026, 10, 19, 12, 0, 10);
    const step = timeStep(now);
    const code = totpAt(base32Decode(secret), step);
    expect(verifyTotp(secret, code, null, now)).toBe(step);
    expect(verifyTotp(secret, code, step, now)).toBeNull(); // replay
    expect(verifyTotp(secret, totpAt(base32Decode(secret), step - 1), null, now)).toBe(step - 1);
    expect(verifyTotp(secret, totpAt(base32Decode(secret), step + 1), null, now)).toBe(step + 1);
    expect(verifyTotp(secret, totpAt(base32Decode(secret), step - 2), null, now)).toBeNull();
    expect(verifyTotp(secret, '12345', null, now)).toBeNull();
    expect(verifyTotp(secret, 'abcdef', null, now)).toBeNull();
  });

  it('builds an otpauth URI authenticator apps understand', () => {
    const uri = otpauthUri('JBSWY3DPEHPK3PXP', 'ops@limy.app');
    expect(uri).toMatch(/^otpauth:\/\/totp\/Limy%20Admin%3Aops%40limy\.app\?/);
    expect(new URL(uri).searchParams.get('secret')).toBe('JBSWY3DPEHPK3PXP');
  });
});
