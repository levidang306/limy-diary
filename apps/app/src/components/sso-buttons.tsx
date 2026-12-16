import {
  ssoAuthUrlResponseSchema,
  ssoProvidersResponseSchema,
  type SsoProviderId,
} from '@limy/contracts';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Notice } from '@/components/notice';
import { Text } from '@/components/text';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { radii, spacing, useTheme } from '@/theme';

const PROVIDERS: { id: SsoProviderId; name: string }[] = [
  { id: 'google', name: 'Google' },
  { id: 'facebook', name: 'Facebook' },
  { id: 'github', name: 'GitHub' },
];

function ProviderLogo({ id }: { id: SsoProviderId }) {
  if (Platform.OS !== 'web') {
    const glyph = id === 'google' ? 'G' : id === 'facebook' ? 'f' : 'GH';
    return (
      <View style={styles.fallbackBadge}>
        <Text variant="caption" style={{ fontWeight: '700' }}>
          {glyph}
        </Text>
      </View>
    );
  }
  if (id === 'google') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.66z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.1z"
        />
        <path
          fill="#EA4335"
          d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1C6.23 6.88 8.88 4.77 12 4.77z"
        />
      </svg>
    );
  }
  if (id === 'facebook') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#1877F2"
          d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07c0 6.02 4.39 11.01 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.96h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.08 24 18.09 24 12.07z"
        />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.27-.01-1.17-.02-2.13-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a10.97 10.97 0 0 1 5.76 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"
      />
    </svg>
  );
}

interface SetupPrompt {
  providerName: string;
  missingSecrets: string[];
  callbackUrl: string;
}

/**
 * One-tap SSO buttons (Google, Facebook, GitHub) using the iframe-safe OAuth 2.0 popup flow.
 * Opens the provider's authorize URL directly in a popup, validates exact-origin postMessage,
 * polls popup close for COOP resilience, and hydrates the Limy HttpOnly session cookie.
 */
