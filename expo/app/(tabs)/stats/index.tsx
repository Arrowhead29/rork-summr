import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Image, Platform, Animated, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Text } from '@/components/MonoText';
import { Stack, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BarChart2, SlidersHorizontal, ChevronDown, ChevronUp, ChevronRight, Search, X } from 'lucide-react-native';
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
  formatSlipAmount,
  formatNumber,
  formatUnits,
} from '@/utils/calculations';
import { DateRange, DATE_FILTERS, isInDateRange } from '@/utils/dateFilters';
import { noteSpeller, splitNotes } from '@/utils/notes';
import { rafters, RaftersList } from '@/utils/rafters';
import AnimatedNumber from '@/components/AnimatedNumber';
import LitBackground, { useHeaderOffset } from '@/components/premium/LitBackground';
import Odometer from '@/components/premium/Odometer';
import Rise from '@/components/premium/Rise';
import Scope, { SCOPE_PAD } from '@/components/premium/Scope';
import SwellPanel from '@/components/premium/SwellPanel';
import SlideRing from '@/components/premium/SlideRing';
import PickKey from '@/components/premium/PickKey';
import Pressy from '@/components/premium/Pressy';
import KeyFace from '@/components/premium/KeyFace';
import PressRow, { RowChevron } from '@/components/premium/PressRow';
import { WellInput } from '@/components/premium/Well';
import { usePremium } from '@/components/premium/tokens';
import { useTabReturn, useTabTop } from '@/components/premium/useTabReturn';
import { usePanes } from '@/components/premium/usePanes';
import AddHint from '@/components/premium/AddHint';
import FilterCard from '@/components/premium/FilterCard';
import { fadeTo } from '@/constants/motion';

const BAR_CHART_H = 230;
/** The Filters key's height: the panel grows out of it and keeps it as its top row. */
const TOGGLE_H = 31;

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

