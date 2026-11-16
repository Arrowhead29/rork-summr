import React, { useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { View, StyleSheet, Animated, Pressable } from 'react-native';
import { Text, AnimatedText } from '@/components/MonoText';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { formatCurrency, formatNumber, formatTightAmount, formatUnits } from '@/utils/calculations';
import SegmentKeys from '@/components/premium/SegmentKeys';
import Pressy from '@/components/premium/Pressy';
import KeyFace from '@/components/premium/KeyFace';
import { usePremium } from '@/components/premium/tokens';
import { motionReduced, springTo } from '@/constants/motion';

interface BarData {
  label: string;
  value: number;
  /** Optional detail, shown in the tooltip and used by the ROI and volume views. */
  wins?: number;
  losses?: number;
  pushes?: number;
  settled?: number;
  staked?: number;
}

type Metric = 'profit' | 'roi';
type SortKey = 'value' | 'volume' | 'alpha';

interface BarChartProps {
  data: BarData[];
  width: number;
  height: number;
  trackingMode?: 'dollars' | 'units';
  unitSize?: number;
  /**
   * Whether this chart is the visible slide of a carousel. Going from hidden to
   * visible replays the grow-in animation, so swiping between breakdowns feels
   * like the first render rather than arriving at a static chart.
   */
  active?: boolean;
  /**
   * What profit over `staked` is called: ROI, or for free bets — staked being
   * the free money — how much of it was Kept.
   */
  rateLabel?: string;
  /** When set, the tooltip offers a jump to this category's bets. */
  onInspect?: (label: string) => void;
  /** Changed, the bars grow in again (back from another tab). */
  replayKey?: number;
}

const SORT_LABELS: Record<SortKey, string> = {
  value: 'High → Low',
  volume: 'Most bets',
  alpha: 'A → Z',
};
const SORT_ORDER: SortKey[] = ['value', 'volume', 'alpha'];

function formatMoney(val: number, trackingMode?: 'dollars' | 'units', unitSize?: number): string {
  if (trackingMode === 'units') {
    return formatUnits(val, unitSize && unitSize > 0 ? unitSize : 25);
  }
  return formatCurrency(val);
}

function formatPercent(val: number): string {
  return `${val >= 0 ? '+' : ''}${formatNumber(val, 1)}%`;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const CONTROLS_H = 30;
const VALUE_LABEL_H = 18;
// Tall enough for a sideways "DraftKings" without clipping the bars.
const LABEL_AREA_H = 58;
const LABEL_TEXT_W = LABEL_AREA_H - 4;
const MAX_BARS = 10;
const TOOLTIP_W = 152;
const TOOLTIP_H = 82;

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
    controlsRow: {
      height: CONTROLS_H,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    // A raised key that steps through the orders.
    sortKey: {
      height: 26,
      paddingHorizontal: 10,
      borderRadius: 8,
      justifyContent: 'center',
    },
    sortText: {
      color: C.textSecondary,
      fontSize: 11,
      fontWeight: '600' as const,
    },
    barsRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'center',
      gap: 4,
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
      bottom: 0,
      fontSize: 8,
      fontWeight: '600' as const,
      textAlign: 'center',
      height: VALUE_LABEL_H,
    },
    // Grown from its foot (scaled, on the native driver), so it springs up and settles.
    bar: {
      minHeight: 4,
      borderTopLeftRadius: 6,
      borderTopRightRadius: 6,
      transformOrigin: 'bottom',
    },
    barColDimmed: {
      opacity: 0.4,
    },
    // The label is rotated about its own centre, so it is laid out horizontally
    // inside a fixed slot and ends up running bottom-to-top within it.
    labelSlot: {
      height: LABEL_AREA_H,
      alignItems: 'center',
      justifyContent: 'center',
    },
    barLabel: {
      color: C.textMuted,
      fontSize: 9,
      width: LABEL_TEXT_W,
      textAlign: 'right',
      transform: [{ rotate: '-90deg' }],
    },
    barLabelSelected: {
      color: C.textPrimary,
      fontWeight: '700' as const,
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
      elevation: 8,
      zIndex: 20,
    },
    tooltipLabel: {
      color: C.textPrimary,
      fontSize: 11,
      fontWeight: '700' as const,
    },
    tooltipValue: {
      fontSize: 14,
      fontWeight: '700' as const,
    },
    tooltipMeta: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '600' as const,
    },
    tooltipAction: {
      color: C.gradientTeal,
      fontSize: 10,
      fontWeight: '700' as const,
      marginTop: 2,
    },
  });
}

