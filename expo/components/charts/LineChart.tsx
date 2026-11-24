import React, { useEffect, useRef, useState, useMemo } from 'react';
import { View, StyleSheet, Animated, PanResponder, Easing } from 'react-native';
import { Text, AnimatedText } from '@/components/MonoText';
import Svg, { Path, Defs, LinearGradient, Stop, Circle, Line, ClipPath, Rect } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { formatCurrency, formatNumber, formatUnits, parseLocalDayKey } from '@/utils/calculations';
import { LOOPS_OFF, motionReduced } from '@/constants/motion';
import SegmentKeys from '@/components/premium/SegmentKeys';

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
  /** The Dashboard's: a slower draw with a glow under the line, and a slow ping at its end. */
  draw?: boolean;
  /** Changed, the line draws itself again (back from another tab). */
  replayKey?: number;
}

type RangeKey = '1M' | '3M' | '6M' | 'YTD' | 'ALL';

const RANGES: { key: RangeKey; label: string }[] = [
  { key: '1M', label: '1M' },
  { key: '3M', label: '3M' },
  { key: '6M', label: '6M' },
  { key: 'YTD', label: 'YTD' },
  { key: 'ALL', label: 'All' },
];

/** Start of the window, or null for all time. Calendar months, not 30-day blocks. */
function rangeCutoff(key: RangeKey): Date | null {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (key === 'YTD') return new Date(now.getFullYear(), 0, 1);
  if (key === 'ALL') return null;
  const months = key === '1M' ? 1 : key === '3M' ? 3 : 6;
  // setMonth overflows when today's day-of-month doesn't exist in the target
  // month — on 31 March, "1 month back" becomes 31 February, which normalizes
  // forward to 3 March and silently shortens the window. Clamp to the last day
  // of the target month instead.
  const targetYear = startOfToday.getFullYear();
  const targetMonth = startOfToday.getMonth() - months;
  const lastDayOfTarget = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(
    targetYear,
    targetMonth,
    Math.min(startOfToday.getDate(), lastDayOfTarget)
  );
}

function formatAxisValue(val: number, trackingMode?: 'dollars' | 'units', unitSize?: number): string {
  if (trackingMode === 'units') {
    const units = unitSize && unitSize > 0 ? val / unitSize : 0;
    if (Math.abs(units) >= 100) return `${formatNumber(units)}u`;
    return `${formatNumber(units, 1)}u`;
  }
  // Six figures and up don't fit the gutter: "123k".
  if (Math.abs(val) >= 100000) return `${formatNumber(val / 1000)}k`;
  return formatNumber(val);
}

/**
 * Axis labels drop the currency symbol and the cents to fit the gutter. The
 * tooltip has room for the real figure, so it uses the app's own money/unit
 * formatters and matches every other total in the app.
 */
function formatTooltipValue(val: number, trackingMode?: 'dollars' | 'units', unitSize?: number): string {
  if (trackingMode === 'units') {
    return formatUnits(val, unitSize && unitSize > 0 ? unitSize : 25);
  }
  return formatCurrency(val);
}

