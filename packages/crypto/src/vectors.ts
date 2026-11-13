/**
 * Known-answer test vectors. They must produce identical results on Node (CI), iOS, Android and web.
 * - `ietf-xchacha`: independent vector from draft-irtf-cfrg-xchacha-03 §A.3.1 (validates the primitive).
 * - the rest are FROZEN outputs of suite 1: if one changes, existing user data would become unreadable.
 *   Never edit an expected value; add a new suite instead.
 */
import { createLimyCrypto, type Sodium } from './index.js';

const hex = (b: Uint8Array): string =>
  Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string): Uint8Array =>
  Uint8Array.from(s.match(/../g)!.map((x) => parseInt(x, 16)));

const KEY_80 = '808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f';
const NONCE_40 = '404142434445464748494a4b4c4d4e4f5051525354555657';
const ENTRY_CTX = { type: 'entry', id: '00000000-0000-7000-8000-000000000001', keyVersion: 1 };

export const VECTORS = {
  ietfXchacha: {
    plaintext:
      "Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.",
    aad: '50515253c0c1c2c3c4c5c6c7',
    key: KEY_80,
    nonce: NONCE_40,
    expected:
      'bd6d179d3e83d43b9576579493c0e939572a1700252bfaccbed2902c21396cbb731c7f1b0b4aa6440bf3a82f4eda7e39ae64c6708c54c216cb96b72e1213b4522f8c9ba40db5d945b11b69b982c1bb9e3f3fac2bc369488f76b2383565d3fff921f9664c97637da9768812f615c68b13b52ec0875924c1c7987947deafd8780acf49',
  },
  argon2id: {
    passphrase: 'correct horse battery staple – tiếng Việt 💕',
    salt: '000102030405060708090a0b0c0d0e0f',
    opsLimit: 2,
    memLimit: 64 * 1024 * 1024,
    expected: '0a327fa79933ce92a755ec5802b69e0d42bbd2ddd4a94ded4e23fc5801649404',
  },
  seal: {
    key: KEY_80,
    nonce: NONCE_40,
    plaintext: 'Hôm nay trời đẹp. Today was lovely 💕',
    ctx: ENTRY_CTX,
    expected:
      '01404142434445464748494a4b4c4d4e4f5051525354555657b9cfc7997b9e9523db6605324d33f475f6d693d4bc34b2cc9ed5916d3b757aa9731c7c125d08f30411237edbfb8c286fcddbe5bff59488443602ec6113',
  },
  subkey: {
    key: KEY_80,
    context: 'photo:00000000-0000-7000-8000-000000000002',
    expected: '88886b7417c47180a989cc4c21bc975f597856ba88bb2832a5413a2bb7d911cb',
  },
  recovery: {
    code: '0123-4567-89AB-CDEF-GHJK-MNPQ-RS',
    expectedRwk: '588edec1733901c790d3557a97f37a2a7d3ef61dfa2f8884122af3485b395fff',
  },
} as const;

export interface VectorResult {
  name: string;
  ok: boolean;
  actual: string;
  expected: string;
  ms: number;
}

/** Run all vectors with the given sodium instance. Used by unit tests and the in-app self-test screen. */
export function runVectors(sodium: Sodium, now: () => number = () => Date.now()): VectorResult[] {
  const c = createLimyCrypto(sodium);
  const results: VectorResult[] = [];
  const run = (name: string, expected: string, fn: () => string) => {
    const t0 = now();
    let actual: string;
    try {
      actual = fn();
    } catch (e) {
      actual = `error: ${(e as Error).message}`;
    }
    results.push({ name, ok: actual === expected, actual, expected, ms: now() - t0 });
  };

  const v = VECTORS;
  run('ietf-xchacha20poly1305', v.ietfXchacha.expected, () =>
    hex(
      sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
        c.utf8.encode(v.ietfXchacha.plaintext),
        unhex(v.ietfXchacha.aad),
        null,
        unhex(v.ietfXchacha.nonce),
        unhex(v.ietfXchacha.key),
      ),
    ),
  );
  run('argon2id', v.argon2id.expected, () =>
    hex(
      c.deriveKeyFromPassphrase(v.argon2id.passphrase, {
        salt: unhex(v.argon2id.salt),
        opsLimit: v.argon2id.opsLimit,
        memLimit: v.argon2id.memLimit,
      }),
    ),
  );
  run('seal-v1', v.seal.expected, () =>
    hex(
      c.seal(unhex(v.seal.key), c.utf8.encode(v.seal.plaintext), v.seal.ctx, unhex(v.seal.nonce)),
    ),
  );
  run('seal-v1-open', v.seal.plaintext, () =>
    c.utf8.decode(c.open(unhex(v.seal.key), unhex(v.seal.expected), v.seal.ctx)),
  );
  run('subkey', v.subkey.expected, () =>
    hex(c.deriveSubkey(unhex(v.subkey.key), v.subkey.context)),
  );
  run('recovery-rwk', v.recovery.expectedRwk, () => hex(c.recoveryWrappingKey(v.recovery.code)));
  return results;
}

export { hex, unhex };