export default React.memo(function BarChart({
  data, width, height, trackingMode, unitSize, active, onInspect, rateLabel = 'ROI', replayKey = 0,
}: BarChartProps) {
  const Colors = useColors();
  const T = usePremium();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  // The tooltip pops up with a little spring when a bar's picked.
  const pop = useRef(new Animated.Value(0)).current;
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>('profit');
  const [sortKey, setSortKey] = useState<SortKey>('value');
  const animsRef = useRef<Animated.Value[]>([]);
  const colCentersRef = useRef<number[]>([]);
  const wasActiveRef = useRef(!!active);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ROI is only meaningful once something has actually been risked, so the
  // toggle stays hidden for a breakdown with no stake behind it.
  const canShowRoi = useMemo(() => data.some(d => (d.staked ?? 0) > 0), [data]);
  const effectiveMetric: Metric = canShowRoi ? metric : 'profit';

  const metricOf = useCallback((d: BarData) => {
    if (effectiveMetric === 'roi') {
      return d.staked && d.staked > 0 ? (d.value / d.staked) * 100 : 0;
    }
    return d.value;
  }, [effectiveMetric]);

  // Sort the whole set, then take the top bars — sorting after slicing would
  // rank only whatever happened to be most profitable.
  const shown = useMemo(() => {
    const sorted = [...data];
    if (sortKey === 'alpha') {
      sorted.sort((a, b) => a.label.localeCompare(b.label));
    } else if (sortKey === 'volume') {
      sorted.sort((a, b) => (b.settled ?? 0) - (a.settled ?? 0));
    } else {
      sorted.sort((a, b) => metricOf(b) - metricOf(a));
    }
    return sorted.slice(0, MAX_BARS);
  }, [data, sortKey, metricOf]);

  // Grow the pool rather than sizing it once from the first render, so a
  // breakdown that gains a category still animates every bar.
  while (animsRef.current.length < shown.length) {
    animsRef.current.push(new Animated.Value(0));
  }

  // Each bar springs up from its foot in turn, overshooting a touch and
  // settling with the style's bounce, on the native driver.
  const runAnimation = useCallback(() => {
    const anims = animsRef.current.slice(0, shown.length);
    if (motionReduced()) {
      anims.forEach(v => v.setValue(1));
      return;
    }
    anims.forEach(v => v.setValue(0));
    Animated.stagger(55, anims.map(v => springTo(v, 1, 'spring', { useNativeDriver: true }))).start();
  }, [shown.length]);

  // Re-sorting or switching metric reshuffles the bars, so replay the grow-in
  // and drop any selection whose position just moved. Back from another tab too.
  useEffect(() => {
    setSelectedLabel(null);
    runAnimation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, sortKey, effectiveMetric, replayKey]);

  useEffect(() => {
    if (active === undefined) return;
    if (active && !wasActiveRef.current) {
      setSelectedLabel(null);
      runAnimation();
    }
    wasActiveRef.current = !!active;
  }, [active, runAnimation]);

  useEffect(() => {
    return () => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
    };
  }, []);

  const handleBarPress = useCallback((label: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    setSelectedLabel(prev => (prev === label ? null : label));
    pop.setValue(0);
    springTo(pop, 1, 'spring', { useNativeDriver: true }).start();
    dismissTimer.current = setTimeout(() => setSelectedLabel(null), 5000);
  }, [pop]);

  const cycleSort = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSortKey(prev => SORT_ORDER[(SORT_ORDER.indexOf(prev) + 1) % SORT_ORDER.length]);
  }, []);

  // Profit or its rate, in keys whose pressed-in well slides between them; and
  // the order, a raised key that steps on to the next each tap.
  const controls = (
    <View style={styles.controlsRow}>
      {canShowRoi ? (
        <SegmentKeys
          width={58}
          height={26}
          radius={8}
          value={effectiveMetric}
          onChange={m => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setMetric(m);
          }}
          options={[
            { value: 'profit' as Metric, label: 'Profit', testID: 'bar-metric-profit' },
            { value: 'roi' as Metric, label: rateLabel, testID: 'bar-metric-roi' },
          ]}
        />
      ) : <View />}
      <Pressy onPress={cycleSort} style={[styles.sortKey, { boxShadow: T.raisedDrop }]} accessibilityRole="button" accessibilityLabel={`Order: ${SORT_LABELS[sortKey]}`} testID="bar-sort">
        <KeyFace radius={8} />
        <Text style={styles.sortText}>{SORT_LABELS[sortKey]}</Text>
      </Pressy>
    </View>
  );

  if (data.length === 0) {
    return (
      <View style={[styles.empty, { width, height }]}>
        <Text style={styles.emptyText}>No data yet</Text>
      </View>
    );
  }

  const barAreaHeight = height - CONTROLS_H - LABEL_AREA_H - VALUE_LABEL_H;
  const barWidth = Math.min(36, (width - 32) / shown.length - 4);
  const valueLabelW = Math.max(54, barWidth + 22);

  const maxVal = Math.max(...shown.map(d => Math.abs(metricOf(d))), 0.0001);
  const barHeightOf = (d: BarData) => Math.max(4, (Math.abs(metricOf(d)) / maxVal) * barAreaHeight);

  const selectedIdx = selectedLabel !== null ? shown.findIndex(d => d.label === selectedLabel) : -1;
  const selected = selectedIdx >= 0 ? shown[selectedIdx] : null;
  const selBarH = selected ? barHeightOf(selected) : 0;
  const selCenter = selectedIdx >= 0 ? (colCentersRef.current[selectedIdx] ?? width / 2) : 0;
  const tooltipLeft = Math.max(0, Math.min(width - TOOLTIP_W, selCenter - TOOLTIP_W / 2));
  const tooltipTop = Math.max(0, height - LABEL_AREA_H - selBarH - TOOLTIP_H - 6);

  const selRecord = selected && selected.settled !== undefined
    ? `${formatNumber(selected.wins ?? 0)}-${formatNumber(selected.losses ?? 0)}${selected.pushes ? `-${formatNumber(selected.pushes)}` : ''}`
    : null;
  const selRoi = selected && selected.staked ? (selected.value / selected.staked) * 100 : null;
  // Whichever metric the bars are not showing goes in the supporting line.
  const selSecondary = selected
    ? (effectiveMetric === 'roi'
        ? formatMoney(selected.value, trackingMode, unitSize)
        : (selRoi !== null ? `${formatPercent(selRoi)} ${rateLabel}` : null))
    : null;

  return (
    <View style={{ width, height }}>
      {controls}

      <View style={styles.barsRow}>
        {shown.map((item, i) => {
          const barH = barHeightOf(item);
          const shownValue = metricOf(item);
          const isPositive = shownValue >= 0;
          const isSelected = selectedLabel === item.label;
          const isDimmed = selectedLabel !== null && !isSelected;
          const animVal = animsRef.current[i];
          // The figure rides the bar's top, overshoot and all.
          const labelRise = animVal.interpolate({
            inputRange: [0, 1],
            outputRange: [0, -(barH + 2)],
          });

          return (
            <Pressable
              key={item.label}
              style={[styles.barCol, isDimmed && styles.barColDimmed]}
              onPress={() => handleBarPress(item.label)}
              onLayout={e => {
                const { x, width: w } = e.nativeEvent.layout;
                colCentersRef.current[i] = x + w / 2;
              }}
              testID={`bar-${item.label}`}
            >
              <View style={[styles.barWrapper, { height: barAreaHeight }]}>
                <AnimatedText
                  style={[
                    styles.valueLabel,
                    {
                      width: valueLabelW,
                      color: isPositive ? Colors.win : Colors.loss,
                      opacity: animVal.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                      transform: [{ translateY: labelRise }],
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {effectiveMetric === 'roi'
                    ? formatPercent(shownValue)
                    : formatTightAmount(shownValue, trackingMode, unitSize && unitSize > 0 ? unitSize : 25, 100)}
                </AnimatedText>
                <Animated.View
                  style={[
                    styles.bar,
                    {
                      width: barWidth,
                      height: barH,
                      backgroundColor: isPositive ? Colors.win : Colors.loss,
                      transform: [{ scaleY: animVal }],
                    },
                  ]}
                />
              </View>
              <View style={[styles.labelSlot, { width: barWidth }]}>
                <Text
                  style={[styles.barLabel, isSelected && styles.barLabelSelected]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {selected && (
        <AnimatedPressable
          style={[
            styles.tooltip,
            {
              left: tooltipLeft,
              top: tooltipTop,
              opacity: pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
              transform: [
                { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
                { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) },
              ],
            },
          ]}
          onPress={() => {
            if (!onInspect) return;
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setSelectedLabel(null);
            onInspect(selected.label);
          }}
          disabled={!onInspect}
          testID="bar-tooltip"
        >
          <Text style={styles.tooltipLabel} numberOfLines={1}>{selected.label}</Text>
          <Text
            style={[styles.tooltipValue, { color: metricOf(selected) >= 0 ? Colors.win : Colors.loss }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {effectiveMetric === 'roi'
              ? formatPercent(metricOf(selected))
              : formatMoney(selected.value, trackingMode, unitSize)}
          </Text>
          {(selRecord || selSecondary) && (
            <Text style={styles.tooltipMeta} numberOfLines={1}>
              {selRecord ?? ''}
              {selRecord && selSecondary ? ' · ' : ''}
              {selSecondary ?? ''}
            </Text>
          )}
          {onInspect && <Text style={styles.tooltipAction}>View bets ›</Text>}
        </AnimatedPressable>
      )}
    </View>
  );
});
