import { Text as RNText, type TextProps } from 'react-native';

import { webAria } from '@/lib/a11y';
import { fonts, typeScale, useTheme, type ColorScheme, type TypeVariant } from '@/theme';

type Props = TextProps & {
  variant?: TypeVariant;
  color?: keyof ColorScheme;
  center?: boolean;
  /** Shown in capitals but read by screen readers as written (no `toUpperCase()` in the text). */
  upper?: boolean;
  /** Marks the text as a heading of this level for screen readers (h1–h4 on web). */
  heading?: 1 | 2 | 3 | 4;
};

export function Text({
  variant = 'body',
  color = 'text',
  center,
  upper,
  heading,
  style,
  ...rest
}: Props) {
  const { c } = useTheme();
  const t = typeScale[variant];
  const fontFamily =
    t.family === 'serif' ? fonts.serif : t.fontWeight === '600' ? fonts.sansStrong : fonts.sans;
  return (
    <RNText
      {...(heading ? { role: 'heading' as const, ...webAria({ level: heading }) } : null)}
      style={[
        { fontFamily, fontSize: t.fontSize, lineHeight: t.lineHeight, color: c[color] },
        center && { textAlign: 'center' },
        upper && { textTransform: 'uppercase' },
        style,
      ]}
      {...rest}
    />
  );
}
