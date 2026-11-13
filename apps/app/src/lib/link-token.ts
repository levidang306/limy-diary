import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

const TOKEN_IN_HASH = /token=([A-Za-z0-9_-]+)/;

/**
 * Emailed links carry their token in the URL fragment (`/reset-password#token=…`) so it never reaches
 * a server log or Referer header. Read it once; call `clearLinkTokenFromUrl()` once it has been used.
 */
export function useLinkToken(): string | null {
  const params = useLocalSearchParams<{ token?: string }>();
  const [token] = useState<string | null>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const match = window.location.hash.match(TOKEN_IN_HASH);
      if (match?.[1]) return match[1];
    }
    return typeof params.token === 'string' ? params.token : null;
  });

  return token;
}

/**
 * Remove the spent token from the web address bar. Called after the token is consumed rather than on
 * mount: the router re-applies the URL (hash included) while it settles, which would undo an early strip.
 */
export function clearLinkTokenFromUrl(): void {
  if (
    Platform.OS !== 'web' ||
    typeof window === 'undefined' ||
    !TOKEN_IN_HASH.test(window.location.hash)
  )
    return;
  window.history.replaceState(
    window.history.state,
    '',
    window.location.pathname + window.location.search,
  );
}
