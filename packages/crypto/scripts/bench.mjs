// Node baseline for the Argon2id cost presets (the device numbers come from the app's Crypto lab screen).
import sodium from 'libsodium-wrappers-sumo';
import { BENCH_COSTS, createLimyCrypto } from '../dist/index.js';

await sodium.ready;
const c = createLimyCrypto(sodium);
console.log(`Argon2id on Node ${process.version} (${process.arch}), wasm libsodium`);
console.table(
  c
    .benchmarkArgon2id(BENCH_COSTS, 3, () => performance.now())
    .map((r) => ({
      preset: r.label,
      meanMs: Math.round(r.meanMs),
      minMs: Math.round(r.minMs),
      maxMs: Math.round(r.maxMs),
    })),
);
