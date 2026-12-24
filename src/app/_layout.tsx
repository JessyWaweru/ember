import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { DialogHost } from '@/components/dialog';
import { EmberGate } from '@/components/ember-gate';
import { EmberLoader } from '@/components/ember-loader';
import { QuickAddHost } from '@/components/quick-add';
import { ToastHost } from '@/components/toast';
import { C, Fonts } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 2 } },
});

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, primary: C.accent, text: C.text, border: C.border },
};

const sheet = {
  presentation: 'formSheet' as const,
  sheetGrabberVisible: true,
  sheetAllowedDetents: [0.92],
  headerShown: false,
};

// On web the stack header ignores the iPhone notch, so detail pages draw their own back button (see Screen's `back`).
const detailHeader = {
  headerShown: Platform.OS !== 'web',
  title: '',
  headerTransparent: true,
  headerTintColor: C.text,
};

// The app's two typefaces, trimmed to Latin characters and bundled (assets/fonts), so nothing loads from elsewhere.
// Each family registers its weights under one name, so a style's fontWeight picks the right cut.
const FONTS = [
  {
    fontFamily: Fonts.display,
    fontDefinitions: [
      { path: require('../../assets/fonts/Unbounded-500Medium.ttf'), weight: 500 },
      { path: require('../../assets/fonts/Unbounded-700Bold.ttf'), weight: 700 },
    ],
  },
  {
    fontFamily: Fonts.body,
    fontDefinitions: [
      { path: require('../../assets/fonts/PlusJakartaSans-500Medium.ttf'), weight: 500 },
      { path: require('../../assets/fonts/PlusJakartaSans-600SemiBold.ttf'), weight: 600 },
      { path: require('../../assets/fonts/PlusJakartaSans-700Bold.ttf'), weight: 700 },
      { path: require('../../assets/fonts/PlusJakartaSans-800ExtraBold.ttf'), weight: 800 },
    ],
  },
];

function RootStack() {
  const { session, loading: authLoading } = useAuth();
  // If a font fails to load the app still opens, in the system font.
  const [fontsReady, fontError] = useFonts(FONTS);
  const loading = authLoading || !(fontsReady || fontError);
  const userId = session?.user.id;
  // Each launch opens on the ember gate; the app loads underneath while it waits to be thrown.
  const [lit, setLit] = useState(false);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // Web: React is running, so the HTML pre-loader (+html.tsx) hands over to EmberLoader, which looks the same.
  useEffect(() => {
    if (Platform.OS === 'web') document.getElementById('boot')?.remove();
  }, []);

  // Drop cached data on sign-out / account switch, so nothing leaks between accounts.
  // Only when a previous user existed: clearing on first sign-in would orphan the initial queries.
  const prevUserId = useRef(userId);
  useEffect(() => {
    if (prevUserId.current && prevUserId.current !== userId) queryClient.clear();
    prevUserId.current = userId;
  }, [userId]);

  if (loading) return <EmberLoader />;

  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
          <Stack.Screen name="add-meal" options={sheet} />
          <Stack.Screen name="log-workout" options={sheet} />
          <Stack.Screen name="habit-edit" options={sheet} />
          <Stack.Screen name="weight" options={sheet} />
          <Stack.Screen name="goals" options={sheet} />
          <Stack.Screen name="habit-pause" options={sheet} />
          <Stack.Screen name="me" options={detailHeader} />
          <Stack.Screen name="widgets" options={detailHeader} />
          <Stack.Screen name="habit/[id]" options={detailHeader} />
          <Stack.Screen name="habits-stats" options={detailHeader} />
          <Stack.Screen name="habits-manage" options={detailHeader} />
          <Stack.Screen name="exercise/[id]" options={detailHeader} />
        </Stack.Protected>
      </Stack>
      {lit ? null : <EmberGate onDone={() => setLit(true)} />}
    </>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
          <RootStack />
          <QuickAddHost />
          <ToastHost />
          <DialogHost />
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
