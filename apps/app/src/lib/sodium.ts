// iOS / Android: JSI bindings to native libsodium (synchronous, no wasm).
import type { Sodium } from '@limy/crypto';
import * as libsodium from 'react-native-libsodium';

// Compile-time proof that the native binding satisfies the API @limy/crypto relies on.
const sodium: Sodium = libsodium;

export async function loadSodium(): Promise<Sodium> {
  return sodium;
}

export const sodiumBackend = 'react-native-libsodium (native JSI)';
