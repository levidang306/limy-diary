/**
 * @limy/crypto — end-to-end encryption primitives for Limy.
 * Design: docs/ENCRYPTION.md. Only libsodium primitives; no custom cryptography.
 *
 * Wire format of every sealed blob (suite 1):
 *   [ suite: 1 byte = 0x01 ][ nonce: 24 bytes ][ XChaCha20-Poly1305 ciphertext + 16-byte tag ]
 * Associated data binds the blob to its context so it cannot be moved to another row/object.
 */
import type { Sodium } from './sodium.js';
import { utf8Decode, utf8Encode } from './utf8.js';

export type { Sodium } from './sodium.js';
export { utf8Decode, utf8Encode } from './utf8.js';

export const SUITE_V1 = 1;
export const KEY_BYTES = 32;
/** Poly1305 tag length. */
export const TAG_BYTES = 16;
/** Max plaintext for a single sealed file (photos are compressed to ~0.4 MB; 25 MiB is a hard ceiling). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Best-effort wipe of key material (JS cannot guarantee no copies remain). */
export function wipe(bytes: Uint8Array): void {
  bytes.fill(0);
}

const defaultNow = (): number => {
  const perf = (globalThis as { performance?: { now(): number } }).performance;
  return perf ? perf.now() : Date.now();
};

export class LimyCryptoError extends Error {
  constructor(
    readonly code:
      | 'DECRYPT_FAILED'
      | 'UNSUPPORTED_SUITE'
      | 'MALFORMED'
      | 'INVALID_RECOVERY_CODE'
      | 'INVALID_KEY',
    message: string,
  ) {
    super(message);
    this.name = 'LimyCryptoError';
  }
}

/** Argon2id parameters stored alongside a passphrase-wrapped key so they can be raised later. */
export interface KdfParams {
  salt: Uint8Array;
  opsLimit: number;
  memLimit: number;
}

/**
 * Starting Argon2id cost (ENCRYPTION.md §5). Final values are chosen from the M0 device benchmark.
 * 64 MiB / 3 passes is libsodium's "MODERATE"-ish ballpark for interactive mobile use.
 */
export const DEFAULT_KDF = { opsLimit: 3, memLimit: 64 * 1024 * 1024 } as const;

/** Context for associated data. Every sealed object must state what it is and which key version sealed it. */
export interface SealContext {
  /** e.g. 'entry', 'comment', 'umk', 'csk', 'identity-sk', 'couple-profile', 'photo', 'thumb' */
  type: string;
  /** Row / object id the ciphertext belongs to (user id for UMK wraps). */
  id: string;
  keyVersion: number;
}

export function associatedData(ctx: SealContext): string {
  if (!ctx.type || !ctx.id || !Number.isInteger(ctx.keyVersion) || ctx.keyVersion < 1) {
    throw new LimyCryptoError('MALFORMED', 'invalid seal context');
  }
  return `limy:v${SUITE_V1}:${ctx.type}:${ctx.id}:${ctx.keyVersion}`;
}

// Crockford base32 (no I, L, O, U) — readable recovery codes.
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RECOVERY_BYTES = 16; // 128-bit
const RECOVERY_CHARS = Math.ceil((RECOVERY_BYTES * 8) / 5); // 26

export interface KeySetupResult {
  /** Keep in device secure storage; never upload. */
  umk: Uint8Array;
  /** Show once to the user; never upload or persist. */
  recoveryCode: string;
  /** Upload to `PUT /v1/keys`. */
  upload: {
    suite: number;
    kdf: KdfParams;
    umkWrappedByPass: Uint8Array;
    umkWrappedByRecovery: Uint8Array;
    umkVersion: number;
    /** X25519 identity public key (shared with the partner for key hand-off). */
    publicKey: Uint8Array;
    /** Identity private key sealed under the UMK. */
    privateKeyWrapped: Uint8Array;
    /** Proof-of-UMK token: lets the server require UMK knowledge for key changes without learning the UMK. */
    umkVerifier: Uint8Array;
  };
}

