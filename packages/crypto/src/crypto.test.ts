import sodium from 'libsodium-wrappers-sumo';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  createLimyCrypto,
  LimyCryptoError,
  MAX_FILE_BYTES,
  utf8Decode,
  utf8Encode,
  type LimyCrypto,
} from './index.js';
import { runVectors } from './vectors.js';

// Cheap Argon2 cost for tests; real cost is benchmarked separately.
const FAST = { opsLimit: 1, memLimit: 8 * 1024 * 1024 };
const USER = '0192f0e4-0000-7000-8000-00000000abcd';
const ctx = { type: 'entry', id: 'e1', keyVersion: 1 };

let c: LimyCrypto;
beforeAll(async () => {
  await sodium.ready;
  c = createLimyCrypto(sodium);
});

describe('known-answer vectors', () => {
  it('all vectors pass (must match iOS/Android/web)', () => {
    const results = runVectors(sodium);
    for (const r of results) expect(r.actual, r.name).toBe(r.expected);
  });
});

describe('seal/open', () => {
  it('round-trips and uses a fresh nonce each time', () => {
    const key = c.randomKey();
    const a = c.seal(key, c.utf8.encode('hello'), ctx);
    const b = c.seal(key, c.utf8.encode('hello'), ctx);
    expect(c.utf8.decode(c.open(key, a, ctx))).toBe('hello');
    expect(c.toB64(a)).not.toBe(c.toB64(b));
  });

  it('fails closed on wrong key', () => {
    const blob = c.seal(c.randomKey(), c.utf8.encode('secret'), ctx);
    expect(() => c.open(c.randomKey(), blob, ctx)).toThrow(LimyCryptoError);
  });

  it('fails when moved to another object id, type or key version (AD binding)', () => {
    const key = c.randomKey();
    const blob = c.seal(key, c.utf8.encode('secret'), ctx);
    expect(() => c.open(key, blob, { ...ctx, id: 'e2' })).toThrow(/decryption failed/);
    expect(() => c.open(key, blob, { ...ctx, type: 'comment' })).toThrow(/decryption failed/);
    expect(() => c.open(key, blob, { ...ctx, keyVersion: 2 })).toThrow(/decryption failed/);
  });

  it('fails on any flipped bit', () => {
    const key = c.randomKey();
    const blob = c.seal(key, c.utf8.encode('secret'), ctx);
    for (const i of [1, 10, 30, blob.length - 1]) {
      const t = blob.slice();
      t[i]! ^= 0x01;
      expect(() => c.open(key, t, ctx)).toThrow(LimyCryptoError);
    }
  });

  it('rejects unknown suites and truncated blobs', () => {
    const key = c.randomKey();
    const blob = c.seal(key, c.utf8.encode('x'), ctx);
    const wrongSuite = blob.slice();
    wrongSuite[0] = 9;
    expect(() => c.open(key, wrongSuite, ctx)).toThrow(/unsupported suite/);
    expect(() => c.open(key, blob.subarray(0, 20), ctx)).toThrow(/too short/);
  });

  it('rejects keys of the wrong length', () => {
    expect(() => c.seal(new Uint8Array(16), new Uint8Array(1), ctx)).toThrow(/32 bytes/);
  });

  it('sealJson/openJson round-trip unicode content', () => {
    const key = c.randomKey();
    const payload = {
      body: 'Hôm nay mình đi Đà Lạt 🌸',
      mood: 'great',
      media: [{ id: 'm1', w: 1600, h: 1200 }],
    };
    expect(c.openJson(key, c.sealJson(key, payload, ctx), ctx)).toEqual(payload);
  });
});

