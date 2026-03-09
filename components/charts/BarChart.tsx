import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { Colors } from '@/constants/colors';

interface BarData {
  label: string;
  value: number;
}

interface BarChartProps {
  data: BarData[];
  width: number;
  height: number;
}

function formatAxisValue(val: number): string {
  if (Math.abs(val) >= 1000) return `$${(val / 1000).toFixed(1)}k`;
  return `$${val.toFixed(0)}`;
}

export default React.memo(function BarChart({ data, width, height }: BarChartProps) {
  const animValues = useRef(data.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    animValues.forEach(v => v.setValue(0));
    Animated.stagger(
      60,
      animValues.slice(0, data.length).map(v =>
        Animated.timing(v, {
          toValue: 1,
          duration: 400,
          useNativeDriver: false,
        })
      )
    ).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (data.length === 0) {
    return (
      <View style={[styles.empty, { width, height }]}>
        <Text style={styles.emptyText}>No data yet</Text>
      </View>
    );
  }

  const Y_LABEL_W = 44;
  const X_LABEL_H = 20;
  const barAreaHeight = height - X_LABEL_H;
  const barWidth = Math.min(36, (width - Y_LABEL_W - 20) / data.length - 8);

  const absValues = data.map(d => Math.abs(d.value));
  const maxVal = Math.max(...absValues, 1);

  const yStepCount = 3;
  const yLabels: { val: number }[] = [];
  for (let i = 0; i <= yStepCount; i++) {
    yLabels.push({ val: maxVal * (i / yStepCount) });
  }

  return (
    <View style={{ width, height: height + X_LABEL_H }}>
      <View style={[styles.chartArea, { height: barAreaHeight }]}>
        <View style={styles.yAxisLabels}>
          {[...yLabels].reverse().map(({ val }, i) => (
            <Text key={i} style={[styles.yLabel, { width: Y_LABEL_W - 6 }]} numberOfLines={1}>
              {formatAxisValue(val)}
            </Text>
          ))}
        </View>

        <View style={[styles.barsRow, { height: barAreaHeight }]}>
          {data.slice(0, 8).map((item, i) => {
            const barH = (Math.abs(item.value) / maxVal) * (barAreaHeight * 0.8);
            const isPositive = item.value >= 0;
            const animVal = animValues[i] || new Animated.Value(1);
            const animHeight = animVal.interpolate({
              inputRange: [0, 1],
              outputRange: [0, barH],
            });

            return (
              <View key={item.label} style={styles.barCol}>
                <View style={styles.barWrapper}>
                  <Animated.View
                    style={[
                      styles.bar,
                      {
                        width: barWidth,
                        height: animHeight,
                        backgroundColor: isPositive ? Colors.win : Colors.loss,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.barLabel} numberOfLines={1}>
                  {item.label.length > 5 ? item.label.slice(0, 5) : item.label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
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
  chartArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  yAxisLabels: {
    width: 44,
    height: '100%',
    justifyContent: 'space-between',
    paddingBottom: 20,
    paddingTop: 4,
  },
  yLabel: {
    color: Colors.textMuted,
    fontSize: 9,
    textAlign: 'right',
    paddingRight: 6,
  },
  barsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 8,
    paddingBottom: 20,
  },
  barCol: {
    alignItems: 'center',
    gap: 4,
  },
  barWrapper: {
    justifyContent: 'flex-end',
  },
  bar: {
    minHeight: 4,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  barLabel: {
    color: Colors.textMuted,
    fontSize: 10,
    maxWidth: 48,
    textAlign: 'center',
  },
});