/** One standout in the Highlights card; a row with somewhere to go opens it. */
interface Highlight {
  key: string;
  label: string;
  sub: string;
  value: string;
  color: string;
  onPress?: () => void;
  testID: string;
}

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
    // Scrolled, the page's top edge casts a soft shadow under the header.
    // The left pane on the open Duo.
    statsPane: {
      zIndex: 2,
    },
    // In the filter card there's room for the chips to wrap rather than scroll.
    filterWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingVertical: 3,
      gap: 6,
    },
    edgeShadow: {
      position: 'absolute' as const,
      left: 0,
      right: 0,
      height: 18,
      boxShadow: 'inset 0px 14px 12px -10px rgba(0,0,0,0.55)',
    },
    // The Filters key, as on Bets: it swells into a panel over what's below.
    toolbarRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      marginBottom: 10,
      zIndex: 1,
    },
    // While the panel's out it lies over the cards below.
    toolbarRowOver: {
      zIndex: 5,
    },
    filtersToggle: {
      height: TOGGLE_H,
      paddingLeft: 11,
      paddingRight: 10,
      borderRadius: 10,
      justifyContent: 'center' as const,
    },
    filtersFace: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
    },
    filtersHeader: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
      height: TOGGLE_H,
      paddingLeft: 11,
      alignSelf: 'flex-start' as const,
    },
    filtersPanelBody: {
      paddingHorizontal: 8,
      paddingBottom: 10,
    },
    filtersToggleText: {
      color: C.textSecondary,
      fontSize: 13,
      fontWeight: '600' as const,
    },
    filtersToggleTextActive: {
      color: C.gradientTeal,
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
      marginBottom: 6,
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
    // The note search, pressed into the panel as Add Bet's fields are.
    noteField: {
      marginTop: 4,
      marginHorizontal: 2,
    },
    noteInput: {
      color: C.inputText,
      fontSize: 14,
      paddingLeft: 34,
      paddingRight: 12,
      paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    },
    noteIcon: {
      position: 'absolute' as const,
      left: 12,
      top: 0,
      bottom: 0,
      justifyContent: 'center' as const,
    },
    // Lit from above, as on the Dashboard: its top edge catches the glow.
    heroCard: {
      borderRadius: 20,
      marginBottom: 12,
      ...(isDark
        ? { ...DARK_CARD_BORDER, borderTopColor: 'rgba(255,186,140,0.24)', boxShadow: '0px 20px 40px rgba(0,0,0,0.45)' }
        : Shadows.card),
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
    // The breakdowns run edge to edge, so they scroll right off the screen.
    segmentScroll: {
      marginHorizontal: -16,
      marginBottom: 12,
    },
    segmentRow: {
      paddingHorizontal: 16,
      paddingVertical: 2,
    },
    dimensionKey: {
      paddingHorizontal: 14,
    },
    card: {
      backgroundColor: C.card,
      borderRadius: 18,
      padding: 18,
      marginBottom: 12,
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : Shadows.card),
    },
    // A card of rows: they run to its edges, so each lights up all the way across
    // (the last one's light rounds off with the card's corners).
    rowsCard: {
      paddingHorizontal: 0,
      paddingBottom: 0,
    },
    cardTitle: {
      color: C.textSecondary,
      fontSize: 14,
      fontWeight: '600' as const,
      marginBottom: 14,
    },
    rowsCardHead: {
      flexDirection: 'row' as const,
      alignItems: 'flex-start' as const,
      justifyContent: 'space-between' as const,
      marginLeft: 18,
      marginRight: 10,
      marginBottom: -10,
    },
    raftersLink: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 2,
      paddingHorizontal: 8,
      paddingVertical: 6,
      marginTop: -6,
    },
    raftersLinkText: {
      color: C.gradientTeal,
      fontSize: 12,
      fontWeight: '700' as const,
    },
    chartCenter: {
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      width: '100%' as const,
    },
    emptyState: {
      flex: 1,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      paddingHorizontal: 40,
      paddingTop: 60,
      gap: 12,
    },
    emptyIcon: {
      width: 80,
      height: 80,
      borderRadius: 40,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      marginBottom: 8,
    },
    emptyTitle: {
      color: C.textPrimary,
      fontSize: 22,
      fontWeight: '700' as const,
    },
    emptySubtitle: {
      color: C.textMuted,
      fontSize: 15,
      lineHeight: 22,
      textAlign: 'center' as const,
    },
    emptyHint: {
      position: 'absolute' as const,
      bottom: 50,
      left: 0,
      right: 0,
      alignItems: 'center' as const,
      gap: 4,
    },
    emptyHintText: {
      color: C.textMuted,
      fontSize: 14,
      fontWeight: '500' as const,
      textAlign: 'center' as const,
    },
    highlightRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      paddingVertical: 12,
      paddingHorizontal: 18,
    },
    highlightDivider: {
      height: 1,
      backgroundColor: C.border,
      marginHorizontal: 18,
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
    // Rows that go somewhere carry a chevron; the rest keep its room, so the figures line up.
    highlightChevron: {
      width: 22,
      alignItems: 'flex-end' as const,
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
  const premium = usePremium();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const headerHeight = useHeaderOffset();
  // One column on a phone; on the open Duo, two panes either side of the fold.
  const { two, leftW, rightW, leftX, rightX, width, rail } = usePanes();
  // The charts are in the right pane (or the one column).
  const CHART_W = rightW - 36;
  // Back from another tab, the cards land again and the charts draw themselves in.
  const back = useTabReturn('stats');
  // A tap on the Stats tab while it's showing: back to the top.
  const scrollRef = useRef<ScrollViewInstance>(null);
  useTabTop(scrollRef);

  const [dimensionKey, setDimensionKey] = useState<DimensionKey>('league');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  // Opened on the open Duo, the filters are a card that's always out: no panel to leave open.
  useEffect(() => { if (two) setFiltersExpanded(false); }, [two]);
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

  // The toolbar's width and the Filters key's, for the panel to grow from one to the other.
  const [rowW, setRowW] = useState(0);
  const [pillW, setPillW] = useState(104);

  // The page's top edge shadow, once it's scrolled.
  const edge = useRef(new Animated.Value(0)).current;
  const edgeOn = useRef(false);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const on = e.nativeEvent.contentOffset.y > 1;
    if (on === edgeOn.current) return;
    edgeOn.current = on;
    fadeTo(edge, on ? 1 : 0, 180).start();
  }, [edge]);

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
  const dimensionKeys = useMemo(() => dimensions.map(d => d.key), [dimensions]);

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

  // What's put down, as against what's won or lost: no sign.
  const staked = useCallback((v: number) => formatSlipAmount(v, settings.trackingMode, settings.unitSize ?? 25), [settings.trackingMode, settings.unitSize]);
  const money = useCallback((v: number) => (
    settings.trackingMode === 'units' ? formatUnits(v, settings.unitSize ?? 25) : formatCurrency(v)
  ), [settings.trackingMode, settings.unitSize]);

  // The net rolls up once the card has landed, and again whenever the filters
  // give a new one (once they've settled); tap it to roll it again.
  const [rollKey, setRollKey] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setRollKey(1), 260);
    return () => clearTimeout(t);
  }, []);
  const netText = money(summary.net);
  const lastNet = useRef(netText);
  useEffect(() => {
    if (lastNet.current === netText) return;
    lastNet.current = netText;
    const t = setTimeout(() => setRollKey(k => k + 1), 250);
    return () => clearTimeout(t);
  }, [netText]);

  // The figures count up from nothing the first time they're shown, as on the
  // Dashboard; after that they count from one value to the next.
  const counted = useRef(false);
  const countFrom = counted.current ? undefined : 0;
  useEffect(() => {
    if (bets.length > 0) counted.current = true;
  });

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
    // The best of each, by the same ranking the Rafters hangs its slips by, so
    // the two always agree. "Longest" is the price that paid the most per
    // dollar: a plus price beats a minus one, and -110 beats -250.
    const biggestWin = rafters(filteredBets, 'payout', 1)[0] ?? null;
    const longestOddsWin = rafters(filteredBets, 'odds', 1)[0] ?? null;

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

  // The Rafters: the five best slips ever cashed, all-time whatever's filtered
  // here. A highlight that hangs there opens the Rafters at its slip; one that
  // doesn't (the best of a filtered few) opens the bet itself.
  const hung = useMemo(() => ({
    odds: rafters(bets, 'odds').map(b => b.id),
    payout: rafters(bets, 'payout').map(b => b.id),
  }), [bets]);
  const openRafters = useCallback((list?: RaftersList, id?: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const params: Record<string, string> = {};
    if (list) params.list = list;
    if (id) params.id = id;
    router.push({ pathname: '/rafters', params } as never);
  }, []);
  const openBest = useCallback((list: RaftersList, id: string) => {
    if (hung[list].includes(id)) openRafters(list, id);
    else openBet(id);
  }, [hung, openRafters, openBet]);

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
      // The header's see-through, as on the Dashboard: the glow starts at the very top, behind it.
      <View style={[styles.container, { paddingTop: headerHeight }]}>
        <LitBackground id="stats" />
        {header}
        {/* Laid out as the other tabs' empty screens are: in the middle, with the way to the + under it. */}
        <View style={styles.emptyState}>
          <LinearGradient
            colors={[Colors.gradientTeal + '30', Colors.gradientFuschia + '30']}
            style={styles.emptyIcon}
          >
            <BarChart2 size={36} color={Colors.gradientTeal} />
          </LinearGradient>
          <Text style={styles.emptyTitle}>No Stats Yet</Text>
          <Text style={styles.emptySubtitle}>
            Log a few bets to see{'\n'}what’s actually working
          </Text>
        </View>
        <AddHint text="Tap + to add a bet" style={styles.emptyHint} textStyle={styles.emptyHintText} />
      </View>
    );
  }

  const chipRow = (
    label: string,
    options: string[],
    selected: string | null,
    set: (v: string | null) => void,
    testPrefix: string,
    wrap = false,
  ) => {
    if (options.length < 2) return null;
    const Row = wrap ? View : ScrollView;
    return (
      <>
        <Text style={styles.filterGroupLabel}>{label}</Text>
        <Row {...rowProps(wrap)}>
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
        </Row>
      </>
    );
  };

  // What the filter panel holds: in the panel that swells from the Filters key,
  // or on the open Duo in a card that stays open, its chips wrapping.
  const rowProps = (wrap: boolean) => (wrap
    ? { style: styles.filterWrap }
    : { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: styles.filterRow });
  const filterBody = (wrap: boolean) => {
    const Row = wrap ? View : ScrollView;
    return (
      <>
        <Text style={styles.filterGroupLabel}>When</Text>
        <Row {...rowProps(wrap)}>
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
        </Row>
        {chipRow('League', leagueOptions, leagueFilter, setLeagueFilter, 'stats-league', wrap)}
        {chipRow('Sport', sportOptions, sportFilter, setSportFilter, 'stats-sport', wrap)}
        {chipRow('Sportsbook', bookOptions, bookFilter, setBookFilter, 'stats-book', wrap)}
        {chipRow('Odds', oddsOptions, oddsFilter, setOddsFilter, 'stats-odds', wrap)}
        {chipRow('Wager', stakeOptions, stakeFilter, setStakeFilter, 'stats-stake', wrap)}
        <Text style={styles.filterGroupLabel}>Note</Text>
        <View style={styles.noteField}>
          <WellInput
            radius={10}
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
          <View pointerEvents="none" style={styles.noteIcon}>
            <Search size={14} color={Colors.textMuted} />
          </View>
        </View>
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

  const filterTint = activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary;
  const filtersLabel = `Filters${activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}`;
  const netColor = summary.net > 0 ? Colors.win : summary.net < 0 ? Colors.loss : Colors.textMuted;

  const dayLabel = (key: string) => parseLocalDayKey(key).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  });
  const signColor = (v: number) => (v > 0 ? Colors.win : v < 0 ? Colors.loss : Colors.textMuted);
  const standouts: Highlight[] = [];
  if (highlights.biggestWin) {
    const b = highlights.biggestWin;
    standouts.push({ key: 'win', label: 'Biggest Win', sub: `${betLabel(b)} · ${formatOdds(b.odds)}`, value: money(b.profit), color: Colors.win, onPress: () => openBest('payout', b.id), testID: 'highlight-biggest-win' });
  }
  if (highlights.longestOddsWin) {
    const b = highlights.longestOddsWin;
    standouts.push({ key: 'odds', label: 'Longest Odds Won', sub: `${betLabel(b)} · ${money(b.profit)}`, value: formatOdds(b.odds), color: Colors.gradientTeal, onPress: () => openBest('odds', b.id), testID: 'highlight-longest-odds' });
  }
  if (highlights.bestDay) {
    const d = highlights.bestDay;
    standouts.push({ key: 'day', label: 'Best Day', sub: dayLabel(d.key), value: money(d.profit), color: signColor(d.profit), onPress: () => openDay(d.key), testID: 'highlight-best-day' });
  }
  if (highlights.bestMonth) {
    const m = highlights.bestMonth;
    standouts.push({ key: 'month', label: 'Best Month', sub: monthLabel(m.key), value: money(m.profit), color: signColor(m.profit), testID: 'highlight-best-month' });
  }
  if (highlights.busiestDay) {
    const d = highlights.busiestDay;
    standouts.push({ key: 'busiest', label: 'Most Bets in a Day', sub: dayLabel(d.key), value: formatNumber(d.count), color: Colors.textPrimary, onPress: () => openDay(d.key), testID: 'highlight-busiest-day' });
  }
  // A boosted win is a win, so there's always a row above this one.
  if (highlights.boosts.wins > 0) {
    standouts.push({
      key: 'boosts',
      label: 'Extra from Boosts',
      sub: `${formatNumber(highlights.boosts.wins)} boosted ${highlights.boosts.wins === 1 ? 'win' : 'wins'}`,
      value: money(highlights.boosts.extra),
      color: Colors.win,
      testID: 'highlight-boosts',
    });
  }
  const anyGoes = standouts.some(s => s.onPress);

  // The page in its pieces: one after another in a column, or on the open
  // Duo in two panes, the summary on the left and the breakdowns on the right.
  const toolbarPart = (
    <>
      <View
        style={[styles.toolbarRow, filtersExpanded && styles.toolbarRowOver]}
        onLayout={e => setRowW(Math.round(e.nativeEvent.layout.width))}
      >
        {/* A raised key, as on Bets, that swells into the filter panel. */}
        <Pressy
          wide
          style={[styles.filtersToggle, { boxShadow: premium.raisedDrop }]}
          onLayout={e => setPillW(Math.round(e.nativeEvent.layout.width))}
          onPress={() => tap(() => setFiltersExpanded(e => !e))}
          accessibilityRole="button"
          accessibilityState={{ expanded: filtersExpanded }}
          testID="stats-filters-toggle"
        >
          <KeyFace radius={10} />
          {/* In a view of its own, so it's drawn over the key's face everywhere. */}
          <View style={styles.filtersFace}>
            <SlidersHorizontal size={14} color={filterTint} />
            <Text style={[styles.filtersToggleText, activeFilterCount > 0 && styles.filtersToggleTextActive]}>{filtersLabel}</Text>
            <ChevronDown size={14} color={filterTint} />
          </View>
        </Pressy>

        {/* The panel lies over the cards below; a tap anywhere else folds it back. */}
        <SwellPanel
          open={filtersExpanded}
          onClose={() => setFiltersExpanded(false)}
          width={rowW}
          closedWidth={pillW}
          closedHeight={TOGGLE_H}
          // The key's the only thing in its row, so it sits at the very top of it.
          top={0}
          testID="stats-filters-panel"
          header={(
            <Pressable
              style={styles.filtersHeader}
              onPress={() => setFiltersExpanded(false)}
              accessibilityRole="button"
              accessibilityLabel="Close filters"
              testID="stats-filters-close"
            >
              <SlidersHorizontal size={14} color={filterTint} />
              <Text style={[styles.filtersToggleText, activeFilterCount > 0 && styles.filtersToggleTextActive]}>{filtersLabel}</Text>
              <ChevronUp size={14} color={filterTint} />
            </Pressable>
          )}
        >
          <View style={styles.filtersPanelBody}>{filterBody(false)}</View>
        </SwellPanel>
      </View>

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
    </>
  );
  const heroPart = (
    <Rise index={0} delay={40} replay={back}>
      <View style={styles.heroCard}>
        <LinearGradient colors={[Colors.cardLight, Colors.card]} style={styles.heroGradient}>
          <Text style={styles.heroSectionLabel}>
            {activeFilterCount > 0 ? 'Filtered Net' : 'All-Time Net'}
          </Text>
          <Odometer
            text={netText}
            style={[styles.heroValue, { color: netColor }]}
            lineHeight={46}
            playKey={rollKey}
            onPress={() => setRollKey(k => k + 1)}
            // The card's face where the figure sits, for the wheels to fade into.
            fadeColor={isDark ? '#1A203A' : '#F6F8FB'}
            testID="stats-net"
          />
          {/* Won-lost(-pushed), as a record reads: 12-30, or 12-30-1 with a push —
              in the look of the Win % and ROI labels below. */}
          <Text style={styles.metricLabel} testID="stats-record">
            Record {formatNumber(summary.wins)}-{formatNumber(summary.losses)}{summary.pushes > 0 ? `-${formatNumber(summary.pushes)}` : ''}
            {summary.open > 0 ? ` · ${formatNumber(summary.open)} open` : ''}
          </Text>

          <View style={styles.heroDivider} />

          {/* Each figure counts to its new value as the filters change it. */}
          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Win %</Text>
              <AnimatedNumber
                style={[styles.metricValue, { color: Colors.textPrimary }]}
                value={summary.winRate}
                format={v => `${formatNumber(v, 1)}%`}
                countFrom={countFrom}
                startDelay={380}
              />
            </View>
            <View style={styles.metricDivider} />
            {freeOnly ? (
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Kept</Text>
                <AnimatedNumber
                  key="kept"
                  style={[styles.metricValue, { color: summary.kept >= 0 ? Colors.win : Colors.loss }]}
                  value={summary.kept}
                  format={v => `${formatNumber(v, 1)}%`}
                  testID="stats-kept"
                />
              </View>
            ) : (
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>ROI</Text>
                <AnimatedNumber
                  key="roi"
                  style={[styles.metricValue, { color: summary.roi >= 0 ? Colors.win : Colors.loss }]}
                  value={summary.roi}
                  format={v => `${formatNumber(v, 1)}%`}
                  countFrom={countFrom}
                  startDelay={380}
                />
              </View>
            )}
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Bets</Text>
              <AnimatedNumber
                style={[styles.metricValue, { color: Colors.textPrimary }]}
                value={summary.count}
                format={v => formatNumber(v)}
                countFrom={countFrom}
                startDelay={380}
              />
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>{freeOnly ? 'Free Used' : 'Avg Wager'}</Text>
              {/* Its own count for each, so switching shows the new one at once. */}
              <AnimatedNumber
                key={freeOnly ? 'free-used' : 'avg-stake'}
                style={[styles.metricValue, { color: Colors.textPrimary }]}
                value={freeOnly ? summary.freeUsed : summary.avgStake}
                format={staked}
                countFrom={countFrom}
                startDelay={380}
                testID="stats-stake-metric"
              />
            </View>
          </View>
        </LinearGradient>
      </View>
    </Rise>
  );
  const ringPart = (
    <>
      {/* The breakdowns: one sunset ring that slides to the one picked,
          stretching on the way, its well pressed in under it. */}
      <Rise index={1} delay={40} replay={back}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.segmentScroll}
          contentContainerStyle={styles.segmentRow}
        >
          <SlideRing
            keys={dimensionKeys}
            value={dimension.key}
            radius={10}
            gap={6}
            testID="stats-dimension-ring"
            render={(k, on) => (
              <PickKey
                label={dimensions.find(d => d.key === k)?.label ?? k}
                on={on}
                onPress={() => selectDimension(k)}
                role="button"
                style={styles.dimensionKey}
                testID={`stats-dimension-${k}`}
              />
            )}
          />
        </ScrollView>
      </Rise>
    </>
  );
  const noMatchPart = (
    <Rise index={2} delay={40} replay={back}>
      <View style={styles.card}>
        <Text style={styles.noMatch}>No bets match these filters.</Text>
      </View>
    </Rise>
  );
  const linePart = (
    <Rise index={2} delay={40} replay={back}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Profit Over Time</Text>
        {/* On an oscilloscope's screen, as on the Dashboard: the trace draws itself in, glowing. */}
        <Scope>
          <View style={styles.chartCenter}>
            <LineChart
              key={`line-${activeFilterCount}-${filteredBets.length}`}
              data={profitOverTime}
              width={isDark ? CHART_W - SCOPE_PAD * 2 : CHART_W}
              height={180}
              trackingMode={settings.trackingMode}
              unitSize={settings.unitSize}
              draw
              replayKey={back}
            />
          </View>
        </Scope>
      </View>
    </Rise>
  );
  const highlightsPart = (
    <>
      {standouts.length > 0 && (
        <Rise index={3} delay={40} replay={back}>
          <View style={[styles.card, styles.rowsCard]}>
            <View style={styles.rowsCardHead}>
              <Text style={styles.cardTitle}>Highlights</Text>
              {/* The way up to the Rafters: the best slips ever cashed, hung for good. */}
              <Pressy
                wide
                style={styles.raftersLink}
                onPress={() => openRafters()}
                accessibilityRole="button"
                accessibilityLabel="The Rafters"
                testID="stats-rafters"
              >
                <Text style={styles.raftersLinkText}>The Rafters</Text>
                <ChevronRight size={14} color={Colors.gradientTeal} />
              </Pressy>
            </View>
            {standouts.map((s, i) => {
              const last = i === standouts.length - 1;
              const body = (
                <>
                  <View style={styles.highlightLeft}>
                    <Text style={styles.highlightLabel}>{s.label}</Text>
                    <Text style={styles.highlightSub} numberOfLines={1}>{s.sub}</Text>
                  </View>
                  <Text style={[styles.highlightValue, { color: s.color }]}>{s.value}</Text>
                  {anyGoes && (
                    <View style={styles.highlightChevron}>
                      {s.onPress && (
                        <RowChevron>
                          <ChevronRight size={16} color={Colors.textMuted} />
                        </RowChevron>
                      )}
                    </View>
                  )}
                </>
              );
              return (
                <React.Fragment key={s.key}>
                  {i > 0 && <View style={styles.highlightDivider} />}
                  {s.onPress ? (
                    // It lights up under your finger and its chevron leans the way it goes.
                    <PressRow style={styles.highlightRow} onPress={s.onPress} last={last} radius={18} testID={s.testID}>
                      {body}
                    </PressRow>
                  ) : (
                    <View style={styles.highlightRow} testID={s.testID}>{body}</View>
                  )}
                </React.Fragment>
              );
            })}
          </View>
        </Rise>
      )}
    </>
  );
  const trendPart = (
    <>
      {linePart}
      {highlightsPart}
    </>
  );
  const breakdownPart = (
    <>
      <Rise index={4} delay={40} replay={back}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Profit by {dimension.noun}</Text>
          {/* On the same screen as the trace above: the bars spring up on its grid. */}
          <Scope>
            <View style={styles.chartCenter}>
              {/* Keyed by dimension and filter set so any change remounts the
                  chart and replays the grow-in. */}
              <BarChart
                key={`bar-${dimension.key}-${activeFilterCount}-${filteredBets.length}`}
                data={barData}
                width={isDark ? CHART_W - SCOPE_PAD * 2 : CHART_W}
                height={BAR_CHART_H}
                trackingMode={settings.trackingMode}
                unitSize={settings.unitSize}
                onInspect={inspect}
                rateLabel={freeOnly ? 'Kept' : 'ROI'}
                replayKey={back}
              />
            </View>
          </Scope>
        </View>
      </Rise>

      <Rise index={5} delay={40} replay={back}>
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
              replayKey={back}
            />
          </View>
        </View>
      </Rise>
    </>
  );

  return (
    // The header's see-through, as on the Dashboard and Bets: the glow starts at
    // the very top, behind the logo and the gear, and the page starts below it.
    <View style={[styles.container, { paddingTop: headerHeight }]}>
      <LitBackground id="stats" />
      {header}
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scrollContent,
          // The screen stops at the tab rail, when the tabs are at the side.
          { paddingLeft: leftX, paddingRight: width - rail - rightX - rightW },
          two && { flexDirection: 'row', gap: rightX - leftX - leftW },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {two ? (
          <>
            {/* The numbers on the left (what it came to, what's picked, the
                standouts); the charts on the right. */}
            <View style={[styles.statsPane, { width: leftW }]}>
              {heroPart}
              <FilterCard active={activeFilterCount} onClear={clearAll} testID="stats-filter-card">
                {filterBody(true)}
              </FilterCard>
              {filteredBets.length === 0 ? noMatchPart : highlightsPart}
            </View>
            <View style={{ width: rightW }}>
              {filteredBets.length === 0 ? null : linePart}
              {ringPart}
              {filteredBets.length === 0 ? null : breakdownPart}
            </View>
          </>
        ) : (
          <>
            {toolbarPart}
            {heroPart}
            {ringPart}
            {filteredBets.length === 0 ? noMatchPart : (
              <>
                {trendPart}
                {breakdownPart}
              </>
            )}
          </>
        )}
      </ScrollView>
      <Animated.View pointerEvents="none" style={[styles.edgeShadow, { top: headerHeight, opacity: edge }]} />
    </View>
  );
}
