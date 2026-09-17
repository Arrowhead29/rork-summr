import React, { useMemo, useState, useCallback, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, PanResponder, Animated, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ClipboardList, SlidersHorizontal, ChevronDown, ChevronUp, Eye, EyeOff, Share2, Ticket, X } from 'lucide-react-native';
import ShareBetsSheet from '@/components/ShareBetsSheet';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Bet, BetResult } from '@/types/bet';
import BetCard from '@/components/BetCard';
import SwipeableRow from '@/components/SwipeableRow';
import AnimatedNumber from '@/components/AnimatedNumber';
import { formatCurrency, formatCurrencyAbs, toLocalDayKey } from '@/utils/calculations';

type DateRange = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'year';

const STATUS_FILTERS: { label: string; value: BetResult | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Won', value: 'win' },
  { label: 'Lost', value: 'loss' },
  { label: 'Pushed', value: 'push' },
  { label: 'Open', value: 'pending' },
];

const DATE_FILTERS: { label: string; value: DateRange }[] = [
  { label: 'All', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'Yesterday', value: 'yesterday' },
  { label: 'Prev Week', value: 'week' },
  { label: 'Prev Month', value: 'month' },
  { label: 'Prev Year', value: 'year' },
];

function isInDateRange(bet: Bet, range: DateRange): boolean {
  if (range === 'all') return true;
  const now = new Date();
  const betDate = new Date(bet.date);

  if (range === 'today') {
    return betDate.toDateString() === now.toDateString();
  }
  if (range === 'yesterday') {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return betDate.toDateString() === yesterday.toDateString();
  }
  // The remaining ranges are rolling windows measured in whole calendar days:
  // from midnight on the cutoff day through the end of today. The upper bound
  // keeps future-dated bets (a wager on next week's game) from falling into
  // every range; anchoring the cutoff to midnight rather than to this instant
  // keeps the oldest day in the window whole, instead of clipping it at
  // whatever time of day it happens to be now.
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  if (betDate > endOfToday) return false;

  // Offsets are one short of the window size because today counts as day one:
  // -6 spans 7 calendar days, -29 spans 30, -365 spans 366.
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === 'week') cutoff.setDate(cutoff.getDate() - 6);
  else if (range === 'month') cutoff.setDate(cutoff.getDate() - 29);
  else if (range === 'year') cutoff.setDate(cutoff.getDate() - 365);
  else return true;

  return betDate >= cutoff;
}

