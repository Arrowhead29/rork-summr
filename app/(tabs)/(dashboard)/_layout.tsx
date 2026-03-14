import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { useColors } from '@/providers/ThemeProvider';

export default function DashboardLayout() {
  const Colors = useColors();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: Colors.background },
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
        headerBackground: () => (
          <View style={{ flex: 1, backgroundColor: Colors.background, borderBottomWidth: 0.5, borderBottomColor: Colors.tabBarBorder }} />
        ),
      }}
    />
  );
}
