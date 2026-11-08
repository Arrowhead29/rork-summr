import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Dimensions, Image, Platform } from 'react-native';
import { Text, TextInput } from '@/components/MonoText';
import { Stack, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BarChart2, SlidersHorizontal, ChevronDown, ChevronUp, Search, X } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Bet } from '@/types/bet';
import BarChart from '@/components/charts/BarChart';
import DonutChart from '@/components/charts/DonutChart';
import LineChart from '@/components/charts/LineChart';
import {
  getBreakdown,
  getDistribution,
  oddsBucketLabel,
  ODDS_BUCKETS,
  legCountLabel,
  getProfitOverTime,
  formatOdds,
  toLocalDayKey,
  parseLocalDayKey,
  calculateTotalProfit,
  calculateROI,
  calculateKept,
  calculateBoostExtra,
  calculateWinRate,
  realStake,
  freeStake,
  hasFreeStake,
  CategoryPick,
  formatCurrency,
  formatNumber,
  formatUnits,
} from '@/utils/calculations';
import { DateRange, DATE_FILTERS, isInDateRange } from '@/utils/dateFilters';
import { noteSpeller, splitNotes } from '@/utils/notes';
import SunsetRing, { RING } from '@/components/SunsetRing';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = SCREEN_W - 32;
const CHART_W = CARD_W - 36;
const BAR_CHART_H = 230;

/**
 * The dimensions a breakdown can be cut by. Each one carries the function that
 * buckets a bet, and its key doubles as the param the Bets tab filters on, so
 * the chart and the tap-through can never disagree about what a category means.
 */
type DimensionKey = 'league' | 'sport' | 'sportsbook' | 'note' | 'odds' | 'legs';

