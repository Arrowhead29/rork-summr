import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Circle } from 'react-native-svg';
import { Colors } from '@/constants/colors';

interface DataPoint {
  date: string;
  cumProfit: number;
}

interface LineChartProps {
  data: DataPoint[];
  width: number;
  height: number;
}

export default React.memo(function LineChart({ data, width, height }: LineChartProps) {
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (data.length < 2) {
    return (
      <View style={[styles.empty, { width, height }]}>
        <Animated.Text style={[styles.emptyText, { opacity: fadeAnim }]}>
          Add more bets to see trends
        </Animated.Text>
      </View>
    );
  }

  const padding = { top: 20, right: 20, bottom: 20, left: 20 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const values = data.map(d => d.cumProfit);
  const minVal = Math.min(...values, 0);
  const maxVal = Math.max(...values, 0);
  const range = maxVal - minVal || 1;

  const points = data.map((d, i) => ({
    x: padding.left + (i / (data.length - 1)) * chartW,
    y: padding.top + chartH - ((d.cumProfit - minVal) / range) * chartH,
  }));

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  const areaPath = `${linePath} L ${points[points.length - 1].x} ${padding.top + chartH} L ${points[0].x} ${padding.top + chartH} Z`;

  const lastPoint = points[points.length - 1];
  const isPositive = data[data.length - 1].cumProfit >= 0;

  return (
    <Animated.View style={{ opacity: fadeAnim }}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={Colors.gradientPink} />
            <Stop offset="0.5" stopColor={Colors.gradientOrange} />
            <Stop offset="1" stopColor={Colors.gradientYellow} />
          </LinearGradient>
          <LinearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={Colors.gradientOrange} stopOpacity="0.3" />
            <Stop offset="1" stopColor={Colors.gradientOrange} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Path d={areaPath} fill="url(#areaGrad)" />
        <Path d={linePath} stroke="url(#lineGrad)" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={lastPoint.x} cy={lastPoint.y} r={4} fill={isPositive ? Colors.win : Colors.loss} />
        <Circle cx={lastPoint.x} cy={lastPoint.y} r={7} fill={isPositive ? Colors.win : Colors.loss} opacity={0.3} />
      </Svg>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  empty: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
});
