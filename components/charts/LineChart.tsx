import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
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

function formatAxisValue(val: number): string {
  if (Math.abs(val) >= 1000) return `$${(val / 1000).toFixed(1)}k`;
  return `$${val.toFixed(0)}`;
}

function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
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

  const Y_LABEL_W = 44;
  const X_LABEL_H = 20;
  const padding = { top: 16, right: 12, bottom: X_LABEL_H, left: Y_LABEL_W };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const values = data.map(d => d.cumProfit);
  const minVal = Math.min(...values, 0);
  const maxVal = Math.max(...values, 0);
  const range = maxVal - minVal || 1;

  const toX = (i: number) => padding.left + (i / (data.length - 1)) * chartW;
  const toY = (v: number) => padding.top + chartH - ((v - minVal) / range) * chartH;

  const points = data.map((d, i) => ({ x: toX(i), y: toY(d.cumProfit) }));

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${padding.top + chartH} L ${points[0].x} ${padding.top + chartH} Z`;

  const lastPoint = points[points.length - 1];
  const isPositive = data[data.length - 1].cumProfit >= 0;

  const ySteps = 3;
  const yLabels: { val: number; y: number }[] = [];
  for (let i = 0; i <= ySteps; i++) {
    const val = minVal + (range / ySteps) * i;
    yLabels.push({ val, y: toY(val) });
  }

  const xLabelIndices: number[] = [];
  const maxXLabels = Math.min(4, data.length);
  for (let i = 0; i < maxXLabels; i++) {
    xLabelIndices.push(Math.round((i / (maxXLabels - 1)) * (data.length - 1)));
  }

  return (
    <Animated.View style={{ opacity: fadeAnim }}>
      <View style={{ width, height: height + X_LABEL_H }}>
        <Svg width={width} height={height + X_LABEL_H}>
          <Defs>
            <LinearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={Colors.gradientPink} />
              <Stop offset="0.5" stopColor={Colors.gradientPink} />
              <Stop offset="1" stopColor={Colors.gradientYellow} />
            </LinearGradient>
            <LinearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={Colors.gradientPink} stopOpacity="0.3" />
              <Stop offset="1" stopColor={Colors.gradientPink} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Path d={areaPath} fill="url(#areaGrad)" />
          <Path d={linePath} stroke="url(#lineGrad)" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={lastPoint.x} cy={lastPoint.y} r={4} fill={isPositive ? Colors.win : Colors.loss} />
          <Circle cx={lastPoint.x} cy={lastPoint.y} r={7} fill={isPositive ? Colors.win : Colors.loss} opacity={0.3} />
        </Svg>

        {yLabels.map(({ val, y }, i) => (
          <Text
            key={i}
            style={[styles.yLabel, { top: y - 7, left: 0, width: Y_LABEL_W - 6 }]}
            numberOfLines={1}
          >
            {formatAxisValue(val)}
          </Text>
        ))}

        {xLabelIndices.map((idx, i) => {
          const x = toX(idx);
          return (
            <Text
              key={i}
              style={[styles.xLabel, { left: x - 18, top: height - 2, width: 36 }]}
              numberOfLines={1}
            >
              {formatShortDate(data[idx].date)}
            </Text>
          );
        })}
      </View>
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
  yLabel: {
    position: 'absolute',
    color: Colors.textMuted,
    fontSize: 9,
    textAlign: 'right',
  },
  xLabel: {
    position: 'absolute',
    color: Colors.textMuted,
    fontSize: 9,
    textAlign: 'center',
  },
});
