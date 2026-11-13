import { Platform } from 'react-native';

/**
 * An invite code that arrived via link before the user was signed in/unlocked. Kept for this browser
 * session (web) or in memory (native) and picked up once the diary is open. Never sent anywhere.
 */
const KEY = 'limy.pendingInvite';
let memory: string | null = null;

export function capturePendingInviteFromUrl(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  if (!window.location.pathname.startsWith('/join')) return;
  const code = window.location.hash.match(/code=([A-Za-z0-9-]+)/)?.[1];
  if (code) setPendingInvite(code);
}

export function setPendingInvite(code: string | null): void {
  memory = code;
  if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') {
    try {
      if (code) sessionStorage.setItem(KEY, code);
      else sessionStorage.removeItem(KEY);
    } catch {
      // storage blocked: memory copy still works for this page
    }
  }
}

export function getPendingInvite(): string | null {
  if (memory) return memory;
  if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') {
    try {
      return sessionStorage.getItem(KEY);
    } catch {
      return null;
    }
  }
  return null;
}
