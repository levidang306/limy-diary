import { createLimyCrypto, type LimyCrypto } from '@limy/crypto';

import { loadSodium } from './sodium';

let instance: Promise<LimyCrypto> | null = null;

/** Lazily loaded crypto (on web this pulls in the sumo wasm build the first time). */
export function getCrypto(): Promise<LimyCrypto> {
  instance ??= loadSodium().then(createLimyCrypto);
  return instance;
}

/** Let React paint (e.g. a spinner) before running blocking Argon2id on the JS thread. */
export const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 60));
