/**
 * Web runtime config.
 * Defaults to same-origin ('') so port 3000 and preview hosts serve both the SPA and /v1 API.
 */
const configured = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/$/, '');
export const API_URL = configured === 'http://localhost:4000' ? '' : configured;

/** Public web address used in invite links (defaults to current origin on web). */
export const APP_URL = (
  process.env.EXPO_PUBLIC_APP_URL ??
  (typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://app.limy.app')
).replace(/\/$/, '');
