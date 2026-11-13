import sodium from 'libsodium-wrappers-sumo';
import { beforeAll, describe, expect, it } from 'vitest';

import { assessPassphrase, createLimyCrypto, type LimyCrypto } from './index.js';

const FAST = { opsLimit: 1, memLimit: 8 * 1024 * 1024 };
const USER = '0192f0e4-0000-7000-8000-00000000abcd';
let c: LimyCrypto;

beforeAll(async () => {
  await sodium.ready;
  c = createLimyCrypto(sodium);
});

describe('key setup (M2)', () => {
  it('creates an identity keypair whose private key only opens with the UMK', () => {
    const { umk, upload } = c.setupUserKeys(USER, 'a long diary passphrase', FAST);
    expect(upload.publicKey).toHaveLength(32);
    const sk = c.openIdentityKey(USER, umk, upload.privateKeyWrapped, 1);
    const sealed = c.sealToPublicKey(c.utf8.encode('couple key'), upload.publicKey);
    expect(c.utf8.decode(c.openSealed(sealed, upload.publicKey, sk))).toBe('couple key');
    expect(() => c.openIdentityKey(USER, c.randomKey(), upload.privateKeyWrapped, 1)).toThrow(
      /decryption failed/,
    );
    expect(() => c.openIdentityKey('someone-else', umk, upload.privateKeyWrapped, 1)).toThrow(
      /decryption failed/,
    );
  });

  it('verifier is deterministic per UMK and differs between UMKs', () => {
    const { umk, upload } = c.setupUserKeys(USER, 'a long diary passphrase', FAST);
    expect(c.toB64(c.umkVerifier(umk))).toBe(c.toB64(upload.umkVerifier));
    expect(c.toB64(c.umkVerifier(c.randomKey()))).not.toBe(c.toB64(upload.umkVerifier));
  });

  it('changing the passphrase keeps the same UMK; the old passphrase stops working', () => {
    const { umk, upload } = c.setupUserKeys(USER, 'old diary passphrase', FAST);
    const changed = c.rewrapWithPassphrase(USER, umk, 'new diary passphrase', 1, FAST);
    const unlocked = c.unlockWithPassphrase(
      USER,
      'new diary passphrase',
      changed.kdf,
      changed.umkWrappedByPass,
      1,
    );
    expect(c.toB64(unlocked)).toBe(c.toB64(umk));
    expect(() =>
      c.unlockWithPassphrase(
        USER,
        'old diary passphrase',
        changed.kdf,
        changed.umkWrappedByPass,
        1,
      ),
    ).toThrow(/decryption failed/);
    // A fresh salt every time.
    expect(c.toB64(changed.kdf.salt)).not.toBe(c.toB64(upload.kdf.salt));
  });

  it('a regenerated recovery code unlocks the same UMK; the old code does not open the new wrap', () => {
    const { umk, recoveryCode: oldCode } = c.setupUserKeys(USER, 'a long diary passphrase', FAST);
    const { recoveryCode, umkWrappedByRecovery } = c.rewrapWithNewRecoveryCode(USER, umk, 1);
    expect(recoveryCode).not.toBe(oldCode);
    expect(c.toB64(c.unlockWithRecoveryCode(USER, recoveryCode, umkWrappedByRecovery, 1))).toBe(
      c.toB64(umk),
    );
    expect(() => c.unlockWithRecoveryCode(USER, oldCode, umkWrappedByRecovery, 1)).toThrow(
      /decryption failed/,
    );
  });
});

describe('assessPassphrase', () => {
  it.each([
    ['short', 'too-short'],
    ['password1234', 'too-common'],
    ['ILoveYou 123!', 'too-common'],
    ['aaaaaaaaaaaa', 'too-predictable'],
    ['1234567890ab', 'too-predictable'],
  ])('rejects %j (%s)', (p, problem) => {
    const r = assessPassphrase(p);
    expect(r.ok).toBe(false);
    expect(r.problem).toBe(problem);
  });

  it('rejects the email name and the login password', () => {
    expect(
      assessPassphrase('minh.anh is here today', { email: 'minh.anh@example.com' }).problem,
    ).toBe('contains-email');
    expect(
      assessPassphrase('my login secret 42', { loginPassword: 'my login secret 42' }).problem,
    ).toBe('same-as-password');
  });

  it('accepts multi-word passphrases, including Vietnamese', () => {
    expect(assessPassphrase('violet harbour lantern morning').ok).toBe(true);
    expect(assessPassphrase('violet harbour lantern morning').score).toBeGreaterThanOrEqual(3);
    expect(assessPassphrase('chiều thu hà nội mưa bay').ok).toBe(true);
    expect(assessPassphrase('two words only').ok).toBe(true);
  });
});
