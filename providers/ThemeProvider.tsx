import { useMemo } from 'react';
import createContextHook from '@nkzw/create-context-hook';
import { useApp } from '@/providers/AppProvider';
import { DarkColors, LightColors, ColorScheme } from '@/constants/colors';

export const [ThemeProvider, useThemeContext] = createContextHook(() => {
  const { settings } = useApp();
  const isDark = settings.themePreference !== 'light';
  const colors = isDark ? DarkColors : LightColors;
  return useMemo(() => ({ colors, isDark }), [colors, isDark]);
});

export function useColors(): ColorScheme {
  return useThemeContext().colors;
}

export function useIsDark(): boolean {
  return useThemeContext().isDark;
}
