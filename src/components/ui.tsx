import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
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
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { BottomTabInset, C, Fonts, glowShadow, gradient, Gutter, Heat, heatGradient, Radius, Space } from '@/constants/theme';
import { sound } from '@/lib/sound';

import { pressFx, useTween } from './motion';

/** Feedback for any press: a light haptic on phones, a soft tick on web. */
export const tap = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  sound.tap();
};

// ───────────── text ─────────────

// `display`, `title`, `hero`, `num` and `kicker` are set in Unbounded (the voice of the app);
// everything you read at length is Plus Jakarta Sans.
type TxtVariant = 'display' | 'hero' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'num' | 'kicker';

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
  tint,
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
  /** the page's colour: a soft pool of it glows down from the top, behind everything */
  tint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const web = Platform.OS === 'web';
  const float = floating ? (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: (tabs ? BottomTabInset : 0) + Space.lg, alignItems: 'center' }}>
      {floating}
    </View>
  ) : null;
  const ambient = tint ? (
    <View
      pointerEvents="none"
      style={[
        { position: 'absolute', top: 0, left: 0, right: 0, height: 440 },
        gradient(`radial-gradient(ellipse 95% 62% at 50% 0%, ${tint}3D 0%, ${tint}14 45%, ${tint}00 100%)`),
      ]}
    />
  ) : null;
  const pad = {
    paddingHorizontal: Gutter,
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
    <ScrollView contentContainerStyle={[pad, { gap: Space.lg }, style]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {content}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, pad, style]}>{content}</View>
  );

  if (web) {
    // Read the notch straight from CSS: in an iPhone home-screen web app the measured insets can come back as 0.
    // Sheets render full-screen on web, so every screen needs the top inset.
    const insets = { paddingTop: 'env(safe-area-inset-top)', paddingBottom: tabs ? 0 : 'env(safe-area-inset-bottom)' };
    return <View style={[styles.screen, insets as ViewStyle]}>{ambient}{body}{float}</View>;
  }
  return (
    <SafeAreaView style={styles.screen} edges={tabs ? ['top'] : ['bottom']}>
      {ambient}
      {body}
      {float}
    </SafeAreaView>
  );
}

/**
 * A pane of dark glass. `tone` tints it (a wash of that colour from one corner, and a matching edge),
 * which is how a card says "this is about calories / training / this habit".
 */
export function Card({ children, style, onPress, onLongPress, tone }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  tone?: string;
}) {
  const look: StyleProp<ViewStyle> = [
    styles.card,
    tone
      ? [{ borderColor: tone + '3D' }, gradient(`linear-gradient(150deg, ${tone}2B 0%, ${tone}0A 42%, rgba(255,255,255,0) 75%)`)]
      : SHEEN,
    style,
  ];
  if (onPress) {
    return (
      <Pressable onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [look, pressFx(pressed, 0.985)]}>
        {children}
      </Pressable>
    );
  }
  return <View style={look}>{children}</View>;
}
// A faint light from above, so a card reads as a surface and not a flat box.
const SHEEN = gradient('linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0) 38%)');

export const Row = ({ children, style, gap = Space.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>
);

export const Divider = ({ style }: { style?: StyleProp<ViewStyle> }) => <View style={[{ height: 1, backgroundColor: C.line }, style]} />;

/**
 * Top of a page: a small lit kicker in the page's colour, the title, and a one-line take on what the page is for.
 * `right` holds the page's actions.
 */
export function PageHeader({ kicker, title, tagline, color, right }: {
  kicker: string; title: string; tagline?: string; color: string; right?: ReactNode;
}) {
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: Space.xs }}>
      <View style={{ flex: 1, gap: 6 }}>
        <Row gap={Space.sm}>
          <View style={[{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }, glowShadow(color, 6, 0.9)]} />
          <Txt variant="kicker" color={color}>{kicker}</Txt>
        </Row>
        <Txt variant="display">{title}</Txt>
        {tagline ? <Txt variant="caption" color={C.textDim}>{tagline}</Txt> : null}
      </View>
      {right ? <Row gap={Space.sm}>{right}</Row> : null}
    </Row>
  );
}

