import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BottomTabInset, C, Fonts, Radius, Space } from '@/constants/theme';
import { sound } from '@/lib/sound';

import { pressFx, useTween } from './motion';

/** Feedback for any press: a light haptic on phones, a soft tick on web. */
export const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  sound.tap();
};

// ───────────── text ─────────────

type TxtVariant = 'hero' | 'title' | 'heading' | 'body' | 'label' | 'caption';

export function Txt({
  variant = 'body',
  color,
  style,
  ...rest
}: TextProps & { variant?: TxtVariant; color?: string }) {
  return <Text {...rest} style={[styles[variant], color ? { color } : null, style]} />;
}

// ───────────── layout ─────────────

export function Screen({
  children,
  scroll = true,
  tabs = false,
  back = false,
  floating,
  style,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** extra bottom padding so content clears the tab bar */
  tabs?: boolean;
  /** detail page with a back button: natively the transparent stack header draws it, on web we do */
  back?: boolean;
  /** pinned above the content at the bottom of the screen, e.g. the page's main action */
  floating?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const web = Platform.OS === 'web';
  const float = floating ? (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: (tabs ? BottomTabInset : 0) + Space.lg, alignItems: 'center' }}>
      {floating}
    </View>
  ) : null;
  const pad = {
    paddingHorizontal: Space.lg,
    paddingBottom: (tabs ? BottomTabInset : 0) + Space.xxl,
    paddingTop: back && !web ? 100 : Space.md,
  };
  const content = back && web ? (
    <>
      <Row>
        <IconButton icon="chevronLeft" label="Back" onPress={goBack} />
      </Row>
      {children}
    </>
  ) : (
    children
  );
  const body = scroll ? (
    <ScrollView contentContainerStyle={[pad, { gap: Space.lg }, style]} keyboardShouldPersistTaps="handled">
      {content}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, pad, style]}>{content}</View>
  );

  if (web) {
    // Read the notch straight from CSS: in an iPhone home-screen web app the measured insets can come back as 0.
    // Sheets render full-screen on web, so every screen needs the top inset.
    const insets = { paddingTop: 'env(safe-area-inset-top)', paddingBottom: tabs ? 0 : 'env(safe-area-inset-bottom)' };
    return <View style={[styles.screen, insets as ViewStyle]}>{body}{float}</View>;
  }
  return (
    <SafeAreaView style={styles.screen} edges={tabs ? ['top'] : ['bottom']}>
      {body}
      {float}
    </SafeAreaView>
  );
}

export function Card({ children, style, onPress, onLongPress }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [styles.card, style, pressFx(pressed, 0.985)]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export const Row = ({ children, style, gap = Space.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>
);

/** Title row for sheet screens, with a close button (installed web apps have no back button). */
/**
 * Top of a page: a coloured kicker, the title, and a one-line take on what the page is for.
 * `right` holds the page's actions.
 */
export function PageHeader({ kicker, title, tagline, color, right }: {
  kicker: string; title: string; tagline: string; color: string; right?: ReactNode;
}) {
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Row gap={Space.sm}>
          <View style={{ width: 18, height: 3, borderRadius: 2, backgroundColor: color }} />
          <Txt variant="caption" color={color} style={{ fontWeight: '800', letterSpacing: 2 }}>{kicker}</Txt>
        </Row>
        <Txt variant="title">{title}</Txt>
        <Txt variant="caption" color={C.textDim}>{tagline}</Txt>
      </View>
      {right ? <Row gap={Space.sm}>{right}</Row> : null}
    </Row>
  );
}

/** Back, or home when there's nothing to go back to (a sheet opened straight from a link). */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function SheetHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: Space.md }}>
      <View style={{ flex: 1 }}>
        <Txt variant="title">{title}</Txt>
        {subtitle ? <Txt variant="caption" color={C.textDim}>{subtitle}</Txt> : null}
      </View>
      <IconButton icon="close" label="Close" onPress={goBack} />
    </Row>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: Space.sm }}>
      <Txt variant="heading">{title}</Txt>
      {action}
    </Row>
  );
}

export function Empty({ icon, title, body }: { icon: string; title: string; body?: string }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: Space.xxl, gap: Space.sm }}>
      <Txt style={{ fontSize: 36 }}>{icon}</Txt>
      <Txt variant="heading">{title}</Txt>
      {body ? <Txt color={C.textDim} style={{ textAlign: 'center' }}>{body}</Txt> : null}
    </Card>
  );
}

