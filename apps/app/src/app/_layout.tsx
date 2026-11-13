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

import { AuthProvider, useAuth } from '@/auth/auth-context';
import { KeysProvider, useKeys } from '@/auth/keys-context';
import { DiaryProvider } from '@/diary/diary-store';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <AuthProvider>
      <KeysProvider>
        <DiaryProvider>
          <RootNavigator />
        </DiaryProvider>
      </KeysProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { scheme, c } = useTheme();
  const { status } = useAuth();
  const { status: keys } = useKeys();
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_600SemiBold,
    BeVietnamPro_400Regular,
    BeVietnamPro_600SemiBold,
  });
  const ready = (fontsLoaded || !!fontError) && status !== 'loading' && keys !== 'checking';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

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

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}
      >
        {/* Signed out. Protected routes redirect here (sign-in). */}
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="forgot-password" />
        </Stack.Protected>
        {/* Signed in, but the diary key isn't on this device yet (ENCRYPTION.md §6.1–6.2). */}
        <Stack.Protected guard={signedIn && keys === 'needsSetup'}>
          <Stack.Screen name="diary-setup" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && keys === 'locked'}>
          <Stack.Screen name="unlock" />
        </Stack.Protected>
        {/* Signed in and unlocked: the app. */}
        <Stack.Protected guard={unlocked}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="lab/crypto"
            options={{ presentation: 'modal', headerShown: true, title: 'Crypto lab' }}
          />
        </Stack.Protected>
        {/* Email links work in either state. */}
        <Stack.Screen name="reset-password" />
        <Stack.Screen name="verify-email" />
      </Stack>
    </ThemeProvider>
  );
}
