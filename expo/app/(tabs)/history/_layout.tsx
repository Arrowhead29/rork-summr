import React from 'react';
import { Stack } from 'expo-router';
import { useColors } from '@/providers/ThemeProvider';

export default function HistoryLayout() {
  const Colors = useColors();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: Colors.background },
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
        headerShown: false,
      }}
    />
  );
}