function formatGroupLabel(d: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (target.getTime() === today.getTime()) return 'Today';
  if (target.getTime() === yesterday.getTime()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}


interface DateGroup {
  dateKey: string;
  label: string;
  bets: Bet[];
}

interface DragInfo {
  dateKey: string;
  fromIdx: number;
  toIdx: number;
}

const CARD_HEIGHT = 92;

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    toolbarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 4,
    },
    filtersToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 4,
      paddingVertical: 8,
      flex: 1,
    },
    filtersToggleText: {
      color: C.textSecondary,
      fontSize: 13,
      fontWeight: '600' as const,
    },
    filtersToggleTextActive: {
      color: C.gradientTeal,
    },
    activeChipsRow: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      gap: 6,
    },
    // Matches filterChip + filterChipActive, with room for the dismiss icon.
    dayChip: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      alignSelf: 'flex-start' as const,
      gap: 6,
      paddingLeft: 13,
      paddingRight: 9,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: C.chipActiveBg,
      borderWidth: 1.5,
      borderColor: 'transparent',
      marginBottom: 8,
    },
    dayChipText: {
      color: C.textPrimary,
      fontSize: 12,
      fontWeight: '600' as const,
    },
    reorderDoneBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: C.cardLight,
      borderWidth: 1.5,
      borderColor: C.gradientTeal,
      ...(isDark ? DarkShadows.subtle : Shadows.subtle),
    },
    reorderDoneText: {
      color: C.gradientTeal,
      fontSize: 12,
      fontWeight: '700' as const,
    },
    filtersContainer: {
      gap: 2,
      marginBottom: 8,
    },
    filterRow: {
      flexDirection: 'row',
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
    profitCardWrap: {
      marginBottom: 12,
      borderRadius: 20,
      position: 'relative' as const,
      ...(isDark ? DarkShadows.card : Shadows.card),
    },
    privacyToggleRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end' as const,
      paddingBottom: 4,
    },
    selectModeBtn: {
      padding: 8,
    },
    shareBar: {
      position: 'absolute' as const,
      bottom: 0,
      left: 0,
      right: 0,
      paddingHorizontal: 16,
      paddingBottom: 32,
      paddingTop: 12,
      backgroundColor: C.background,
      borderTopWidth: 1,
      borderTopColor: C.border,
      alignItems: 'center' as const,
    },
    shareBarBtn: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 8,
      backgroundColor: C.gradientTeal,
      paddingHorizontal: 28,
      paddingVertical: 14,
      borderRadius: 14,
      width: '100%' as const,
      justifyContent: 'center' as const,
      ...(isDark ? DarkShadows.button : Shadows.button),
    },
    shareBarBtnText: {
      color: C.white,
      fontSize: 15,
      fontWeight: '700' as const,
      letterSpacing: 0.3,
    },
    profitGradient: {
      borderRadius: 20,
      padding: 20,
    },
    heroLabel: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: '500' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.8,
      marginBottom: 6,
    },
    privacyBtn: {
      padding: 8,
    },
    privacyBtnCard: {
      position: 'absolute' as const,
      top: 16,
      right: 16,
      padding: 4,
      zIndex: 10,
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
    heroMetricsRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    heroMetricItem: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
    },
    heroMetricDivider: {
      width: 1,
      height: 32,
      backgroundColor: C.border,
    },
    heroMetricLabel: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '500' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.5,
    },
    heroMetricValue: {
      fontSize: 15,
      fontWeight: '700' as const,
      color: C.textPrimary,
    },
    listContent: {
      padding: 16,
      paddingTop: 16,
      paddingBottom: 40,
    },
    dateGroup: {
      marginBottom: 8,
    },
    dateGroupLabel: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.8,
      marginBottom: 6,
      marginLeft: 2,
    },
    betRow: {
      position: 'relative',
    },
    betRowInner: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    betRowDragging: {
      opacity: 0.2,
    },
    ghostCard: {
      position: 'absolute' as const,
      left: 16,
      right: 16,
      zIndex: 999,
      elevation: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.35,
      shadowRadius: 12,
      opacity: 0.92,
    },
    betCardWrap: {
      flex: 1,
    },
    dropIndicator: {
      height: 2,
      backgroundColor: C.gradientTeal,
      borderRadius: 1,
      marginVertical: 2,
      marginHorizontal: 4,
    },
    noDataTopSection: {
      padding: 16,
      paddingBottom: 0,
    },
    emptyOverlay: {
      position: 'absolute' as const,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    emptyMainContent: {
      flex: 1,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
      paddingHorizontal: 40,
      gap: 12,
      paddingTop: 60,
    },
    emptyIconWrapper: {
      marginBottom: 8,
    },
    emptyIconBg: {
      width: 80,
      height: 80,
      borderRadius: 40,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
    },
    emptyTitle: {
      color: C.textPrimary,
      fontSize: 22,
      fontWeight: '700' as const,
    },
    emptySubtitle: {
      color: C.textMuted,
      fontSize: 15,
      textAlign: 'center' as const,
      lineHeight: 22,
    },
    emptyHintContainer: {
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
    filteredEmptyState: {
      alignItems: 'center' as const,
      paddingVertical: 60,
    },
    filteredEmptyIcon: {
      marginBottom: 12,
    },
    filteredEmptyTitle: {
      color: C.textPrimary,
      fontSize: 18,
      fontWeight: '700' as const,
      marginBottom: 6,
    },
    filteredEmptySubtitle: {
      color: C.textSecondary,
      fontSize: 14,
      textAlign: 'center' as const,
    },
  });
}

