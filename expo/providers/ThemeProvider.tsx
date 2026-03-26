import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import createContextHook from '@nkzw/create-context-hook';
import { useApp } from '@/providers/AppProvider';
import { DarkColors, LightColors, ColorScheme, DarkShadows, Shadows } from '@/constants/colors';

export const [ThemeProvider, useThemeContext] = createContextHook(() => {
  const { settings } = useApp();
  const systemScheme = useColorScheme();
  const pref = settings.themePreference ?? 'system';
  const isDark = pref === 'system' ? systemScheme === 'dark' : pref === 'dark';
  const colors = isDark ? DarkColors : LightColors;
  return useMemo(() => ({ colors, isDark }), [colors, isDark]);
});

export function useColors(): ColorScheme {
  return useThemeContext().colors;
}

export function useIsDark(): boolean {
  return useThemeContext().isDark;
}

export function useShadows() {
  const isDark = useIsDark();
  return isDark ? DarkShadows : Shadows;
}
