import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { C, glowShadow, gradient, heatGradient, Space } from '@/constants/theme';

import { pressFx } from './motion';
import { BottomSheet } from './sheet';
import { Icon, IconTile, Row, tap, Txt, type IconName } from './ui';

// The "+" in the middle of the tab bar: everything you might want to log, one tap away from any tab.

let open: (() => void) | null = null;
export const openQuickAdd = () => open?.();

function Tile({ icon, title, detail, lit, onPress }: { icon: IconName; title: string; detail: string; lit?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        { flex: 1, borderRadius: 20, padding: Space.lg, gap: Space.md, minHeight: 124, justifyContent: 'space-between', borderWidth: 1 },
        lit
          ? [heatGradient(140), { borderColor: 'rgba(255,255,255,0.25)' }, glowShadow(C.accent, 18, 0.45)]
          : [{ backgroundColor: C.glassHigh, borderColor: C.line }, gradient(`linear-gradient(150deg, ${C.accent}26 0%, rgba(255,255,255,0) 60%)`)],
        pressFx(pressed, 0.96),
      ]}>
      <Icon name={icon} size={26} color={lit ? C.ink : C.accent} />
      <View style={{ gap: 2 }}>
        <Txt variant="label" color={lit ? C.ink : C.text} style={{ fontWeight: '800' }}>{title}</Txt>
        <Txt variant="caption" color={lit ? 'rgba(20,10,5,0.7)' : C.textDim}>{detail}</Txt>
      </View>
    </Pressable>
  );
}

function Line({ icon, color, title, detail, onPress }: { icon: IconName; color: string; title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ paddingVertical: Space.sm }, pressFx(pressed, 0.98)]}>
      <Row gap={Space.md}>
        <IconTile icon={icon} color={color} />
        <View style={{ flex: 1, gap: 1 }}>
          <Txt style={{ fontWeight: '700' }}>{title}</Txt>
          <Txt variant="caption" color={C.textDim}>{detail}</Txt>
        </View>
        <Icon name="chevronRight" size={14} color={C.textFaint} />
      </Row>
    </Pressable>
  );
}

/** Mount once at the root. */
export function QuickAddHost() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    open = () => setVisible(true);
    return () => {
      open = null;
    };
  }, []);

  const go = (href: Href) => () => {
    tap();
    setVisible(false);
    router.push(href);
  };

  return (
    <BottomSheet visible={visible} onClose={() => setVisible(false)}>
      <Txt variant="kicker" color={C.textDim} style={{ textAlign: 'center', paddingTop: Space.xs }}>Quick add</Txt>
      <Row gap={Space.md}>
        <Tile lit icon="food" title="Log food" detail="Type it, or pick a recent" onPress={go('/add-meal')} />
        <Tile icon="camera" title="Snap a meal" detail="Photo → calories" onPress={go({ pathname: '/add-meal', params: { tab: 'photo' } })} />
      </Row>
      <View>
        <Line icon="search" color={C.carbs} title="Search foods" detail="Everyday foods and branded products" onPress={go({ pathname: '/add-meal', params: { tab: 'search' } })} />
        <Line icon="dumbbell" color={C.burn} title="Log workout" detail="Sets, distance or time" onPress={go('/log-workout')} />
        <Line icon="scale" color={C.fat} title="Log weight" detail="Today, or a day you missed" onPress={go('/weight')} />
        <Line icon="habit" color={C.habit} title="New habit" detail="Build one, or quit one" onPress={go('/habit-edit')} />
      </View>
    </BottomSheet>
  );
}