export default function BetsScreen() {
  const { bets, settings, settingsLoading, updateSettings, reorderBets, deleteBet } = useApp();
  const params = useLocalSearchParams<{ date?: string; league?: string; sport?: string; sportsbook?: string; n?: string }>();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);

  const [statusFilter, setStatusFilter] = useState<BetResult | 'all'>('all');
  const [dateFilter, setDateFilter] = useState<DateRange>('today');
  // Set when the dashboard calendar sends us here for one specific day. While
  // it is set it replaces the date-range filter entirely.
  const [specificDate, setSpecificDate] = useState<string | null>(null);
  // Sport has no chip row of its own (the rows are by league), so a sport sent
  // from the dashboard breakdown lives here and shows as a dismissible chip.
  const [sportFilter, setSportFilter] = useState<string | null>(null);
  const [leagueFilter, setLeagueFilter] = useState<string>('all');
  const [sportsbookFilter, setSportsbookFilter] = useState<string>('all');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const reorderAutoExitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Persisted in settings so the choice survives leaving the tab or the app.
  // While the stored value is still loading we mask rather than reveal, so a
  // user who left privacy mode on never sees their totals flash on launch.
  const privacyMode = settingsLoading || settings.privacyMode;
  const [selectMode, setSelectMode] = useState(false);
  const [selectedBetIds, setSelectedBetIds] = useState<Set<string>>(new Set());
  const [shareSheetVisible, setShareSheetVisible] = useState(false);
  const [newBetId, setNewBetId] = useState<string | null>(null);
  const prevBetIdsRef = useRef<Set<string>>(new Set());
  const isFirstBetRenderRef = useRef(true);
  const [dropIndicator, setDropIndicator] = useState<DragInfo | null>(null);
  const [draggingBetId, setDraggingBetId] = useState<string | null>(null);
  const [draggingBetObj, setDraggingBetObj] = useState<Bet | null>(null);
  const [ghostCardTop, setGhostCardTop] = useState(0);
  const dragDataRef = useRef<DragInfo | null>(null);
  const prCacheRef = useRef<Map<string, ReturnType<typeof PanResponder.create>>>(new Map());
  const groupedBetsRef = useRef<DateGroup[]>([]);
  const reorderGroupRef = useRef<(dk: string, nb: Bet[]) => void>(() => {});
  const bounceAnim = useRef(new Animated.Value(0)).current;
  const ghostY = useRef(new Animated.Value(0)).current;
  const cardViewRefsMap = useRef<Map<string, View | null>>(new Map());
  const containerViewRef = useRef<View | null>(null);
  const containerTopOffset = useRef(0);
  const scrollViewRef = useRef<ScrollView>(null);
  const scrollOffsetRef = useRef(0);
  const containerHeightRef = useRef(0);
  const autoScrollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoScrollDirectionRef = useRef<'up' | 'down' | null>(null);
  const autoScrollSpeedRef = useRef<number>(5);
  const ghostCardTopRef = useRef(0);
  const autoScrollDeltaRef = useRef(0);
  const contentHeightRef = useRef(0);
  const lastDragDyRef = useRef(0);
  const recomputeDropIndexRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (isFirstBetRenderRef.current) {
      isFirstBetRenderRef.current = false;
      prevBetIdsRef.current = new Set(bets.map(b => b.id));
      return;
    }
    const prevIds = prevBetIdsRef.current;
    let foundNew: string | null = null;
    for (const bet of bets) {
      if (!prevIds.has(bet.id)) {
        foundNew = bet.id;
        break;
      }
    }
    if (foundNew) {
      setNewBetId(foundNew);
      const timer = setTimeout(() => setNewBetId(null), 2000);
      prevBetIdsRef.current = new Set(bets.map(b => b.id));
      return () => clearTimeout(timer);
    }
    prevBetIdsRef.current = new Set(bets.map(b => b.id));
  }, [bets]);

  useEffect(() => {
    if (bets.length > 0) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounceAnim, { toValue: 1, duration: 550, useNativeDriver: true }),
        Animated.timing(bounceAnim, { toValue: 0, duration: 550, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bounceAnim, bets.length]);

  const arrowTranslateY = bounceAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 8] });

  const availableLeagues = useMemo(() => {
    const set = new Set<string>();
    bets.forEach(b => {
      const l = b.league || b.sport;
      if (l) set.add(l);
    });
    return Array.from(set).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  }, [bets]);

  const availableSportsbooks = useMemo(() => {
    const set = new Set<string>();
    bets.forEach(b => {
      if (b.sportsbook) set.add(b.sportsbook);
    });
    return Array.from(set).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  }, [bets]);

  // A day tapped in the calendar arrives as a route param. The nonce means the
  // same day can be sent twice in a row and still re-apply after being cleared.
  useEffect(() => {
    const incoming = typeof params.date === 'string' ? params.date : null;
    if (!incoming) return;
    setSpecificDate(incoming);
    setStatusFilter('all');
    setLeagueFilter('all');
    setSportsbookFilter('all');
    // Today is what the day chip falls back to when cleared. "All" would be the
    // tidier-looking default but it renders every bet ever logged, which is a
    // visible stall once the history is long.
    setDateFilter('today');
    setSportFilter(null);
  }, [params.date, params.n]);

  // A category tapped in a dashboard breakdown is an all-time question, so this
  // one does widen the dates — "DraftKings, but only today" would look broken.
  // The category itself keeps the list small enough for that to be fine.
  useEffect(() => {
    const league = typeof params.league === 'string' ? params.league : null;
    const sport = typeof params.sport === 'string' ? params.sport : null;
    const book = typeof params.sportsbook === 'string' ? params.sportsbook : null;
    if (!league && !sport && !book) return;
    setSpecificDate(null);
    setStatusFilter('all');
    setDateFilter('all');
    setLeagueFilter(league ?? 'all');
    setSportsbookFilter(book ?? 'all');
    setSportFilter(sport);
  }, [params.league, params.sport, params.sportsbook, params.n]);

  const matchesSelectedDates = useCallback((b: Bet) => {
    if (specificDate) return toLocalDayKey(b.date) === specificDate;
    return isInDateRange(b, dateFilter);
  }, [specificDate, dateFilter]);

  const filteredBets = useMemo(() => {
    let list = [...bets];
    if (statusFilter !== 'all') list = list.filter(b => b.status === statusFilter);
    list = list.filter(matchesSelectedDates);
    if (leagueFilter !== 'all') {
      list = list.filter(b => (b.league || b.sport) === leagueFilter);
    }
    if (sportsbookFilter !== 'all') {
      list = list.filter(b => b.sportsbook === sportsbookFilter);
    }
    if (sportFilter) {
      list = list.filter(b => (b.sport || 'Other') === sportFilter);
    }
    list.sort((a, b) => {
      const da = new Date(a.date), db = new Date(b.date);
      const dayA = new Date(da.getFullYear(), da.getMonth(), da.getDate()).getTime();
      const dayB = new Date(db.getFullYear(), db.getMonth(), db.getDate()).getTime();
      return dayB - dayA;
    });
    return list;
  }, [bets, statusFilter, matchesSelectedDates, leagueFilter, sportsbookFilter, sportFilter]);

  const groupedBets = useMemo((): DateGroup[] => {
    const groups: DateGroup[] = [];
    const keyToIdx: Record<string, number> = {};
    filteredBets.forEach(bet => {
      const d = new Date(bet.date);
      const k = toLocalDayKey(bet.date);
      if (keyToIdx[k] === undefined) {
        keyToIdx[k] = groups.length;
        groups.push({ dateKey: k, label: formatGroupLabel(d), bets: [] });
      }
      groups[keyToIdx[k]].bets.push(bet);
    });
    return groups;
  }, [filteredBets]);

  const cardStats = useMemo(() => {
    const allSettled = bets.filter(b => b.status !== 'pending');
    const allTimeProfit = allSettled.reduce((sum, b) => sum + b.profit, 0);

    const now = new Date();
    const todaySettled = allSettled.filter(b => new Date(b.date).toDateString() === now.toDateString());
    const todayProfit = todaySettled.reduce((sum, b) => sum + b.profit, 0);

    const filteredSettled = filteredBets.filter(b => b.status !== 'pending');
    const periodProfit = filteredSettled.reduce((sum, b) => sum + b.profit, 0);

    const datePending = bets.filter(b => b.status === 'pending' && matchesSelectedDates(b));
    const openWagers = datePending.filter(b => !b.isFreeBet).reduce((sum, b) => sum + b.amount, 0);
    const potentialPayout = datePending.reduce((sum, b) => sum + b.toWin, 0);

    return { allTimeProfit, todayProfit, periodProfit, openWagers, potentialPayout };
  }, [bets, filteredBets, matchesSelectedDates]);

  const specificDateLabel = useMemo(() => {
    if (!specificDate) return null;
    const [y, m, d] = specificDate.split('-').map(Number);
    const date = new Date(y, (m ?? 1) - 1, d ?? 1);
    if (isNaN(date.getTime())) return specificDate;
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }, [specificDate]);

  const periodLabel = useMemo(() => {
    if (specificDate && specificDateLabel) return `${specificDateLabel} Net`;
    switch (dateFilter) {
      case 'today': return "Today's Net";
      case 'yesterday': return "Yesterday's Net";
      case 'week': return "Week's Net";
      case 'month': return "Month's Net";
      case 'year': return "Year's Net";
      default: return "Today's Net";
    }
  }, [dateFilter, specificDate, specificDateLabel]);

  const formatAmount = useCallback((amount: number) => {
    if (settings.trackingMode === 'units') {
      const unitSize = settings.unitSize ?? 25;
      const units = unitSize > 0 ? amount / unitSize : 0;
      if (units === 0) return '0.00u';
      const sign = units > 0 ? '+' : '';
      return `${sign}${units.toFixed(2)}u`;
    }
    return formatCurrency(amount);
  }, [settings.trackingMode, settings.unitSize]);

  const formatAmountAbs = useCallback((amount: number) => {
    if (settings.trackingMode === 'units') {
      const unitSize = settings.unitSize ?? 25;
      const units = unitSize > 0 ? Math.abs(amount) / unitSize : 0;
      return `${units.toFixed(2)}u`;
    }
    return formatCurrencyAbs(amount);
  }, [settings.trackingMode, settings.unitSize]);

  const handleBetPress = useCallback((bet: Bet) => {
    if (reorderMode) return;
    if (selectMode) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSelectedBetIds(prev => {
        const next = new Set(prev);
        if (next.has(bet.id)) next.delete(bet.id);
        else next.add(bet.id);
        return next;
      });
      return;
    }
    router.push({ pathname: '/bet-detail', params: { id: bet.id } });
  }, [reorderMode, selectMode]);

  const handleBetLongPress = useCallback((_bet: Bet) => {
    if (selectMode) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setReorderMode(true);
  }, [selectMode]);

  const handleExitSelectMode = useCallback(() => {
    setSelectMode(false);
    setSelectedBetIds(new Set());
  }, []);

  const handleOpenShare = useCallback(() => {
    if (selectedBetIds.size === 0) return;
    setShareSheetVisible(true);
  }, [selectedBetIds]);

  const handleStatusFilter = useCallback((value: BetResult | 'all') => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStatusFilter(value);
  }, []);

  const handleDateFilter = useCallback((value: DateRange) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Picking a range replaces a single-day selection rather than stacking with it.
    setSpecificDate(null);
    setDateFilter(value);
  }, []);

  const clearSpecificDate = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSpecificDate(null);
    setDateFilter('today');
  }, []);

  const clearSportFilter = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSportFilter(null);
  }, []);

  const handleLeagueFilter = useCallback((value: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLeagueFilter(value);
  }, []);

  const handleSportsbookFilter = useCallback((value: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSportsbookFilter(value);
  }, []);

  const reorderGroupInBets = useCallback((dateKey: string, newGroupBets: Bet[]) => {
    const groupIds = new Set(newGroupBets.map(b => b.id));
    const positions: number[] = [];
    bets.forEach((b, idx) => {
      if (groupIds.has(b.id)) positions.push(idx);
    });
    const newBets = [...bets];
    positions.forEach((pos, i) => {
      newBets[pos] = newGroupBets[i];
    });
    reorderBets(newBets);
  }, [bets, reorderBets]);

  groupedBetsRef.current = groupedBets;
  reorderGroupRef.current = reorderGroupInBets;

  const clearAutoScroll = useCallback(() => {
    autoScrollDirectionRef.current = null;
    if (autoScrollIntervalRef.current) {
      clearInterval(autoScrollIntervalRef.current);
      autoScrollIntervalRef.current = null;
    }
  }, []);

  const startAutoScroll = useCallback((direction: 'up' | 'down', speed: number) => {
    autoScrollDirectionRef.current = direction;
    autoScrollSpeedRef.current = speed;
    if (autoScrollIntervalRef.current) return;
    autoScrollIntervalRef.current = setInterval(() => {
      const dir = autoScrollDirectionRef.current;
      if (!dir) return;
      const spd = autoScrollSpeedRef.current;
      const current = scrollOffsetRef.current;
      const maxOffset = Math.max(0, contentHeightRef.current - containerHeightRef.current);
      const next = dir === 'up'
        ? Math.max(0, current - spd)
        : Math.min(maxOffset, current + spd);
      const applied = next - current;
      if (applied === 0) {
        // Already at the edge of the content — stop until the drag moves.
        clearAutoScroll();
        return;
      }
      scrollViewRef.current?.scrollTo({ y: next, animated: false });
      scrollOffsetRef.current = next;
      // Track how far auto-scroll moved the list so the drop index stays in
      // sync with the finger while the cards slide underneath it.
      autoScrollDeltaRef.current += applied;
      recomputeDropIndexRef.current?.();
    }, 16);
  }, [clearAutoScroll]);

  /// Updates the live drop indicator for a drag. `dy` is the finger movement
  /// since lift; auto-scroll distance is added on top so holding still at an
  /// edge keeps walking the card through the group.
  const applyDragPosition = useCallback((dateKey: string, fromIdx: number, dy: number) => {
    if (!dragDataRef.current) return;
    const group = groupedBetsRef.current.find(g => g.dateKey === dateKey);
    if (!group) return;
    const delta = Math.round((dy + autoScrollDeltaRef.current) / CARD_HEIGHT);
    const newTo = Math.max(0, Math.min(group.bets.length - 1, fromIdx + delta));
    if (newTo !== dragDataRef.current.toIdx) {
      dragDataRef.current = { dateKey, fromIdx, toIdx: newTo };
      setDropIndicator({ dateKey, fromIdx, toIdx: newTo });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, []);

  useEffect(() => {
    if (reorderAutoExitTimerRef.current) clearTimeout(reorderAutoExitTimerRef.current);
    if (!reorderMode) {
      prCacheRef.current.clear();
      cardViewRefsMap.current.clear();
      clearAutoScroll();
      return;
    }
    reorderAutoExitTimerRef.current = setTimeout(() => {
      setReorderMode(false);
      setDraggingBetId(null);
      setDropIndicator(null);
      dragDataRef.current = null;
      prCacheRef.current.clear();
    }, 5000);
    return () => {
      if (reorderAutoExitTimerRef.current) clearTimeout(reorderAutoExitTimerRef.current);
    };
  }, [reorderMode, clearAutoScroll]);

  const getOrCreatePR = useCallback((betId: string, dateKey: string, fromIdx: number) => {
    if (prCacheRef.current.has(betId)) {
      return prCacheRef.current.get(betId)!;
    }
    const pr = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        if (reorderAutoExitTimerRef.current) {
          clearTimeout(reorderAutoExitTimerRef.current);
          reorderAutoExitTimerRef.current = null;
        }
        dragDataRef.current = { dateKey, fromIdx, toIdx: fromIdx };
        setDraggingBetId(betId);
        autoScrollDeltaRef.current = 0;
        lastDragDyRef.current = 0;
        recomputeDropIndexRef.current = () => applyDragPosition(dateKey, fromIdx, lastDragDyRef.current);
        ghostY.setValue(0);
        const group = groupedBetsRef.current.find(g => g.dateKey === dateKey);
        const betObj = group?.bets[fromIdx];
        const cardView = cardViewRefsMap.current.get(betId);
        if (cardView && betObj) {
          cardView.measureInWindow((_x, y) => {
            const top = y - containerTopOffset.current;
            ghostCardTopRef.current = top;
            setGhostCardTop(top);
            setDraggingBetObj(betObj);
          });
        }
      },
      onPanResponderMove: (_, gs) => {
        if (!dragDataRef.current) return;
        lastDragDyRef.current = gs.dy;
        applyDragPosition(dateKey, fromIdx, gs.dy);
        ghostY.setValue(gs.dy);

        const ghostAbsY = ghostCardTopRef.current + gs.dy;
        const SCROLL_ZONE = 100;
        const containerH = containerHeightRef.current;
        if (ghostAbsY < SCROLL_ZONE && ghostAbsY > -CARD_HEIGHT) {
          const proximity = Math.max(0, 1 - ghostAbsY / SCROLL_ZONE);
          const speed = Math.max(3, Math.ceil(proximity * 18));
          startAutoScroll('up', speed);
        } else if (ghostAbsY + CARD_HEIGHT > containerH - SCROLL_ZONE) {
          const distFromBottom = containerH - SCROLL_ZONE - ghostAbsY;
          const proximity = Math.max(0, 1 - distFromBottom / SCROLL_ZONE);
          const speed = Math.max(3, Math.ceil(proximity * 18));
          startAutoScroll('down', speed);
        } else {
          clearAutoScroll();
        }
      },
      onPanResponderRelease: () => {
        clearAutoScroll();
        recomputeDropIndexRef.current = null;
        const info = dragDataRef.current;
        if (info && info.fromIdx !== info.toIdx) {
          const group = groupedBetsRef.current.find(g => g.dateKey === info.dateKey);
          if (group) {
            const newGroup = [...group.bets];
            const [removed] = newGroup.splice(info.fromIdx, 1);
            newGroup.splice(info.toIdx, 0, removed);
            reorderGroupRef.current(info.dateKey, newGroup);
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }
        }
        dragDataRef.current = null;
        prCacheRef.current.clear();
        setDropIndicator(null);
        setDraggingBetId(null);
        setDraggingBetObj(null);
        setReorderMode(false);
      },
      onPanResponderTerminate: () => {
        clearAutoScroll();
        recomputeDropIndexRef.current = null;
        dragDataRef.current = null;
        prCacheRef.current.clear();
        setDropIndicator(null);
        setDraggingBetId(null);
        setDraggingBetObj(null);
        setReorderMode(false);
      },
    });
    prCacheRef.current.set(betId, pr);
    return pr;
  }, [ghostY, clearAutoScroll, startAutoScroll, applyDragPosition]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (statusFilter !== 'all') count++;
    if (specificDate || dateFilter !== 'all') count++;
    if (leagueFilter !== 'all') count++;
    if (sportsbookFilter !== 'all') count++;
    if (sportFilter) count++;
    return count;
  }, [statusFilter, dateFilter, specificDate, leagueFilter, sportsbookFilter, sportFilter]);

  const allTimeProfitColor = cardStats.allTimeProfit > 0 ? Colors.win : cardStats.allTimeProfit < 0 ? Colors.loss : Colors.textMuted;
  const displayedPeriodProfit = (!specificDate && dateFilter === 'all') ? cardStats.todayProfit : cardStats.periodProfit;
  const periodProfitColor = displayedPeriodProfit > 0 ? Colors.win : displayedPeriodProfit < 0 ? Colors.loss : Colors.textMuted;

  const handleTogglePrivacy = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateSettings({ privacyMode: !settings.privacyMode });
  };

  // Privacy off: the toggle rides on the card, where it has always been.
  // Privacy on: the card is gone, so it falls back to the toolbar row, sized and
  // coloured like the other toolbar icons so it reads as ordinary chrome.
  // Only one of the two is ever mounted, so each renders a fixed icon.
  const cardPrivacyToggle = (
    <Pressable
      onPress={handleTogglePrivacy}
      style={styles.privacyBtnCard}
      testID="privacy-mode-toggle"
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Hide amounts"
    >
      <Eye size={20} color="#888888" />
    </Pressable>
  );

  const toolbarPrivacyToggle = (
    <Pressable
      onPress={handleTogglePrivacy}
      style={styles.privacyBtn}
      testID="privacy-mode-toggle"
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Show amounts"
    >
      <EyeOff size={16} color={Colors.textSecondary} />
    </Pressable>
  );

  // Privacy mode removes the card outright rather than blanking it, so nothing
  // on screen advertises that totals are being withheld.
  const profitCard = privacyMode ? null : (
    <View style={styles.profitCardWrap}>
      <LinearGradient colors={[Colors.cardLight, Colors.card]} style={styles.profitGradient}>
        <Text style={styles.heroLabel}>All-Time Net</Text>
        <AnimatedNumber
          style={[styles.heroValue, { color: allTimeProfitColor }]}
          value={cardStats.allTimeProfit}
          format={formatAmount}
        />
        <View style={styles.heroDivider} />
        <View style={styles.heroMetricsRow}>
          <View style={styles.heroMetricItem}>
            <Text style={styles.heroMetricLabel}>{periodLabel}</Text>
            <AnimatedNumber
              style={[styles.heroMetricValue, { color: periodProfitColor }]}
              value={displayedPeriodProfit}
              format={formatAmount}
            />
          </View>
          <View style={styles.heroMetricDivider} />
          <View style={styles.heroMetricItem}>
            <Text style={styles.heroMetricLabel}>Open Wagers</Text>
            <AnimatedNumber
              style={styles.heroMetricValue}
              value={cardStats.openWagers}
              format={formatAmountAbs}
            />
          </View>
          <View style={styles.heroMetricDivider} />
          <View style={styles.heroMetricItem}>
            <Text style={styles.heroMetricLabel}>Potential</Text>
            <AnimatedNumber
              style={styles.heroMetricValue}
              value={cardStats.potentialPayout}
              format={formatAmountAbs}
            />
          </View>
        </View>
      </LinearGradient>
      {cardPrivacyToggle}
    </View>
  );

  return (
    <View
      ref={containerViewRef}
      onLayout={() => {
        containerViewRef.current?.measureInWindow((_x, y) => {
          containerTopOffset.current = y;
        });
      }}
      style={styles.container}
    >
      <Stack.Screen options={{ headerShown: true, headerTitle: () => <Image source={require('@/assets/images/wordmark.png')} style={{ height: 23, width: 120 }} resizeMode="contain" />, headerTitleAlign: 'left' }} />

      {bets.length === 0 ? (
        <View style={{ flex: 1 }}>
          <View style={styles.noDataTopSection}>
            {privacyMode && <View style={styles.privacyToggleRow}>{toolbarPrivacyToggle}</View>}
            {profitCard}
          </View>
          <View style={styles.emptyOverlay} pointerEvents="none">
            <View style={styles.emptyMainContent}>
              <View style={styles.emptyIconWrapper}>
                <LinearGradient
                  colors={[Colors.gradientTeal + '30', Colors.gradientFuschia + '30']}
                  style={styles.emptyIconBg}
                >
                  <Ticket size={36} color={Colors.gradientTeal} />
                </LinearGradient>
              </View>
              <Text style={styles.emptyTitle}>No Bets Yet</Text>
              <Text style={styles.emptySubtitle}>Start tracking your bets{'\n'}to see your performance</Text>
            </View>
            <View style={styles.emptyHintContainer}>
              <Text style={styles.emptyHintText}>Tap + to add a bet</Text>
              <Animated.View style={{ transform: [{ translateY: arrowTranslateY }] }}>
                <ChevronDown size={20} color={Colors.gradientTeal} />
              </Animated.View>
            </View>
          </View>
        </View>
      ) : (
        <>
          <ScrollView
            ref={scrollViewRef}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            scrollEnabled={!reorderMode}
            keyboardShouldPersistTaps="handled"
            onScroll={e => { scrollOffsetRef.current = e.nativeEvent.contentOffset.y; }}
            scrollEventThrottle={16}
            onLayout={e => { containerHeightRef.current = e.nativeEvent.layout.height; }}
            onContentSizeChange={(_w: number, h: number) => { contentHeightRef.current = h; }}
          >
            {profitCard}

            <View style={styles.toolbarRow}>
              <Pressable
                style={styles.filtersToggle}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setFiltersExpanded(e => !e);
                }}
                testID="filters-toggle"
              >
                <SlidersHorizontal size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />
                <Text style={[styles.filtersToggleText, activeFilterCount > 0 && styles.filtersToggleTextActive]}>
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </Text>
                {filtersExpanded
                  ? <ChevronUp size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />
                  : <ChevronDown size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />
                }
              </Pressable>

              {privacyMode && !reorderMode && toolbarPrivacyToggle}

              {!reorderMode && !selectMode && (
                <Pressable
                  style={styles.selectModeBtn}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSelectMode(true);
                  }}
                  testID="select-mode-btn"
                >
                  <Share2 size={16} color={Colors.textSecondary} />
                </Pressable>
              )}
              {selectMode && (
                <Pressable
                  style={styles.reorderDoneBtn}
                  onPress={handleExitSelectMode}
                  testID="select-cancel"
                >
                  <Text style={styles.reorderDoneText}>Cancel</Text>
                </Pressable>
              )}
            </View>

            {(specificDate || sportFilter) && (
              <View style={styles.activeChipsRow}>
                {specificDate && (
                  <Pressable style={styles.dayChip} onPress={clearSpecificDate} testID="clear-day-filter">
                    <Text style={styles.dayChipText}>{specificDateLabel}</Text>
                    <X size={13} color={Colors.textSecondary} />
                  </Pressable>
                )}
                {sportFilter && (
                  <Pressable style={styles.dayChip} onPress={clearSportFilter} testID="clear-sport-filter">
                    <Text style={styles.dayChipText}>{sportFilter}</Text>
                    <X size={13} color={Colors.textSecondary} />
                  </Pressable>
                )}
              </View>
            )}

            {filtersExpanded && (
              <View style={styles.filtersContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                  {DATE_FILTERS.map(f => {
                    // A single day from the calendar overrides the ranges, so
                    // none of them should read as selected while it is active.
                    const active = !specificDate && dateFilter === f.value;
                    return (
                      <Pressable
                        key={f.value}
                        style={[styles.filterChip, active && styles.filterChipActive]}
                        onPress={() => handleDateFilter(f.value)}
                      >
                        <Text style={[styles.filterText, active && styles.filterTextActive]}>
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                  {STATUS_FILTERS.map(f => (
                    <Pressable
                      key={f.value}
                      style={[styles.filterChip, statusFilter === f.value && styles.filterChipActive]}
                      onPress={() => handleStatusFilter(f.value)}
                    >
                      <Text style={[styles.filterText, statusFilter === f.value && styles.filterTextActive]}>
                        {f.label}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                {availableLeagues.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                    <Pressable
                      style={[styles.filterChip, leagueFilter === 'all' && styles.filterChipActive]}
                      onPress={() => handleLeagueFilter('all')}
                    >
                      <Text style={[styles.filterText, leagueFilter === 'all' && styles.filterTextActive]}>All</Text>
                    </Pressable>
                    {availableLeagues.map(l => (
                      <Pressable
                        key={l}
                        style={[styles.filterChip, leagueFilter === l && styles.filterChipActive]}
                        onPress={() => handleLeagueFilter(l)}
                      >
                        <Text style={[styles.filterText, leagueFilter === l && styles.filterTextActive]}>{l}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}

                {availableSportsbooks.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                    <Pressable
                      style={[styles.filterChip, sportsbookFilter === 'all' && styles.filterChipActive]}
                      onPress={() => handleSportsbookFilter('all')}
                    >
                      <Text style={[styles.filterText, sportsbookFilter === 'all' && styles.filterTextActive]}>All</Text>
                    </Pressable>
                    {availableSportsbooks.map(s => (
                      <Pressable
                        key={s}
                        style={[styles.filterChip, sportsbookFilter === s && styles.filterChipActive]}
                        onPress={() => handleSportsbookFilter(s)}
                      >
                        <Text style={[styles.filterText, sportsbookFilter === s && styles.filterTextActive]}>{s}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
              </View>
            )}

            {groupedBets.length === 0 ? (
              <View style={styles.filteredEmptyState}>
                <View style={styles.filteredEmptyIcon}>
                  <ClipboardList size={36} color={Colors.textMuted} />
                </View>
                <Text style={styles.filteredEmptyTitle}>No bets found</Text>
                <Text style={styles.filteredEmptySubtitle}>Try adjusting your filters</Text>
              </View>
            ) : (
              groupedBets.map(group => (
                <View key={group.dateKey} style={styles.dateGroup}>
                  <Text style={styles.dateGroupLabel}>{group.label}</Text>
                  {group.bets.map((bet, betIdx) => {
                    const isDragging = draggingBetId === bet.id;
                    const isDropTarget = dropIndicator?.dateKey === group.dateKey && dropIndicator.toIdx === betIdx && dropIndicator.fromIdx !== betIdx;
                    const pr = reorderMode ? getOrCreatePR(bet.id, group.dateKey, betIdx) : null;
                    const canSwipe = !reorderMode && !selectMode;
                    const betCard = (
                      <BetCard
                        bet={bet}
                        trackingMode={settings.trackingMode}
                        unitSize={settings.unitSize}
                        onPress={() => handleBetPress(bet)}
                        onLongPress={() => handleBetLongPress(bet)}
                        privacyMode={privacyMode}
                        reorderMode={reorderMode}
                        selectMode={selectMode}
                        isSelected={selectedBetIds.has(bet.id)}
                        isNew={newBetId === bet.id}
                        staggerDelay={newBetId === bet.id ? 0 : Math.min(betIdx * 40, 300)}
                      />
                    );

                    return (
                      <View
                        key={bet.id}
                        style={styles.betRow}
                        collapsable={false}
                        ref={v => { cardViewRefsMap.current.set(bet.id, v); }}
                      >
                        {isDropTarget && betIdx < (dropIndicator?.fromIdx ?? -1) && (
                          <View style={styles.dropIndicator} />
                        )}
                        <Animated.View
                          style={[
                            styles.betRowInner,
                            isDragging && styles.betRowDragging,
                          ]}
                          {...(pr?.panHandlers ?? {})}
                        >
                          <View style={styles.betCardWrap}>
                            {canSwipe ? (
                              <SwipeableRow insetBottom={8} onDelete={() => deleteBet(bet.id)}>
                                {betCard}
                              </SwipeableRow>
                            ) : (
                              betCard
                            )}
                          </View>
                        </Animated.View>
                        {isDropTarget && betIdx > (dropIndicator?.fromIdx ?? -1) && (
                          <View style={styles.dropIndicator} />
                        )}
                      </View>
                    );
                  })}
                </View>
              ))
            )}
          </ScrollView>

          {selectMode && selectedBetIds.size > 0 && (
            <View style={styles.shareBar}>
              <Pressable
                style={styles.shareBarBtn}
                onPress={handleOpenShare}
                testID="share-bets-btn"
              >
                <Share2 size={16} color={Colors.white} />
                <Text style={styles.shareBarBtnText}>Share {selectedBetIds.size} Bet{selectedBetIds.size !== 1 ? 's' : ''}</Text>
              </Pressable>
            </View>
          )}
        </>
      )}

      {draggingBetObj && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ghostCard,
            {
              top: ghostCardTop,
              transform: [{ translateY: ghostY }],
            },
          ]}
        >
          <BetCard
            bet={draggingBetObj}
            trackingMode={settings.trackingMode}
            unitSize={settings.unitSize}
            onPress={() => {}}
            onLongPress={() => {}}
            privacyMode={privacyMode}
            reorderMode={false}
            selectMode={false}
            isSelected={false}
          />
        </Animated.View>
      )}

      <ShareBetsSheet
        visible={shareSheetVisible}
        onClose={() => setShareSheetVisible(false)}
        bets={filteredBets.filter(b => selectedBetIds.has(b.id))}
        trackingMode={settings.trackingMode}
        unitSize={settings.unitSize ?? 25}
        initialPrivacyMode={privacyMode}
      />
    </View>
  );
}
