import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, View, type AlertButton } from 'react-native';

import { C, Space } from '@/constants/theme';

import { pressFx } from './motion';
import { BottomSheet } from './sheet';
import { Txt } from './ui';

// React Native's Alert.alert silently does nothing on web, so every alert in the app goes
// through dialog(): native alerts on iOS/Android, an in-app sheet on web.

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

  const close = (b?: AlertButton) => {
    setReq(null);
    b?.onPress?.();
  };
  // Tapping outside picks Cancel; a plain notice (one button) just closes.
  const cancel = req?.buttons.find((b) => b.style === 'cancel') ?? (req?.buttons.length === 1 ? req.buttons[0] : undefined);

  return (
    <BottomSheet visible={!!req} onClose={() => close(cancel)}>
      {req ? (
        <>
          <View style={{ gap: Space.xs, paddingVertical: Space.xs }}>
            <Txt variant="title" style={{ textAlign: 'center', fontSize: 18 }}>{req.title}</Txt>
            {req.message ? <Txt color={C.textDim} style={{ textAlign: 'center' }}>{req.message}</Txt> : null}
          </View>
          <View style={{ gap: Space.sm }}>
            {req.buttons.map((b) => (
              <Pressable
                key={b.text}
                accessibilityRole="button"
                onPress={() => close(b)}
                style={({ pressed }) => [
                  {
                    borderRadius: 16, paddingVertical: Space.md + 3, alignItems: 'center', borderWidth: 1,
                    backgroundColor: b.style === 'destructive' ? C.danger + '22' : b.style === 'cancel' ? 'transparent' : C.glassHigh,
                    borderColor: b.style === 'destructive' ? C.danger + '44' : b.style === 'cancel' ? 'transparent' : C.line,
                  },
                  pressFx(pressed),
                ]}>
                <Txt
                  style={{ fontWeight: b.style === 'cancel' ? '600' : '700' }}
                  color={b.style === 'destructive' ? C.danger : b.style === 'cancel' ? C.textDim : C.text}>
                  {b.text}
                </Txt>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </BottomSheet>
  );
}
