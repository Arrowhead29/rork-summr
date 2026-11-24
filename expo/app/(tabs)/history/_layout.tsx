import React from 'react';
import { Stack } from 'expo-router';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { HEADER_TYPE } from '@/constants/fonts';

export default function HistoryLayout() {
  const Colors = useColors();
  const isDark = useIsDark();
  return (
    <Stack
      screenOptions={{
        ...HEADER_TYPE,
        // The header's glass in the app's own light or dark. Left alone, it took the
        // navigator's theme, which is always light, so on a dark app the glass behind
        // the gear went pale.
        headerUserInterfaceStyle: isDark ? 'dark' : 'light',
        headerStyle: { backgroundColor: Colors.background },
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
        headerShown: false,
      }}
    />
  );
}
