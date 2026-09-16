import React, { useEffect, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';

const CHART_COLORS = [
  '#00B2A9',
  '#EF426F',
  '#FF8200',
  '#3FE997',
  '#818CF8',
  '#38BDF8',
  '#FB923C',
  '#A78BFA',
];

const AnimatedSvgCircle = Animated.createAnimatedComponent(SvgCircle);

interface DonutChartProps {
  data: { label: string; count: number }[];
  size: number;
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    container: {
      alignItems: 'center',
      gap: 12,
    },
    empty: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyText: {
      color: C.textMuted,
      fontSize: 13,
    },
    centerLabel: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    centerValue: {
      color: C.textPrimary,
      fontSize: 22,
      fontWeight: '700' as const,
    },
    centerCaption: {
      color: C.textMuted,
      fontSize: 11,
    },
    legend: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 8,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      backgroundColor: C.card,
      borderRadius: 8,
    },
    legendDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    legendLabel: {
      color: C.textSecondary,
      fontSize: 11,
      maxWidth: 70,
    },
    legendCount: {
      color: C.textMuted,
      fontSize: 11,
    },
  });
}

export default React.memo(function DonutChart({ data, size }: DonutChartProps) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 600,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (data.length === 0) {
    return (
      <View style={[styles.empty, { width: size, height: size }]}>
        <Text style={styles.emptyText}>No data yet</Text>
      </View>
    );
  }

  const total = data.reduce((s, d) => s + d.count, 0);
  const radius = (size - 20) / 2;
  const strokeWidth = 16;
  const innerRadius = radius - strokeWidth / 2;
  const circumference = 2 * Math.PI * innerRadius;
  const cx = size / 2;
  const cy = size / 2;

  let cumulativeOffset = 0;

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <SvgCircle
            cx={cx}
            cy={cy}
            r={innerRadius}
            fill="none"
            stroke={Colors.border}
            strokeWidth={strokeWidth}
          />
          {data.map((item, i) => {
            const pct = item.count / total;
            const dashLength = pct * circumference;
            const dashGap = circumference - dashLength;
            const offset = -cumulativeOffset + circumference * 0.25;
            cumulativeOffset += dashLength;

            const segDash = progress.interpolate({
              inputRange: [0, 1],
              outputRange: [`0 ${circumference}`, `${dashLength} ${dashGap}`],
            });

            return (
              <AnimatedSvgCircle
                key={item.label}
                cx={cx}
                cy={cy}
                r={innerRadius}
                fill="none"
                stroke={CHART_COLORS[i % CHART_COLORS.length]}
                strokeWidth={strokeWidth}
                strokeDasharray={segDash}
                strokeDashoffset={offset}
                strokeLinecap="round"
              />
            );
          })}
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.centerLabel]}>
          <Text style={styles.centerValue}>{total.toLocaleString()}</Text>
          <Text style={styles.centerCaption}>bets</Text>
        </View>
      </View>
      <View style={styles.legend}>
        {data.slice(0, 8).map((item, i) => (
          <View key={item.label} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }]} />
            <Text style={styles.legendLabel} numberOfLines={1}>{item.label}</Text>
            <Text style={styles.legendCount}>{item.count.toLocaleString()}</Text>
          </View>
        ))}
      </View>
    </Animated.View>
  );
});
