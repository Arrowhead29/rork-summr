import React from 'react';
import { Stack } from 'expo-router';
import { Colors } from '@/constants/colors';

export default function HistoryLayout() {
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
