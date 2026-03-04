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

  const absValues = data.map(d => Math.abs(d.value));
  const maxVal = Math.max(...absValues, 1);
  const barAreaHeight = height - 40;
  const barWidth = Math.min(40, (width - 20) / data.length - 8);

  return (
    <View style={[styles.container, { width, height }]}>
      <View style={styles.barsRow}>
        {data.slice(0, 8).map((item, i) => {
          const barH = (Math.abs(item.value) / maxVal) * barAreaHeight * 0.8;
          const isPositive = item.value >= 0;
          const animVal = animValues[i] || new Animated.Value(1);
          const animHeight = animVal.interpolate({
            inputRange: [0, 1],
            outputRange: [0, barH],
          });

          return (
            <View key={item.label} style={styles.barCol}>
              <Animated.View
                style={[
                  styles.bar,
                  {
                    width: barWidth,
                    height: animHeight,
                    backgroundColor: isPositive ? Colors.win : Colors.loss,
                    borderTopLeftRadius: 6,
                    borderTopRightRadius: 6,
                  },
                ]}
              />
              <Text style={styles.barLabel} numberOfLines={1}>
                {item.label.length > 5 ? item.label.slice(0, 5) : item.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    justifyContent: 'flex-end',
  },
  empty: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 8,
    paddingBottom: 4,
  },
  barCol: {
    alignItems: 'center',
    gap: 4,
  },
  bar: {
    minHeight: 4,
  },
  barLabel: {
    color: Colors.textMuted,
    fontSize: 10,
    maxWidth: 48,
    textAlign: 'center',
  },
});