/** A bet with two notes counts under each; one with none, under neither. */
const DIMENSIONS: {
  key: DimensionKey;
  label: string;
  noun: string;
  pick: CategoryPick;
}[] = [
  { key: 'league', label: 'League', noun: 'League', pick: b => b.league || b.sport || 'Other' },
  { key: 'sport', label: 'Sport', noun: 'Sport', pick: b => b.sport || 'Other' },
  { key: 'sportsbook', label: 'Sportsbook', noun: 'Sportsbook', pick: b => b.sportsbook || 'Other' },
  { key: 'note', label: 'Notes', noun: 'Note', pick: b => splitNotes(b.note) },
  { key: 'odds', label: 'Odds', noun: 'Odds', pick: b => oddsBucketLabel(b.odds) },
  { key: 'legs', label: 'Legs', noun: 'Leg Count', pick: b => legCountLabel(b) },
];

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 40,
    },
    filtersToggle: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
      paddingHorizontal: 4,
      paddingVertical: 8,
      alignSelf: 'flex-start' as const,
    },
    filtersToggleText: {
      color: C.textSecondary,
      fontSize: 13,
      fontWeight: '600' as const,
    },
    filtersToggleTextActive: {
      color: C.gradientTeal,
    },
    filtersContainer: {
      gap: 2,
      marginBottom: 8,
    },
    filterGroupLabel: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.6,
      marginTop: 6,
      marginLeft: 4,
    },
    filterRow: {
      flexDirection: 'row' as const,
      paddingVertical: 3,
      gap: 6,
    },
    filterChip: {
      paddingHorizontal: 13,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: C.card,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    filterChipActive: {
      backgroundColor: C.chipActiveBg,
    },
    filterText: {
      color: C.textSecondary,
      fontSize: 12,
      fontWeight: '600' as const,
    },
    filterTextActive: {
      color: C.textPrimary,
    },
    activeChipsRow: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      gap: 6,
      marginBottom: 4,
    },
    activeChip: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
      paddingLeft: 13,
      paddingRight: 9,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: C.chipActiveBg,
      marginBottom: 4,
    },
    activeChipText: {
      color: C.textPrimary,
      fontSize: 12,
      fontWeight: '600' as const,
    },
    clearAllText: {
      color: C.gradientTeal,
      fontSize: 12,
      fontWeight: '700' as const,
      paddingVertical: 6,
      paddingHorizontal: 4,
    },
    noteRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 8,
      backgroundColor: C.inputBg,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: Platform.OS === 'ios' ? 9 : 2,
      marginTop: 4,
      borderWidth: 1,
      borderColor: C.inputBorder,
    },
    noteInput: {
      flex: 1,
      color: C.inputText,
      fontSize: 14,
      padding: 0,
    },
    heroCard: {
      borderRadius: 20,
      marginBottom: 12,
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : Shadows.card),
    },
    heroGradient: {
      borderRadius: 20,
      padding: 20,
    },
    heroSectionLabel: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: '500' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.8,
      marginBottom: 6,
    },
    heroValue: {
      fontSize: 38,
      fontWeight: '800' as const,
      letterSpacing: -1,
      marginBottom: 4,
    },
    heroDivider: {
      height: 1,
      backgroundColor: C.border,
      marginVertical: 14,
    },
    metricsRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
    },
    metricItem: {
      flex: 1,
      alignItems: 'center' as const,
      gap: 4,
    },
    metricDivider: {
      width: 1,
      height: 32,
      backgroundColor: C.border,
    },
    metricLabel: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '500' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.5,
    },
    metricValue: {
      fontSize: 15,
      fontWeight: '700' as const,
    },
    segmentRow: {
      flexDirection: 'row' as const,
      gap: 6,
      marginBottom: 14,
    },
    // In a sunset ring's room (on round the one showing), where its clear border was.
    segment: {
      paddingHorizontal: 16,
      paddingVertical: 9,
      borderRadius: 10 - RING,
      alignItems: 'center' as const,
      backgroundColor: C.card,
    },
    segmentActive: {
      backgroundColor: C.chipActiveBg,
    },
    segmentText: {
      color: C.textSecondary,
      fontSize: 12,
      fontWeight: '600' as const,
    },
    segmentTextActive: {
      color: C.textPrimary,
    },
    card: {
      backgroundColor: C.card,
      borderRadius: 18,
      padding: 18,
      marginBottom: 12,
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : Shadows.card),
    },
    cardTitle: {
      color: C.textSecondary,
      fontSize: 14,
      fontWeight: '600' as const,
      marginBottom: 14,
    },
    chartCenter: {
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      width: '100%' as const,
    },
    emptyState: {
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      paddingTop: 80,
      paddingHorizontal: 32,
    },
    emptyIcon: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: C.cardLight,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      marginBottom: 18,
    },
    emptyTitle: {
      color: C.textPrimary,
      fontSize: 18,
      fontWeight: '700' as const,
      marginBottom: 6,
    },
    emptySubtitle: {
      color: C.textMuted,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'center' as const,
    },
    highlightRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      paddingVertical: 11,
    },
    highlightDivider: {
      height: 1,
      backgroundColor: C.border,
    },
    highlightLeft: {
      flex: 1,
      marginRight: 12,
    },
    highlightLabel: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.5,
      marginBottom: 3,
    },
    highlightSub: {
      color: C.textSecondary,
      fontSize: 13,
    },
    highlightValue: {
      fontSize: 16,
      fontWeight: '700' as const,
    },
    noMatch: {
      color: C.textMuted,
      fontSize: 13,
      textAlign: 'center' as const,
      paddingVertical: 28,
    },
  });
}

