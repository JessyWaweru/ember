import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, type ViewStyle } from 'react-native';

import { C, Radius, Space } from '@/constants/theme';

import { reduceMotion } from './motion';

// Keeps the panel above the iPhone home indicator in an installed web app, and blurs the app behind it.
const BACKDROP = (Platform.OS === 'web'
  ? { paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }
  : { paddingBottom: 28 }) as unknown as ViewStyle;

/** The panel rises into place when the sheet opens. */
function Panel({ children }: { children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(reduceMotion() ? 1 : 0));
  useEffect(() => {
    const a = Animated.timing(v, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
    a.start();
    return () => a.stop();
  }, [v]);
  return (
    <Animated.View
      style={{
        backgroundColor: '#17171C', borderRadius: Radius.lg, borderWidth: 1, borderColor: C.lineStrong, padding: Space.lg + 2, gap: Space.md,
        maxWidth: 480, width: '100%', alignSelf: 'center',
        shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 30, shadowOffset: { width: 0, height: -6 }, elevation: 12,
        opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
      }}>
      {/* Swallows taps so touching the panel itself doesn't close the sheet. */}
      <Pressable style={{ gap: Space.md }}>{children}</Pressable>
    </Animated.View>
  );
}

/** A panel that rises from the bottom over a dimmed, blurred app. Tap outside to close. */
export function BottomSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  if (!visible) return null;
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={[{ flex: 1, backgroundColor: 'rgba(5,5,7,0.72)', justifyContent: 'flex-end', paddingHorizontal: Space.md }, BACKDROP]}>
        <Panel>{children}</Panel>
      </Pressable>
    </Modal>
  );
}
