/**
 * The subset of the libsodium-wrappers API that Limy uses.
 *
 * It is deliberately the intersection of what `libsodium-wrappers-sumo` (Node, tests, web via
 * react-native-libsodium's sumo build) and `react-native-libsodium` (iOS/Android JSI) implement.
 * M0 spike finding: the native build lacks `from_string`, `memzero`, `*_ABYTES` and the whole
 * `crypto_secretstream_*` family, so those are not part of this interface (see utf8.ts and
 * ENCRYPTION.md §5 for how we cover them).
 */
export interface Sodium {
  randombytes_buf(length: number): Uint8Array;

  to_base64(input: Uint8Array, variant?: number): string;
  from_base64(input: string, variant?: number): Uint8Array;
  base64_variants: { URLSAFE_NO_PADDING: number };

  crypto_aead_xchacha20poly1305_ietf_KEYBYTES: number;
  crypto_aead_xchacha20poly1305_ietf_NPUBBYTES: number;
  crypto_aead_xchacha20poly1305_ietf_encrypt(
    message: Uint8Array,
    additionalData: Uint8Array | null,
    secretNonce: null,
    publicNonce: Uint8Array,
    key: Uint8Array,
  ): Uint8Array;
  crypto_aead_xchacha20poly1305_ietf_decrypt(
    secretNonce: null,
    ciphertext: Uint8Array,
    additionalData: Uint8Array | null,
    publicNonce: Uint8Array,
    key: Uint8Array,
  ): Uint8Array;

  crypto_pwhash_SALTBYTES: number;
  crypto_pwhash_ALG_ARGON2ID13: number;
  crypto_pwhash(
    keyLength: number,
    password: Uint8Array,
    salt: Uint8Array,
    opsLimit: number,
    memLimit: number,
    algorithm: number,
  ): Uint8Array;

  crypto_generichash(hashLength: number, message: Uint8Array, key: Uint8Array | null): Uint8Array;

  /** X25519 identity keys + anonymous sealed boxes (partner key hand-off, future device linking). */
  crypto_box_keypair(): { publicKey: Uint8Array; privateKey: Uint8Array; keyType: string };
  crypto_box_seal(message: Uint8Array, publicKey: Uint8Array): Uint8Array;
  crypto_box_seal_open(
    ciphertext: Uint8Array,
    publicKey: Uint8Array,
    privateKey: Uint8Array,
  ): Uint8Array;
}