export interface BenchResult {
  label: string;
  opsLimit: number;
  memLimitMiB: number;
  runs: number;
  meanMs: number;
  minMs: number;
  maxMs: number;
}

export function createLimyCrypto(sodium: Sodium) {
  const NONCE = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
  const B64 = sodium.base64_variants.URLSAFE_NO_PADDING;

  function assertKey(key: Uint8Array): void {
    if (!(key instanceof Uint8Array) || key.length !== KEY_BYTES) {
      throw new LimyCryptoError('INVALID_KEY', `key must be ${KEY_BYTES} bytes`);
    }
  }

  function randomKey(): Uint8Array {
    return sodium.randombytes_buf(KEY_BYTES);
  }

  /** Encrypt bytes under `key`, bound to `ctx`. Optional fixed nonce is for test vectors only. */
  function seal(
    key: Uint8Array,
    plaintext: Uint8Array,
    ctx: SealContext,
    nonce?: Uint8Array,
  ): Uint8Array {
    assertKey(key);
    const n = nonce ?? sodium.randombytes_buf(NONCE);
    const ct = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plaintext,
      utf8Encode(associatedData(ctx)),
      null,
      n,
      key,
    );
    const out = new Uint8Array(1 + NONCE + ct.length);
    out[0] = SUITE_V1;
    out.set(n, 1);
    out.set(ct, 1 + NONCE);
    return out;
  }

  function open(key: Uint8Array, blob: Uint8Array, ctx: SealContext): Uint8Array {
    assertKey(key);
    if (blob.length < 1 + NONCE + TAG_BYTES) {
      throw new LimyCryptoError('MALFORMED', 'ciphertext too short');
    }
    if (blob[0] !== SUITE_V1) {
      throw new LimyCryptoError('UNSUPPORTED_SUITE', `unsupported suite ${blob[0]}`);
    }
    try {
      return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        blob.subarray(1 + NONCE),
        utf8Encode(associatedData(ctx)),
        blob.subarray(1, 1 + NONCE),
        key,
      );
    } catch {
      // Fail closed with a uniform error: never reveal whether key, AD or data was wrong.
      throw new LimyCryptoError('DECRYPT_FAILED', 'decryption failed');
    }
  }

  function sealJson(key: Uint8Array, value: unknown, ctx: SealContext): Uint8Array {
    return seal(key, utf8Encode(JSON.stringify(value)), ctx);
  }

  function openJson<T = unknown>(key: Uint8Array, blob: Uint8Array, ctx: SealContext): T {
    return JSON.parse(utf8Decode(open(key, blob, ctx))) as T;
  }

  /** Wrap (encrypt) one 32-byte key with another. */
  function wrapKey(wrappingKey: Uint8Array, key: Uint8Array, ctx: SealContext): Uint8Array {
    assertKey(key);
    return seal(wrappingKey, key, ctx);
  }

  function unwrapKey(wrappingKey: Uint8Array, wrapped: Uint8Array, ctx: SealContext): Uint8Array {
    const key = open(wrappingKey, wrapped, ctx);
    assertKey(key);
    return key;
  }

  function newKdfParams(cost: { opsLimit: number; memLimit: number } = DEFAULT_KDF): KdfParams {
    return { salt: sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES), ...cost };
  }

  /** Argon2id(passphrase) → 32-byte wrapping key. Slow by design (~0.5–1 s on target phones). */
  function deriveKeyFromPassphrase(passphrase: string, params: KdfParams): Uint8Array {
    if (passphrase.normalize('NFKC').length === 0)
      throw new LimyCryptoError('MALFORMED', 'empty passphrase');
    return sodium.crypto_pwhash(
      KEY_BYTES,
      utf8Encode(passphrase.normalize('NFKC')),
      params.salt,
      params.opsLimit,
      params.memLimit,
      sodium.crypto_pwhash_ALG_ARGON2ID13,
    );
  }

  /** Keyed BLAKE2b subkey derivation for high-entropy inputs (recovery codes, per-photo keys). */
  function deriveSubkey(key: Uint8Array, context: string): Uint8Array {
    if (key.length < 16) throw new LimyCryptoError('INVALID_KEY', 'subkey parent too short');
    return sodium.crypto_generichash(KEY_BYTES, utf8Encode(`limy:kdf:${context}`), key);
  }

  // ---- Recovery code ----------------------------------------------------

  function encodeCrockford(bytes: Uint8Array): string {
    let bits = 0;
    let value = 0;
    let out = '';
    for (const byte of bytes) {
      value = (value << 8) | byte;
      bits += 8;
      while (bits >= 5) {
        out += CROCKFORD[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) out += CROCKFORD[(value << (5 - bits)) & 31];
    return out;
  }

  function decodeCrockford(text: string, byteLength: number): Uint8Array {
    const out = new Uint8Array(byteLength);
    let bits = 0;
    let value = 0;
    let index = 0;
    for (const ch of text) {
      const v = CROCKFORD.indexOf(ch);
      if (v < 0) throw new LimyCryptoError('INVALID_RECOVERY_CODE', 'invalid character');
      value = ((value << 5) | v) & 0xffff;
      bits += 5;
      if (bits >= 8) {
        if (index < byteLength) out[index++] = (value >>> (bits - 8)) & 0xff;
        bits -= 8;
      }
    }
    if (index !== byteLength) throw new LimyCryptoError('INVALID_RECOVERY_CODE', 'wrong length');
    return out;
  }

  /** New 128-bit recovery code, formatted `XXXX-XXXX-…` (26 Crockford chars). Show once; never store. */
  function generateRecoveryCode(): string {
    const chars = encodeCrockford(sodium.randombytes_buf(RECOVERY_BYTES));
    return chars.match(/.{1,4}/g)!.join('-');
  }

  /** Normalise user input (case, spaces, dashes, O→0, I/L→1) and return the raw 16 bytes. */
  function parseRecoveryCode(input: string): Uint8Array {
    const cleaned = input
      .toUpperCase()
      .replace(/[\s-]/g, '')
      .replace(/O/g, '0')
      .replace(/[IL]/g, '1');
    if (cleaned.length !== RECOVERY_CHARS) {
      throw new LimyCryptoError('INVALID_RECOVERY_CODE', 'recovery code must have 26 characters');
    }
    return decodeCrockford(cleaned, RECOVERY_BYTES);
  }

  /** Recovery wrapping key (RWK). The code is 128-bit random, so a fast KDF is sufficient. */
  function recoveryWrappingKey(code: string): Uint8Array {
    const raw = parseRecoveryCode(code);
    const padded = new Uint8Array(KEY_BYTES);
    padded.set(raw);
    const rwk = deriveSubkey(padded, 'recovery:v1');
    wipe(padded);
    wipe(raw);
    return rwk;
  }

  // ---- File encryption (photos, thumbnails) --------------------------------

  /**
   * Photos are encrypted as ONE AEAD message (same format as `seal`). Clients compress photos to
   * ≤ 2048 px (~0.4 MB) before upload, so streaming is unnecessary — and react-native-libsodium has
   * no secretstream (M0 spike finding). Video (post-MVP) will need a chunked format: new suite.
   */
  function sealFile(key: Uint8Array, data: Uint8Array, ctx: SealContext): Uint8Array {
    if (data.length > MAX_FILE_BYTES) throw new LimyCryptoError('MALFORMED', 'file too large');
    return seal(key, data, ctx);
  }

  function openFile(key: Uint8Array, blob: Uint8Array, ctx: SealContext): Uint8Array {
    return open(key, blob, ctx);
  }

  // ---- Encoding helpers ----------------------------------------------------

  const toB64 = (bytes: Uint8Array): string => sodium.to_base64(bytes, B64);
  const fromB64 = (text: string): Uint8Array => sodium.from_base64(text, B64);

  // ---- Key setup (ENCRYPTION.md §6.1) --------------------------------------

  /** Generate a fresh User Master Key protected by a passphrase and a recovery code. */
  function setupUserKeys(
    userId: string,
    passphrase: string,
    cost: { opsLimit: number; memLimit: number } = DEFAULT_KDF,
  ): KeySetupResult {
    const umk = randomKey();
    const kdf = newKdfParams(cost);
    const pwk = deriveKeyFromPassphrase(passphrase, kdf);
    const recoveryCode = generateRecoveryCode();
    const rwk = recoveryWrappingKey(recoveryCode);
    const ctx = { type: 'umk', id: userId, keyVersion: 1 };
    const identity = sodium.crypto_box_keypair();
    const upload = {
      suite: SUITE_V1,
      kdf,
      umkWrappedByPass: wrapKey(pwk, umk, ctx),
      umkWrappedByRecovery: wrapKey(rwk, umk, ctx),
      umkVersion: 1,
      publicKey: identity.publicKey,
      privateKeyWrapped: seal(umk, identity.privateKey, {
        type: 'identity-sk',
        id: userId,
        keyVersion: 1,
      }),
      umkVerifier: umkVerifier(umk),
    };
    wipe(pwk);
    wipe(rwk);
    wipe(identity.privateKey);
    return { umk, recoveryCode, upload };
  }

  /**
   * Deterministic, non-reversible token derived from the UMK. The server stores only its SHA-256 and
   * requires it for passphrase/recovery changes, so a stolen login session alone cannot overwrite keys.
   */
  function umkVerifier(umk: Uint8Array): Uint8Array {
    assertKey(umk);
    return deriveSubkey(umk, 'umk-verifier:v1');
  }

  /** Re-wrap the UMK under a new passphrase (no content re-encryption). */
  function rewrapWithPassphrase(
    userId: string,
    umk: Uint8Array,
    passphrase: string,
    umkVersion: number,
    cost = DEFAULT_KDF as { opsLimit: number; memLimit: number },
  ) {
    const kdf = newKdfParams(cost);
    const pwk = deriveKeyFromPassphrase(passphrase, kdf);
    try {
      return {
        kdf,
        umkWrappedByPass: wrapKey(pwk, umk, { type: 'umk', id: userId, keyVersion: umkVersion }),
      };
    } finally {
      wipe(pwk);
    }
  }

  /** Issue a new recovery code; the previous one stops working once the server stores the new wrap. */
  function rewrapWithNewRecoveryCode(userId: string, umk: Uint8Array, umkVersion: number) {
    const recoveryCode = generateRecoveryCode();
    const rwk = recoveryWrappingKey(recoveryCode);
    try {
      return {
        recoveryCode,
        umkWrappedByRecovery: wrapKey(rwk, umk, {
          type: 'umk',
          id: userId,
          keyVersion: umkVersion,
        }),
      };
    } finally {
      wipe(rwk);
    }
  }

  /** Open the identity private key (needed later to receive sealed keys from the partner). */
  function openIdentityKey(
    userId: string,
    umk: Uint8Array,
    privateKeyWrapped: Uint8Array,
    umkVersion: number,
  ): Uint8Array {
    return open(umk, privateKeyWrapped, {
      type: 'identity-sk',
      id: userId,
      keyVersion: umkVersion,
    });
  }

  function sealToPublicKey(message: Uint8Array, publicKey: Uint8Array): Uint8Array {
    return sodium.crypto_box_seal(message, publicKey);
  }

  function openSealed(
    ciphertext: Uint8Array,
    publicKey: Uint8Array,
    privateKey: Uint8Array,
  ): Uint8Array {
    try {
      return sodium.crypto_box_seal_open(ciphertext, publicKey, privateKey);
    } catch {
      throw new LimyCryptoError('DECRYPT_FAILED', 'decryption failed');
    }
  }

  function unlockWithPassphrase(
    userId: string,
    passphrase: string,
    kdf: KdfParams,
    umkWrappedByPass: Uint8Array,
    umkVersion: number,
  ): Uint8Array {
    const pwk = deriveKeyFromPassphrase(passphrase, kdf);
    try {
      return unwrapKey(pwk, umkWrappedByPass, { type: 'umk', id: userId, keyVersion: umkVersion });
    } finally {
      wipe(pwk);
    }
  }

  function unlockWithRecoveryCode(
    userId: string,
    recoveryCode: string,
    umkWrappedByRecovery: Uint8Array,
    umkVersion: number,
  ): Uint8Array {
    const rwk = recoveryWrappingKey(recoveryCode);
    try {
      return unwrapKey(rwk, umkWrappedByRecovery, {
        type: 'umk',
        id: userId,
        keyVersion: umkVersion,
      });
    } finally {
      wipe(rwk);
    }
  }

  // ---- Benchmark (M0 spike) --------------------------------------------------

  /** Time Argon2id at given costs. `now` is injectable (performance.now on RN/web, Date.now fallback). */
  function benchmarkArgon2id(
    costs: { label: string; opsLimit: number; memLimit: number }[],
    runs = 3,
    now: () => number = defaultNow,
  ): BenchResult[] {
    return costs.map((c) => {
      const times: number[] = [];
      for (let i = 0; i < runs; i++) {
        const params = newKdfParams(c);
        const t0 = now();
        const k = deriveKeyFromPassphrase('benchmark passphrase', params);
        times.push(now() - t0);
        wipe(k);
      }
      return {
        label: c.label,
        opsLimit: c.opsLimit,
        memLimitMiB: c.memLimit / 1024 / 1024,
        runs,
        meanMs: times.reduce((a, b) => a + b, 0) / runs,
        minMs: Math.min(...times),
        maxMs: Math.max(...times),
      };
    });
  }

  return {
    randomKey,
    seal,
    open,
    sealJson,
    openJson,
    wrapKey,
    unwrapKey,
    newKdfParams,
    deriveKeyFromPassphrase,
    deriveSubkey,
    generateRecoveryCode,
    parseRecoveryCode,
    recoveryWrappingKey,
    sealFile,
    openFile,
    setupUserKeys,
    umkVerifier,
    rewrapWithPassphrase,
    rewrapWithNewRecoveryCode,
    openIdentityKey,
    sealToPublicKey,
    openSealed,
    unlockWithPassphrase,
    unlockWithRecoveryCode,
    benchmarkArgon2id,
    toB64,
    fromB64,
    utf8: { encode: utf8Encode, decode: utf8Decode },
    wipe,
  };
}

export type LimyCrypto = ReturnType<typeof createLimyCrypto>;

export {
  assessPassphrase,
  PASSPHRASE_MIN_LENGTH,
  type PassphraseAssessment,
} from './passphrase.js';

/** Argon2id cost presets benchmarked in the M0 spike. */
export const BENCH_COSTS = [
  { label: 'interactive (2 × 64 MiB)', opsLimit: 2, memLimit: 64 * 1024 * 1024 },
  { label: 'default (3 × 64 MiB)', opsLimit: 3, memLimit: 64 * 1024 * 1024 },
  { label: 'strong (3 × 128 MiB)', opsLimit: 3, memLimit: 128 * 1024 * 1024 },
  { label: 'moderate (3 × 256 MiB)', opsLimit: 3, memLimit: 256 * 1024 * 1024 },
];
export {
  createCoupleCrypto,
  InviteCodeError,
  INVITE_CODE_LENGTH,
  INVITE_KDF,
  type CoupleCrypto,
  type CoupleProfile,
  type CreatedInvite,
  type ParsedInviteCode,
} from './couple.js';
