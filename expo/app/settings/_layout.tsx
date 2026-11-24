import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Stack } from 'expo-router';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { HEADER_TYPE } from '@/constants/fonts';
import { COLUMN_MAX, EDGE } from '@/components/premium/usePanes';

export default function SettingsLayout() {
  const Colors = useColors();
  const isDark = useIsDark();
  // Settings stays a phone's width: on the open Duo, a column in the middle.
  const { width } = useWindowDimensions();
  const side = Math.max(0, Math.floor((width - COLUMN_MAX - EDGE * 2) / 2));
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
        contentStyle: { backgroundColor: Colors.background, paddingHorizontal: side },
        headerBackground: () => (
          <View style={{ flex: 1, backgroundColor: Colors.background, borderBottomWidth: 0.5, borderBottomColor: Colors.tabBarBorder }} />
        ),
      }}
    />
  );
}
