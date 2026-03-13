import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Shadows, DarkShadows, DarkGlow, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { Bet } from '@/types/bet';

interface Props {
  bets: Bet[];
  trackingMode: 'dollars' | 'units';
  unitSize: number;
}

const { width: SCREEN_W } = Dimensions.get('window');
const CELL_SIZE = Math.floor((SCREEN_W - 32 - 36 - 12) / 7);

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

function getLocalDateKey(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) {
    const part = dateStr.split('T')[0];
    return part.includes(' ') ? part.split(' ')[0] : part;
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDailyProfitMap(bets: Bet[]): Map<string, number> {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      const day = getLocalDateKey(b.date);
      map.set(day, (map.get(day) ?? 0) + b.profit);
    });
  return map;
}

function getDailyBetDays(bets: Bet[]): Set<string> {
  const set = new Set<string>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      set.add(getLocalDateKey(b.date));
    });
  return set;
}

function toDateKey(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    containerGlow: {
      borderRadius: 18,
      marginBottom: 12,
      backgroundColor: C.card,
      ...DarkGlow,
    },
    container: {
      backgroundColor: C.card,
      borderRadius: 18,
      padding: 14,
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : { marginBottom: 12, ...Shadows.card }),
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },
    headerCenter: {
      alignItems: 'center',
      gap: 2,
    },
    navBtn: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: C.cardLight,
      alignItems: 'center',
      justifyContent: 'center',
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
    todayCell: {
      borderWidth: 1.5,
      borderColor: C.gradientOrange,
      backgroundColor: 'rgba(244,123,32,0.08)',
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
  });
}

export default function ProfitCalendar({ bets, trackingMode, unitSize }: Props) {
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  const dailyMap = useMemo(() => getDailyProfitMap(bets), [bets]);
  const betDays = useMemo(() => getDailyBetDays(bets), [bets]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    const remainder = cells.length % 7;
    if (remainder !== 0) {
      for (let i = 0; i < 7 - remainder; i++) cells.push(null);
    }
    return cells;
  }, [year, month]);

  const monthTotal = useMemo(() => {
    let total = 0;
    const mm = String(month + 1).padStart(2, '0');
    const prefix = `${year}-${mm}-`;
    dailyMap.forEach((profit, key) => {
      if (key.startsWith(prefix)) total += profit;
    });
    return total;
  }, [dailyMap, year, month]);

  const prevMonth = useCallback(() => {
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  }, [month]);

  const nextMonth = useCallback(() => {
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  }, [month]);

  const todayKey = toDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  const formatAmount = useCallback((amount: number) => {
    if (trackingMode === 'units') {
      const units = unitSize > 0 ? amount / unitSize : 0;
      if (units === 0) return '0.00u';
      const sign = units > 0 ? '+' : '';
      return `${sign}${units.toFixed(2)}u`;
    }
    if (amount === 0) return '$0.00';
    const sign = amount > 0 ? '+' : '-';
    const abs = Math.abs(amount);
    if (abs >= 1000) {
      return `${sign}${(abs / 1000).toFixed(1)}k`;
    }
    return `${sign}$${abs.toFixed(2)}`;
  }, [trackingMode, unitSize]);

  const formatMonthTotal = useCallback((amount: number) => {
    if (trackingMode === 'units') {
      const units = unitSize > 0 ? amount / unitSize : 0;
      if (units === 0) return '0.00u';
      const sign = units > 0 ? '+' : '';
      return `${sign}${units.toFixed(2)}u`;
    }
    if (amount === 0) return '$0.00';
    const sign = amount > 0 ? '+' : '-';
    const abs = Math.abs(amount);
    return `${sign}$${abs.toFixed(2)}`;
  }, [trackingMode, unitSize]);

  const isMonthZero = monthTotal === 0;
  const isMonthPositive = monthTotal > 0;

  const weeks: (number | null)[][] = [];
  for (let i = 0; i < calendarDays.length; i += 7) {
    weeks.push(calendarDays.slice(i, i + 7));
  }

  if (isDark) {
    return (
      <View style={styles.containerGlow}>
        <View style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity onPress={prevMonth} style={styles.navBtn} testID="cal-prev">
              <ChevronLeft size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.monthLabel}>{MONTHS[month]} {year}</Text>
              <Text style={[styles.monthTotal, { color: isMonthZero ? Colors.textMuted : isMonthPositive ? Colors.win : Colors.loss }]}>
                {formatMonthTotal(monthTotal)}
              </Text>
            </View>
            <TouchableOpacity onPress={nextMonth} style={styles.navBtn} testID="cal-next">
              <ChevronRight size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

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

                return (
                  <View
                    key={di}
                    testID={`cal-day-${key}`}
                    style={[
                      styles.cell,
                      isToday && styles.todayCell,
                      isWin && styles.winCell,
                      isLoss && styles.lossCell,
                      isZero && styles.zeroCell,
                    ]}
                  >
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
                      <View style={styles.profitCenter}>
                        <Text style={styles.zeroProfitText} numberOfLines={1} adjustsFontSizeToFit>
                          $0.00
                        </Text>
                      </View>
                    )}
                    {hasProfit && !isZero && (
                      <View style={styles.profitCenter}>
                        <Text style={[
                          styles.profitText,
                          isWin && styles.winProfitText,
                          isLoss && styles.lossProfitText,
                        ]} numberOfLines={1} adjustsFontSizeToFit>
                          {formatAmount(profit!)}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={prevMonth} style={styles.navBtn} testID="cal-prev">
          <ChevronLeft size={18} color={Colors.textSecondary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.monthLabel}>{MONTHS[month]} {year}</Text>
          <Text style={[styles.monthTotal, { color: isMonthZero ? Colors.textMuted : isMonthPositive ? Colors.win : Colors.loss }]}>
            {formatMonthTotal(monthTotal)}
          </Text>
        </View>
        <TouchableOpacity onPress={nextMonth} style={styles.navBtn} testID="cal-next">
          <ChevronRight size={18} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>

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

            return (
              <View
                key={di}
                testID={`cal-day-${key}`}
                style={[
                  styles.cell,
                  isToday && styles.todayCell,
                  isWin && styles.winCell,
                  isLoss && styles.lossCell,
                  isZero && styles.zeroCell,
                ]}
              >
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
                  <View style={styles.profitCenter}>
                    <Text style={styles.zeroProfitText} numberOfLines={1} adjustsFontSizeToFit>
                      $0.00
                    </Text>
                  </View>
                )}
                {hasProfit && !isZero && (
                  <View style={styles.profitCenter}>
                    <Text style={[
                      styles.profitText,
                      isWin && styles.winProfitText,
                      isLoss && styles.lossProfitText,
                    ]} numberOfLines={1} adjustsFontSizeToFit>
                      {formatAmount(profit!)}
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
