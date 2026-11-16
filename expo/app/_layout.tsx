import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";

import { GestureHandlerRootView } from "react-native-gesture-handler";
import { LinearGradient } from "expo-linear-gradient";
import { AppProvider } from "@/providers/AppProvider";
import { ThemeProvider, useColors, useIsDark } from "@/providers/ThemeProvider";
import MotionSync from "@/providers/MotionSync";
import { LIGHT_GRADIENT_COLORS } from "@/constants/colors";
import { HEADER_TYPE, MONO_FONTS } from "@/constants/fonts";
import { installCrashNote, showCrashNote } from "@/utils/crashNote";

void SplashScreen.preventAutoHideAsync();
installCrashNote();

const queryClient = new QueryClient();

function RootLayoutNav() {
  const Colors = useColors();
  return (
    <Stack
      screenOptions={{
        headerBackTitle: "Back",
        ...HEADER_TYPE,
        headerStyle: { backgroundColor: Colors.background },
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: Colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="bet-detail" options={{ headerShown: false, presentation: 'transparentModal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="settings" options={{ headerShown: false }} />
      {/* See-through, so the glow that lights the slips runs on up behind the title and the back
          button; and the back button's just its arrow, as the one on Settings is. */}
      <Stack.Screen name="rafters" options={{ title: 'The Rafters', headerTransparent: true, headerStyle: { backgroundColor: 'transparent' }, headerBackButtonDisplayMode: 'minimal' }} />
    </Stack>
  );
}

const DARK_GRADIENT_COLORS: [string, string, string] = ['#0A0E1A', '#0A0E1A', '#0A0E1A'];

function AppShell() {
  const isDark = useIsDark();
  const gradientColors = isDark ? DARK_GRADIENT_COLORS : LIGHT_GRADIENT_COLORS;
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <MotionSync />
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ flex: 1 }}
      >
        <RootLayoutNav />
      </LinearGradient>
    </>
  );
}

export default function RootLayout() {
  // The app's type loads first, so nothing is ever drawn in another face and
  // then jumps; if it can't load, the app goes on without it.
  const [fontsLoaded, fontError] = useFonts(MONO_FONTS);
  // However long the face takes, the app never waits on it more than a moment.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);
  const ready = fontsLoaded || !!fontError || waited;
  useEffect(() => {
    if (!ready) return;
    void SplashScreen.hideAsync();
    showCrashNote();
  }, [ready]);
  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AppProvider>
          <ThemeProvider>
            <AppShell />
          </ThemeProvider>
        </AppProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}
