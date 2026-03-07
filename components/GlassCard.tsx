import React from 'react';
import { View, StyleSheet, Platform, ViewStyle } from 'react-native';
import { GlassView } from 'expo-glass-effect';

interface GlassCardProps {
  children?: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  tintColor?: string;
  glassEffectStyle?: 'regular' | 'clear';
}

export default function GlassCard({ children, style, tintColor, glassEffectStyle = 'regular' }: GlassCardProps) {
  if (Platform.OS === 'ios') {
    return (
      <GlassView
        style={[styles.base, style]}
        tintColor={tintColor}
        glassEffectStyle={glassEffectStyle}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        styles.base,
        styles.fallback,
        tintColor ? { backgroundColor: tintColor } : undefined,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  fallback: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
});
