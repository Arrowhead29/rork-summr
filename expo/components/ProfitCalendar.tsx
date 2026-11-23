import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import { View, StyleSheet, TouchableOpacity, Pressable, FlatList, ScrollView, Animated, Easing, useWindowDimensions } from 'react-native';
import { Text } from '@/components/MonoText';
import { LinearGradient } from 'expo-linear-gradient';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';
import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, CalendarDays, LayoutGrid } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Bet } from '@/types/bet';
import { toLocalDayKey, realStake, formatCurrency, formatNumber, formatTightAmount, formatUnits } from '@/utils/calculations';
import AnimatedNumber from '@/components/AnimatedNumber';
import SunsetRing, { RING } from '@/components/SunsetRing';
import Sheen from '@/components/premium/Sheen';
import FaceKey from '@/components/premium/FaceKey';
import Key from '@/components/premium/Key';
import Pop from '@/components/premium/Pop';
import SmoothHeight from '@/components/premium/SmoothHeight';
import { SUNSET, SUNSET_END, SUNSET_START, SUNSET_STOPS, usePremium } from '@/components/premium/tokens';
import { leadingConfig, motionReduced, springConfig } from '@/constants/motion';

/** The days pop in one after another, 12ms apart, each taking 400ms. */
const POP_STEP = 12;
const POP_EACH = 400;
const POP_TOTAL = 42 * POP_STEP + POP_EACH;
function popStyle(pop: Animated.Value, i: number) {
  const a = (i * POP_STEP) / POP_TOTAL;
  const b = (i * POP_STEP + POP_EACH * 0.6) / POP_TOTAL;
  const c = (i * POP_STEP + POP_EACH) / POP_TOTAL;
  return {
    opacity: pop.interpolate({ inputRange: [0, a, b, 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' as const }),
    transform: [{ scale: pop.interpolate({ inputRange: [0, a, b, c, 1], outputRange: [0.6, 0.6, 1.08, 1, 1], extrapolate: 'clamp' as const }) }],
  };
}

interface Props {
  bets: Bet[];
  trackingMode: 'dollars' | 'units';
  unitSize: number;
  /** Changed, the month's days pop in again (back from another tab). */
  replayKey?: number;
  /** How wide the card is. Left out, the window's width less 16pt either side. */
  width?: number;
}

// ---------------------------------------------------------------------------
// Feature flags. Both of these are self-contained: flip either to false and the
// calendar falls back to its previous behaviour with no other edits needed.
//   INTENSITY_SHADING — day cells shaded by size of win/loss instead of a flat tint
//   YEAR_VIEW         — the month/year toggle in the header
// ---------------------------------------------------------------------------
const INTENSITY_SHADING = true;
const YEAR_VIEW = true;

// One page spans the whole card, matching the dashboard's chart carousel so the
// two line up and snap identically. The card's as wide as the screen gives it
// (a phone, or a pane of the open Duo), so the sizes follow from its width.
const PAGE_PAD = 18;
/** A day's square stops growing here; past it, the month sits in the middle of its page. */
const CELL_MAX = 60;
// Every month renders six week rows whether it needs them or not, so the card
// never changes height as you swipe between a 5-row month and a 6-row one.
const WEEK_ROWS = 6;

// Year view: twelve mini month grids, four across.
const YEAR_COLS = 4;
const YEAR_GAP = 8;

/** A page's sizes, from the card's width. */
function pageSizes(pageW: number) {
  const fit = Math.floor((pageW - PAGE_PAD * 2 - 12) / 7);
  const cell = Math.min(CELL_MAX, fit);
  const miniMonthW = Math.floor((pageW - PAGE_PAD * 2 - YEAR_GAP * (YEAR_COLS - 1)) / YEAR_COLS);
  return {
    cell,
    // What a capped grid leaves over, half each side.
    inset: Math.floor((fit - cell) * 7 / 2),
    miniMonthW,
    miniCell: Math.max(6, Math.floor((miniMonthW - 6) / 7)),
  };
}
// Year pages drawn either side of the one showing; further off, an empty page
// holds their place until it's swiped near.
const YEAR_PAGES_AROUND = 2;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const VIEWS = [
  { mode: 'month', label: 'Month', Icon: CalendarDays },
  { mode: 'year', label: 'Year', Icon: LayoutGrid },
] as const;

// Months are addressed by a single integer (year * 12 + month) so a contiguous
// range is just a counter, with no year-boundary arithmetic at the call sites.
function monthId(year: number, month: number): number {
  return year * 12 + month;
}
function yearOf(id: number): number {
  return Math.floor(id / 12);
}
function monthOf(id: number): number {
  return id % 12;
}

function getDailyProfitMap(bets: Bet[]): Map<string, number> {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      const day = toLocalDayKey(b.date);
      map.set(day, (map.get(day) ?? 0) + b.profit);
    });
  return map;
}

function getDailyBetDays(bets: Bet[]): Set<string> {
  const set = new Set<string>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      set.add(toLocalDayKey(b.date));
    });
  return set;
}

