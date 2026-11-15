import { Redirect, Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { Platform, Pressable, View, type ViewStyle } from 'react-native';

import { pressFx } from '@/components/motion';
import { Button, Loading, Txt } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { useProfile } from '@/lib/data';
import { sound } from '@/lib/sound';
import { useWidgetSync } from '@/widgets/sync';

// Each tab lights up in its own page's colour.
const TABS = [
  { name: 'index', label: 'Today', sf: 'flame.fill', md: 'local_fire_department', color: C.accent },
  { name: 'history', label: 'History', sf: 'calendar', md: 'calendar_month', color: C.fat },
  { name: 'train', label: 'Train', sf: 'figure.run', md: 'directions_run', color: C.burn },
  { name: 'habits', label: 'Habits', sf: 'checkmark.circle.fill', md: 'task_alt', color: C.habit },
  { name: 'me', label: 'Me', sf: 'person.crop.circle.fill', md: 'account_circle', color: C.protein },
] as const;

type SymbolName = ComponentProps<typeof SymbolView>['name'];

// Web bar: the active tab sits in a soft pill of its colour. The padding keeps it clear of the iPhone home indicator.
const WEB_BAR = {
  flexDirection: 'row',
  backgroundColor: C.bg,
  borderTopWidth: 1,
  borderTopColor: C.border,
  paddingTop: 6,
  paddingBottom: 'max(env(safe-area-inset-bottom), 6px)',
} as unknown as ViewStyle;

function WebTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  return (
    <View style={WEB_BAR}>
      {state.routes.map((route, i) => {
        const tab = TABS.find((t) => t.name === route.name);
        if (!tab) return null;
        const focused = state.index === i;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.label}
            onPress={() => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) navigateToTab(route.key);
            }}
            style={({ pressed }) => [{ flex: 1, alignItems: 'center', gap: 2 }, pressFx(pressed, 0.92)]}>
            <View
              style={{
                width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
                backgroundColor: focused ? tab.color + '26' : 'transparent',
              }}>
              <SymbolView name={{ web: tab.md } as SymbolName} tintColor={focused ? tab.color : C.textDim} size={22} />
            </View>
            <Txt style={{ fontSize: 11, fontWeight: focused ? '700' : '500' }} color={focused ? C.text : C.textDim}>{tab.label}</Txt>
          </Pressable>
        );
      })}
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
        <Txt variant="heading" style={{ textAlign: 'center' }}>Can’t reach your data</Txt>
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