export const Loading = () => (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
    <ActivityIndicator color={C.accent} />
  </View>
);

// ───────────── icons ─────────────

const ICONS = {
  plus: { ios: 'plus', android: 'add', web: 'add' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  flame: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  minus: { ios: 'minus', android: 'remove', web: 'remove' },
  list: { ios: 'list.bullet', android: 'list', web: 'list' },
  chart: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  pause: { ios: 'pause.fill', android: 'pause', web: 'pause' },
  scale: { ios: 'scalemass.fill', android: 'monitor_weight', web: 'monitor_weight' },
  target: { ios: 'target', android: 'flag', web: 'flag' },
  download: { ios: 'square.and.arrow.down', android: 'download', web: 'download' },
  sound: { ios: 'speaker.wave.2.fill', android: 'volume_up', web: 'volume_up' },
  exit: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  run: { ios: 'figure.run', android: 'directions_run', web: 'directions_run' },
  widgets: { ios: 'square.grid.2x2.fill', android: 'widgets', web: 'widgets' },
  repeat: { ios: 'arrow.counterclockwise', android: 'replay', web: 'replay' },
  camera: { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' },
} as const;

export function Icon({ name, size = 20, color = C.text }: { name: keyof typeof ICONS; size?: number; color?: string }) {
  return (
    <SymbolView
      name={ICONS[name] as ComponentProps<typeof SymbolView>['name']}
      size={size}
      tintColor={color}
      weight="semibold"
      fallback={<Txt style={{ fontSize: size, color, lineHeight: size + 2 }}>{FALLBACK[name]}</Txt>}
    />
  );
}
const FALLBACK: Record<keyof typeof ICONS, string> = {
  plus: '+', check: '✓', chevronLeft: '‹', chevronRight: '›', flame: '🔥', trash: '🗑', search: '⌕', close: '×', minus: '−',
  list: '☰', chart: '▤', pause: '⏸', scale: '⚖', target: '⚑', download: '⇩', sound: '♪', exit: '⇥', run: '➤', widgets: '▦',
  repeat: '↺', camera: '◉',
};

// ───────────── controls ─────────────

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  color = C.accent,
  small,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  color?: string;
  /** a compact pill for actions inside cards */
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = variant === 'primary' ? color : variant === 'secondary' ? C.cardHigh : variant === 'danger' ? C.danger + '1F' : 'transparent';
  const fg = variant === 'primary' ? '#fff' : variant === 'danger' ? C.danger : C.text;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg },
        // A lit primary button throws a little of its colour onto the page.
        variant === 'primary' && !disabled && { shadowColor: color, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
        style,
        pressFx(pressed),
        disabled && { opacity: 0.4 },
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : <Txt variant={small ? 'caption' : 'label'} color={fg} style={small ? { fontWeight: '700' } : null}>{title}</Txt>}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color = C.text, bg = C.cardHigh, size = 36, label }: {
  icon: keyof typeof ICONS; onPress: () => void; color?: string; bg?: string; size?: number;
  /** what the button does, for screen readers (an icon alone says nothing) */
  label?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      hitSlop={8}
      style={({ pressed }) => ({
        width: size, height: size, borderRadius: size / 2, backgroundColor: bg,
        alignItems: 'center', justifyContent: 'center', ...pressFx(pressed, 0.9),
      })}>
      <Icon name={icon} size={size * 0.45} color={color} />
    </Pressable>
  );
}

export function Field({ label, suffix, style, ...rest }: TextInputProps & { label?: string; suffix?: string }) {
  return (
    <View style={[{ gap: Space.xs }, style as StyleProp<ViewStyle>]}>
      {label ? <Txt variant="caption" color={C.textDim}>{label}</Txt> : null}
      <View style={styles.field}>
        <TextInput placeholderTextColor={C.textFaint} style={styles.input} {...rest} />
        {suffix ? <Txt color={C.textDim}>{suffix}</Txt> : null}
      </View>
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange, color = C.accent }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; color?: string;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              tap();
              onChange(o.value);
            }}
            style={({ pressed }) => [styles.segment, pressFx(pressed), active && { backgroundColor: color }]}>
            <Txt variant="caption" color={active ? '#fff' : C.textDim} style={{ fontWeight: '600' }}>{o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, active, onPress, color = C.accent }: { label: string; active?: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.chip, pressFx(pressed, 0.95), active && { backgroundColor: color, borderColor: color }]}>
      <Txt variant="caption" color={active ? '#fff' : C.text} style={{ fontWeight: '600' }}>{label}</Txt>
    </Pressable>
  );
}