function toDateKey(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function buildMonthCells(year: number, month: number): (number | null)[][] {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length < WEEK_ROWS * 7) cells.push(null);
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/**
 * Alpha for a day cell, as a two-digit hex suffix on a solid win/loss colour.
 * The square root keeps ordinary days visible: with a linear ramp a single
 * huge day flattens every other cell in the month to near-invisible.
 */
function intensitySuffix(magnitude: number, monthMax: number, isDark: boolean): string {
  const minA = isDark ? 0.07 : 0.10;
  const maxA = isDark ? 0.30 : 0.38;
  const t = monthMax > 0 ? Math.min(1, magnitude / monthMax) : 0;
  const alpha = minA + (maxA - minA) * Math.sqrt(t);
  return Math.round(alpha * 255).toString(16).padStart(2, '0');
}

function makeStyles(C: ColorScheme, isDark: boolean, PAGE_W: number) {
  const { cell: CELL_SIZE, inset, miniMonthW: MINI_MONTH_W, miniCell: MINI_CELL } = pageSizes(PAGE_W);
  return StyleSheet.create({
    container: {
      backgroundColor: C.card,
      borderRadius: 18,
      paddingBottom: 10,
      // Pages are the full card width, so clip them to the rounded corners.
      overflow: 'hidden' as const,
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER, marginBottom: 12 } : { marginBottom: 12, ...Shadows.card }),
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: PAGE_PAD,
      paddingTop: 10,
      marginBottom: 12,
      gap: 8,
    },
    headerCenter: {
      flex: 1,
      alignItems: 'center',
    },
    headerCenterInner: {
      alignItems: 'center',
      gap: 1,
    },
    navBtn: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: C.cardLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navBtnDisabled: {
      opacity: 0.3,
    },
    // Month and Year, side by side at the top, centred over the month's name;
    // the one showing is teal.
    viewSwitch: {
      flexDirection: 'row' as const,
      justifyContent: 'center' as const,
      gap: 6,
      paddingHorizontal: PAGE_PAD,
      paddingTop: 12,
    },
    // A raised key in a sunset ring's room (on round the one showing).
    viewSwitchBtn: {
      width: 76,
      paddingVertical: 5,
    },
    viewSwitchRow: {
      flexDirection: 'row' as const,
      gap: 6,
    },
    // The ring's room round each, so nothing shifts as the ring slides.
    viewSwitchRoom: {
      padding: RING,
    },
    viewRing: {
      position: 'absolute' as const,
      top: 0,
      bottom: 0,
      borderRadius: 9,
    },
    viewRingWell: {
      position: 'absolute' as const,
      left: RING,
      top: RING,
      right: RING,
      bottom: RING,
      borderRadius: 9 - RING,
    },
    viewSwitchText: {
      color: C.textSecondary,
      fontSize: 11,
      fontWeight: '700' as const,
      letterSpacing: 0.3,
    },
    viewSwitchTextOn: {
      color: C.textPrimary,
    },
    monthLabel: {
      color: C.textPrimary,
      fontSize: 15,
      fontWeight: '700' as const,
      letterSpacing: 0.2,
    },
    monthTotal: {
      fontSize: 13,
      fontWeight: '600' as const,
    },
    monthMeta: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '600' as const,
      letterSpacing: 0.2,
      marginTop: 1,
    },
    todayHint: {
      color: C.gradientTeal,
      fontSize: 10,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.6,
      marginTop: 1,
    },
    monthPage: {
      width: PAGE_W,
      paddingHorizontal: PAGE_PAD + inset,
      paddingBottom: 4,
    },
    dayHeaderRow: {
      flexDirection: 'row',
      marginBottom: 4,
      gap: 2,
    },
    dayHeaderCell: {
      width: CELL_SIZE,
      alignItems: 'center',
      paddingBottom: 4,
    },
    dayHeaderText: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '600' as const,
    },
    weekRow: {
      flexDirection: 'row',
      marginBottom: 3,
      gap: 2,
    },
    emptyCell: {
      width: CELL_SIZE,
      height: CELL_SIZE,
    },
    cell: {
      width: CELL_SIZE,
      height: CELL_SIZE,
      borderRadius: 8,
      alignItems: 'flex-start',
      justifyContent: 'flex-start',
      backgroundColor: C.backgroundLight,
      padding: 3,
    },
    profitCenter: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pendingDot: {
      position: 'absolute' as const,
      top: 3,
      right: 3,
      width: 5,
      height: 5,
      borderRadius: 2.5,
      backgroundColor: C.pending,
      zIndex: 2,
    },
    todayCell: {
      width: CELL_SIZE - RING * 2,
      height: CELL_SIZE - RING * 2,
      borderRadius: 8 - RING,
      padding: 3 - RING,
    },
    todayPendingDot: {
      top: 3 - RING,
      right: 3 - RING,
    },
    winCell: {
      backgroundColor: C.winBg,
    },
    lossCell: {
      backgroundColor: C.lossBg,
    },
    zeroCell: {
      backgroundColor: C.pendingBg,
    },
    dayNum: {
      color: C.textSecondary,
      fontSize: 9,
      fontWeight: '800' as const,
      lineHeight: 11,
      zIndex: 1,
    },
    todayDayNum: {
      color: C.gradientOrange,
    },
    winDayNum: {
      color: C.win,
    },
    lossDayNum: {
      color: C.loss,
    },
    zeroDayNum: {
      color: C.textMuted,
    },
    profitText: {
      fontSize: 8,
      fontWeight: '700' as const,
      marginTop: 1,
      color: C.textMuted,
    },
    zeroProfitText: {
      fontSize: 8,
      fontWeight: '700' as const,
      marginTop: 1,
      color: C.textMuted,
    },
    winProfitText: {
      color: C.win,
    },
    lossProfitText: {
      color: C.loss,
    },
    // ----- year view -----
    yearPage: {
      width: PAGE_W,
      paddingHorizontal: PAGE_PAD,
      paddingBottom: 4,
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      gap: YEAR_GAP,
    },
    miniMonth: {
      width: MINI_MONTH_W,
    },
    miniMonthPress: {
      width: '100%' as const,
    },
    miniMonthLabel: {
      color: C.textMuted,
      fontSize: 9,
      fontWeight: '700' as const,
      textAlign: 'center' as const,
    },
    // The month's net, under its name.
    miniMonthNet: {
      color: C.textMuted,
      fontSize: 9,
      fontWeight: '700' as const,
      lineHeight: 12,
      marginBottom: 3,
      textAlign: 'center' as const,
    },
    miniMonthLabelActive: {
      color: C.gradientOrange,
    },
    miniRow: {
      flexDirection: 'row' as const,
      gap: 1,
      marginBottom: 1,
    },
    miniCell: {
      width: MINI_CELL,
      height: MINI_CELL,
      borderRadius: 1.5,
    },
    miniCellEmpty: {
      backgroundColor: 'transparent',
    },
    miniCellIdle: {
      backgroundColor: C.backgroundLight,
    },
  });
}

