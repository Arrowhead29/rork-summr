import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import { useWindowDimensions } from "react-native";
import { MAX_TEXT_SCALE } from "@/components/MonoText";

import { GestureHandlerRootView } from "react-native-gesture-handler";
import { LinearGradient } from "expo-linear-gradient";
import { AppProvider, useApp } from "@/providers/AppProvider";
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
  const isDark = useIsDark();
  // The phone's Larger Text setting, as far as the app follows it. When it
  // changes, React Native (0.81) redraws text at the new size but keeps each
  // piece's old measurements until something else changes it, so text clips.
  // Laying everything out afresh at the new size puts that right; it's rare
  // enough that starting back at the first tab doesn't matter.
  const { fontScale } = useWindowDimensions();
  const textScale = Math.min(fontScale || 1, MAX_TEXT_SCALE).toFixed(2);
  return (
    <Stack
      key={textScale}
      screenOptions={{
        headerBackTitle: "Back",
        ...HEADER_TYPE,
        // The header's glass in the app's own light or dark. Left alone, it took the
        // navigator's theme, which is always light, so on a dark app the glass behind
        // the gear went pale.
        headerUserInterfaceStyle: isDark ? 'dark' : 'light',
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
      {/* See-through, so the glow that lights the slips runs on up behind the title and its
          keys (the screen sets those: a back arrow, as on Settings, and the eye). */}
      <Stack.Screen name="rafters" options={{ title: 'The Rafters', headerTransparent: true, headerStyle: { backgroundColor: 'transparent' } }} />
    </Stack>
  );
}

const DARK_GRADIENT_COLORS: [string, string, string] = ['#0A0E1A', '#0A0E1A', '#0A0E1A'];

/**
 * The splash stays up until the saved settings are in, so the first thing drawn
 * is the app as it was left (its theme, its tab, and never onboarding again).
 * However long that takes, it never waits more than a moment.
 */
function HideSplashWhenReady() {
  const { settingsLoading } = useApp();
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), 2500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (settingsLoading && !late) return;
    void SplashScreen.hideAsync();
  }, [settingsLoading, late]);
  return null;
}

function AppShell() {
  const isDark = useIsDark();
  const gradientColors = isDark ? DARK_GRADIENT_COLORS : LIGHT_GRADIENT_COLORS;
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <HideSplashWhenReady />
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
