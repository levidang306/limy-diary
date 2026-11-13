// Web: react-native-libsodium re-exports libsodium-wrappers. Argon2id (crypto_pwhash) is only in
// the larger "sumo" wasm build, so load it lazily — only screens that unlock keys pay the cost.
import type { Sodium } from '@limy/crypto';

let loading: Promise<Sodium> | null = null;

export function loadSodium(): Promise<Sodium> {
  loading ??= (async () => {
    const lib = await import('react-native-libsodium');
    lib.loadSumoVersion();
    await lib.ready;
    // Bindings are reassigned by loadSumoVersion(); read them from the live module namespace.
    return lib as unknown as Sodium;
  })();
  return loading;
}

export const sodiumBackend = 'libsodium-wrappers-sumo (wasm)';
