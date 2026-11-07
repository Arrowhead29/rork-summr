import React, { useMemo, useRef, useEffect } from 'react';
import { Text, StyleSheet, Animated } from 'react-native';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import AnimatedNumber from '@/components/AnimatedNumber';
import LedMeter, { Segment } from '@/components/premium/LedMeter';
import CardFace from '@/components/premium/CardFace';
import { fadeTo, springTo } from '@/constants/motion';

interface StatCardProps {
  label: string;
  /** Numeric value; counts up/down whenever it changes. */
  value: number;
  /** Formats the value for display (e.g. percent or currency). */
  format?: (value: number) => string;
  color?: string;
  staggerDelay?: number;
  /** LED segments lit under the figure (the Dashboard's). */
  meter?: Segment[];
  /** Count up from this when the card lands. */
  countFrom?: number;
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

export default React.memo(function StatCard({ label, value, format, color, staggerDelay = 0, meter, countFrom }: StatCardProps) {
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
        fadeTo(opacity, 1, 260, false),
        springTo(translateY, 0, 'spring', { useNativeDriver: false }),
        springTo(scale, 1, 'spring', { useNativeDriver: false }),
      ]),
    ]).start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View style={[styles.card, { opacity, transform: [{ translateY }, { scale }] }]}>
      <CardFace radius={14} />
      <AnimatedNumber
        style={[styles.value, color ? { color } : undefined]}
        value={value}
        format={format ?? ((v: number) => String(v))}
        countFrom={countFrom}
        startDelay={staggerDelay + 260}
      />
      <Text style={styles.label}>{label}</Text>
      {meter && <LedMeter segments={meter} delay={staggerDelay + 520} />}
    </Animated.View>
  );
});
