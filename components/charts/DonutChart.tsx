import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { Colors } from '@/constants/colors';

const CHART_COLORS = [
  Colors.gradientTeal,
  Colors.gradientFuschia,
  Colors.gradientOrange,
  '#3FE997',
  '#818CF8',
  '#38BDF8',
  '#FB923C',
  '#A78BFA',
];

interface DonutChartProps {
  data: { label: string; count: number }[];
  size: number;
}

export default React.memo(function DonutChart({ data, size }: DonutChartProps) {
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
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

            return (
              <SvgCircle
                key={item.label}
                cx={cx}
                cy={cy}
                r={innerRadius}
                fill="none"
                stroke={CHART_COLORS[i % CHART_COLORS.length]}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dashLength} ${dashGap}`}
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

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: 12,
  },
  empty: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
  centerLabel: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerValue: {
    color: Colors.textPrimary,
    fontSize: 22,
    fontWeight: '700' as const,
  },
  centerCaption: {
    color: Colors.textMuted,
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
    backgroundColor: Colors.card,
    borderRadius: 8,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    color: Colors.textSecondary,
    fontSize: 11,
    maxWidth: 70,
  },
  legendCount: {
    color: Colors.textMuted,
    fontSize: 11,
  },
});