describe('key wrapping & user key setup', () => {
  it('unlocks the same UMK with passphrase or recovery code', () => {
    const { umk, recoveryCode, upload } = c.setupUserKeys(USER, 'a long diary passphrase', FAST);
    expect(recoveryCode).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{2}$/);
    const viaPass = c.unlockWithPassphrase(
      USER,
      'a long diary passphrase',
      upload.kdf,
      upload.umkWrappedByPass,
      1,
    );
    const viaRecovery = c.unlockWithRecoveryCode(
      USER,
      recoveryCode.toLowerCase().replace(/-/g, ' '),
      upload.umkWrappedByRecovery,
      1,
    );
    expect(c.toB64(viaPass)).toBe(c.toB64(umk));
    expect(c.toB64(viaRecovery)).toBe(c.toB64(umk));
  });

  it('wrong passphrase or recovery code fails', () => {
    const { upload } = c.setupUserKeys(USER, 'a long diary passphrase', FAST);
    expect(() =>
      c.unlockWithPassphrase(USER, 'wrong passphrase', upload.kdf, upload.umkWrappedByPass, 1),
    ).toThrow(/decryption failed/);
    expect(() =>
      c.unlockWithRecoveryCode(USER, c.generateRecoveryCode(), upload.umkWrappedByRecovery, 1),
    ).toThrow(/decryption failed/);
  });

  it('a wrapped UMK cannot be replayed onto another user', () => {
    const { upload } = c.setupUserKeys(USER, 'a long diary passphrase', FAST);
    expect(() =>
      c.unlockWithPassphrase(
        'other-user',
        'a long diary passphrase',
        upload.kdf,
        upload.umkWrappedByPass,
        1,
      ),
    ).toThrow(/decryption failed/);
  });

  it('recovery code parsing tolerates O/I/L confusion but rejects bad input', () => {
    const code = '0123-4567-89AB-CDEF-GHJK-MNPQ-RS';
    expect(c.toB64(c.parseRecoveryCode('O123 4567 89ab cdef ghjk mnpq rs'))).toBe(
      c.toB64(c.parseRecoveryCode(code)),
    );
    expect(() => c.parseRecoveryCode('too-short')).toThrow(/26 characters/);
    expect(() => c.parseRecoveryCode('0123-4567-89AB-CDEF-GHJK-MNPQ-R!')).toThrow(
      /invalid character/,
    );
  });

  it('passphrases are NFKC-normalised (same key regardless of Unicode composition)', () => {
    const kdf = c.newKdfParams(FAST);
    const composed = 'Việt'.normalize('NFC');
    const decomposed = 'Việt'.normalize('NFD');
    expect(composed).not.toBe(decomposed);
    expect(c.toB64(c.deriveKeyFromPassphrase(composed, kdf))).toBe(
      c.toB64(c.deriveKeyFromPassphrase(decomposed, kdf)),
    );
  });
});

describe('file encryption', () => {
  const pctx = { type: 'photo', id: 'p1', keyVersion: 1 };
  it.each([0, 1, 400 * 1024, 3 * 1024 * 1024])('round-trips %i bytes', (size) => {
    const key = c.randomKey();
    const data = sodium.randombytes_buf(size);
    const dec = c.openFile(key, c.sealFile(key, data, pctx), pctx);
    expect(Buffer.from(dec).equals(Buffer.from(data))).toBe(true);
  });

  it('detects truncation, tampering, wrong context and appended data', () => {
    const key = c.randomKey();
    const enc = c.sealFile(key, sodium.randombytes_buf(200_000), pctx);
    expect(() => c.openFile(key, enc.subarray(0, enc.length - 1), pctx)).toThrow(LimyCryptoError);
    const tampered = enc.slice();
    tampered[5000]! ^= 1;
    expect(() => c.openFile(key, tampered, pctx)).toThrow(LimyCryptoError);
    expect(() => c.openFile(key, enc, { ...pctx, id: 'p2' })).toThrow(LimyCryptoError);
    expect(() => c.openFile(key, new Uint8Array([...enc, 1, 2, 3]), pctx)).toThrow(LimyCryptoError);
  });

  it('refuses files above the size ceiling', () => {
    expect(() => c.sealFile(c.randomKey(), new Uint8Array(MAX_FILE_BYTES + 1), pctx)).toThrow(
      /too large/,
    );
  });
});

describe('utf8 codec', () => {
  const samples = ['', 'ascii', 'Hôm nay trời đẹp', '日本語', '💕🥰👩‍❤️‍👨', 'a\u0000b', '\uD800 lone'];
  it.each(samples)('matches TextEncoder for %j', (s) => {
    expect(Buffer.from(utf8Encode(s)).equals(Buffer.from(new TextEncoder().encode(s)))).toBe(true);
    if (!/[\uD800-\uDFFF]/.test(s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''))) {
      expect(utf8Decode(utf8Encode(s))).toBe(s);
    }
  });

  it('rejects malformed input', () => {
    for (const bad of [[0xc0, 0x80], [0xe0, 0x80], [0xed, 0xa0, 0x80], [0xf8], [0xe2, 0x82]]) {
      expect(() => utf8Decode(Uint8Array.from(bad))).toThrow(/malformed/);
    }
  });
});

describe('subkeys', () => {
  it('are deterministic per context and differ across contexts', () => {
    const k = c.randomKey();
    expect(c.toB64(c.deriveSubkey(k, 'photo:a'))).toBe(c.toB64(c.deriveSubkey(k, 'photo:a')));
    expect(c.toB64(c.deriveSubkey(k, 'photo:a'))).not.toBe(c.toB64(c.deriveSubkey(k, 'photo:b')));
  });
});
