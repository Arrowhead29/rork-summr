import React, { useMemo, useRef, useEffect } from 'react';
import { Text, StyleSheet, Animated } from 'react-native';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import AnimatedNumber from '@/components/AnimatedNumber';

interface StatCardProps {
  label: string;
  /** Numeric value; counts up/down whenever it changes. */
  value: number;
  /** Formats the value for display (e.g. percent or currency). */
  format?: (value: number) => string;
  color?: string;
  staggerDelay?: number;
}

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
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

export default React.memo(function StatCard({ label, value, format, color, staggerDelay = 0 }: StatCardProps) {
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(14)).current;
  const scale = useRef(new Animated.Value(0.94)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(staggerDelay),
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, tension: 70, friction: 10, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, tension: 70, friction: 10, useNativeDriver: true }),
      ]),
    ]).start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View style={[styles.card, { opacity, transform: [{ translateY }, { scale }] }]}>
      <AnimatedNumber
        style={[styles.value, color ? { color } : undefined]}
        value={value}
        format={format ?? ((v: number) => String(v))}
      />
      <Text style={styles.label}>{label}</Text>
    </Animated.View>
  );
});