// Point dates are YYYY-MM-DD day keys. They must be rebuilt from their parts —
// `new Date('2026-09-16')` parses as UTC midnight and prints as the 15th here.
function formatShortDate(dateStr: string): string {
  const d = parseLocalDayKey(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function formatTooltipDate(dateStr: string): string {
  const d = parseLocalDayKey(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}`;
}

// Wide enough for a full "+$12,345.67" now that the tooltip shows exact figures.
const TOOLTIP_W = 132;
const TOOLTIP_H = 58;
const RANGE_ROW_H = 30;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/** How far the ping at the line's end grows. */
const PING_R = 16;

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
    rangeRow: {
      flexDirection: 'row' as const,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
      gap: 6,
      height: RANGE_ROW_H,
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
      backgroundColor: C.cardLight,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 6,
      justifyContent: 'center',
      alignItems: 'center',
      gap: 1,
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
    tooltipDelta: {
      fontSize: 10,
      fontWeight: '600' as const,
    },
    ping: {
      position: 'absolute' as const,
      width: PING_R * 2,
      height: PING_R * 2,
      borderRadius: PING_R,
      borderWidth: 1.5,
    },
  });
}

export default React.memo(function LineChart({ data, width, height, trackingMode, unitSize, draw = false, replayKey = 0 }: LineChartProps) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const drawAnim = useRef(new Animated.Value(0)).current;
  const ping = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!draw || LOOPS_OFF || motionReduced()) return;
    // On the native driver: it runs for as long as the chart's up (on a tab
    // out of sight too), and driven from JavaScript it sent the chart's SVG
    // a change every frame, forever, which on React Native 0.88 kept the main
    // thread busy enough for iOS to stop the app.
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(ping, { toValue: 1, duration: 1400, easing: Easing.bezier(0.2, 0.6, 0.3, 1), useNativeDriver: true }),
      Animated.delay(1400),
      Animated.timing(ping, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    const t = setTimeout(() => loop.start(), 2400);
    return () => { clearTimeout(t); loop.stop(); };
  }, [draw, ping]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [rangeKey, setRangeKey] = useState<RangeKey>('ALL');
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

  // Day-over-day change is derived from the full series before any windowing,
  // so the first point of a narrowed range still reports a real delta rather
  // than its whole running total.
  const enriched = useMemo(
    () => data.map((d, i) => ({
      ...d,
      delta: i === 0 ? d.cumProfit : d.cumProfit - data[i - 1].cumProfit,
    })),
    [data]
  );

  const visible = useMemo(() => {
    const cutoff = rangeCutoff(rangeKey);
    if (!cutoff) return enriched;
    return enriched.filter(p => parseLocalDayKey(p.date) >= cutoff);
  }, [enriched, rangeKey]);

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
      duration: motionReduced() ? 0 : draw ? 1250 : 700,
      delay: draw && !motionReduced() ? 420 : 0,
      easing: draw ? Easing.bezier(0.45, 0.05, 0.2, 1) : Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    setSelectedIdx(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, rangeKey, replayKey]);

  useEffect(() => {
    return () => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
    };
  }, []);

  // The window, in keys whose pressed-in well slides to the one picked.
  const rangeSelector = (
    <View style={styles.rangeRow}>
      <SegmentKeys
        width={44}
        height={26}
        radius={8}
        value={rangeKey}
        onChange={key => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setRangeKey(key);
        }}
        options={RANGES.map(r => ({ value: r.key, label: r.label, testID: `chart-range-${r.key}` }))}
      />
    </View>
  );

  // Nothing logged yet at all — no point offering ranges to slice.
  if (data.length < 2) {
    return (
      <View style={[styles.empty, { width, height }]}>
        <AnimatedText style={[styles.emptyText, { opacity: fadeAnim }]}>
          Add more bets to see trends
        </AnimatedText>
      </View>
    );
  }

  const Y_LABEL_W = 44;
  const X_LABEL_H = 20;
  const svgH = height + X_LABEL_H;

  if (visible.length < 2) {
    return (
      <View style={{ width }}>
        {rangeSelector}
        <View style={[styles.empty, { width, height: svgH }]}>
          <Text style={styles.emptyText}>No bets in this range</Text>
        </View>
      </View>
    );
  }

  const padding = { top: 16, right: 12, bottom: X_LABEL_H, left: Y_LABEL_W };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const values = visible.map(d => d.cumProfit);
  // All-time keeps zero pinned in view for context. A narrowed window fits the
  // data instead, otherwise a +$5,000 bankroll squashes a month of movement
  // into a flat line at the top of the frame.
  const includeZero = rangeKey === 'ALL';
  let minVal = Math.min(...values, ...(includeZero ? [0] : []));
  let maxVal = Math.max(...values, ...(includeZero ? [0] : []));
  if (minVal === maxVal) { minVal -= 1; maxVal += 1; }
  const span = maxVal - minVal || 1;

  const toX = (i: number) => padding.left + (i / (visible.length - 1)) * chartW;
  const toY = (v: number) => padding.top + chartH - ((v - minVal) / span) * chartH;

  const points = visible.map((d, i) => ({ x: toX(i), y: toY(d.cumProfit) }));

  const zeroY = toY(0);
  const showZeroLine = 0 >= minVal && 0 <= maxVal;
  const zeroBase = Math.max(padding.top, Math.min(padding.top + chartH, zeroY));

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
  // The fill closes on the zero line rather than the bottom of the frame, so the
  // shaded band always means "distance from break-even" on whichever side.
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${zeroBase} L ${points[0].x} ${zeroBase} Z`;

  const lastPoint = points[points.length - 1];
  const isPositive = visible[visible.length - 1].cumProfit >= 0;

  const ySteps = 3;
  const yLabels: { val: number; y: number }[] = [];
  for (let i = 0; i <= ySteps; i++) {
    const val = minVal + (span / ySteps) * i;
    yLabels.push({ val, y: toY(val) });
  }

  const xLabelIndices: number[] = [];
  const maxXLabels = Math.min(4, visible.length);
  for (let i = 0; i < maxXLabels; i++) {
    xLabelIndices.push(Math.round((i / Math.max(1, maxXLabels - 1)) * (visible.length - 1)));
  }

  const selPoint = selectedIdx !== null ? points[selectedIdx] : null;
  const selData = selectedIdx !== null ? visible[selectedIdx] : null;
  const selIsPositive = selData ? selData.cumProfit >= 0 : true;
  const selDelta = selData ? selData.delta : 0;
  const deltaColor = selDelta > 0 ? Colors.win : selDelta < 0 ? Colors.loss : Colors.textMuted;

  const tooltipLeft = selPoint
    ? Math.max(0, Math.min(width - TOOLTIP_W, selPoint.x - TOOLTIP_W / 2))
    : 0;
  const tooltipTop = selPoint
    ? Math.max(4, selPoint.y - TOOLTIP_H - 10)
    : 0;

  return (
    <View style={{ width }}>
      {rangeSelector}

      <View style={{ width, height: svgH }}>
        <Svg width={width} height={svgH}>
          <Defs>
            <LinearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={Colors.gradientTeal} />
              <Stop offset="0.5" stopColor={Colors.gradientTeal} />
              <Stop offset="1" stopColor={Colors.gradientOrange} />
            </LinearGradient>
            <LinearGradient id="areaGradPos" x1="0" y1={padding.top} x2="0" y2={zeroBase} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={Colors.win} stopOpacity="0.30" />
              <Stop offset="1" stopColor={Colors.win} stopOpacity="0.02" />
            </LinearGradient>
            <LinearGradient id="areaGradNeg" x1="0" y1={zeroBase} x2="0" y2={padding.top + chartH} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={Colors.loss} stopOpacity="0.02" />
              <Stop offset="1" stopColor={Colors.loss} stopOpacity="0.30" />
            </LinearGradient>
            {/* One area path, drawn twice and clipped either side of break-even. */}
            <ClipPath id="clipAboveZero">
              <Rect x={0} y={0} width={width} height={Math.max(0, zeroBase)} />
            </ClipPath>
            <ClipPath id="clipBelowZero">
              <Rect x={0} y={zeroBase} width={width} height={Math.max(0, svgH - zeroBase)} />
            </ClipPath>
          </Defs>

          <AnimatedPath d={areaPath} fill="url(#areaGradPos)" clipPath="url(#clipAboveZero)" opacity={drawAnim} />
          <AnimatedPath d={areaPath} fill="url(#areaGradNeg)" clipPath="url(#clipBelowZero)" opacity={drawAnim} />

          {showZeroLine && (
            <Line
              x1={padding.left}
              y1={zeroBase}
              x2={padding.left + chartW}
              y2={zeroBase}
              stroke={Colors.textMuted}
              strokeWidth={1}
              strokeDasharray="3 4"
              opacity={0.6}
            />
          )}

          {draw && (
            <AnimatedPath
              d={linePath}
              stroke="url(#lineGrad)"
              strokeWidth={8}
              opacity={0.16}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${dashLen} ${dashLen}`}
              strokeDashoffset={drawAnim.interpolate({ inputRange: [0, 1], outputRange: [dashLen, 0] })}
            />
          )}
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

        {/* The ping at the line's end: a ring over the chart rather than in it,
            so it grows and fades on the native driver. */}
        {draw && !selPoint && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ping,
              {
                left: lastPoint.x - PING_R,
                top: lastPoint.y - PING_R,
                borderColor: isPositive ? Colors.win : Colors.loss,
                opacity: ping.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 0.7, 0] }),
                transform: [{ scale: ping.interpolate({ inputRange: [0, 1], outputRange: [4 / PING_R, 1] }) }],
              },
            ]}
          />
        )}

        <View
          style={[StyleSheet.absoluteFill, styles.touchOverlay]}
          {...panResponder.panHandlers}
        />

        {yLabels.map(({ val, y }, i) => (
          <Text
            key={i}
            style={[styles.yLabel, { top: y - 7, left: 0, width: Y_LABEL_W - 6 }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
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
              {formatShortDate(visible[idx].date)}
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
              },
            ]}
          >
            <Text style={styles.tooltipDate}>{formatTooltipDate(selData.date)}</Text>
            <Text
              style={[
                styles.tooltipValue,
                { color: selIsPositive ? Colors.win : Colors.loss },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatTooltipValue(selData.cumProfit, trackingMode, unitSize)}
            </Text>
            <Text style={[styles.tooltipDelta, { color: deltaColor }]} numberOfLines={1} adjustsFontSizeToFit>
              Day {formatTooltipValue(selDelta, trackingMode, unitSize)}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
});
