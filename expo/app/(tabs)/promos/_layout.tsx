import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { useColors } from '@/providers/ThemeProvider';
import { HEADER_TYPE } from '@/constants/fonts';
import SettingsButton from '@/components/SettingsButton';

export default function PromosLayout() {
  const Colors = useColors();
  return (
    <Stack
      screenOptions={{
        ...HEADER_TYPE,
        headerStyle: { backgroundColor: Colors.background },
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
        headerRight: () => <SettingsButton />,
        headerBackground: () => (
          <View style={{ flex: 1, backgroundColor: Colors.background, borderBottomWidth: 0.5, borderBottomColor: Colors.tabBarBorder }} />
        ),
      }}
    />
  );
}
