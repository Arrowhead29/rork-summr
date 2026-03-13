import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Shadows, DarkShadows, DarkGlow, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';

interface StatCardProps {
  label: string;
  value: string;
  color?: string;
}

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    cardGlowWrapper: {
      flex: 1,
      borderRadius: 14,
      backgroundColor: C.card,
      ...DarkGlow,
    },
    card: {
      flex: 1,
      backgroundColor: C.card,
      borderRadius: 14,
      padding: 14,
      alignItems: 'center' as const,
      gap: 4,
      ...(isDark ? { ...DarkShadows.subtle, ...DARK_CARD_BORDER } : Shadows.subtle),
    },
    value: {
      color: C.textPrimary,
      fontSize: 18,
      fontWeight: '700' as const,
    },
    label: {
      color: C.textMuted,
      fontSize: 11,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.5,
    },
  });
}

export default React.memo(function StatCard({ label, value, color }: StatCardProps) {
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  if (isDark) {
    return (
      <View style={styles.cardGlowWrapper}>
        <View style={styles.card}>
          <Text style={[styles.value, color ? { color } : undefined]}>{value}</Text>
          <Text style={styles.label}>{label}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={[styles.value, color ? { color } : undefined]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
});
