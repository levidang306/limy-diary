import {
  BeVietnamPro_400Regular,
  BeVietnamPro_600SemiBold,
} from '@expo-google-fonts/be-vietnam-pro';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { AuthProvider, useAuth } from '@/auth/auth-context';
import { KeysProvider, useKeys } from '@/auth/keys-context';
import { I18nSync, useI18n } from '@/i18n';
import { BillingProvider } from '@/billing/billing-store';
import { CoupleProvider } from '@/couple/couple-store';
import { DatingProvider } from '@/dating/dating-store';
import { DiaryProvider } from '@/diary/diary-store';
import { installFocusStyle } from '@/lib/focus-style';
import { capturePendingInviteFromUrl } from '@/lib/pending-invite';
import { RitualsProvider } from '@/rituals/rituals-store';
import { useTheme } from '@/theme';
import { WidgetProvider } from '@/widgets/widget-store';

SplashScreen.preventAutoHideAsync();
// An invite link may arrive before sign-in; remember its code before any redirect drops the URL.
capturePendingInviteFromUrl();
installFocusStyle();

export default function RootLayout() {
  return (
    <AuthProvider>
      <I18nSync>
        <KeysProvider>
          {/* The diary, rituals, dating hub & billing share the couple key and subscription state. */}
          <CoupleProvider>
            <BillingProvider>
              <DiaryProvider>
                <RitualsProvider>
                  <DatingProvider>
                    <WidgetProvider>
                      <RootNavigator />
                    </WidgetProvider>
                  </DatingProvider>
                </RitualsProvider>
              </DiaryProvider>
            </BillingProvider>
          </CoupleProvider>
        </KeysProvider>
      </I18nSync>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { scheme, c } = useTheme();
  const { status } = useAuth();
  const { status: keys } = useKeys();
  const { t } = useI18n();
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_600SemiBold,
    BeVietnamPro_400Regular,
    BeVietnamPro_600SemiBold,
  });
  const ready = (fontsLoaded || !!fontError) && status !== 'loading' && keys !== 'checking';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) {
    // Native keeps the splash screen up. On web, say that something is happening instead of
    // showing a blank page (restoring the session can take a few seconds when the network is slow).
    if (Platform.OS !== 'web') return null;
    return (
      <View
        role="status"
        aria-label={t('common.status.loading')}
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.background,
        }}
      >
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: c.primary,
      background: c.background,
      card: c.surface,
      text: c.text,
      border: c.border,
    },
  };
  const signedIn = status === 'signedIn';
  const unlocked = signedIn && keys === 'unlocked';
  // Where a screen that isn't available right now sends you. Explicit, so the router never falls
  // back to an always-available page (e.g. the terms) after signing in or out.
  const home = !signedIn
    ? '/sign-in'
    : keys === 'needsSetup'
      ? '/diary-setup'
      : keys === 'locked'
        ? '/unlock'
        : '/';

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}
      >
        {/* Signed out. Protected routes redirect here (sign-in). */}
        <Stack.Protected guard={!signedIn} redirectTo={home}>
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="forgot-password" />
        </Stack.Protected>
        {/* Signed in, but the diary key isn't on this device yet (ENCRYPTION.md §6.1–6.2). */}
        <Stack.Protected guard={signedIn && keys === 'needsSetup'} redirectTo={home}>
          <Stack.Screen name="diary-setup" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && keys === 'locked'} redirectTo={home}>
          <Stack.Screen name="unlock" />
        </Stack.Protected>
        {/* Signed in and unlocked: the app. */}
        <Stack.Protected guard={unlocked} redirectTo={home}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="join" />
          <Stack.Screen name="widget-action" options={{ presentation: 'modal' }} />
          <Stack.Screen
            name="lab/crypto"
            options={{ presentation: 'modal', headerShown: true, title: 'Crypto lab' }}
          />
        </Stack.Protected>
        {/* Email links and the legal pages work in any state. */}
        <Stack.Screen name="reset-password" />
        <Stack.Screen name="verify-email" />
        <Stack.Screen name="privacy" />
        <Stack.Screen name="terms" />
      </Stack>
    </ThemeProvider>
  );
}
