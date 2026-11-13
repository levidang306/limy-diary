/**
 * Public runtime config (EXPO_PUBLIC_* is inlined at build time — never put secrets here).
 * Android emulators reach the host machine at 10.0.2.2, not localhost.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000').replace(
  /\/$/,
  '',
);
