import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Shadows, ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';

interface StatCardProps {
  label: string;
  value: string;
  color?: string;
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    card: {
      flex: 1,
      backgroundColor: C.card,
      borderRadius: 14,
      padding: 14,
      alignItems: 'center',
      gap: 4,
      ...Shadows.subtle,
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
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  return (
    <View style={styles.card}>
      <Text style={[styles.value, color ? { color } : undefined]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
});