/** Back, or home when there's nothing to go back to (a sheet opened straight from a link). */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Title row for sheet screens, with a close button (installed web apps have no back button). */
export function SheetHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: Space.md }}>
      <View style={{ flex: 1, gap: 2 }}>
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
      <Txt variant="kicker" color={C.textDim}>{title}</Txt>
      {action}
    </Row>
  );
}

export function Empty({ icon, title, body }: { icon: string; title: string; body?: string }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: Space.xxl, gap: Space.sm }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.glassHigh, alignItems: 'center', justifyContent: 'center', marginBottom: Space.xs }}>
        <Txt style={{ fontSize: 34 }}>{icon}</Txt>
      </View>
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
  breakfast: { ios: 'cup.and.saucer.fill', android: 'free_breakfast', web: 'free_breakfast' },
  lunch: { ios: 'takeoutbag.and.cup.and.straw.fill', android: 'lunch_dining', web: 'lunch_dining' },
  dinner: { ios: 'fork.knife', android: 'dinner_dining', web: 'dinner_dining' },
  snack: { ios: 'carrot.fill', android: 'cookie', web: 'cookie' },
  food: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  morning: { ios: 'sunrise.fill', android: 'wb_twilight', web: 'wb_twilight' },
  afternoon: { ios: 'sun.max.fill', android: 'wb_sunny', web: 'wb_sunny' },
  evening: { ios: 'moon.stars.fill', android: 'bedtime', web: 'bedtime' },
  anytime: { ios: 'infinity', android: 'all_inclusive', web: 'all_inclusive' },
  person: { ios: 'person.fill', android: 'person', web: 'person' },
  dumbbell: { ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' },
  habit: { ios: 'checkmark.circle.fill', android: 'task_alt', web: 'task_alt' },
  bolt: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  shield: { ios: 'shield.fill', android: 'shield', web: 'shield' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color = C.text }: { name: IconName; size?: number; color?: string }) {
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
const FALLBACK: Record<IconName, string> = {
  plus: '+', check: '✓', chevronLeft: '‹', chevronRight: '›', flame: '🔥', trash: '🗑', search: '⌕', close: '×', minus: '−',
  list: '☰', chart: '▤', pause: '⏸', scale: '⚖', target: '⚑', download: '⇩', sound: '♪', exit: '⇥', run: '➤', widgets: '▦',
  repeat: '↺', camera: '◉', breakfast: '☕', lunch: '🥪', dinner: '🍽', snack: '🍪', food: '🍽', morning: '🌅', afternoon: '☀',
  evening: '🌙', anytime: '∞', person: '☺', dumbbell: '🏋', habit: '✓', bolt: '⚡', edit: '✎', shield: '🛡', calendar: '▦',
};

/** An icon on a soft tile of its own colour: the standard way a row or card says what it's about. */
export function IconTile({ icon, color = C.textDim, size = 40 }: { icon: IconName; color?: string; size?: number }) {
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size * 0.32, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: color + '33' },
        gradient(`linear-gradient(145deg, ${color}3D 0%, ${color}14 100%)`),
      ]}>
      <Icon name={icon} size={size * 0.5} color={color} />
    </View>
  );
}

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
  const primary = variant === 'primary';
  const fg = primary ? C.ink : variant === 'danger' ? C.danger : C.text;
  const fill: StyleProp<ViewStyle> = primary
    ? // The app's own orange burns as a gradient; any other colour gets a soft light from above.
      [{ backgroundColor: color }, color === C.accent ? heatGradient(120) : gradient('linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 70%)')]
    : variant === 'secondary'
      ? { backgroundColor: C.glassHigh, borderWidth: 1, borderColor: C.line }
      : variant === 'danger'
        ? { backgroundColor: C.danger + '1F', borderWidth: 1, borderColor: C.danger + '33' }
        : null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress();
      }}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        fill,
        // A lit primary button throws a little of its colour onto the page.
        primary && !disabled && !small && glowShadow(color, 16, 0.4),
        style,
        pressFx(pressed),
        disabled && { opacity: 0.4 },
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Txt variant={small ? 'caption' : 'label'} color={fg} style={{ fontWeight: small ? '700' : '800' }}>{title}</Txt>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color = C.text, bg, size = 40, label }: {
  icon: IconName; onPress: () => void; color?: string; bg?: string; size?: number;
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
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
        bg ? [{ backgroundColor: bg }, glowShadow(bg, 10, 0.45)] : { backgroundColor: C.glassHigh, borderWidth: 1, borderColor: C.line },
        pressFx(pressed, 0.9),
      ]}>
      <Icon name={icon} size={size * 0.46} color={color} />
    </Pressable>
  );
}