type Styles = ReturnType<typeof makeStyles>;

// ---------------------------------------------------------------------------
// Month page
// ---------------------------------------------------------------------------

interface MonthPageProps {
  id: number;
  dailyMap: Map<string, number>;
  betDays: Set<string>;
  allBetDays: Set<string>;
  pendingDays: Set<string>;
  todayKey: string;
  styles: Styles;
  C: ColorScheme;
  isDark: boolean;
  formatAmount: (amount: number) => string;
  onDayPress: (key: string) => void;
  onDayLongPress: (key: string) => void;
  /** Changed, the days pop in again. */
  popKey: number;
}

const MonthPage = React.memo(function MonthPage({
  id, dailyMap, betDays, allBetDays, pendingDays, todayKey,
  styles, C, isDark, formatAmount, onDayPress, onDayLongPress, popKey,
}: MonthPageProps) {
  const year = yearOf(id);
  const month = monthOf(id);

  const weeks = useMemo(() => buildMonthCells(year, month), [year, month]);
  const pop = useRef(new Animated.Value(motionReduced() ? 1 : 0)).current;
  const firstPop = useRef(true);
  useEffect(() => {
    if (motionReduced()) return;
    if (!firstPop.current) pop.setValue(0);
    firstPop.current = false;
    const a = Animated.timing(pop, { toValue: 1, duration: POP_TOTAL, delay: 260, easing: Easing.linear, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [pop, popKey]);

  // Shading is relative to this month's biggest day, so each month is scaled to
  // its own range rather than to an all-time outlier.
  const monthMax = useMemo(() => {
    if (!INTENSITY_SHADING) return 0;
    let max = 0;
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    dailyMap.forEach((profit, key) => {
      if (key.startsWith(prefix)) max = Math.max(max, Math.abs(profit));
    });
    return max;
  }, [dailyMap, year, month]);

  return (
    <View style={styles.monthPage}>
      <View style={styles.dayHeaderRow}>
        {DAYS.map(d => (
          <View key={d} style={styles.dayHeaderCell}>
            <Text style={styles.dayHeaderText}>{d}</Text>
          </View>
        ))}
      </View>

      {weeks.map((week, wi) => (
        <View key={wi} style={styles.weekRow}>
          {week.map((day, di) => {
            if (day === null) {
              return <View key={di} style={styles.emptyCell} />;
            }
            const key = toDateKey(year, month, day);
            const profit = dailyMap.get(key);
            const isToday = key === todayKey;
            const hasBets = betDays.has(key);
            const hasProfit = profit !== undefined;
            const isWin = hasProfit && profit! > 0;
            const isLoss = hasProfit && profit! < 0;
            const isZero = hasBets && hasProfit && profit === 0;
            const hasPending = pendingDays.has(key);
            const tappable = allBetDays.has(key);

            const shade = INTENSITY_SHADING && (isWin || isLoss)
              ? { backgroundColor: (isWin ? C.win : C.loss) + intensitySuffix(Math.abs(profit!), monthMax, isDark) }
              : null;

            const dayCell = (
              <Pressable
                key={di}
                testID={`cal-day-${key}`}
                onPress={tappable ? () => onDayPress(key) : undefined}
                onLongPress={() => onDayLongPress(key)}
                delayLongPress={350}
                android_disableSound={!tappable}
                style={({ pressed }) => [
                  styles.cell,
                  // Today has the sunset ring round it, inside the cell's room.
                  isToday && styles.todayCell,
                  !shade && isWin && styles.winCell,
                  !shade && isLoss && styles.lossCell,
                  isZero && styles.zeroCell,
                  shade,
                  pressed && { opacity: 0.55 },
                ]}
              >
                {hasPending && <View style={[styles.pendingDot, isToday && styles.todayPendingDot]} />}
                <Text style={[
                  styles.dayNum,
                  isToday && styles.todayDayNum,
                  isWin && styles.winDayNum,
                  isLoss && styles.lossDayNum,
                  isZero && styles.zeroDayNum,
                ]}>
                  {day}
                </Text>
                {isZero && (
                  <View style={styles.profitCenter} pointerEvents="none">
                    <Text style={styles.zeroProfitText} numberOfLines={1} adjustsFontSizeToFit>
                      {formatAmount(0)}
                    </Text>
                  </View>
                )}
                {hasProfit && !isZero && (
                  <View style={styles.profitCenter} pointerEvents="none">
                    <Text style={[
                      styles.profitText,
                      isWin && styles.winProfitText,
                      isLoss && styles.lossProfitText,
                    ]} numberOfLines={1} adjustsFontSizeToFit>
                      {formatAmount(profit!)}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
            return (
              <Animated.View key={di} style={popStyle(pop, wi * 7 + di)}>
                {isToday ? (
                  <SunsetRing radius={8} fill={C.card} testID="cal-today-ring">{dayCell}</SunsetRing>
                ) : dayCell}
              </Animated.View>
            );
          })}
        </View>
      ))}
    </View>
  );
});

// ---------------------------------------------------------------------------
// Year page
// ---------------------------------------------------------------------------

interface YearPageProps {
  year: number;
  dailyMap: Map<string, number>;
  todayKey: string;
  todayMonth: number;
  todayYear: number;
  styles: Styles;
  C: ColorScheme;
  isDark: boolean;
  formatAmount: (amount: number) => string;
  onMonthPress: (id: number) => void;
}

const YearPage = React.memo(function YearPage({
  year, dailyMap, todayKey, todayMonth, todayYear, styles, C, isDark, formatAmount, onMonthPress,
}: YearPageProps) {
  // One shared scale across the whole year, so a big March genuinely looks
  // bigger than a quiet July instead of every month being normalised alone.
  // And each month's net: null for a month with nothing settled.
  const { yearMax, monthNets } = useMemo(() => {
    let max = 0;
    const nets: (number | null)[] = new Array(12).fill(null);
    const prefix = `${year}-`;
    dailyMap.forEach((profit, key) => {
      if (!key.startsWith(prefix)) return;
      max = Math.max(max, Math.abs(profit));
      const m = Number(key.slice(5, 7)) - 1;
      // To the cent, so a month that comes out even reads as even.
      nets[m] = Math.round(((nets[m] ?? 0) + profit) * 100) / 100;
    });
    return { yearMax: max, monthNets: nets };
  }, [dailyMap, year]);

  // The months pop in one after another, as a month's days do.
  const pop = useRef(new Animated.Value(motionReduced() ? 1 : 0)).current;
  useEffect(() => {
    if (motionReduced()) return;
    const a = Animated.timing(pop, { toValue: 1, duration: POP_TOTAL, delay: 120, easing: Easing.linear, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [pop]);

  return (
    <View style={styles.yearPage}>
      {MONTHS_SHORT.map((label, m) => {
        const weeks = buildMonthCells(year, m);
        const isCurrent = year === todayYear && m === todayMonth;
        const net = monthNets[m];
        return (
          <Animated.View key={label} style={[styles.miniMonth, popStyle(pop, m * 3)]}>
          <Pressable
            style={styles.miniMonthPress}
            onPress={() => onMonthPress(monthId(year, m))}
            testID={`cal-mini-${year}-${m}`}
          >
            <Text style={[styles.miniMonthLabel, isCurrent && styles.miniMonthLabelActive]}>{label}</Text>
            <Text
              style={[styles.miniMonthNet, net !== null && net > 0 && styles.winProfitText, net !== null && net < 0 && styles.lossProfitText]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              testID={`cal-mini-net-${year}-${m}`}
            >
              {net === null ? ' ' : formatAmount(net)}
            </Text>
            {weeks.map((week, wi) => (
              <View key={wi} style={styles.miniRow}>
                {week.map((day, di) => {
                  if (day === null) {
                    return <View key={di} style={[styles.miniCell, styles.miniCellEmpty]} />;
                  }
                  const key = toDateKey(year, m, day);
                  const profit = dailyMap.get(key);
                  const isTodayCell = key === todayKey;
                  if (profit === undefined) {
                    return (
                      <View
                        key={di}
                        style={[
                          styles.miniCell,
                          styles.miniCellIdle,
                          isTodayCell && { backgroundColor: C.gradientOrange + '55' },
                        ]}
                      />
                    );
                  }
                  const base = profit > 0 ? C.win : profit < 0 ? C.loss : C.pending;
                  return (
                    <View
                      key={di}
                      style={[
                        styles.miniCell,
                        { backgroundColor: base + intensitySuffix(Math.abs(profit), yearMax, isDark) },
                      ]}
                    />
                  );
                })}
              </View>
            ))}
          </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
});

// ---------------------------------------------------------------------------

export default function ProfitCalendar({ bets, trackingMode, unitSize, replayKey = 0, width }: Props) {
  const Colors = useColors();
  const isDark = useIsDark();
  const win = useWindowDimensions();
  const PAGE_W = Math.max(1, Math.round(width ?? win.width - 32));
  const styles = useMemo(() => makeStyles(Colors, isDark, PAGE_W), [Colors, isDark, PAGE_W]);
  const { requestAddBet } = useApp();
  const monthListRef = useRef<FlatList<number> | null>(null);
  const yearScrollRef = useRef<ScrollViewInstance | null>(null);

  const today = new Date();
  const todayId = monthId(today.getFullYear(), today.getMonth());
  const todayKey = toDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewMode, setViewMode] = useState<'month' | 'year'>('month');
  const premium = usePremium();
  const [switchW, setSwitchW] = useState(0);
  const [switchBoxes, setSwitchBoxes] = useState<Partial<Record<'month' | 'year', { x: number; w: number }>>>({});
  const ringL = useRef(new Animated.Value(0)).current;
  const ringR = useRef(new Animated.Value(0)).current;
  const ringAt = useRef<'month' | 'year' | null>(null);
  useEffect(() => {
    const b = switchBoxes[viewMode];
    if (!b || !switchW) return;
    const l = b.x;
    const r = switchW - b.x - b.w;
    const from = ringAt.current;
    ringAt.current = viewMode;
    if (from === null || from === viewMode || motionReduced()) {
      ringL.setValue(l);
      ringR.setValue(r);
      return;
    }
    const right = viewMode === 'year';
    const anim = Animated.parallel([
      Animated.spring(right ? ringR : ringL, { toValue: right ? r : l, ...leadingConfig('goo'), useNativeDriver: false }),
      Animated.spring(right ? ringL : ringR, { toValue: right ? l : r, ...springConfig('goo'), delay: 40, useNativeDriver: false }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [viewMode, switchBoxes, switchW, ringL, ringR]);
  // The year page the year view opens on: the one being looked at when it's
  // switched on. Fixed while it shows; swipes and the arrows move it from there.
  const [yearOpenAt, setYearOpenAt] = useState(0);
  const yearPlaced = useRef(false);

  const dailyMap = useMemo(() => getDailyProfitMap(bets), [bets]);
  const betDays = useMemo(() => getDailyBetDays(bets), [bets]);
  const allBetDays = useMemo(() => {
    const set = new Set<string>();
    bets.forEach(b => set.add(toLocalDayKey(b.date)));
    return set;
  }, [bets]);
  const pendingDays = useMemo(() => {
    const set = new Set<string>();
    bets.filter(b => b.status === 'pending').forEach(b => set.add(toLocalDayKey(b.date)));
    return set;
  }, [bets]);

  // The swipeable range runs from the earliest month that has a bet through the
  // latest, always including the current month even on a brand new install.
  const months = useMemo(() => {
    let min = todayId;
    let max = todayId;
    bets.forEach(b => {
      const d = new Date(b.date);
      if (isNaN(d.getTime())) return;
      const id = monthId(d.getFullYear(), d.getMonth());
      if (id < min) min = id;
      if (id > max) max = id;
    });
    const out: number[] = [];
    for (let id = min; id <= max; id++) out.push(id);
    return out;
  }, [bets, todayId]);

  const years = useMemo(() => {
    const first = yearOf(months[0]);
    const last = yearOf(months[months.length - 1]);
    const out: number[] = [];
    for (let y = first; y <= last; y++) out.push(y);
    return out;
  }, [months]);

  // Track the month itself rather than its position, so adding an older bet
  // (which prepends months) doesn't silently slide the view to a different one.
  const [activeId, setActiveId] = useState(todayId);
  const index = useMemo(() => {
    const i = months.indexOf(activeId);
    return i < 0 ? Math.max(0, months.length - 1) : i;
  }, [months, activeId]);

  const activeYear = yearOf(activeId);
  const yearIndex = useMemo(() => {
    const i = years.indexOf(activeYear);
    return i < 0 ? Math.max(0, years.length - 1) : i;
  }, [years, activeYear]);

  // Keep the scroll position pinned to the active month when the range changes,
  // and put it there when the month view comes back from the year view.
  useEffect(() => {
    if (viewMode === 'month' && index >= 0 && index < months.length) {
      monthListRef.current?.scrollToIndex({ index, animated: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [months.length, viewMode]);

  // The same for the year view, when a bet from another year adds a page.
  useEffect(() => {
    if (viewMode === 'year') yearScrollRef.current?.scrollTo({ x: PAGE_W * yearIndex, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [years.length]);

  const goToIndex = useCallback((i: number) => {
    if (i < 0 || i >= months.length) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveId(months[i]);
    monthListRef.current?.scrollToIndex({ index: i, animated: true });
  }, [months]);

  const goToYearIndex = useCallback((i: number) => {
    if (i < 0 || i >= years.length) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Keep the same month-of-year where that month exists in range, so stepping
    // years doesn't also jump you to January.
    const target = monthId(years[i], monthOf(activeId));
    setActiveId(months.includes(target) ? target : monthId(years[i], 0));
    yearScrollRef.current?.scrollTo({ x: PAGE_W * i, animated: true });
  }, [years, months, activeId, PAGE_W]);

  const handleMonthMomentumEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / PAGE_W);
    const id = months[i];
    if (id !== undefined && id !== activeId) {
      setActiveId(id);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, [months, activeId, PAGE_W]);

  const handleYearMomentumEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / PAGE_W);
    const y = years[i];
    if (y !== undefined && y !== activeYear) {
      const target = monthId(y, monthOf(activeId));
      setActiveId(months.includes(target) ? target : monthId(y, 0));
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, [years, activeYear, activeId, months, PAGE_W]);

  // Stats for whatever period the header is describing.
  const periodStats = useMemo(() => {
    const y = yearOf(activeId);
    const m = monthOf(activeId);
    let net = 0, wins = 0, losses = 0, pushes = 0, settled = 0, staked = 0, pending = 0;
    bets.forEach(b => {
      const d = new Date(b.date);
      if (isNaN(d.getTime())) return;
      if (d.getFullYear() !== y) return;
      if (viewMode === 'month' && d.getMonth() !== m) return;
      if (b.status === 'pending') { pending++; return; }
      settled++;
      net += b.profit;
      staked += realStake(b);
      if (b.status === 'win') wins++;
      else if (b.status === 'loss') losses++;
      else pushes++;
    });
    return { net, wins, losses, pushes, settled, staked, pending, roi: staked > 0 ? (net / staked) * 100 : 0 };
  }, [bets, activeId, viewMode]);

  // A day's square, and a month on the year page: past $999 the cents make way
  // for the comma, "+$1,234", and from ten thousand it's shortened, "+$12.3K".
  const formatAmount = useCallback((amount: number) => (
    formatTightAmount(amount, trackingMode, unitSize)
  ), [trackingMode, unitSize]);

  const formatMonthTotal = useCallback((amount: number) => (
    trackingMode === 'units'
      ? (unitSize > 0 && amount !== 0 ? formatUnits(amount, unitSize) : '0.00u')
      : formatCurrency(amount)
  ), [trackingMode, unitSize]);

  const handleDayPress = useCallback((key: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // The nonce makes each tap a distinct param set, so tapping the same day
    // twice still re-applies the filter after it has been cleared.
    router.push({ pathname: '/bets', params: { date: key, n: String(Date.now()) } } as never);
  }, []);

  const handleDayLongPress = useCallback((key: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const [y, m, d] = key.split('-').map(Number);
    requestAddBet({ date: new Date(y, m - 1, d, 12, 0, 0, 0).toISOString() });
  }, [requestAddBet]);

  const switchView = useCallback((mode: 'month' | 'year') => {
    if (mode === viewMode) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (mode === 'year') {
      setYearOpenAt(yearIndex);
      yearPlaced.current = false;
    }
    setViewMode(mode);
  }, [viewMode, yearIndex]);

  const handleMiniMonthPress = useCallback((id: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveId(id);
    setViewMode('month');
    const i = months.indexOf(id);
    if (i >= 0) {
      requestAnimationFrame(() => monthListRef.current?.scrollToIndex({ index: i, animated: false }));
    }
  }, [months]);

  const renderMonth = useCallback(({ item }: { item: number }) => (
    <MonthPage
      id={item}
      dailyMap={dailyMap}
      betDays={betDays}
      allBetDays={allBetDays}
      pendingDays={pendingDays}
      todayKey={todayKey}
      styles={styles}
      C={Colors}
      isDark={isDark}
      formatAmount={formatAmount}
      onDayPress={handleDayPress}
      onDayLongPress={handleDayLongPress}
      popKey={replayKey}
    />
  ), [dailyMap, betDays, allBetDays, pendingDays, todayKey, styles, Colors, isDark, formatAmount, handleDayPress, handleDayLongPress, replayKey]);

  const getItemLayout = useCallback((_: ArrayLike<number> | null | undefined, i: number) => ({
    length: PAGE_W,
    offset: PAGE_W * i,
    index: i,
  }), [PAGE_W]);

  // The card's width changed (the Duo folded or opened, the phone turned): back
  // to the page that was showing, at its new place.
  const shownW = useRef(PAGE_W);
  useEffect(() => {
    if (shownW.current === PAGE_W) return;
    shownW.current = PAGE_W;
    monthListRef.current?.scrollToOffset({ offset: PAGE_W * index, animated: false });
    yearScrollRef.current?.scrollTo({ x: PAGE_W * yearIndex, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [PAGE_W]);

  const isYear = YEAR_VIEW && viewMode === 'year';
  const net = periodStats.net;
  const isZeroNet = net === 0;
  const isPositive = net > 0;
  const atStart = isYear ? yearIndex <= 0 : index <= 0;
  const atEnd = isYear ? yearIndex >= years.length - 1 : index >= months.length - 1;
  const offToday = activeId !== todayId;

  const metaLine = periodStats.settled > 0
    ? `${formatNumber(periodStats.wins)}-${formatNumber(periodStats.losses)}${periodStats.pushes > 0 ? `-${formatNumber(periodStats.pushes)}` : ''}`
      + (periodStats.staked > 0 ? ` · ${periodStats.roi >= 0 ? '+' : ''}${formatNumber(periodStats.roi, 1)}% ROI` : '')
      + (periodStats.pending > 0 ? ` · ${formatNumber(periodStats.pending)} open` : '')
    : periodStats.pending > 0
      ? `${formatNumber(periodStats.pending)} open bet${periodStats.pending === 1 ? '' : 's'}`
      : 'No bets';

  return (
    <View style={styles.container}>
      {YEAR_VIEW && (
        <View style={styles.viewSwitch}>
          <View style={styles.viewSwitchRow} onLayout={e => setSwitchW(Math.round(e.nativeEvent.layout.width))}>
            {/* The ring and its pressed-in well slide to the view you pick, stretching on the way. */}
            {switchW > 0 && (
              <Animated.View pointerEvents="none" testID="cal-view-ring" style={[styles.viewRing, { left: ringL, right: ringR }]}>
                <LinearGradient colors={SUNSET} locations={SUNSET_STOPS} start={SUNSET_START} end={SUNSET_END} style={[StyleSheet.absoluteFill, { borderRadius: 9 }]} />
                <Sheen radius={9} />
                <View style={[styles.viewRingWell, { backgroundColor: premium.pressedInBg, boxShadow: premium.pressedIn }]} />
              </Animated.View>
            )}
            {VIEWS.map(({ mode, label, Icon }) => {
              const on = viewMode === mode;
              return (
                <View
                  key={mode}
                  style={styles.viewSwitchRoom}
                  testID={`cal-view-${mode}-ring`}
                  onLayout={e => {
                    const { x, width } = e.nativeEvent.layout;
                    setSwitchBoxes(b => (b[mode]?.x === x && b[mode]?.w === width ? b : { ...b, [mode]: { x, w: width } }));
                  }}
                >
                  <FaceKey
                    on={on}
                    radius={9 - RING}
                    style={styles.viewSwitchBtn}
                    onPress={() => switchView(mode)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    testID={`cal-view-${mode}`}
                  >
                    <Icon size={13} color={on ? Colors.gradientTeal : Colors.textSecondary} />
                    <Text style={[styles.viewSwitchText, on && styles.viewSwitchTextOn]}>{label}</Text>
                  </FaceKey>
                </View>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.header}>
        <Key
          width={32}
          radius={10}
          hit={32}
          dim={0.3}
          onPress={() => (isYear ? goToYearIndex(yearIndex - 1) : goToIndex(index - 1))}
          disabled={atStart}
          accessibilityLabel={isYear ? 'Previous year' : 'Previous month'}
          testID="cal-prev"
        >
          <ChevronLeft size={18} color={Colors.textSecondary} />
        </Key>

        <TouchableOpacity
          style={styles.headerCenter}
          onPress={() => (isYear ? goToYearIndex(years.indexOf(today.getFullYear())) : goToIndex(months.indexOf(todayId)))}
          disabled={!offToday}
          activeOpacity={0.6}
          testID="cal-period-label"
        >
          {/* Month or Year, the header swaps in with it. */}
          <Pop trigger={viewMode} kind="swap" style={styles.headerCenterInner}>
            <Text style={styles.monthLabel}>
              {isYear ? activeYear : `${MONTHS[monthOf(activeId)]} ${yearOf(activeId)}`}
            </Text>
            <AnimatedNumber
              style={[styles.monthTotal, { color: isZeroNet ? Colors.textMuted : isPositive ? Colors.win : Colors.loss }]}
              value={net}
              format={formatMonthTotal}
            />
            <Text style={styles.monthMeta} numberOfLines={1}>{metaLine}</Text>
            {offToday && <Text style={styles.todayHint}>Back to today</Text>}
          </Pop>
        </TouchableOpacity>

        <Key
          width={32}
          radius={10}
          hit={32}
          dim={0.3}
          onPress={() => (isYear ? goToYearIndex(yearIndex + 1) : goToIndex(index + 1))}
          disabled={atEnd}
          accessibilityLabel={isYear ? 'Next year' : 'Next month'}
          testID="cal-next"
        >
          <ChevronRight size={18} color={Colors.textSecondary} />
        </Key>
      </View>

      {/* The grid springs to the new view's height: twelve months take less room than a month. */}
      <SmoothHeight>

      {isYear ? (
        // Years are few, so they're plain pages rather than a virtualized list,
        // and it opens where the year is: that page is drawn in place from the
        // first frame. The list this replaces drew it off to one side and then
        // scrolled to it, and on the phone the year could come up without its
        // colours until it was swiped away and back.
        <ScrollView
          ref={yearScrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: PAGE_W * yearOpenAt, y: 0 }}
          onContentSizeChange={() => {
            // Wherever contentOffset isn't honoured, put it there now.
            if (yearPlaced.current) return;
            yearPlaced.current = true;
            if (yearOpenAt > 0) yearScrollRef.current?.scrollTo({ x: PAGE_W * yearOpenAt, animated: false });
          }}
          onMomentumScrollEnd={handleYearMomentumEnd}
          testID="cal-year-carousel"
        >
          {years.map((y, i) => (Math.abs(i - yearIndex) <= YEAR_PAGES_AROUND ? (
            <YearPage
              key={y}
              year={y}
              dailyMap={dailyMap}
              todayKey={todayKey}
              todayMonth={today.getMonth()}
              todayYear={today.getFullYear()}
              styles={styles}
              C={Colors}
              isDark={isDark}
              formatAmount={formatAmount}
              onMonthPress={handleMiniMonthPress}
            />
          ) : (
            <View key={y} style={styles.yearPage} />
          )))}
        </ScrollView>
      ) : (
        <FlatList
          ref={monthListRef}
          data={months}
          keyExtractor={id => String(id)}
          renderItem={renderMonth}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          getItemLayout={getItemLayout}
          initialScrollIndex={index}
          onMomentumScrollEnd={handleMonthMomentumEnd}
          initialNumToRender={1}
          extraData={replayKey}
          windowSize={3}
          removeClippedSubviews={false}
          // A page can only ever land on an exact multiple of PAGE_W, but guard
          // anyway so a failed initial scroll can't leave the card blank.
          onScrollToIndexFailed={({ index: i }) => {
            requestAnimationFrame(() => monthListRef.current?.scrollToOffset({ offset: PAGE_W * i, animated: false }));
          }}
          testID="cal-month-carousel"
        />
      )}
      </SmoothHeight>
    </View>
  );
}
