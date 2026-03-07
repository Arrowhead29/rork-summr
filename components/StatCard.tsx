import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { Colors } from '@/constants/colors';
import GlassCard from '@/components/GlassCard';

interface StatCardProps {
  label: string;
  value: string;
  color?: string;
}

export default React.memo(function StatCard({ label, value, color }: StatCardProps) {
  return (
    <GlassCard style={styles.card}>
      <Text style={[styles.value, color ? { color } : undefined]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </GlassCard>
  );
});

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    gap: 5,
  },
  value: {
    color: Colors.textPrimary,
    fontSize: 19,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
  },
  label: {
    color: Colors.textMuted,
    fontSize: 11,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.6,
    fontWeight: '600' as const,
  },
});
