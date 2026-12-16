/**
 * Limy design tokens — single source of truth for app (iOS/Android/web), admin and PDF templates.
 * Warm, minimal, romantic: cream + blush + deep rose, soft serif headings, rounded cards.
 */

export const palette = {
  cream50: '#FFFCF8',
  cream100: '#FFF8F1',
  beige200: '#F6EDE3',
  beige300: '#EADBCB',
  blush200: '#FCE3E8', // selected backgrounds: muted text stays ≥ 4.5:1 on it
  blush300: '#F7C6CF',
  blush400: '#F2A7B5',
  rose500: '#D9738A',
  rose600: '#B5475F', // 5.2:1 under white text, 4.9:1 on cream (WCAG AA)
  rose700: '#A23F57',
  ink900: '#3B2F2F',
  ink700: '#5C4B47',
  ink500: '#76655F', // 5.2:1 on cream, 4.8:1 on beige (WCAG AA for captions)
  ink300: '#BBAEA8',
  charcoal900: '#1F1A19',
  charcoal800: '#2A2322',
  charcoal700: '#3A3130',
  sage500: '#8FA98C',
  amber500: '#E2A651',
  danger600: '#C0392B',
  white: '#FFFFFF',
} as const;

export interface ColorScheme {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  hairline: string;
  text: string;
  textMuted: string;
  textInverse: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  accent: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  tabBar: string;
}

export const colors: { light: ColorScheme; dark: ColorScheme } = {
  light: {
    background: palette.cream100,
    surface: palette.cream50,
    surfaceMuted: palette.beige200,
    border: palette.beige300,
    hairline: 'rgba(59, 47, 47, 0.08)',
    text: palette.ink900,
    textMuted: palette.ink500,
    textInverse: palette.white,
    primary: palette.rose600,
    primaryPressed: palette.rose700,
    primarySoft: palette.blush200,
    accent: palette.blush400,
    success: palette.sage500,
    successSoft: '#EBF2EA',
    warning: palette.amber500,
    warningSoft: '#FBF1DF',
    danger: palette.danger600,
    tabBar: palette.cream50,
  },
  dark: {
    background: palette.charcoal900,
    surface: palette.charcoal800,
    surfaceMuted: palette.charcoal700,
    border: '#463B39',
    hairline: 'rgba(245, 236, 230, 0.09)',
    text: '#F5ECE6',
    textMuted: palette.ink300,
    textInverse: palette.charcoal900,
    primary: palette.blush400,
    primaryPressed: palette.blush300,
    primarySoft: '#4A2F35',
    accent: palette.rose500,
    success: palette.sage500,
    successSoft: '#293428',
    warning: palette.amber500,
    warningSoft: '#3D311E',
    danger: '#E57368',
    tabBar: palette.charcoal800,
  },
};

/** 4-pt spacing scale. */
export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radii = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/**
 * Font families. `serif` = headings (Fraunces), `sans` = UI (Be Vietnam Pro — full Vietnamese diacritics).
 * Apps load these via expo-font / Google Fonts; fall back to system fonts until loaded.
 */
export const fontFamilies = {
  serif: 'Fraunces',
  serifFallback: 'Georgia, "Times New Roman", serif',
  sans: 'Be Vietnam Pro',
  sansFallback: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
} as const;

export const typeScale = {
  display: { fontSize: 36, lineHeight: 42, fontWeight: '600', family: 'serif' },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '600', family: 'serif' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600', family: 'serif' },
  body: { fontSize: 16, lineHeight: 25, fontWeight: '400', family: 'sans' },
  bodyStrong: { fontSize: 16, lineHeight: 25, fontWeight: '600', family: 'sans' },
  caption: { fontSize: 13, lineHeight: 19, fontWeight: '400', family: 'sans' },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600', family: 'sans' },
} as const;

export type TypeVariant = keyof typeof typeScale;

/** Subtle motion: short, springy, never flashy (<= 200ms routine feedback). */
export const motion = {
  durationFast: 140,
  durationBase: 200,
  durationSlow: 360,
  spring: { damping: 20, stiffness: 200, mass: 1 },
} as const;

export const shadows = {
  card: {
    shadowColor: '#3B2F2F',
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;

/** Mood options for diary entries and live mood pulses (stored inside the encrypted payload). */
export const moods = [
  { id: 'great', emoji: '🥰', label: 'Loved' },
  { id: 'good', emoji: '😊', label: 'Happy' },
  { id: 'okay', emoji: '😌', label: 'Calm' },
  { id: 'low', emoji: '😔', label: 'Low' },
  { id: 'bad', emoji: '😢', label: 'Sad' },
] as const;

export type MoodId = (typeof moods)[number]['id'];

/** Layout breakpoints (dp / CSS px). */
export const breakpoints = { tablet: 768, desktop: 1080 } as const;
export const maxContentWidth = 740;
export const maxWideContentWidth = 1080;
