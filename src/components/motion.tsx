import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';

// Small, dependency-free motion helpers. Everything here settles instantly when the phone asks for reduced motion.

let reduced = false;
if (Platform.OS === 'web') {
  if (typeof window !== 'undefined') reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
} else {
  AccessibilityInfo.isReduceMotionEnabled().then((on) => (reduced = on)).catch(() => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => (reduced = on));
}
export const reduceMotion = () => reduced;

/**
 * Eases a number toward `target` whenever it changes: rings sweep, bars grow and totals count up instead of jumping.
 * Starts from `from` (0 by default) so things draw in when a screen first shows.
 */
export function useTween(target: number, ms = 700, from = 0) {
  const [value, setValue] = useState(from);
  const current = useRef(from);

  useEffect(() => {
    const start = current.current;
    if (start === target) return;
    // Reduced motion (or a nonsense target) lands on the next frame instead of easing.
    const dur = reduced || !Number.isFinite(target) ? 0 : ms;
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const k = dur ? Math.min(1, (Date.now() - t0) / dur) : 1;
      const eased = 1 - Math.pow(1 - k, 3);
      current.current = k === 1 ? target : start + (target - start) * eased;
      setValue(current.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);

  return value;
}

/** Fades and lifts its children into place once, when they first appear. `delay` staggers a list. */
export function Rise({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const [v] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (reduced) return v.setValue(1);
    const a = Animated.timing(v, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
    a.start();
    return () => a.stop();
  }, [v, delay]);
  return (
    <Animated.View
      style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

// On web a short CSS transition smooths the press; natively the change is immediate, which reads as a crisp tap.
const webEase = (Platform.OS === 'web'
  ? { transitionProperty: 'transform, opacity, background-color, border-color', transitionDuration: '140ms' }
  : null) as ViewStyle | null;

/** Press feedback shared by every tappable thing: it dips and dims slightly while held. */
export const pressFx = (pressed: boolean, scale = 0.97): ViewStyle => ({
  opacity: pressed ? 0.85 : 1,
  transform: [{ scale: pressed ? scale : 1 }],
  ...webEase,
});
