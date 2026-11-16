import React, { useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { View, StyleSheet, Animated, Easing, Pressable, PanResponder } from 'react-native';
import { Text } from '@/components/MonoText';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { formatCurrencyAbs, formatCurrency, formatNumber, formatUnits } from '@/utils/calculations';
import SegmentKeys from '@/components/premium/SegmentKeys';
import { usePremium } from '@/components/premium/tokens';
import { motionReduced, springTo } from '@/constants/motion';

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
const OTHER_COLOR = '#64748B';
const OTHER_LABEL = 'Other';
// Categories beyond this are folded into one grey slice, so the ring never
// shows an arc the legend cannot name — and never reuses a palette colour.
const MAX_SLICES = 8;
// Slivers get folded in too: below this share an arc is too thin to read and
// too thin to tap.
const MIN_SHARE = 0.05;
// ...but never fold so aggressively that the ring stops saying anything. With
// enough evenly-matched categories every one of them is under the threshold.
const MIN_KEPT = 3;
// A press that travels further than this was the start of a carousel swipe.
const TAP_SLOP = 8;

const AnimatedSvgCircle = Animated.createAnimatedComponent(SvgCircle);

type Metric = 'bets' | 'wagered';

interface DonutSlice {
  label: string;
  count: number;
  staked?: number;
  profit?: number;
  /** Present only on the rolled-up "Other" slice: the categories inside it. */
  members?: DonutSlice[];
}

interface DonutChartProps {
  data: DonutSlice[];
  size: number;
  /**
   * Whether this chart is the visible slide of a carousel. Going from hidden to
   * visible replays the sweep, so swiping between distributions feels like the
   * first render rather than arriving at a chart that is already drawn.
   */
  active?: boolean;
  trackingMode?: 'dollars' | 'units';
  unitSize?: number;
  /** When set, the selected slice offers a jump to that category's bets. */
  onInspect?: (label: string) => void;
  /** Changed, the ring draws itself in again (back from another tab). */
  replayKey?: number;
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
    centerPress: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 10,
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
    centerSelLabel: {
      color: C.textPrimary,
      fontSize: 12,
      fontWeight: '700' as const,
      textAlign: 'center',
    },
    centerSelValue: {
      color: C.textPrimary,
      fontSize: 17,
      fontWeight: '700' as const,
      marginTop: 1,
    },
    centerSelMeta: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '600' as const,
      marginTop: 1,
      textAlign: 'center',
    },
    centerSelAction: {
      color: C.gradientTeal,
      fontSize: 9,
      fontWeight: '700' as const,
      marginTop: 3,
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
      borderWidth: 1,
      borderColor: 'transparent',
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
    membersWrap: {
      width: '100%',
      gap: 6,
      paddingHorizontal: 8,
      paddingTop: 2,
    },
    membersHeading: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.6,
      textAlign: 'center',
    },
    membersRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 6,
    },
    memberChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 4,
      backgroundColor: C.backgroundLight,
      borderRadius: 8,
    },
    memberLabel: {
      color: C.textSecondary,
      fontSize: 11,
      fontWeight: '600' as const,
      maxWidth: 82,
    },
    memberValue: {
      color: C.textMuted,
      fontSize: 11,
    },
    memberProfit: {
      fontSize: 11,
      fontWeight: '700' as const,
    },
  });
}