export function Field({ label, suffix, style, onFocus, onBlur, ...rest }: TextInputProps & { label?: string; suffix?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: 6 }, style as StyleProp<ViewStyle>]}>
      {label ? <Txt variant="caption" color={C.textDim} style={{ fontWeight: '600' }}>{label}</Txt> : null}
      <View style={[styles.field, focused && { borderColor: C.accent + 'AA', backgroundColor: C.accent + '12' }]}>
        <TextInput
          placeholderTextColor={C.textFaint}
          style={styles.input}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {suffix ? <Txt variant="caption" color={C.textDim} style={{ fontWeight: '600' }}>{suffix}</Txt> : null}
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
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              tap();
              onChange(o.value);
            }}
            style={({ pressed }) => [styles.segment, pressFx(pressed), active && { backgroundColor: color + '2E', borderColor: color + '8C' }]}>
            <Txt variant="caption" numberOfLines={1} color={active ? C.text : C.textDim} style={{ fontWeight: active ? '700' : '600' }}>{o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, active, onPress, color = C.accent }: { label: string; active?: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.chip, pressFx(pressed, 0.95), active && { backgroundColor: color + '2E', borderColor: color + 'A6' }]}>
      <Txt variant="caption" color={active ? C.text : C.textDim} style={{ fontWeight: active ? '700' : '600' }}>{label}</Txt>
    </Pressable>
  );
}

// ───────────── progress ─────────────

/**
 * A progress ring that sweeps to its value. `colors` strokes it with a gradient; `glow` adds a halo of the
 * ring's own light; `tip` puts a bright bead on the leading end. Pass `heat` for the full ember treatment.
 */
export function Ring({
  size,
  stroke,
  progress,
  color,
  colors,
  heat,
  glow = heat,
  tip = heat,
  track = 'rgba(255,255,255,0.07)',
  children,
}: {
  size: number;
  stroke: number;
  progress: number;
  color: string;
  colors?: readonly [string, string, ...string[]];
  heat?: boolean;
  glow?: boolean;
  tip?: boolean;
  track?: string;
  children?: ReactNode;
}) {
  const id = `ring${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const stops = heat ? Heat : colors;
  // The halo is wider than the ring, so the drawing gets room around it.
  const pad = glow ? stroke : tip ? 2 : 0;
  const box = size + pad * 2;
  const mid = box / 2;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useTween(Math.max(0, Math.min(1, progress || 0)));
  const paint = stops ? `url(#${id})` : color;
  const arc = { cx: mid, cy: mid, r, fill: 'none', strokeLinecap: 'round' as const, strokeDasharray: `${circ} ${circ}`, strokeDashoffset: circ * (1 - p), transform: `rotate(-90 ${mid} ${mid})` };
  const angle = p * 2 * Math.PI - Math.PI / 2;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={box} height={box} style={{ position: 'absolute', left: -pad, top: -pad }}>
        {stops ? (
          <Defs>
            <LinearGradient id={id} x1="1" y1="0" x2="0" y2="1">
              {stops.map((c, i) => <Stop key={i} offset={i / (stops.length - 1)} stopColor={c} />)}
            </LinearGradient>
          </Defs>
        ) : null}
        <Circle cx={mid} cy={mid} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {glow && p > 0 ? (
          <>
            <Circle {...arc} stroke={paint} strokeWidth={stroke * 2.6} opacity={0.1} />
            <Circle {...arc} stroke={paint} strokeWidth={stroke * 1.7} opacity={0.16} />
          </>
        ) : null}
        {p > 0 ? <Circle {...arc} stroke={paint} strokeWidth={stroke} /> : null}
        {tip && p > 0.02 ? <Circle cx={mid + r * Math.cos(angle)} cy={mid + r * Math.sin(angle)} r={stroke * 0.24} fill="#FFF6D5" /> : null}
      </Svg>
      {children}
    </View>
  );
}

