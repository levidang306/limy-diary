/**
 * Public runtime config (EXPO_PUBLIC_* is inlined at build time — never put secrets here).
 * In web browsers, defaults to same-origin ('') so port 3000 and preview hosts serve both UI and /v1 API.
 */
const isWebBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL;
export const API_URL = (
  configuredApiUrl !== undefined ? configuredApiUrl : isWebBrowser ? '' : 'http://localhost:4000'
).replace(/\/$/, '');

/** Public web address used in invite links (the web app itself uses its own origin). */
export const APP_URL = (process.env.EXPO_PUBLIC_APP_URL ?? 'https://app.limy.app').replace(
  /\/$/,
  '',
);
