import { Text as RNText, type TextProps } from 'react-native';

import { fonts, typeScale, useTheme, type ColorScheme, type TypeVariant } from '@/theme';

type Props = TextProps & { variant?: TypeVariant; color?: keyof ColorScheme; center?: boolean };

export function Text({ variant = 'body', color = 'text', center, style, ...rest }: Props) {
  const { c } = useTheme();
  const t = typeScale[variant];
  const fontFamily =
    t.family === 'serif' ? fonts.serif : t.fontWeight === '600' ? fonts.sansStrong : fonts.sans;
  return (
    <RNText
      style={[
        { fontFamily, fontSize: t.fontSize, lineHeight: t.lineHeight, color: c[color] },
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    />
  );
}