export function Bar({ progress, color, height = 8, track = 'rgba(255,255,255,0.07)' }: { progress: number; color: string; height?: number; track?: string }) {
  const p = useTween(Math.max(0, Math.min(1, progress || 0)));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <View
        style={[
          { width: `${p * 100}%`, height, borderRadius: height, backgroundColor: color },
          gradient('linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.3) 100%)'),
        ]}
      />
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
  const a = Math.round(Math.max(0, Math.min(1, opacity)) * 255).toString(16).padStart(2, '0');
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: Radius.md - 1 },
        gradient(`radial-gradient(ellipse 75% 95% at ${x} ${y}, ${color}${a} 0%, ${color}00 100%)`),
      ]}
    />
  );
}

/** A small rounded label: a count, a tag, a status. */
export function Pill({ label, color = C.textDim, bg, icon }: { label: string; color?: string; bg?: string; icon?: IconName }) {
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg ?? color + '22', borderRadius: Radius.pill,
        borderWidth: 1, borderColor: color + '33', paddingHorizontal: Space.sm + 2, paddingVertical: 3,
      }}>
      {icon ? <Icon name={icon} size={12} color={color} /> : null}
      <Txt variant="caption" color={color} style={{ fontWeight: '700', fontSize: 12 }}>{label}</Txt>
    </View>
  );
}

/** One number with its label, for rows of stats. */
export function Stat({ label, value, color, align = 'flex-start' }: { label: string; value: string; color?: string; align?: 'flex-start' | 'center' | 'flex-end' }) {
  return (
    <View style={{ alignItems: align, gap: 3 }}>
      <Txt variant="num" color={color}>{value}</Txt>
      <Txt variant="caption" color={C.textDim} style={{ fontSize: 12 }}>{label}</Txt>
    </View>
  );
}

const body = { fontFamily: Fonts.body, color: C.text } as const;
const display = { fontFamily: Fonts.display, color: C.text } as const;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  display: { ...display, fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6 },
  hero: { ...display, fontSize: 40, fontWeight: '500', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  title: { ...display, fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4 },
  num: { ...display, fontSize: 16, fontWeight: '500', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  kicker: { ...display, fontSize: 10, fontWeight: '700', letterSpacing: 1.8, textTransform: 'uppercase' },
  heading: { ...body, fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  body: { ...body, fontSize: 15, fontWeight: '500' },
  label: { ...body, fontSize: 16, fontWeight: '700' },
  caption: { ...body, fontSize: 13, fontWeight: '500' },
  card: {
    backgroundColor: C.glass, borderRadius: Radius.md, padding: Space.lg + 2, borderWidth: 1, borderColor: C.line,
  },
  button: { height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Space.lg },
  buttonSmall: { height: 34, borderRadius: Radius.pill, paddingHorizontal: Space.md + 2 },
  field: {
    flexDirection: 'row', alignItems: 'center', gap: Space.sm, backgroundColor: C.glass,
    borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: Space.md + 2, minHeight: 50,
  },
  // minWidth: 0 lets web inputs shrink in narrow rows instead of pushing the suffix out
  input: { flex: 1, minWidth: 0, color: C.text, fontSize: 16, fontFamily: Fonts.body, fontWeight: '600', paddingVertical: Space.md, outlineWidth: 0 },
  segmented: { flexDirection: 'row', gap: 3, backgroundColor: C.glass, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: Space.sm + 1, borderRadius: 11, borderWidth: 1, borderColor: 'transparent' },
  chip: {
    paddingHorizontal: Space.md + 2, paddingVertical: Space.sm, borderRadius: Radius.pill,
    borderWidth: 1, borderColor: C.line, backgroundColor: C.glass,
  },
});
