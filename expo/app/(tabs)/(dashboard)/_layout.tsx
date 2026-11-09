import React from 'react';
import { Stack } from 'expo-router';
import { useColors } from '@/providers/ThemeProvider';
import { HEADER_TYPE } from '@/constants/fonts';
import SettingsButton from '@/components/SettingsButton';

export default function DashboardLayout() {
  const Colors = useColors();
  return (
    <Stack
      screenOptions={{
        ...HEADER_TYPE,
        // See-through, so the screen's glow runs on up behind the logo and the gear.
        headerTransparent: true,
        headerStyle: { backgroundColor: 'transparent' },
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
        headerRight: () => <SettingsButton />,
      }}
    />
  );
}
