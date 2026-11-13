import { colors, type ColorScheme } from '@limy/design';
import { useColorScheme } from 'react-native';

export * from '@limy/design';

/** Font family names registered with expo-font in the root layout. */
export const fonts = {
  serif: 'Fraunces_600SemiBold',
  sans: 'BeVietnamPro_400Regular',
  sansStrong: 'BeVietnamPro_600SemiBold',
} as const;

export function useTheme(): { scheme: 'light' | 'dark'; c: ColorScheme } {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { scheme, c: colors[scheme] };
}
