import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Shadows } from '@/constants/colors';

interface StatCardProps {
  label: string;
  value: string;
  color?: string;
}

export default React.memo(function StatCard({ label, value, color }: StatCardProps) {
  return (
    <View style={styles.card}>
      <Text style={[styles.value, color ? { color } : undefined]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 4,
    ...Shadows.subtle,
  },
  value: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontWeight: '700' as const,
  },
  label: {
    color: Colors.textMuted,
    fontSize: 11,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
});
