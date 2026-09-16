import React, { useEffect, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';

interface BarData {
  label: string;
  value: number;
}

interface BarChartProps {
  data: BarData[];
  width: number;
  height: number;
  trackingMode?: 'dollars' | 'units';
  unitSize?: number;
}

function formatBarValue(val: number, trackingMode?: 'dollars' | 'units', unitSize?: number): string {
  if (trackingMode === 'units') {
    const units = unitSize && unitSize > 0 ? val / unitSize : 0;
    if (Math.abs(units) >= 100) return `${units.toFixed(0)}u`;
    if (Math.abs(units) >= 10) return `${units.toFixed(1)}u`;
    return `${units.toFixed(2)}u`;
  }
  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
  if (Math.abs(val) >= 100) return `${val.toFixed(0)}`;
  return `${val.toFixed(1)}`;
}

const VALUE_LABEL_H = 18;
const X_LABEL_H = 20;

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    empty: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyText: {
      color: C.textMuted,
      fontSize: 13,
    },
    barsRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'center',
      gap: 4,
      paddingBottom: X_LABEL_H,
    },
    barCol: {
      alignItems: 'center',
    },
    barWrapper: {
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    valueLabel: {
      position: 'absolute',
      fontSize: 8,
      fontWeight: '600' as const,
      textAlign: 'center',
      width: 44,
      height: VALUE_LABEL_H,
    },
    bar: {
      minHeight: 4,
      borderTopLeftRadius: 6,
      borderTopRightRadius: 6,
    },
    barLabel: {
      color: C.textMuted,
      fontSize: 9,
      maxWidth: 40,
      textAlign: 'center',
      marginTop: 4,
    },
  });
}

export default React.memo(function BarChart({ data, width, height, trackingMode, unitSize }: BarChartProps) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const animValues = useRef(data.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    animValues.forEach(v => v.setValue(0));
    Animated.stagger(
      60,
      animValues.slice(0, data.length).map(v =>
        Animated.timing(v, {
          toValue: 1,
          duration: 550,
          easing: Easing.out(Easing.cubic),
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

  const barAreaHeight = height - X_LABEL_H - VALUE_LABEL_H;
  const barCount = Math.min(data.length, 10);
  const barWidth = Math.min(36, (width - 32) / barCount - 4);

  const absValues = data.map(d => Math.abs(d.value));
  const maxVal = Math.max(...absValues, 1);

  return (
    <View style={{ width, height }}>
      <View style={styles.barsRow}>
        {data.slice(0, 10).map((item, i) => {
          const barH = Math.max(4, (Math.abs(item.value) / maxVal) * barAreaHeight);
          const isPositive = item.value >= 0;
          const animVal = animValues[i] || new Animated.Value(1);

          const animHeight = animVal.interpolate({
            inputRange: [0, 1],
            outputRange: [0, barH],
          });

          const animLabelBottom = animVal.interpolate({
            inputRange: [0, 1],
            outputRange: [0, barH + 2],
          });

          return (
            <View key={item.label} style={styles.barCol}>
              <View style={[styles.barWrapper, { height: barAreaHeight }]}>
                <Animated.Text
                  style={[
                    styles.valueLabel,
                    {
                      color: isPositive ? Colors.win : Colors.loss,
                      bottom: animLabelBottom,
                      opacity: animVal,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {formatBarValue(item.value, trackingMode, unitSize)}
                </Animated.Text>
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
                {item.label.length > 4 ? item.label.slice(0, 4) : item.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
});
