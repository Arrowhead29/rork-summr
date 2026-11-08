import React from 'react';
import { Stack } from 'expo-router';
import { useColors } from '@/providers/ThemeProvider';
import { HEADER_TYPE } from '@/constants/fonts';
import SettingsButton from '@/components/SettingsButton';
import { GlowHeader } from '@/components/premium/LitBackground';

export default function DashboardLayout() {
  const Colors = useColors();
  return (
    <Stack
      screenOptions={{
        ...HEADER_TYPE,
        headerStyle: { backgroundColor: Colors.background },
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
        headerRight: () => <SettingsButton />,
        headerBackground: () => <GlowHeader id="dash-hdr" bg={Colors.background} line={Colors.tabBarBorder} />,
      }}
    />
  );
}