export function SsoButtons({
  disabled,
  onError,
}: {
  disabled?: boolean;
  onError?: (message: string | null) => void;
}) {
  const { refreshSession } = useAuth();
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const [busyProvider, setBusyProvider] = useState<SsoProviderId | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [setupPrompt, setSetupPrompt] = useState<SetupPrompt | null>(null);
  const [copied, setCopied] = useState(false);
  const [callbackPath, setCallbackPath] = useState('/auth/callback');
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeProviderRef = useRef<SsoProviderId | null>(null);

  const reportError = useCallback(
    (msg: string | null) => {
      setLocalError(msg);
      onError?.(msg);
    },
    [onError],
  );

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .request('GET', '/v1/auth/sso/providers', {
        schema: ssoProvidersResponseSchema,
        auth: false,
      })
      .then((res) => {
        if (!cancelled && res.callbackPath) setCallbackPath(res.callbackPath);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleMessage = (event: MessageEvent) => {
      // Strict exact-origin and popup-source check (never trust wildcard origins).
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      const data = event.data as { type?: string; error?: string; provider?: string } | null;
      if (data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        activeProviderRef.current = null;
        setSetupPrompt(null);
        reportError(null);
        void refreshSession().finally(() => setBusyProvider(null));
      } else if (data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        const pName =
          PROVIDERS.find((p) => p.id === activeProviderRef.current)?.name ?? 'SSO';
        activeProviderRef.current = null;
        setBusyProvider(null);
        reportError(data.error || t('auth.sso.failed', { provider: pName }));
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [refreshSession, reportError, stopPolling, t]);

  async function startSso(provider: { id: SsoProviderId; name: string }) {
    if (disabled || busyProvider) return;
    reportError(null);
    setSetupPrompt(null);
    setBusyProvider(provider.id);
    activeProviderRef.current = provider.id;

    try {
      const data = await api.request(
        'GET',
        `/v1/auth/sso/${provider.id}/url?locale=${encodeURIComponent(locale)}`,
        {
          schema: ssoAuthUrlResponseSchema,
          auth: false,
        },
      );

      if (!data.configured || !data.url) {
        const origin =
          Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : '';
        const cbPath = data.callbackPath || callbackPath;
        setSetupPrompt({
          providerName: provider.name,
          missingSecrets: data.missingSecrets ?? [],
          callbackUrl: `${origin}${cbPath}`,
        });
        setBusyProvider(null);
        activeProviderRef.current = null;
        return;
      }

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        // Open the provider's authorize URL directly (never a container route).
        const popup = window.open(data.url, 'limy_sso_popup', 'width=560,height=680');
        if (!popup) {
          setBusyProvider(null);
          activeProviderRef.current = null;
          reportError(t('auth.sso.popupBlocked'));
          return;
        }
        popupRef.current = popup;
        stopPolling();
        pollTimerRef.current = setInterval(() => {
          if (!popup.closed) return;
          stopPolling();
          popupRef.current = null;
          activeProviderRef.current = null;
          // Re-check session in case a COOP header severed window.opener
          void refreshSession().finally(() => setBusyProvider(null));
        }, 500);
      }
    } catch {
      setBusyProvider(null);
      activeProviderRef.current = null;
      reportError(t('auth.sso.failed', { provider: provider.name }));
    }
  }

  async function copyCallbackUrl(url: string) {
    await Clipboard.setStringAsync(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <View style={styles.root}>
      <View style={styles.buttonStack}>
        {PROVIDERS.map((provider) => {
          const isBusy = busyProvider === provider.id;
          const isDisabled = disabled || Boolean(busyProvider);
          return (
            <Pressable
              key={provider.id}
              onPress={() => startSso(provider)}
              disabled={isDisabled}
              accessibilityRole="button"
              accessibilityLabel={t('auth.sso.continueWith', { provider: provider.name })}
              accessibilityState={{ busy: isBusy, disabled: isDisabled }}
              style={({ pressed }) => [
                styles.ssoBtn,
                {
                  backgroundColor: c.surface,
                  borderColor: c.border,
                  opacity: isDisabled && !isBusy ? 0.55 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={styles.iconSlot}>
                {isBusy ? (
                  <ActivityIndicator size="small" color={c.primary} />
                ) : (
                  <ProviderLogo id={provider.id} />
                )}
              </View>
              <Text variant="bodyStrong" color="text">
                {isBusy
                  ? t('auth.sso.connecting', { provider: provider.name })
                  : t('auth.sso.continueWith', { provider: provider.name })}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {localError && !onError ? <Notice tone="error">{localError}</Notice> : null}

      {setupPrompt ? (
        <View
          style={[
            styles.setupCard,
            { backgroundColor: c.surfaceMuted, borderColor: c.border },
          ]}
        >
          <View style={styles.setupHeader}>
            <Text variant="bodyStrong">{t('auth.sso.setupTitle', { provider: setupPrompt.providerName })}</Text>
            <Pressable
              onPress={() => setSetupPrompt(null)}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text variant="caption" color="primary">
                {t('auth.sso.dismiss')}
              </Text>
            </Pressable>
          </View>
          <Text variant="caption" color="textMuted">
            {t('auth.sso.setupBody', { provider: setupPrompt.providerName })}
          </Text>
          <View style={styles.setupField}>
            <Text variant="label" color="textMuted">
              {t('auth.sso.callbackLabel')}
            </Text>
            <View style={[styles.codeRow, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Text variant="caption" style={styles.codeText} selectable>
                {setupPrompt.callbackUrl}
              </Text>
              <Pressable
                onPress={() => copyCallbackUrl(setupPrompt.callbackUrl)}
                accessibilityRole="button"
                style={styles.copyBtn}
              >
                <Text variant="caption" color="primary" style={{ fontWeight: '600' }}>
                  {copied ? t('auth.sso.copied') : t('auth.sso.copyUrl')}
                </Text>
              </Pressable>
            </View>
          </View>
          {setupPrompt.missingSecrets.length > 0 ? (
            <View style={styles.setupField}>
              <Text variant="label" color="textMuted">
                {t('auth.sso.secretsLabel')}
              </Text>
              <Text variant="caption" selectable style={styles.codeText}>
                {setupPrompt.missingSecrets.join(' · ')}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.dividerRow}>
        <View style={[styles.dividerLine, { backgroundColor: c.border }]} />
        <Text variant="caption" color="textMuted">
          {t('auth.sso.orEmail')}
        </Text>
        <View style={[styles.dividerLine, { backgroundColor: c.border }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.md,
  },
  buttonStack: {
    gap: spacing.sm,
  },
  ssoBtn: {
    minHeight: 46,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  iconSlot: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setupCard: {
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.sm,
  },
  setupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  setupField: {
    gap: 4,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  codeText: {
    flex: 1,
    fontFamily: Platform.select({ web: 'monospace', default: undefined }),
  },
  copyBtn: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
});
