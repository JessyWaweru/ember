import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, View, type ViewStyle } from 'react-native';

import { BottomTabInset, C, Space } from '@/constants/theme';

import { reduceMotion } from './motion';
import { Txt } from './ui';

// A short message that slides up from the bottom and leaves on its own. Used to confirm quick actions
// ("Logged Oats") and to offer Undo right after something is deleted, instead of asking "are you sure?" first.

type Toast = { id: number; message: string; tone: 'ok' | 'error'; action?: { label: string; onPress: () => void } };
let show: ((t: Toast) => void) | null = null;
let nextId = 1;

export function toast(message: string, opts: { tone?: 'ok' | 'error'; action?: Toast['action'] } = {}) {
  show?.({ id: nextId++, message, tone: opts.tone ?? 'ok', action: opts.action });
}

/** Mount once at the root. */
export function ToastHost() {
  const [current, setCurrent] = useState<Toast | null>(null);
  const [v] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const hide = (id: number) => {
      Animated.timing(v, { toValue: 0, duration: reduceMotion() ? 0 : 180, useNativeDriver: Platform.OS !== 'web' }).start(() =>
        setCurrent((c) => (c?.id === id ? null : c))
      );
    };
    show = (t) => {
      if (timer.current) clearTimeout(timer.current);
      setCurrent(t);
      v.setValue(0);
      Animated.timing(v, {
        toValue: 1, duration: reduceMotion() ? 0 : 240, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web',
      }).start();
      // Long enough to read; longer when there's something to tap.
      timer.current = setTimeout(() => hide(t.id), t.action ? 5500 : 2600);
    };
    return () => {
      show = null;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [v]);

  if (!current) return null;
  // Just above the floating tab bar (and, natively, the screen's floating button), so it never hides what you'd tap next.
  const bottom = (Platform.OS === 'web' ? 'calc(env(safe-area-inset-bottom) + 98px)' : BottomTabInset + 96) as ViewStyle['bottom'];

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom, alignItems: 'center', paddingHorizontal: Space.lg, zIndex: 900 }}>
      <Animated.View
        style={{
          flexDirection: 'row', alignItems: 'center', gap: Space.md, maxWidth: 480,
          backgroundColor: '#1E1E24', borderRadius: 18, borderWidth: 1,
          borderColor: current.tone === 'error' ? C.danger : C.lineStrong,
          paddingVertical: Space.md, paddingHorizontal: Space.lg,
          shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8,
          opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
        }}>
        <Txt numberOfLines={2} style={{ flexShrink: 1, fontWeight: '600' }} color={current.tone === 'error' ? C.danger : C.text}>
          {current.message}
        </Txt>
        {current.action ? (
          <Pressable
            hitSlop={12}
            onPress={() => {
              const { action, id } = current;
              setCurrent((c) => (c?.id === id ? null : c));
              action?.onPress();
            }}>
            <Txt variant="kicker" color={C.accent} style={{ fontSize: 11 }}>{current.action.label}</Txt>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
