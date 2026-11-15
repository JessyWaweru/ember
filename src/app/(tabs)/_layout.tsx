import { Redirect, Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { Platform, Pressable, View, type ViewStyle } from 'react-native';

import { pressFx } from '@/components/motion';
import { openQuickAdd } from '@/components/quick-add';
import { Button, Icon, Loading, tap, Txt } from '@/components/ui';
import { C, glowShadow, gradient, heatGradient, Space } from '@/constants/theme';
import { useProfile } from '@/lib/data';
import { sound } from '@/lib/sound';
import { useWidgetSync } from '@/widgets/sync';

// Each tab lights up in its own page's colour. "Me" lives behind the avatar on Today.
const TABS = [
  { name: 'index', label: 'Today', sf: 'flame.fill', md: 'local_fire_department', color: C.accent },
  { name: 'history', label: 'History', sf: 'calendar', md: 'calendar_month', color: C.fat },
  { name: 'train', label: 'Train', sf: 'figure.run', md: 'directions_run', color: C.burn },
  { name: 'habits', label: 'Habits', sf: 'checkmark.circle.fill', md: 'task_alt', color: C.habit },
] as const;

type SymbolName = ComponentProps<typeof SymbolView>['name'];

// Web bar: a pill of frosted glass floating over the page, with the "+" at its centre.
// The wrapper keeps it clear of the iPhone home indicator; the fade stops scrolling text clashing with it.
const WRAP = {
  position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 28,
  paddingBottom: 'max(calc(env(safe-area-inset-bottom) - 8px), 12px)',
} as unknown as ViewStyle;
const FROST = { backdropFilter: 'blur(22px) saturate(1.7)', WebkitBackdropFilter: 'blur(22px) saturate(1.7)' } as unknown as ViewStyle;

function WebTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const tab = (name: string) => {
    const i = state.routes.findIndex((r) => r.name === name);
    const route = state.routes[i];
    const t = TABS.find((x) => x.name === name);
    if (!route || !t) return null;
    const focused = state.index === i;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={t.label}
        onPress={() => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !e.defaultPrevented) navigateToTab(route.key);
        }}
        style={({ pressed }) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, height: '100%' }, pressFx(pressed, 0.9)]}>
        <SymbolView name={{ web: t.md } as SymbolName} tintColor={focused ? t.color : C.textDim} size={23} />
        <Txt style={{ fontSize: 10.5, fontWeight: focused ? '800' : '600', letterSpacing: 0.1 }} color={focused ? C.text : C.textDim}>{t.label}</Txt>
        {/* a small lit bead under the tab you're on */}
        <View
          style={[
            { position: 'absolute', bottom: 5, width: 4, height: 4, borderRadius: 2, backgroundColor: focused ? t.color : 'transparent' },
            focused && glowShadow(t.color, 6, 1),
          ]}
        />
      </Pressable>
    );
  };

  return (
    <View pointerEvents="box-none" style={[WRAP, gradient(`linear-gradient(180deg, rgba(11,11,13,0) 0%, rgba(11,11,13,0.92) 62%)`)]}>
      <View
        style={[
          {
            flexDirection: 'row', alignItems: 'center', height: 66, borderRadius: 33, paddingHorizontal: 6,
            backgroundColor: 'rgba(24,24,29,0.72)', borderWidth: 1, borderColor: C.lineStrong,
            shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 24, shadowOffset: { width: 0, height: 10 },
          },
          FROST,
        ]}>
        {tab('index')}
        {tab('history')}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quick add"
          onPress={() => (tap(), openQuickAdd())}
          style={({ pressed }) => [
            { width: 54, height: 54, borderRadius: 27, marginHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
            heatGradient(140),
            glowShadow(C.accent, 14, 0.6),
            pressFx(pressed, 0.9),
          ]}>
          <Icon name="plus" size={26} color={C.ink} />
        </Pressable>
        {tab('train')}
        {tab('habits')}
      </View>
    </View>
  );
}

// On web, native tabs render as a top bar; a JS bottom bar feels right in an installed iPhone web app.
function WebTabs() {
  return (
    <Tabs
      tabBar={(props) => <WebTabBar {...props} />}
      screenListeners={{ tabPress: () => sound.tick() }}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />)}
    </Tabs>
  );
}

export default function TabsLayout() {
  const profile = useProfile();
  useWidgetSync();

  if (profile.isPending) return <Loading />;
  // No profile usually means no signal. Say so and offer a retry rather than showing a broken app.
  if (!profile.data) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: Space.xl, gap: Space.md }}>
        <Txt style={{ fontSize: 40 }}>📡</Txt>
        <Txt variant="title" style={{ textAlign: 'center' }}>Can’t reach your data</Txt>
        <Txt color={C.textDim} style={{ textAlign: 'center' }}>
          Check your connection and try again. Everything you’ve logged is safe in your account.
        </Txt>
        <Button title="Try again" onPress={() => profile.refetch()} loading={profile.isFetching} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }
  if (!profile.data.onboarded) return <Redirect href="/onboarding" />;
  if (Platform.OS === 'web') return <WebTabs />;

  return (
    <NativeTabs backgroundColor={C.bg} indicatorColor={C.accentSoft} tintColor={C.accent} labelStyle={{ selected: { color: C.text } }}>
      {TABS.map((t) => (
        <NativeTabs.Trigger key={t.name} name={t.name}>
          <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={t.sf} md={t.md} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
