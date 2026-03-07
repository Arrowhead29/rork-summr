import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { Colors } from '@/constants/colors';
import AppBackground from '@/components/AppBackground';
import GlassCard from '@/components/GlassCard';

export default function PromosScreen() {
  return (
    <AppBackground>
      <Stack.Screen options={{ title: 'Promos', headerShown: true }} />
      <View style={styles.center}>
        <GlassCard style={styles.card}>
          <Text style={styles.emoji}>🎁</Text>
          <Text style={styles.title}>Promos</Text>
          <Text style={styles.subtitle}>Sportsbook promotions coming soon</Text>
        </GlassCard>
      </View>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    padding: 40,
    borderRadius: 24,
    alignItems: 'center',
    gap: 12,
  },
  emoji: {
    fontSize: 48,
    marginBottom: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