export default React.memo(function DonutChart({
  data, size, active, trackingMode, unitSize, onInspect, replayKey = 0,
}: DonutChartProps) {
  const Colors = useColors();
  const T = usePremium();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  // The ring swells into place as it draws, with the style's bounce.
  const swell = useRef(new Animated.Value(1)).current;
  const wasActiveRef = useRef(!!active);
  const [metric, setMetric] = useState<Metric>('bets');
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);

  // Hit-testing needs the current slice geometry, which changes every render, so
  // the responder calls through a ref rather than closing over stale bounds.
  const hitTestRef = useRef<(x: number, y: number) => void>(() => {});
  const touchStartRef = useRef({ x: 0, y: 0 });

  // A PanResponder rather than a Pressable: react-native-web does not populate
  // locationX/locationY on a Pressable's synthetic press event, so the angle
  // maths came out NaN and taps on the ring silently did nothing in the web
  // preview. This is the same approach the line chart's tooltip already uses.
  // Acting on release (and only when the finger barely moved) keeps a
  // horizontal swipe on the donut scrolling the carousel instead of selecting.
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: evt => {
        touchStartRef.current = {
          x: evt.nativeEvent.locationX,
          y: evt.nativeEvent.locationY,
        };
      },
      onPanResponderRelease: (_evt, gesture) => {
        if (Math.abs(gesture.dx) > TAP_SLOP || Math.abs(gesture.dy) > TAP_SLOP) return;
        hitTestRef.current(touchStartRef.current.x, touchStartRef.current.y);
      },
    })
  ).current;

  const canShowWagered = useMemo(() => data.some(d => (d.staked ?? 0) > 0), [data]);
  const effectiveMetric: Metric = canShowWagered ? metric : 'bets';

  const valueOf = useCallback(
    (d: DonutSlice) => (effectiveMetric === 'wagered' ? (d.staked ?? 0) : d.count),
    [effectiveMetric]
  );

  const formatValue = useCallback((v: number) => {
    if (effectiveMetric === 'bets') return formatNumber(v);
    if (trackingMode === 'units') {
      const u = unitSize && unitSize > 0 ? v / unitSize : 0;
      return `${formatNumber(u, 2)}u`;
    }
    return formatCurrencyAbs(v);
  }, [effectiveMetric, trackingMode, unitSize]);

  const formatProfit = useCallback((v: number) => (
    trackingMode === 'units'
      ? formatUnits(v, unitSize && unitSize > 0 ? unitSize : 25)
      : formatCurrency(v)
  ), [trackingMode, unitSize]);

  // Rank by the metric on screen, keep the top slices, and roll the tail into a
  // single grey "Other" that remembers what went into it.
  const slices = useMemo(() => {
    const sorted = [...data].sort((a, b) => valueOf(b) - valueOf(a)).filter(d => valueOf(d) > 0);
    const grandTotal = sorted.reduce((s, d) => s + valueOf(d), 0);
    if (grandTotal <= 0) return [];

    const head: DonutSlice[] = [];
    const tail: DonutSlice[] = [];
    sorted.forEach((d, i) => {
      const share = valueOf(d) / grandTotal;
      const keep = i < MAX_SLICES && (share >= MIN_SHARE || head.length < MIN_KEPT);
      (keep ? head : tail).push(d);
    });

    if (tail.length === 0) return head;
    // A bucket holding one category is just that category with its name taken
    // away, so show it as itself.
    if (tail.length === 1) return [...head, tail[0]];

    const other: DonutSlice = {
      label: OTHER_LABEL,
      count: tail.reduce((s, d) => s + d.count, 0),
      staked: tail.reduce((s, d) => s + (d.staked ?? 0), 0),
      profit: tail.reduce((s, d) => s + (d.profit ?? 0), 0),
      members: tail,
    };
    return [...head, other];
  }, [data, valueOf]);

  const colorFor = useCallback(
    (label: string, i: number) => (label === OTHER_LABEL ? OTHER_COLOR : CHART_COLORS[i % CHART_COLORS.length]),
    []
  );

  const runAnimation = useCallback(() => {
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
    if (motionReduced()) return;
    swell.setValue(0);
    springTo(swell, 1, 'spring', { useNativeDriver: true }).start();
  }, [fadeAnim, progress, swell]);

  useEffect(() => {
    setSelectedLabel(null);
    runAnimation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, effectiveMetric, replayKey]);

  useEffect(() => {
    if (active === undefined) return;
    if (active && !wasActiveRef.current) {
      setSelectedLabel(null);
      runAnimation();
    }
    wasActiveRef.current = !!active;
  }, [active, runAnimation]);

  const total = slices.reduce((s, d) => s + valueOf(d), 0);

  // Fractional start/end of each slice, clockwise from twelve o'clock. Shared by
  // the drawing below and by the tap hit-test, so they can't disagree.
  const bounds = useMemo(() => {
    let acc = 0;
    return slices.map(d => {
      const frac = total > 0 ? valueOf(d) / total : 0;
      const start = acc;
      acc += frac;
      return { start, end: acc };
    });
  }, [slices, total, valueOf]);

  const radius = (size - 20) / 2;
  const strokeWidth = 16;
  const innerRadius = radius - strokeWidth / 2;
  const circumference = 2 * Math.PI * innerRadius;
  const cx = size / 2;
  const cy = size / 2;
  const SEG_GAP = 2;

  const toggle = useCallback((label: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedLabel(prev => (prev === label ? null : label));
  }, []);

  hitTestRef.current = (x: number, y: number) => {
    if (typeof x !== 'number' || typeof y !== 'number' || isNaN(x) || isNaN(y)) return;
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.hypot(dx, dy);
    // Generous band so the ring is comfortable to hit with a thumb. A tap well
    // outside it clears the selection rather than doing nothing.
    if (dist > innerRadius + strokeWidth) {
      setSelectedLabel(null);
      return;
    }
    if (dist < innerRadius - strokeWidth) return;
    let angle = Math.atan2(dx, -dy); // 0 at twelve o'clock, increasing clockwise
    if (angle < 0) angle += Math.PI * 2;
    const frac = angle / (Math.PI * 2);
    const hit = bounds.findIndex(b => frac >= b.start && frac < b.end);
    if (hit < 0) return;
    toggle(slices[hit].label);
  };

  if (data.length === 0 || slices.length === 0) {
    return (
      <View style={[styles.empty, { width: size, height: size }]}>
        <Text style={styles.emptyText}>No data yet</Text>
      </View>
    );
  }

  const selectedIdx = selectedLabel !== null ? slices.findIndex(d => d.label === selectedLabel) : -1;
  const selected = selectedIdx >= 0 ? slices[selectedIdx] : null;
  const selPct = selected && total > 0 ? (valueOf(selected) / total) * 100 : 0;
  const selMembers = selected?.members ?? null;
  // "Other" is a bucket of several categories, so there is nothing to filter to.
  const canInspect = !!onInspect && !!selected && !selMembers;

  let cumulative = 0;

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      {/* Bets or what was wagered: keys whose pressed-in well slides between them. */}
      {canShowWagered && (
        <SegmentKeys
          width={70}
          height={26}
          radius={8}
          value={effectiveMetric}
          onChange={m => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setMetric(m);
          }}
          options={[
            { value: 'bets' as Metric, label: 'Bets', testID: 'donut-metric-bets' },
            { value: 'wagered' as Metric, label: 'Wagered', testID: 'donut-metric-wagered' },
          ]}
        />
      )}

      <Animated.View
        style={{
          width: size,
          height: size,
          transform: [{ scale: swell.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) }],
        }}
      >
        <Svg width={size} height={size}>
          <SvgCircle
            cx={cx}
            cy={cy}
            r={innerRadius}
            fill="none"
            stroke={Colors.border}
            strokeWidth={strokeWidth}
          />
          {slices.map((item, i) => {
            const pct = total > 0 ? valueOf(item) / total : 0;
            const rawLength = pct * circumference;
            // Butt caps plus a hairline gap: round caps overrun each arc by half
            // the stroke width, which visibly inflates small slices.
            const dashLength = Math.max(1, rawLength - SEG_GAP);
            const dashGap = circumference - dashLength;
            const offset = -cumulative + circumference * 0.25;
            cumulative += rawLength;

            const isSelected = selectedLabel === item.label;
            const dimmed = selectedLabel !== null && !isSelected;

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
                stroke={colorFor(item.label, i)}
                strokeWidth={isSelected ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={segDash}
                strokeDashoffset={offset}
                opacity={dimmed ? 0.35 : 1}
              />
            );
          })}
        </Svg>

        <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} testID="donut-ring" />

        <View
          style={[StyleSheet.absoluteFill, styles.centerLabel]}
          pointerEvents={canInspect ? 'box-none' : 'none'}
        >
          {selected ? (
            <Pressable
              style={styles.centerPress}
              onPress={() => { if (canInspect) onInspect!(selected.label); }}
              disabled={!canInspect}
              testID="donut-center"
            >
              <Text style={styles.centerSelLabel} numberOfLines={2}>{selected.label}</Text>
              <Text style={styles.centerSelValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatValue(valueOf(selected))}
              </Text>
              <Text style={styles.centerSelMeta} numberOfLines={2}>
                {selPct.toFixed(1)}%
                {selected.profit !== undefined ? ` · ${formatProfit(selected.profit)}` : ''}
                {selMembers ? `\n${selMembers.length} categories` : ''}
              </Text>
              {canInspect && <Text style={styles.centerSelAction}>View bets ›</Text>}
            </Pressable>
          ) : (
            <>
              <Text style={styles.centerValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatValue(total)}
              </Text>
              <Text style={styles.centerCaption}>
                {effectiveMetric === 'bets' ? 'bets' : 'wagered'}
              </Text>
            </>
          )}
        </View>
      </Animated.View>

      <View style={styles.legend}>
        {slices.map((item, i) => {
          const pct = total > 0 ? (valueOf(item) / total) * 100 : 0;
          const isSelected = selectedLabel === item.label;
          return (
            <Pressable
              key={item.label}
              // Picked, it's pressed into the card like a key that's on.
              style={[styles.legendItem, isSelected && { backgroundColor: T.pressedInBg, boxShadow: T.pressedIn }]}
              onPress={() => toggle(item.label)}
              testID={`donut-legend-${item.label}`}
            >
              <View style={[styles.legendDot, { backgroundColor: colorFor(item.label, i) }]} />
              <Text style={styles.legendLabel} numberOfLines={1}>{item.label}</Text>
              <Text style={styles.legendCount}>
                {formatValue(valueOf(item))} ({pct.toFixed(0)}%)
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Selecting the rolled-up slice opens it up: the categories inside it,
          each still tappable through to its own bets. */}
      {selMembers && selMembers.length > 0 && (
        <View style={styles.membersWrap}>
          <Text style={styles.membersHeading}>Inside Other</Text>
          <View style={styles.membersRow}>
            {selMembers.map(m => {
              const pct = total > 0 ? (valueOf(m) / total) * 100 : 0;
              const profit = m.profit ?? 0;
              return (
                <Pressable
                  key={m.label}
                  style={styles.memberChip}
                  onPress={() => {
                    if (!onInspect) return;
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onInspect(m.label);
                  }}
                  disabled={!onInspect}
                  testID={`donut-other-${m.label}`}
                >
                  <Text style={styles.memberLabel} numberOfLines={1}>{m.label}</Text>
                  <Text style={styles.memberValue}>
                    {formatValue(valueOf(m))} ({pct.toFixed(1)}%)
                  </Text>
                  {m.profit !== undefined && (
                    <Text
                      style={[
                        styles.memberProfit,
                        { color: profit > 0 ? Colors.win : profit < 0 ? Colors.loss : Colors.textMuted },
                      ]}
                    >
                      {formatProfit(profit)}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </Animated.View>
  );
});