export default function StatsScreen() {
  const { bets, settings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);

  const [dimensionKey, setDimensionKey] = useState<DimensionKey>('league');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateRange>('all');
  const [leagueFilter, setLeagueFilter] = useState<string | null>(null);
  const [sportFilter, setSportFilter] = useState<string | null>(null);
  const [bookFilter, setBookFilter] = useState<string | null>(null);
  const [oddsFilter, setOddsFilter] = useState<string | null>(null);
  // Bets whose note has this in it: "Conglomerate", "Boost". Worked out a
  // moment behind the keys, so typing stays quick with the charts redrawing.
  const [noteQuery, setNoteQuery] = useState('');
  const noteFilter = useDeferredValue(noteQuery).trim().toLowerCase();
  // Free bets on their own — what they turned into — or only the player's own money.
  const [stakeFilter, setStakeFilter] = useState<string | null>(null);
  // Free bets have no stake of the player's own for an ROI: what counts is how
  // much of the free money they kept, by category as well as in all.
  const freeOnly = stakeFilter === 'Free';

  // Notes once any bet has one, each as most of the bets write it.
  const dimensions = useMemo(() => {
    const anyNotes = bets.some(b => splitNotes(b.note).length > 0);
    const spell = noteSpeller(bets);
    return DIMENSIONS.flatMap(d => {
      if (d.key !== 'note') return [d];
      return anyNotes ? [{ ...d, pick: (b: Bet) => spell(b.note) }] : [];
    });
  }, [bets]);
  const dimension = dimensions.find(d => d.key === dimensionKey) ?? dimensions[0];

  // Options come from the bets themselves rather than from the settings lists:
  // filtering by a league you have never bet is a dead end, and one you turned
  // off in settings but used last season still matters here.
  const optionsFor = useCallback((pick: (b: Bet) => string) => {
    const seen = new Set<string>();
    bets.forEach(b => seen.add(pick(b)));
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [bets]);

  const leagueOptions = useMemo(() => optionsFor(b => b.league || b.sport || 'Other'), [optionsFor]);
  const sportOptions = useMemo(() => optionsFor(b => b.sport || 'Other'), [optionsFor]);
  const bookOptions = useMemo(() => optionsFor(b => b.sportsbook || 'Other'), [optionsFor]);
  const oddsOptions = useMemo(() => {
    const present = new Set(bets.map(b => oddsBucketLabel(b.odds)));
    // Price bands read as a scale, so keep them in price order rather than
    // alphabetical, and only offer the ones actually represented.
    return [...ODDS_BUCKETS, 'Unknown'].filter(band => present.has(band));
  }, [bets]);
  const stakeOptions = useMemo(() => (
    bets.some(hasFreeStake) && bets.some(b => !hasFreeStake(b)) ? ['Free', 'Cash'] : []
  ), [bets]);

  const filteredBets = useMemo(() => {
    let list = bets;
    if (dateFilter !== 'all') list = list.filter(b => isInDateRange(b, dateFilter));
    if (leagueFilter) list = list.filter(b => (b.league || b.sport || 'Other') === leagueFilter);
    if (sportFilter) list = list.filter(b => (b.sport || 'Other') === sportFilter);
    if (bookFilter) list = list.filter(b => (b.sportsbook || 'Other') === bookFilter);
    if (oddsFilter) list = list.filter(b => oddsBucketLabel(b.odds) === oddsFilter);
    if (noteFilter) list = list.filter(b => (b.note ?? '').toLowerCase().includes(noteFilter));
    if (stakeFilter) list = list.filter(b => hasFreeStake(b) === (stakeFilter === 'Free'));
    return list;
  }, [bets, dateFilter, leagueFilter, sportFilter, bookFilter, oddsFilter, noteFilter, stakeFilter]);

  const activeFilterCount =
    (dateFilter !== 'all' ? 1 : 0) +
    (leagueFilter ? 1 : 0) + (sportFilter ? 1 : 0) +
    (bookFilter ? 1 : 0) + (oddsFilter ? 1 : 0) + (noteFilter ? 1 : 0) + (stakeFilter ? 1 : 0);

  const clearAll = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDateFilter('all');
    setLeagueFilter(null);
    setSportFilter(null);
    setBookFilter(null);
    setOddsFilter(null);
    setNoteQuery('');
    setStakeFilter(null);
  }, []);

  const summary = useMemo(() => {
    const settled = filteredBets.filter(b => b.status !== 'pending');
    const staked = settled.reduce((sum, b) => sum + realStake(b), 0);
    const count = (status: Bet['status']) => filteredBets.filter(b => b.status === status).length;
    return {
      wins: count('win'),
      losses: count('loss'),
      pushes: count('push'),
      open: count('pending'),
      net: calculateTotalProfit(filteredBets),
      roi: calculateROI(filteredBets),
      winRate: calculateWinRate(filteredBets),
      count: filteredBets.length,
      avgStake: settled.length > 0 ? staked / settled.length : 0,
      // Free bets: what the free money turned into, and how much of it there was.
      kept: calculateKept(filteredBets),
      freeUsed: settled.reduce((sum, b) => sum + freeStake(b), 0),
    };
  }, [filteredBets]);

  const money = useCallback((v: number) => (
    settings.trackingMode === 'units' ? formatUnits(v, settings.unitSize ?? 25) : formatCurrency(v)
  ), [settings.trackingMode, settings.unitSize]);

  const barData = useMemo(
    () =>
      getBreakdown(filteredBets, dimension.pick, freeOnly ? freeStake : realStake).map(s => ({
        label: s.key,
        value: s.profit,
        wins: s.wins,
        losses: s.losses,
        pushes: s.pushes,
        settled: s.settled,
        staked: s.staked,
      })),
    [filteredBets, dimension, freeOnly]
  );

  const donutData = useMemo(
    () => getDistribution(filteredBets, dimension.pick, freeOnly ? freeStake : realStake),
    [filteredBets, dimension, freeOnly]
  );


  const profitOverTime = useMemo(() => getProfitOverTime(filteredBets), [filteredBets]);

  /**
   * The standouts in whatever is currently filtered. Each one is a real bet or a
   * real day, so they all link somewhere rather than being trivia.
   */
  const highlights = useMemo(() => {
    const wins = filteredBets.filter(b => b.status === 'win');

    const biggestWin = wins.reduce<Bet | null>(
      (best, b) => (best === null || b.profit > best.profit ? b : best), null);

    // "Longest" means the price that paid the most per dollar, so a positive
    // number always beats a negative one and -110 beats -250.
    const longestOddsWin = wins.reduce<Bet | null>((best, b) => {
      const n = parseInt(b.odds, 10);
      if (isNaN(n) || n === 0) return best;
      if (best === null) return b;
      const bestN = parseInt(best.odds, 10);
      return n > bestN ? b : best;
    }, null);

    // Bucketed by calendar month rather than by any ordering within a day, so
    // this doesn't depend on the sequence bets happen to sit in.
    const byMonth = new Map<string, number>();
    filteredBets
      .filter(b => b.status !== 'pending')
      .forEach(b => {
        const d = new Date(b.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        byMonth.set(key, (byMonth.get(key) ?? 0) + b.profit);
      });
    let bestMonth: { key: string; profit: number } | null = null;
    byMonth.forEach((profit, key) => {
      if (bestMonth === null || profit > bestMonth.profit) bestMonth = { key, profit };
    });

    // A volume record rather than a money one, counting every bet placed that
    // day including any still open.
    const countByDay = new Map<string, number>();
    filteredBets.forEach(b => {
      const key = toLocalDayKey(b.date);
      countByDay.set(key, (countByDay.get(key) ?? 0) + 1);
    });
    let busiestDay: { key: string; count: number } | null = null;
    countByDay.forEach((count, key) => {
      if (busiestDay === null || count > busiestDay.count) busiestDay = { key, count };
    });

    const byDay = new Map<string, number>();
    filteredBets
      .filter(b => b.status !== 'pending')
      .forEach(b => {
        const key = toLocalDayKey(b.date);
        byDay.set(key, (byDay.get(key) ?? 0) + b.profit);
      });
    let bestDay: { key: string; profit: number } | null = null;
    byDay.forEach((profit, key) => {
      if (bestDay === null || profit > bestDay.profit) bestDay = { key, profit };
    });

    return {
      biggestWin,
      longestOddsWin,
      bestDay: bestDay as { key: string; profit: number } | null,
      bestMonth: bestMonth as { key: string; profit: number } | null,
      busiestDay: busiestDay as { key: string; count: number } | null,
      // What boosts added to the wins, over what they'd have won without.
      boosts: calculateBoostExtra(filteredBets),
    };
  }, [filteredBets]);

  const openBet = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: '/bet-detail', params: { id } } as never);
  }, []);

  const openDay = useCallback((dayKey: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: '/bets', params: { date: dayKey, n: String(Date.now()) } } as never);
  }, []);

  const monthLabel = useCallback((key: string) => {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, []);

  const betLabel = useCallback((b: Bet) => (
    b.team || b.league || b.sport || (b.isParlay ? 'Parlay' : 'Bet')
  ), []);

  /** Tap-through carries the whole filter set, not just the category tapped. */
  const inspect = useCallback((value: string) => {
    const params: Record<string, string> = { n: String(Date.now()) };
    if (leagueFilter) params.league = leagueFilter;
    if (sportFilter) params.sport = sportFilter;
    if (bookFilter) params.sportsbook = bookFilter;
    if (oddsFilter) params.odds = oddsFilter;
    if (stakeFilter) params.stake = stakeFilter.toLowerCase();
    params[dimension.key] = value;
    router.push({ pathname: '/bets', params } as never);
  }, [dimension.key, leagueFilter, sportFilter, bookFilter, oddsFilter, stakeFilter]);

  const selectDimension = useCallback((key: DimensionKey) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDimensionKey(key);
  }, []);

  const tap = useCallback((fn: () => void) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    fn();
  }, []);

  const header = (
    <Stack.Screen
      options={{
        headerShown: true,
        headerTitle: () => <Image source={require('@/assets/images/wordmark.png')} style={{ height: 23, width: 120 }} resizeMode="contain" />,
        headerTitleAlign: 'left',
      }}
    />
  );

  if (bets.length === 0) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}>
            <BarChart2 size={32} color={Colors.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>No Stats Yet</Text>
          <Text style={styles.emptySubtitle}>
            Log a few bets and this is where you&apos;ll see what is actually working.
          </Text>
        </View>
      </View>
    );
  }

  const chipRow = (
    label: string,
    options: string[],
    selected: string | null,
    set: (v: string | null) => void,
    testPrefix: string
  ) => {
    if (options.length < 2) return null;
    return (
      <>
        <Text style={styles.filterGroupLabel}>{label}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Pressable
            style={[styles.filterChip, selected === null && styles.filterChipActive]}
            onPress={() => tap(() => set(null))}
            testID={`${testPrefix}-all`}
          >
            <Text style={[styles.filterText, selected === null && styles.filterTextActive]}>All</Text>
          </Pressable>
          {options.map(opt => (
            <Pressable
              key={opt}
              style={[styles.filterChip, selected === opt && styles.filterChipActive]}
              onPress={() => tap(() => set(selected === opt ? null : opt))}
              testID={`${testPrefix}-${opt}`}
            >
              <Text style={[styles.filterText, selected === opt && styles.filterTextActive]}>{opt}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </>
    );
  };

  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (dateFilter !== 'all') {
    activeChips.push({
      key: 'date',
      label: DATE_FILTERS.find(f => f.value === dateFilter)?.label ?? dateFilter,
      clear: () => setDateFilter('all'),
    });
  }
  if (leagueFilter) activeChips.push({ key: 'league', label: leagueFilter, clear: () => setLeagueFilter(null) });
  if (sportFilter) activeChips.push({ key: 'sport', label: sportFilter, clear: () => setSportFilter(null) });
  if (bookFilter) activeChips.push({ key: 'book', label: bookFilter, clear: () => setBookFilter(null) });
  if (oddsFilter) activeChips.push({ key: 'odds', label: oddsFilter, clear: () => setOddsFilter(null) });
  if (noteFilter) activeChips.push({ key: 'note', label: `Note: ${noteQuery.trim()}`, clear: () => setNoteQuery('') });
  if (stakeFilter) activeChips.push({ key: 'stake', label: `${stakeFilter} Bets`, clear: () => setStakeFilter(null) });

  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >

        <Pressable
          style={styles.filtersToggle}
          onPress={() => tap(() => setFiltersExpanded(e => !e))}
          testID="stats-filters-toggle"
        >
          <SlidersHorizontal size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />
          <Text style={[styles.filtersToggleText, activeFilterCount > 0 && styles.filtersToggleTextActive]}>
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </Text>
          {filtersExpanded
            ? <ChevronUp size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />
            : <ChevronDown size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />}
        </Pressable>

        {filtersExpanded && (
          <View style={styles.filtersContainer}>
            <Text style={styles.filterGroupLabel}>When</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {DATE_FILTERS.map(f => (
                <Pressable
                  key={f.value}
                  style={[styles.filterChip, dateFilter === f.value && styles.filterChipActive]}
                  onPress={() => tap(() => setDateFilter(f.value))}
                  testID={`stats-date-${f.value}`}
                >
                  <Text style={[styles.filterText, dateFilter === f.value && styles.filterTextActive]}>{f.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {chipRow('League', leagueOptions, leagueFilter, setLeagueFilter, 'stats-league')}
            {chipRow('Sport', sportOptions, sportFilter, setSportFilter, 'stats-sport')}
            {chipRow('Sportsbook', bookOptions, bookFilter, setBookFilter, 'stats-book')}
            {chipRow('Odds', oddsOptions, oddsFilter, setOddsFilter, 'stats-odds')}
            {chipRow('Stake', stakeOptions, stakeFilter, setStakeFilter, 'stats-stake')}
            <Text style={styles.filterGroupLabel}>Note</Text>
            <View style={styles.noteRow}>
              <Search size={14} color={Colors.textMuted} />
              <TextInput
                style={styles.noteInput}
                value={noteQuery}
                onChangeText={setNoteQuery}
                placeholder="Note contains…"
                placeholderTextColor={Colors.placeholder}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                clearButtonMode="while-editing"
                testID="stats-note-input"
              />
            </View>
          </View>
        )}

        {activeChips.length > 0 && (
          <View style={styles.activeChipsRow}>
            {activeChips.map(c => (
              <Pressable key={c.key} style={styles.activeChip} onPress={() => tap(c.clear)} testID={`stats-clear-${c.key}`}>
                <Text style={styles.activeChipText}>{c.label}</Text>
                <X size={13} color={Colors.textSecondary} />
              </Pressable>
            ))}
            {activeChips.length > 1 && (
              <Pressable onPress={clearAll} testID="stats-clear-all">
                <Text style={styles.clearAllText}>Clear all</Text>
              </Pressable>
            )}
          </View>
        )}

        <View style={styles.heroCard}>
          <LinearGradient colors={[Colors.cardLight, Colors.card]} style={styles.heroGradient}>
            <Text style={styles.heroSectionLabel}>
              {activeFilterCount > 0 ? 'Filtered Net' : 'All-Time Net'}
            </Text>
            <Text style={[styles.heroValue, { color: summary.net > 0 ? Colors.win : summary.net < 0 ? Colors.loss : Colors.textMuted }]}>
              {money(summary.net)}
            </Text>
            {/* Won-lost(-pushed), as a record reads: 12-30, or 12-30-1 with a push —
                in the look of the Win % and ROI labels below. */}
            <Text style={styles.metricLabel} testID="stats-record">
              Record {formatNumber(summary.wins)}-{formatNumber(summary.losses)}{summary.pushes > 0 ? `-${formatNumber(summary.pushes)}` : ''}
              {summary.open > 0 ? ` · ${formatNumber(summary.open)} open` : ''}
            </Text>

            <View style={styles.heroDivider} />

            <View style={styles.metricsRow}>
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Win %</Text>
                <Text style={[styles.metricValue, { color: summary.winRate >= 50 ? Colors.win : Colors.loss }]}>
                  {formatNumber(summary.winRate, 1)}%
                </Text>
              </View>
              <View style={styles.metricDivider} />
              {freeOnly ? (
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>Kept</Text>
                  <Text style={[styles.metricValue, { color: summary.kept >= 0 ? Colors.win : Colors.loss }]} testID="stats-kept">
                    {formatNumber(summary.kept, 1)}%
                  </Text>
                </View>
              ) : (
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>ROI</Text>
                  <Text style={[styles.metricValue, { color: summary.roi >= 0 ? Colors.win : Colors.loss }]}>
                    {formatNumber(summary.roi, 1)}%
                  </Text>
                </View>
              )}
              <View style={styles.metricDivider} />
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Bets</Text>
                <Text style={[styles.metricValue, { color: Colors.textPrimary }]}>
                  {formatNumber(summary.count)}
                </Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>{freeOnly ? 'Free Used' : 'Avg Stake'}</Text>
                <Text style={[styles.metricValue, { color: Colors.textPrimary }]} testID="stats-stake-metric">
                  {money(freeOnly ? summary.freeUsed : summary.avgStake)}
                </Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.segmentRow}
        >
          {dimensions.map(d => {
            const selected = d.key === dimension.key;
            return (
              <SunsetRing key={d.key} on={selected} radius={10} fill={Colors.background} testID={`stats-dimension-${d.key}-ring`}>
                <Pressable
                  style={[styles.segment, selected && styles.segmentActive]}
                  onPress={() => selectDimension(d.key)}
                  testID={`stats-dimension-${d.key}`}
                >
                  <Text
                    style={[styles.segmentText, selected && styles.segmentTextActive]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                  >
                    {d.label}
                  </Text>
                </Pressable>
              </SunsetRing>
            );
          })}
        </ScrollView>

        {filteredBets.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.noMatch}>No bets match these filters.</Text>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Profit Over Time</Text>
              <View style={styles.chartCenter}>
                <LineChart
                  key={`line-${activeFilterCount}-${filteredBets.length}`}
                  data={profitOverTime}
                  width={CHART_W}
                  height={180}
                  trackingMode={settings.trackingMode}
                  unitSize={settings.unitSize}
                />
              </View>
            </View>

            {(highlights.biggestWin || highlights.longestOddsWin || highlights.bestDay
              || highlights.bestMonth || highlights.busiestDay) && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Highlights</Text>

                {highlights.biggestWin && (
                  <Pressable
                    style={styles.highlightRow}
                    onPress={() => openBet(highlights.biggestWin!.id)}
                    testID="highlight-biggest-win"
                  >
                    <View style={styles.highlightLeft}>
                      <Text style={styles.highlightLabel}>Biggest Win</Text>
                      <Text style={styles.highlightSub} numberOfLines={1}>
                        {betLabel(highlights.biggestWin)} · {formatOdds(highlights.biggestWin.odds)}
                      </Text>
                    </View>
                    <Text style={[styles.highlightValue, { color: Colors.win }]}>
                      {money(highlights.biggestWin.profit)}
                    </Text>
                  </Pressable>
                )}

                {highlights.biggestWin && highlights.longestOddsWin && <View style={styles.highlightDivider} />}

                {highlights.longestOddsWin && (
                  <Pressable
                    style={styles.highlightRow}
                    onPress={() => openBet(highlights.longestOddsWin!.id)}
                    testID="highlight-longest-odds"
                  >
                    <View style={styles.highlightLeft}>
                      <Text style={styles.highlightLabel}>Longest Odds Won</Text>
                      <Text style={styles.highlightSub} numberOfLines={1}>
                        {betLabel(highlights.longestOddsWin)} · {money(highlights.longestOddsWin.profit)}
                      </Text>
                    </View>
                    <Text style={[styles.highlightValue, { color: Colors.gradientTeal }]}>
                      {formatOdds(highlights.longestOddsWin.odds)}
                    </Text>
                  </Pressable>
                )}

                {highlights.longestOddsWin && highlights.bestDay && <View style={styles.highlightDivider} />}

                {highlights.bestDay && (
                  <Pressable
                    style={styles.highlightRow}
                    onPress={() => openDay(highlights.bestDay!.key)}
                    testID="highlight-best-day"
                  >
                    <View style={styles.highlightLeft}>
                      <Text style={styles.highlightLabel}>Best Day</Text>
                      <Text style={styles.highlightSub} numberOfLines={1}>
                        {parseLocalDayKey(highlights.bestDay.key).toLocaleDateString('en-US', {
                          weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
                        })}
                      </Text>
                    </View>
                    <Text style={[styles.highlightValue, {
                      color: highlights.bestDay.profit > 0 ? Colors.win
                        : highlights.bestDay.profit < 0 ? Colors.loss : Colors.textMuted,
                    }]}>
                      {money(highlights.bestDay.profit)}
                    </Text>
                  </Pressable>
                )}

                {highlights.bestDay && highlights.bestMonth && <View style={styles.highlightDivider} />}

                {highlights.bestMonth && (
                  <View style={styles.highlightRow} testID="highlight-best-month">
                    <View style={styles.highlightLeft}>
                      <Text style={styles.highlightLabel}>Best Month</Text>
                      <Text style={styles.highlightSub} numberOfLines={1}>
                        {monthLabel(highlights.bestMonth.key)}
                      </Text>
                    </View>
                    <Text style={[styles.highlightValue, {
                      color: highlights.bestMonth.profit > 0 ? Colors.win
                        : highlights.bestMonth.profit < 0 ? Colors.loss : Colors.textMuted,
                    }]}>
                      {money(highlights.bestMonth.profit)}
                    </Text>
                  </View>
                )}

                {highlights.bestMonth && highlights.busiestDay && <View style={styles.highlightDivider} />}

                {highlights.busiestDay && (
                  <Pressable
                    style={styles.highlightRow}
                    onPress={() => openDay(highlights.busiestDay!.key)}
                    testID="highlight-busiest-day"
                  >
                    <View style={styles.highlightLeft}>
                      <Text style={styles.highlightLabel}>Most Bets in a Day</Text>
                      <Text style={styles.highlightSub} numberOfLines={1}>
                        {parseLocalDayKey(highlights.busiestDay.key).toLocaleDateString('en-US', {
                          weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
                        })}
                      </Text>
                    </View>
                    <Text style={[styles.highlightValue, { color: Colors.textPrimary }]}>
                      {formatNumber(highlights.busiestDay.count)}
                    </Text>
                  </Pressable>
                )}

                {/* A boosted win is a win, so there's always a row above this one. */}
                {highlights.boosts.wins > 0 && (
                  <>
                    <View style={styles.highlightDivider} />
                    <View style={styles.highlightRow} testID="highlight-boosts">
                      <View style={styles.highlightLeft}>
                        <Text style={styles.highlightLabel}>Extra from Boosts</Text>
                        <Text style={styles.highlightSub} numberOfLines={1}>
                          {formatNumber(highlights.boosts.wins)} boosted {highlights.boosts.wins === 1 ? 'win' : 'wins'}
                        </Text>
                      </View>
                      <Text style={[styles.highlightValue, { color: Colors.win }]}>
                        {money(highlights.boosts.extra)}
                      </Text>
                    </View>
                  </>
                )}
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Profit by {dimension.noun}</Text>
              <View style={styles.chartCenter}>
                {/* Keyed by dimension and filter set so any change remounts the
                    chart and replays the grow-in, the way swiping the old
                    carousel did. */}
                <BarChart
                  key={`bar-${dimension.key}-${activeFilterCount}-${filteredBets.length}`}
                  data={barData}
                  width={CHART_W}
                  height={BAR_CHART_H}
                  trackingMode={settings.trackingMode}
                  unitSize={settings.unitSize}
                  onInspect={inspect}
                  rateLabel={freeOnly ? 'Kept' : 'ROI'}
                />
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{dimension.noun} Distribution</Text>
              <View style={styles.chartCenter}>
                <DonutChart
                  key={`donut-${dimension.key}-${activeFilterCount}-${filteredBets.length}`}
                  data={donutData}
                  size={180}
                  trackingMode={settings.trackingMode}
                  unitSize={settings.unitSize}
                  onInspect={inspect}
                />
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
