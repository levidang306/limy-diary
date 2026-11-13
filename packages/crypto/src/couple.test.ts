import sodium from 'libsodium-wrappers-sumo';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  createCoupleCrypto,
  createLimyCrypto,
  InviteCodeError,
  type CoupleCrypto,
  type LimyCrypto,
} from './index.js';

const FAST = { opsLimit: 1, memLimit: 8 * 1024 * 1024 };
let c: LimyCrypto;
let cc: CoupleCrypto;

beforeAll(async () => {
  await sodium.ready;
  c = createLimyCrypto(sodium);
  cc = createCoupleCrypto(c);
});

describe('invite codes', () => {
  it('generates 16 Crockford characters with a 4-char lookup id', () => {
    const { code, lookupId, secret } = cc.generateInviteCode();
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(lookupId).toHaveLength(4);
    expect(secret).toHaveLength(12);
    expect(code.replace(/-/g, '')).toBe(lookupId + secret);
  });

  it('parses sloppy input and rejects bad codes', () => {
    const { code } = cc.generateInviteCode();
    expect(cc.parseInviteCode(` ${code.toLowerCase().replace(/-/g, ' ')} `).code).toBe(code);
    expect(cc.parseInviteCode('O1L1-ABCD-EFGH-JKMN').code).toBe('0111-ABCD-EFGH-JKMN');
    expect(() => cc.parseInviteCode('ABCD-EFGH')).toThrow(InviteCodeError);
    expect(() => cc.parseInviteCode('ABCD-EFGH-JKMN-PQR!')).toThrow(/invalid character/);
  });

  it('has no visible bias across many codes', () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 2000; i++)
      for (const ch of cc.generateInviteCode().secret) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    expect(counts.size).toBe(32);
    const values = [...counts.values()];
    expect(Math.max(...values) / Math.min(...values)).toBeLessThan(1.6);
  });
});

describe('invite key hand-off', () => {
  it('the code opens the CSK and yields the same proof as at creation; a wrong code fails', () => {
    const csk = c.randomKey();
    const inv = cc.createInvite(csk, 1);
    const opened = cc.openInvite(cc.parseInviteCode(inv.code), {
      kdfSalt: inv.kdfSalt,
      wrappedCsk: inv.wrappedCsk,
      cskVersion: 1,
    });
    expect(c.toB64(opened.csk)).toBe(c.toB64(csk));
    expect(c.toB64(opened.proof)).toBe(c.toB64(inv.proof));
    expect(c.toB64(cc.inviteProof(cc.parseInviteCode(inv.code), inv.kdfSalt))).toBe(
      c.toB64(inv.proof),
    );

    const wrongSecret = { ...cc.parseInviteCode(inv.code), secret: 'ZZZZZZZZZZZZ' };
    expect(() =>
      cc.openInvite(wrongSecret, {
        kdfSalt: inv.kdfSalt,
        wrappedCsk: inv.wrappedCsk,
        cskVersion: 1,
      }),
    ).toThrow();
    // Bound to its lookup id and key version.
    const otherLookup = { ...cc.parseInviteCode(inv.code), lookupId: 'AAAA' };
    expect(() =>
      cc.openInvite(otherLookup, {
        kdfSalt: inv.kdfSalt,
        wrappedCsk: inv.wrappedCsk,
        cskVersion: 1,
      }),
    ).toThrow();
    expect(() =>
      cc.openInvite(cc.parseInviteCode(inv.code), {
        kdfSalt: inv.kdfSalt,
        wrappedCsk: inv.wrappedCsk,
        cskVersion: 2,
      }),
    ).toThrow();
  });
});

describe('member keys, profile, re-share', () => {
  it('wraps the CSK per member and space', () => {
    const umk = c.randomKey();
    const csk = c.randomKey();
    const w = cc.wrapCsk(umk, csk, 'space-1', 'user-1', 1);
    expect(c.toB64(cc.unwrapCsk(umk, w, 'space-1', 'user-1', 1))).toBe(c.toB64(csk));
    expect(() => cc.unwrapCsk(umk, w, 'space-1', 'user-2', 1)).toThrow();
    expect(() => cc.unwrapCsk(umk, w, 'space-2', 'user-1', 1)).toThrow();
  });

  it('seals the couple profile under the CSK', () => {
    const csk = c.randomKey();
    const blob = cc.sealProfile(csk, 's', 1, { startDate: '2024-02-14', title: 'Minh & Linh' });
    expect(cc.openProfile(csk, 's', 1, blob)).toEqual({
      startDate: '2024-02-14',
      title: 'Minh & Linh',
    });
    expect(() => cc.openProfile(csk, 's', 2, blob)).toThrow();
  });

  it('re-shares the CSK to a new identity key, bound to space and version', () => {
    const { umk, upload } = c.setupUserKeys('user-2', 'a long diary passphrase', FAST);
    const sk = c.openIdentityKey('user-2', umk, upload.privateKeyWrapped, 1);
    const csk = c.randomKey();
    const sealed = cc.sealCskTo(upload.publicKey, csk, 'space-1', 3);
    expect(
      c.toB64(cc.openResharedCsk(sealed, upload.publicKey, sk, { spaceId: 'space-1', version: 3 })),
    ).toBe(c.toB64(csk));
    expect(() =>
      cc.openResharedCsk(sealed, upload.publicKey, sk, { spaceId: 'space-2', version: 3 }),
    ).toThrow(/different space/);
  });

  it('safety codes are stable per key and differ between keys', () => {
    const a = c.randomKey();
    expect(cc.safetyCode(a)).toMatch(/^\d{4} \d{4} \d{4}$/);
    expect(cc.safetyCode(a)).toBe(cc.safetyCode(a));
    expect(cc.safetyCode(a)).not.toBe(cc.safetyCode(c.randomKey()));
  });
});
