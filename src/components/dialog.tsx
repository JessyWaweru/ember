import { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, View, type AlertButton, type ViewStyle } from 'react-native';

import { C, Radius, Space } from '@/constants/theme';

import { Txt } from './ui';

// React Native's Alert.alert silently does nothing on web, so every alert in the app goes
// through dialog(): native alerts on iOS/Android, an in-app sheet on web.

// Keeps the sheet above the iPhone home indicator in an installed web app.
const SAFE_BOTTOM = { paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' } as unknown as ViewStyle;

type Request = { title: string; message?: string; buttons: AlertButton[] };
let show: ((r: Request | null) => void) | null = null;

export function dialog(title: string, message?: string, buttons: AlertButton[] = [{ text: 'OK' }]) {
  if (Platform.OS !== 'web') return Alert.alert(title, message, buttons);

  // Always the in-app sheet: a browser alert shows the site's address and freezes the app behind it.
  show?.({ title, message, buttons });
}

/** Mount once at the root. Only renders anything on web. */
export function DialogHost() {
  const [req, setReq] = useState<Request | null>(null);
  useEffect(() => {
    show = setReq;
    return () => {
      show = null;
    };
  }, []);

  if (!req) return null;
  const close = (b?: AlertButton) => {
    setReq(null);
    b?.onPress?.();
  };
  // Tapping outside picks Cancel; a plain notice (one button) just closes.
  const cancel = req.buttons.find((b) => b.style === 'cancel') ?? (req.buttons.length === 1 ? req.buttons[0] : undefined);

  return (
    <Modal transparent animationType="fade" onRequestClose={() => close(cancel)}>
      <Pressable onPress={() => close(cancel)} style={[{ flex: 1, backgroundColor: '#000b', justifyContent: 'flex-end', padding: Space.lg }, SAFE_BOTTOM]}>
        <Pressable style={{ backgroundColor: C.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: C.border, padding: Space.lg, gap: Space.sm, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
          <Txt variant="heading" style={{ textAlign: 'center' }}>{req.title}</Txt>
          {req.message ? <Txt color={C.textDim} style={{ textAlign: 'center', marginBottom: Space.sm }}>{req.message}</Txt> : null}
          {req.buttons.map((b) => (
            <Pressable
              key={b.text}
              onPress={() => close(b)}
              style={({ pressed }) => ({
                backgroundColor: b.style === 'destructive' ? C.danger + '22' : C.cardHigh,
                borderRadius: Radius.md, paddingVertical: Space.md + 2, opacity: pressed ? 0.7 : 1,
              })}>
              <View style={{ alignItems: 'center' }}>
                <Txt
                  style={{ fontWeight: b.style === 'cancel' ? '500' : '700' }}
                  color={b.style === 'destructive' ? C.danger : b.style === 'cancel' ? C.textDim : C.text}>
                  {b.text}
                </Txt>
              </View>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
