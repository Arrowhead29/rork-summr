import React, { useEffect, useRef, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Animated, PanResponder, Easing } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Circle } from 'react-native-svg';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';

interface DataPoint {
  date: string;
  cumProfit: number;
}

interface LineChartProps {
  data: DataPoint[];
  width: number;
  height: number;
  trackingMode?: 'dollars' | 'units';
  unitSize?: number;
}

function formatAxisValue(val: number, trackingMode?: 'dollars' | 'units', unitSize?: number): string {
  if (trackingMode === 'units') {
    const units = unitSize && unitSize > 0 ? val / unitSize : 0;
    if (Math.abs(units) >= 100) return `${units.toFixed(0)}u`;
    return `${units.toFixed(1)}u`;
  }
  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return `${val.toFixed(0)}`;
}

function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function formatTooltipDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}`;
}

const TOOLTIP_W = 106;
const TOOLTIP_H = 44;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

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
    touchOverlay: {
      backgroundColor: 'transparent',
    },
    yLabel: {
      position: 'absolute',
      color: C.textMuted,
      fontSize: 9,
      textAlign: 'right',
    },
    xLabel: {
      position: 'absolute',
      color: C.textMuted,
      fontSize: 9,
      textAlign: 'center',
    },
    tooltip: {
      position: 'absolute',
      width: TOOLTIP_W,
      height: TOOLTIP_H,
      backgroundColor: C.card,
      borderRadius: 10,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 6,
      justifyContent: 'center',
      alignItems: 'center',
      gap: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 6,
      elevation: 6,
    },
    tooltipDate: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '500' as const,
    },
    tooltipValue: {
      fontSize: 14,
      fontWeight: '700' as const,
    },
  });
}

export default React.memo(function LineChart({ data, width, height, trackingMode, unitSize }: LineChartProps) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const drawAnim = useRef(new Animated.Value(0)).current;
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const findClosestRef = useRef<(x: number) => void>(() => {});
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        if (dismissTimer.current) clearTimeout(dismissTimer.current);
        findClosestRef.current(evt.nativeEvent.locationX);
      },
      onPanResponderMove: (evt) => {
        if (dismissTimer.current) clearTimeout(dismissTimer.current);
        findClosestRef.current(evt.nativeEvent.locationX);
      },
      onPanResponderRelease: () => {
        dismissTimer.current = setTimeout(() => setSelectedIdx(null), 2500);
      },
      onPanResponderTerminate: () => {
        dismissTimer.current = setTimeout(() => setSelectedIdx(null), 2500);
      },
    })
  ).current;

  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
    drawAnim.setValue(0);
    Animated.timing(drawAnim, {
      toValue: 1,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    setSelectedIdx(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  useEffect(() => {
    return () => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
    };
  }, []);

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

  let pathLen = 0;
  for (let i = 1; i < points.length; i++) {
    pathLen += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  const dashLen = pathLen + 2;

  findClosestRef.current = (touchX: number) => {
    if (!points.length) return;
    let closest = 0;
    let minDist = Math.abs(points[0].x - touchX);
    points.forEach((p, i) => {
      const dist = Math.abs(p.x - touchX);
      if (dist < minDist) {
        minDist = dist;
        closest = i;
      }
    });
    setSelectedIdx(closest);
  };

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

  const selPoint = selectedIdx !== null ? points[selectedIdx] : null;
  const selData = selectedIdx !== null ? data[selectedIdx] : null;
  const selIsPositive = selData ? selData.cumProfit >= 0 : true;

  const tooltipLeft = selPoint
    ? Math.max(0, Math.min(width - TOOLTIP_W, selPoint.x - TOOLTIP_W / 2))
    : 0;
  const tooltipTop = selPoint
    ? Math.max(4, selPoint.y - TOOLTIP_H - 10)
    : 0;

  return (
    <View style={{ width, height: height + X_LABEL_H }}>
        <Svg width={width} height={height + X_LABEL_H}>
          <Defs>
            <LinearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={Colors.gradientTeal} />
              <Stop offset="0.5" stopColor={Colors.gradientTeal} />
              <Stop offset="1" stopColor={Colors.gradientOrange} />
            </LinearGradient>
            <LinearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={Colors.gradientTeal} stopOpacity="0.3" />
              <Stop offset="1" stopColor={Colors.gradientTeal} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <AnimatedPath d={areaPath} fill="url(#areaGrad)" opacity={drawAnim} />
          <AnimatedPath
            d={linePath}
            stroke="url(#lineGrad)"
            strokeWidth={2.5}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${dashLen} ${dashLen}`}
            strokeDashoffset={drawAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [dashLen, 0],
            })}
          />
          {selPoint ? (
            <>
              <Circle
                cx={selPoint.x}
                cy={selPoint.y}
                r={10}
                fill={Colors.gradientFuschia}
                opacity={0.2}
              />
              <Circle
                cx={selPoint.x}
                cy={selPoint.y}
                r={5}
                fill={Colors.gradientFuschia}
              />
            </>
          ) : (
            <>
              <AnimatedCircle
                cx={lastPoint.x}
                cy={lastPoint.y}
                r={4}
                fill={isPositive ? Colors.win : Colors.loss}
                opacity={drawAnim}
              />
              <AnimatedCircle
                cx={lastPoint.x}
                cy={lastPoint.y}
                r={7}
                fill={isPositive ? Colors.win : Colors.loss}
                opacity={drawAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 0.3],
                })}
              />
            </>
          )}
        </Svg>

        <View
          style={[StyleSheet.absoluteFillObject, styles.touchOverlay]}
          {...panResponder.panHandlers}
        />

        {yLabels.map(({ val, y }, i) => (
          <Text
            key={i}
            style={[styles.yLabel, { top: y - 7, left: 0, width: Y_LABEL_W - 6 }]}
            numberOfLines={1}
          >
            {formatAxisValue(val, trackingMode, unitSize)}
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

        {selPoint && selData && (
          <View
            style={[
              styles.tooltip,
              {
                left: tooltipLeft,
                top: tooltipTop,
                borderColor: selIsPositive ? Colors.win + '40' : Colors.loss + '40',
              },
            ]}
          >
            <Text style={styles.tooltipDate}>{formatTooltipDate(selData.date)}</Text>
            <Text
              style={[
                styles.tooltipValue,
                { color: selIsPositive ? Colors.win : Colors.loss },
              ]}
            >
              {formatAxisValue(selData.cumProfit, trackingMode, unitSize)}
            </Text>
          </View>
        )}
      </View>
  );
});