// ───────────── progress ─────────────

export function Ring({
  size,
  stroke,
  progress,
  color,
  track = C.cardHigh,
  children,
}: {
  size: number;
  stroke: number;
  progress: number;
  color: string;
  track?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useTween(Math.max(0, Math.min(1, progress || 0)));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={circ * (1 - p)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

export function Bar({ progress, color, height = 8, track = C.cardHigh }: { progress: number; color: string; height?: number; track?: string }) {
  const p = useTween(Math.max(0, Math.min(1, progress || 0)));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${p * 100}%`, height, borderRadius: height, backgroundColor: color }} />
    </View>
  );
}

/** A whole number that counts up (or down) to its value, with thousands separators. */
export function Num({ value, prefix = '', suffix = '', ...rest }: Omit<TextProps, 'children'> & {
  value: number; prefix?: string; suffix?: string; variant?: TxtVariant; color?: string;
}) {
  const v = useTween(value, 600, value);
  return <Txt {...rest}>{`${prefix}${fmt(Math.round(v))}${suffix}`}</Txt>;
}

/** 12480 → "12,480". Written by hand so it reads the same on every phone and locale. */
export const fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** A soft pool of colour behind a card's content, so hero cards feel lit rather than flat. */
export function Glow({ color, opacity = 0.22, x = '85%', y = '0%' }: { color: string; opacity?: number; x?: string; y?: string }) {
  const id = `glow-${color.replace('#', '')}-${x}-${y}`.replace(/[^a-z0-9-]/gi, '');
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: Radius.md, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx={x} cy={y} rx="75%" ry="95%" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** A small rounded label: a count, a tag, a status. */
export function Pill({ label, color = C.textDim, bg }: { label: string; color?: string; bg?: string }) {
  return (
    <View style={{ backgroundColor: bg ?? color + '22', borderRadius: Radius.pill, paddingHorizontal: Space.sm + 2, paddingVertical: 3 }}>
      <Txt variant="caption" color={color} style={{ fontWeight: '700', fontSize: 12 }}>{label}</Txt>
    </View>
  );
}

/** One number with its label, for rows of stats. */
export function Stat({ label, value, color, align = 'flex-start' }: { label: string; value: string; color?: string; align?: 'flex-start' | 'center' | 'flex-end' }) {
  return (
    <View style={{ alignItems: align, gap: 1 }}>
      <Txt variant="label" color={color} style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt>
      <Txt variant="caption" color={C.textDim}>{label}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  hero: { fontSize: 40, fontWeight: '800', color: C.text, fontFamily: Fonts?.rounded, fontVariant: ['tabular-nums'] },
  title: { fontSize: 28, fontWeight: '800', color: C.text, fontFamily: Fonts?.rounded, letterSpacing: -0.3 },
  heading: { fontSize: 18, fontWeight: '700', color: C.text, fontFamily: Fonts?.rounded },
  body: { fontSize: 15, color: C.text },
  label: { fontSize: 16, fontWeight: '700', color: C.text, fontFamily: Fonts?.rounded },
  caption: { fontSize: 13, color: C.text },
  card: { backgroundColor: C.card, borderRadius: Radius.md, padding: Space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
  button: { height: 52, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Space.lg },
  buttonSmall: { height: 34, borderRadius: Radius.pill, paddingHorizontal: Space.md },
  field: {
    flexDirection: 'row', alignItems: 'center', gap: Space.sm, backgroundColor: C.cardHigh,
    borderRadius: Radius.sm, paddingHorizontal: Space.md, minHeight: 48,
  },
  // minWidth: 0 lets web inputs shrink in narrow rows instead of pushing the suffix out
  input: { flex: 1, minWidth: 0, color: C.text, fontSize: 16, paddingVertical: Space.md, outlineWidth: 0 },
  segmented: { flexDirection: 'row', backgroundColor: C.cardHigh, borderRadius: Radius.sm, padding: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: Space.sm, borderRadius: Radius.sm - 3 },
  chip: {
    paddingHorizontal: Space.md, paddingVertical: Space.sm, borderRadius: Radius.pill,
    borderWidth: 1, borderColor: C.border, backgroundColor: C.card,
  },
});
