import { Platform, type ViewStyle } from 'react-native';

// Ember is dark-only: one palette keeps the app and the widgets visually consistent.
// The look: a warm near-black page, glassy cards that let a pool of colour show through from behind,
// and heat (amber → orange → red) wherever something is burning: calories, streaks, the main action.
export const C = {
  bg: '#0B0B0D',
  card: '#16161A',
  cardHigh: '#1F1F25',
  border: '#2A2A31',
  text: '#F5F5F7',
  textDim: '#9A9AA3',
  textFaint: '#5E5E66',
  accent: '#FF6B2C', // ember orange — calories
  accentSoft: '#3A2015',
  protein: '#F25F5C',
  carbs: '#F2B33D',
  fat: '#4D9DE0',
  burn: '#22C55E', // exercise
  habit: '#A78BFA',
  danger: '#EF4444',

  // Glass: translucent layers, so whatever glows behind a card tints it.
  glass: 'rgba(255,255,255,0.045)',
  glassHigh: 'rgba(255,255,255,0.085)',
  line: 'rgba(255,255,255,0.08)',
  lineStrong: 'rgba(255,255,255,0.16)',
  // Text set on a bright fill (a lit button, a finished habit).
  ink: '#140A05',
} as const;

/** Heat, coolest to hottest. Used for the calorie ring, the main button and anything "lit". */
export const Heat = ['#FFC15E', '#FF6B2C', '#E8421E'] as const;

// Loaded in the root layout (see app/_layout.tsx). Unbounded carries titles and big numbers;
// Plus Jakarta Sans carries everything you read.
export const Fonts = {
  display: 'Unbounded',
  body: 'Plus Jakarta Sans',
  mono: Platform.select({ ios: 'ui-monospace', default: 'monospace', web: 'ui-monospace, monospace' }) as string,
} as const;

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const Radius = { sm: 12, md: 22, lg: 28, pill: 999 } as const;

/** Page side padding. */
export const Gutter = 18;

// The tab bar floats over the content on every platform, so scroll content needs room to clear it.
export const BottomTabInset = Platform.select({ ios: 50, android: 80, web: 92 }) ?? 0;

/** A CSS gradient as a background, e.g. `gradient('linear-gradient(135deg, #FFC15E, #E8421E)')`. */
export const gradient = (css: string): ViewStyle =>
  (Platform.OS === 'web' ? { backgroundImage: css } : { experimental_backgroundImage: css }) as ViewStyle;

export const heatGradient = (deg = 135) => gradient(`linear-gradient(${deg}deg, ${Heat[0]} 0%, ${Heat[1]} 45%, ${Heat[2]} 100%)`);

/** A soft coloured shadow, as if the thing itself gave off light. */
export const glowShadow = (color: string, radius = 18, opacity = 0.5): ViewStyle => ({
  shadowColor: color, shadowOpacity: opacity, shadowRadius: radius, shadowOffset: { width: 0, height: 6 }, elevation: 8,
});
