import React from 'react';
import { Stack } from 'expo-router';
import { useColors } from '@/providers/ThemeProvider';
import { HEADER_TYPE } from '@/constants/fonts';

export default function HistoryLayout() {
  const Colors = useColors();
  return (
    <Stack
      screenOptions={{
        ...HEADER_TYPE,
        headerStyle: { backgroundColor: Colors.background },
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
        headerShown: false,
      }}
    />
  );
}
