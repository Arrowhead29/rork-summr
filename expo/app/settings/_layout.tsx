import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Stack } from 'expo-router';
import { useColors } from '@/providers/ThemeProvider';
import { HEADER_TYPE } from '@/constants/fonts';
import { COLUMN_MAX, EDGE } from '@/components/premium/usePanes';

export default function SettingsLayout() {
  const Colors = useColors();
  // Settings stays a phone's width: on the open Duo, a column in the middle.
  const { width } = useWindowDimensions();
  const side = Math.max(0, Math.floor((width - COLUMN_MAX - EDGE * 2) / 2));
  return (
    <Stack
      screenOptions={{
        ...HEADER_TYPE,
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
