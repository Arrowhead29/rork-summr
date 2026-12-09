import React, { useMemo, useState, useCallback, useRef, useEffect, useLayoutEffect, useContext } from 'react';
import { View, StyleSheet, Pressable, ScrollView, Animated, Easing, Image, Platform, ActivityIndicator, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { Text, TextInput } from '@/components/MonoText';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ArrowUpDown, ClipboardList, SlidersHorizontal, ChevronDown, ChevronUp, Clock, Eye, Search, Share2, ShieldCheck, Ticket, X } from 'lucide-react-native';
import ShareBetsSheet from '@/components/ShareBetsSheet';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Bet, BetResult, TrackingMode } from '@/types/bet';
import BetCard, { Sorting } from '@/components/BetCard';
import BetDetailBody, { useLegPicks } from '@/components/BetDetail';
import Collapse from '@/components/premium/Collapse';
import PopIn from '@/components/premium/PopIn';
import Key from '@/components/premium/Key';
import KeyFace from '@/components/premium/KeyFace';
import Pressy from '@/components/premium/Pressy';
import RingKey, { useRingInk } from '@/components/premium/RingKey';
import SwellPanel from '@/components/premium/SwellPanel';
import GrowField from '@/components/premium/GrowField';
import ArrowColumn, { ARROWS_W } from '@/components/premium/ArrowColumn';
import { ListMotionContext, makeListMotion, useSortMotion } from '@/components/premium/listMotion';
import LitBackground, { useHeaderOffset } from '@/components/premium/LitBackground';
import { Box, flipOffsets, GlideView, useGlides, type Glide } from '@/components/premium/glide';
import { useTabReturn, useTabTop } from '@/components/premium/useTabReturn';
import { usePremium } from '@/components/premium/tokens';
import { paneBox, usePanes } from '@/components/premium/usePanes';
import AddHint from '@/components/premium/AddHint';
import StatGrid from '@/components/premium/StatGrid';
import { recordText, streakText, summarize } from '@/utils/summary';
import { fadeTo, motionReduced, springTo } from '@/constants/motion';
import SettleSwipe, { RESULT_LOOKS, resultColor, SwipeResult } from '@/components/SettleSwipe';
import UndoToast from '@/components/UndoToast';
import { exportBackup, loadReminder, snoozeReminder, ReminderState } from '@/utils/backups';
import { exportReminderDue } from '@/utils/backupRules';
import AnimatedNumber from '@/components/AnimatedNumber';
import { formatCurrency, formatCurrencyAbs, formatNumber, toLocalDayKey, oddsBucketLabel, realStake, legCountLabel, calculateProfit, hasFreeStake, betLabel } from '@/utils/calculations';
import { hasNote } from '@/utils/notes';
import { availableLeagues as leaguesIn, leaguesOf } from '@/utils/tagging';
import { DateRange, DATE_FILTERS, isInDateRange } from '@/utils/dateFilters';

const STATUS_FILTERS: { label: string; value: BetResult | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Won', value: 'win' },
  { label: 'Lost', value: 'loss' },
  { label: 'Pushed', value: 'push' },
  { label: 'Open', value: 'pending' },
];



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

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    // The card stays put above the list, which scrolls under its edge.
    cardDock: {
      position: 'absolute' as const,
      paddingHorizontal: 16,
      paddingTop: 16,
      zIndex: 2,
      transformOrigin: 'top',
    },
    listArea: {
      position: 'absolute' as const,
      bottom: 0,
    },
    // On the open Duo the card has the left pane to itself, down to the tab bar.
    cardDockTall: {
      bottom: 0,
      paddingTop: 0,
      paddingHorizontal: 0,
    },
    // Behind a bet's details, on the open Duo.
    cardDockAway: {
      display: 'none' as const,
    },
    detailPane: {
      flex: 1,
      marginHorizontal: 16,
      marginTop: 16,
      marginBottom: 16,
      borderRadius: 20,
      overflow: 'hidden' as const,
      backgroundColor: C.background,
      borderWidth: 1,
      borderColor: C.border,
    },
    cardPaneTall: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 24,
    },
    profitTall: {
      paddingTop: 16,
      paddingBottom: 18,
    },
    heroMore: {
      marginTop: 18,
    },
    heroMoreDivider: {
      height: 1,
      backgroundColor: C.border,
      marginBottom: 14,
    },
    edgeShadow: {
      position: 'absolute' as const,
      left: 16,
      right: 16,
      top: 0,
      height: 18,
      boxShadow: 'inset 0px 14px 12px -10px rgba(0,0,0,0.55)',
    },
    // Filters, the eye, share, sort and search: every one a raised key.
    toolbarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 4,
      zIndex: 1,
    },
    // While the filter panel is out it lies over the list below.
    toolbarRowOver: {
      zIndex: 5,
    },
    toolbarLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    filtersToggle: {
      height: 31,
      paddingLeft: 11,
      paddingRight: 10,
      borderRadius: 10,
      justifyContent: 'center',
    },
    filtersFace: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    filtersHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 31,
      paddingLeft: 11,
      alignSelf: 'flex-start',
    },
    filtersPanelBody: {
      paddingHorizontal: 8,
      paddingTop: 2,
      paddingBottom: 8,
      gap: 2,
    },
    // What each row of chips picks from, as on Stats and Promos.
    filterGroupLabel: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.6,
      marginTop: 6,
      marginLeft: 4,
    },
    searchIcon: {
      marginLeft: 9,
      marginRight: 8,
    },
    searchClose: {
      width: 32,
      height: 32,
      alignItems: 'center',
      justifyContent: 'center',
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
      marginBottom: 4,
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
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: C.inputBg,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: Platform.OS === 'ios' ? 10 : 2,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: C.inputBorder,
    },
    searchInput: {
      flex: 1,
      color: C.inputText,
      fontSize: 13,
      padding: 0,
    },
    searchNote: {
      color: C.textMuted,
      fontSize: 11,
      marginBottom: 8,
      marginLeft: 4,
    },
    staleBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: C.pendingBg,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 8,
    },
    staleText: {
      flex: 1,
      color: C.textPrimary,
      fontSize: 13,
      fontWeight: '500' as const,
    },
    staleAction: {
      color: C.gradientTeal,
      fontSize: 13,
      fontWeight: '700' as const,
    },
    backupBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: C.chipActiveBg,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 8,
    },
    shareBar: {
      position: 'absolute' as const,
      bottom: 0,
      paddingHorizontal: 16,
      paddingBottom: 32,
      paddingTop: 12,
      backgroundColor: C.background,
      borderTopWidth: 1,
      borderTopColor: C.border,
      alignItems: 'center' as const,
    },
    shareBarRing: {
      alignSelf: 'stretch' as const,
    },
    shareBarKey: {
      paddingVertical: 14,
      gap: 8,
    },
    shareBarBtnText: {
      color: '#F1F5F9',
      fontSize: 15,
      fontWeight: '700' as const,
      letterSpacing: 0.3,
    },
    // The summary of what's listed: a slim card, so the slips start high.
    profitGradient: {
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingTop: 13,
      paddingBottom: 15,
    },
    // Whose figures these are: the dates picked ("Today"), and "Filtered" when anything else narrows them.
    heroLabel: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '600' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.8,
      marginBottom: 12,
      marginRight: 34,
    },
    privacyBtnCard: {
      position: 'absolute' as const,
      top: 6,
      right: 8,
      zIndex: 10,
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
      fontSize: 16,
      fontWeight: '700' as const,
      color: C.textPrimary,
    },
    listContent: {
      padding: 16,
      paddingTop: 0,
      paddingBottom: 40,
    },
    // Where the toolbar's pinned, over the top of the list.
    toolbarDock: {
      paddingHorizontal: 16,
      paddingTop: 8,
      zIndex: 1,
    },
    // While the filter panel's out it lies over the list.
    toolbarDockOver: {
      zIndex: 5,
    },
    // The list, and the shade along its top edge once it's scrolled.
    scrollWell: {
      flex: 1,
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
    // Room for Sort's keys, always: while Sort's off the rows are that much
    // wider (rowsWide), and the keys sit past the list's clipped edge.
    betCardWrap: {
      flex: 1,
      marginRight: ARROWS_W,
    },
    rowsWide: {
      marginRight: -ARROWS_W,
    },
    arrowCol: {
      gap: 6,
      paddingLeft: 8,
      paddingRight: 2,
      paddingBottom: 8,
      justifyContent: 'center' as const,
    },
    arrowBtn: {
      width: 34,
      height: 34,
      borderRadius: 9,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: C.card,
      ...(isDark ? DarkShadows.subtle : Shadows.subtle),
    },
    arrowBtnDisabled: {
      opacity: 0.4,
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
    loadMore: {
      paddingVertical: 20,
      alignItems: 'center' as const,
    },
  });
}

type Styles = ReturnType<typeof makeStyles>;

/** Bets drawn at first, and how many more each time the list nears its end. */
const PAGE_SIZE = 40;
/** Part of the stake free (not all of it): its badge shows the free amount, which hiding amounts hides. */
function partlyFree(bet: Bet): boolean {
  const free = bet.freeBetAmount ?? 0;
  return free > 0 && free < bet.amount;
}

/** How near the end, in screens, the next bets are drawn: before they're scrolled to. */
const LOAD_AHEAD_SCREENS = 1.5;

/** How long the Undo stays up after a bet's swiped. */
const UNDO_MS = 5000;

/**
 * One bet in the list, with its reorder arrows. Memoized, so drawing more of
 * the list — or ticking one bet to share — doesn't redraw every bet above it.
 * Sort and hiding amounts don't redraw it either: what they move is driven
 * from the list's ListMotion, on the native driver.
 */
const BetRow = React.memo(function BetRow({
  bet, dateKey, index, isFirst, isLast, trackingMode, unitSize, hideFreeAmount, selectMode, isSelected, shown, isNew,
  onPressBet, onLongPressBet, onMove, onSettleBet, styles, glide, lifted, onBox, landKey,
}: {
  bet: Bet;
  dateKey: string;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  trackingMode: TrackingMode;
  unitSize: number;
  /** Amounts hidden, and this bet's partly free: its badge drops its amount (the one thing a redraw does). */
  hideFreeAmount: boolean;
  selectMode: boolean;
  isSelected: boolean;
  /** Its details are open beside the list, on the open Duo. */
  shown: boolean;
  isNew: boolean;
  onPressBet: (bet: Bet) => void;
  onLongPressBet: (bet: Bet) => void;
  onMove: (dateKey: string, fromIdx: number, direction: -1 | 1) => void;
  onSettleBet: (bet: Bet, result: SwipeResult) => void;
  styles: Styles;
  /** How it glides to its new place after a move. */
  glide: Glide;
  /** Over its neighbours, while it glides. */
  lifted: boolean;
  /** Where it sits in its day, so a move can glide it. */
  onBox: (id: string, box: Box) => void;
  landKey: number;
}) {
  const motion = useContext(ListMotionContext);
  const onPress = useCallback(() => onPressBet(bet), [onPressBet, bet]);
  const onLongPress = useCallback(() => onLongPressBet(bet), [onLongPressBet, bet]);
  const onSettle = useCallback((result: SwipeResult) => onSettleBet(bet, result), [onSettleBet, bet]);
  const onUp = useCallback(() => onMove(dateKey, index, -1), [onMove, dateKey, index]);
  const onDown = useCallback(() => onMove(dateKey, index, 1), [onMove, dateKey, index]);
  const arrowIDs = useMemo(() => ({ up: `move-up-${bet.id}`, down: `move-down-${bet.id}` }), [bet.id]);
  return (
    <GlideView
      glide={glide}
      lifted={lifted}
      style={styles.betRow}
      onLayout={e => onBox(bet.id, { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })}
    >
      <View style={styles.betRowInner}>
        {/* Sort: the slip makes room for its keys, laid out at once and drawn
            narrowing from where it was (ListMotion), its left edge put. */}
        <Animated.View style={[styles.betCardWrap, motion?.slipStyle]}>
          {/* Open bets swipe to settle: right for Won, left for Lost. Won or
              Lost, the other way takes one back to Open and the same way
              again pushes it; pushed, left is Won and right is Lost. */}
          <SettleSwipe
            status={bet.status}
            enabled={!selectMode}
            blocked={motion?.sorting}
            onSettle={onSettle}
            testID={`settle-${bet.id}`}
          >
            <BetCard
              bet={bet}
              trackingMode={trackingMode}
              unitSize={unitSize}
              onPress={onPress}
              onLongPress={onLongPress}
              privacyMode={hideFreeAmount}
              selectMode={selectMode}
              isSelected={isSelected}
              shown={shown}
              isNew={isNew}
              staggerDelay={isNew ? 0 : 40 + Math.min(index, 8) * 45}
              landKey={landKey}
            />
          </SettleSwipe>
        </Animated.View>
        {/* Sort: the up and down keys pop out beside the slip; the ends of a day stay off. */}
        <ArrowColumn upOff={isFirst} downOff={isLast} onUp={onUp} onDown={onDown} testIDs={arrowIDs} />
      </View>
    </GlideView>
  );
});

/**
 * A bet's details in the left pane, beside the list (on the open Duo). Keyed by
 * the bet, so picking another lands it fresh and saves any legs still waiting.
 */
function DetailPane({ bet, onClose, styles }: { bet: Bet; onClose: () => void; styles: Styles }) {
  const legs = useLegPicks(bet);
  return (
    <View style={styles.detailPane}>
      <BetDetailBody
        bet={bet}
        legs={legs}
        stampDelay={260}
        onClose={after => {
          onClose();
          after?.();
        }}
      />
    </View>
  );
}

export default function BetsScreen() {
  const { bets: savedBets, settings, settingsLoading, updateSettings, reorderBets, editBets } = useApp();
  // A move with Sort shows at once and is saved a moment later, once its glide
  // is under way: saving redraws everything that reads the bets, and the glide
  // shouldn't wait on that. Until then this list is drawn in its new order.
  const [movedOrder, setMovedOrder] = useState<string[] | null>(null);
  const bets = useMemo(() => {
    if (!movedOrder) return savedBets;
    const byId = new Map(savedBets.map(b => [b.id, b]));
    const placed = new Set(movedOrder);
    const ordered = movedOrder.map(id => byId.get(id)).filter((b): b is Bet => !!b);
    // Anything added meanwhile keeps its place at the top.
    return [...savedBets.filter(b => !placed.has(b.id)), ...ordered];
  }, [savedBets, movedOrder]);
  const latestBets = useRef(bets);
  latestBets.current = bets;
  const moved = useRef(movedOrder);
  moved.current = movedOrder;
  const saveMoveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveMoves = useCallback(() => {
    if (saveMoveTimer.current) clearTimeout(saveMoveTimer.current);
    saveMoveTimer.current = null;
    if (moved.current) reorderBets(latestBets.current);
    setMovedOrder(null);
  }, [reorderBets]);
  useEffect(() => () => {
    if (saveMoveTimer.current) {
      clearTimeout(saveMoveTimer.current);
      reorderBets(latestBets.current);
    }
  }, [reorderBets]);
  const params = useLocalSearchParams<{ date?: string; league?: string; sport?: string; sportsbook?: string; odds?: string; legs?: string; note?: string; stake?: string; n?: string }>();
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
  // Set when a dashboard odds band is tapped through; shows as a dismissible chip.
  const [oddsFilter, setOddsFilter] = useState<string | null>(null);
  const [legsFilter, setLegsFilter] = useState<string | null>(null);
  // A note tapped through from Stats: the bets tagged with it.
  const [noteFilter, setNoteFilter] = useState<string | null>(null);
  // Free bets (any of the stake free), or cash ones, from Stats.
  const [stakeFilter, setStakeFilter] = useState<'free' | 'cash' | null>(null);
  const [leagueFilter, setLeagueFilter] = useState<string>('all');
  const [sportsbookFilter, setSportsbookFilter] = useState<string>('all');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  // Dismissed for this visit only — unsettled bets are worth raising again next
  // time the app opens.
  const [staleDismissed, setStaleDismissed] = useState(false);
  // Narrows the list to exactly what the banner counted.
  const [staleOnly, setStaleOnly] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  // The slips read Sort when they're tapped, not when they're drawn.
  const sortingRef = useRef(reorderMode);
  sortingRef.current = reorderMode;
  // Persisted in settings so the choice survives leaving the tab or the app.
  // While the stored value is still loading we mask rather than reveal, so a
  // user who left privacy mode on never sees their totals flash on launch.
  // A tap shows at once, here, and is saved a moment later, once the screen's
  // moved: saving redraws every screen that reads the settings.
  const [privacyTapped, setPrivacyTapped] = useState<boolean | null>(null);
  const privacyMode = privacyTapped ?? (settingsLoading || settings.privacyMode);
  const privacySave = useRef<ReturnType<typeof setTimeout> | null>(null);
  const privacyPending = useRef<boolean | null>(null);
  useEffect(() => () => {
    if (privacySave.current != null && privacyPending.current != null) {
      clearTimeout(privacySave.current);
      updateSettings({ privacyMode: privacyPending.current });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // What every slip follows when a mode changes (see ListMotion).
  const [motion] = useState(() => makeListMotion(privacyMode, reorderMode));
  motion.sorting.current = reorderMode;
  motion.privacyOn.current = privacyMode;
  // The list's width inside its padding: a slip's width, with Sort off.
  const listW = useRef(0);
  // Sort: the slips' room changes at once; each is drawn as wide as it was and
  // eases to its new width, and the keys pop out (or shrink away) beside it.
  useSortMotion(motion, reorderMode, listW);
  const firstMotion = useRef(true);
  useLayoutEffect(() => {
    if (firstMotion.current) return;
    // Amounts: the card and the list rise together into the card's room, the
    // card fading as it goes (or the other way), and every slip's stake folds
    // into its odds, all at once.
    if (motionReduced()) motion.privacy.setValue(privacyMode ? 1 : 0);
    else Animated.timing(motion.privacy, { toValue: privacyMode ? 1 : 0, duration: 320, easing: Easing.bezier(0.3, 0.7, 0.3, 1), useNativeDriver: true }).start();
  }, [privacyMode, motion]);
  useLayoutEffect(() => {
    firstMotion.current = false;
  }, []);
  // The card's room, which the list moves down into while the card shows.
  const cardRoom = useRef(new Animated.Value(0)).current;
  const [cardH, setCardH] = useState(0);
  const measureCard = useCallback((h: number) => {
    const next = Math.round(h);
    if (next <= 0) return;
    cardRoom.setValue(next);
    setCardH(prev => (prev === next ? prev : next));
  }, [cardRoom]);
  const listShift = useMemo(
    () => Animated.multiply(Animated.subtract(1, motion.privacy), cardRoom),
    [motion, cardRoom],
  );
  // The card rises with the list, so the two never cross, fading as it goes up
  // under the header (and the other way round as it comes back).
  const cardLook = useMemo(() => ({
    opacity: motion.privacy.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: 'clamp' }),
    transform: [
      { translateY: Animated.multiply(Animated.multiply(motion.privacy, cardRoom), -1) },
      { scale: motion.privacy.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] }) },
    ],
  }), [motion, cardRoom]);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedBetIds, setSelectedBetIds] = useState<Set<string>>(new Set());
  const [shareSheetVisible, setShareSheetVisible] = useState(false);
  const [newBetId, setNewBetId] = useState<string | null>(null);
  const prevBetIdsRef = useRef<Set<string>>(new Set());
  const isFirstBetRenderRef = useRef(true);
  const groupedBetsRef = useRef<DateGroup[]>([]);
  const reorderGroupRef = useRef<(dk: string, nb: Bet[]) => void>(() => {});
  const bounceAnim = useRef(new Animated.Value(0)).current;
  const containerViewRef = useRef<ViewInstance | null>(null);
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  // A tap on Bets while it's showing: back to the top.
  useTabTop(scrollViewRef);
  const premium = usePremium();
  const ink = useRingInk();
  const headerHeight = useHeaderOffset();
  // One column on a phone. On the open Duo, two panes either side of the fold:
  // the card on the left, grown tall, and the list on the right, so the list
  // needn't make room for it.
  const panes = usePanes();
  const { two } = panes;
  const paneAt = (side: 'left' | 'right') => paneBox(panes, side);
  // On the open Duo a bet tapped in the list opens beside it, in the left pane,
  // as Mail opens a message beside its inbox; the card comes back when it's
  // closed. On a phone it comes up as a sheet (app/bet-detail).
  const [detailId, setDetailId] = useState<string | null>(null);
  const twoRef = useRef(two);
  twoRef.current = two;
  const detailBet = two && detailId ? savedBets.find(b => b.id === detailId) : undefined;
  // Folded with a bet open beside the list, it stays open: as the sheet.
  useEffect(() => {
    if (two || !detailId) return;
    setDetailId(null);
    if (savedBets.some(b => b.id === detailId)) router.push({ pathname: '/bet-detail', params: { id: detailId } });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [two]);

  // A slip moved with Sort lifts and glides past its neighbour; the others make way.
  const { glideOf, lifted, start: glideRows } = useGlides('spring');
  const rowBoxes = useRef<Record<string, Box | undefined>>({});
  // Set by a move with the arrows, which glides its own rows.
  const movedByHand = useRef(false);
  const onRowBox = useCallback((id: string, box: Box) => { rowBoxes.current[id] = box; }, []);

  // Coming back from another tab, the slips land again, a shorter way.
  const landKey = useTabReturn('bets');

  // The toolbar: its row's width (the filter panel and the search field grow
  // across it) and the Filters key's, which the panel grows out of.
  const [rowW, setRowW] = useState(0);
  const [pillW, setPillW] = useState(132);
  // Search out, the other keys step aside.
  const aside = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = searchOpen ? springTo(aside, 1, 'spring', { useNativeDriver: false }) : springTo(aside, 0, 'spring', { useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [searchOpen, aside]);
  const searchInputRef = useRef<TextInput | null>(null);
  useEffect(() => {
    if (!searchOpen) return;
    // Once it's grown out enough to show what's typed.
    const t = setTimeout(() => searchInputRef.current?.focus(), 260);
    return () => clearTimeout(t);
  }, [searchOpen]);
  const closeSearch = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    searchInputRef.current?.blur();
    setSearchOpen(false);
    setSearchQuery('');
  }, []);

  // The card stays put; once the list moves, a soft shadow falls under its edge.
  const edge = useRef(new Animated.Value(0)).current;
  const edgeOn = useRef(false);
  const showEdge = useCallback((y: number) => {
    const on = y > 1;
    if (on === edgeOn.current) return;
    edgeOn.current = on;
    fadeTo(edge, on ? 1 : 0, 180).start();
  }, [edge]);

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


  // One chip per league: a bet across leagues ("NFL, NCAAF") adds each of
  // them rather than a chip of its own.
  const availableLeagues = useMemo(() => leaguesIn(bets), [bets]);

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
    setNoteFilter(null);
    setStakeFilter(null);
  }, [params.date, params.n]);

  // A category tapped in a dashboard breakdown is an all-time question, so this
  // one does widen the dates — "DraftKings, but only today" would look broken.
  // The category itself keeps the list small enough for that to be fine.
  useEffect(() => {
    const league = typeof params.league === 'string' ? params.league : null;
    const sport = typeof params.sport === 'string' ? params.sport : null;
    const book = typeof params.sportsbook === 'string' ? params.sportsbook : null;
    const odds = typeof params.odds === 'string' ? params.odds : null;
    const legs = typeof params.legs === 'string' ? params.legs : null;
    const note = typeof params.note === 'string' ? params.note : null;
    const stake = params.stake === 'free' || params.stake === 'cash' ? params.stake : null;
    if (!league && !sport && !book && !odds && !legs && !note && !stake) return;
    setSpecificDate(null);
    setStatusFilter('all');
    setDateFilter('all');
    setLeagueFilter(league ?? 'all');
    setSportsbookFilter(book ?? 'all');
    setSportFilter(sport);
    setOddsFilter(odds);
    setLegsFilter(legs);
    setNoteFilter(note);
    setStakeFilter(stake);
  }, [params.league, params.sport, params.sportsbook, params.odds, params.legs, params.note, params.stake, params.n]);

  const matchesSelectedDates = useCallback((b: Bet) => {
    if (specificDate) return toLocalDayKey(b.date) === specificDate;
    return isInDateRange(b, dateFilter);
  }, [specificDate, dateFilter]);

  /** Everything on a bet a search should look through, lowercased once. */
  const betHaystack = useCallback((b: Bet) => {
    const parts = [b.team, b.betType, b.note, b.league, b.sport, b.sportsbook];
    b.parlayLegs?.forEach(leg => { parts.push(leg.team, leg.betType); });
    return parts.filter(Boolean).join(' ').toLowerCase();
  }, []);

  /**
   * Anything from a day that has already passed and still isn't fully graded:
   * a bet left pending, or a settled parlay that still holds an open leg. Both
   * quietly distort things — profit, ROI and win rate all skip pending bets,
   * and a half-graded parlay misreports its own legs — so they get a banner
   * rather than waiting to be noticed.
   */
  const isStaleOpen = useCallback((b: Bet, todayKey: string) => {
    if (toLocalDayKey(b.date) >= todayKey) return false;
    if (b.status === 'pending') return true;
    return !!b.parlayLegs?.some(leg => leg.status === 'pending');
  }, []);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filteredBets = useMemo(() => {
    let list = [...bets];
    if (statusFilter !== 'all') list = list.filter(b => b.status === statusFilter);
    // A search is a "find that bet" question, so it looks across the whole
    // history rather than whatever date window happens to be selected —
    // otherwise searching a team while on Today silently returns nothing. The
    // chip row says so while a query is active.
    if (!trimmedQuery) list = list.filter(matchesSelectedDates);
    if (leagueFilter !== 'all') {
      // A bet across leagues shows under each of them. (A list of leagues sent
      // from elsewhere, as Stats can, still means that exact list.)
      const want = leagueFilter.toLowerCase();
      list = leagueFilter.includes(',')
        ? list.filter(b => (b.league || b.sport) === leagueFilter)
        : list.filter(b => leaguesOf(b).some(l => l.toLowerCase() === want));
    }
    if (sportsbookFilter !== 'all') {
      // Same 'Other' fallback the league and sport filters use: the dashboard
      // donut buckets a missing sportsbook under 'Other', so tapping through
      // has to match those bets rather than looking for a literal 'Other'.
      list = list.filter(b => (b.sportsbook || 'Other') === sportsbookFilter);
    }
    if (sportFilter) {
      list = list.filter(b => (b.sport || 'Other') === sportFilter);
    }
    if (oddsFilter) {
      list = list.filter(b => oddsBucketLabel(b.odds) === oddsFilter);
    }
    if (legsFilter) {
      list = list.filter(b => legCountLabel(b) === legsFilter);
    }
    if (noteFilter) {
      list = list.filter(b => hasNote(b.note, noteFilter));
    }
    if (stakeFilter) {
      list = list.filter(b => hasFreeStake(b) === (stakeFilter === 'free'));
    }
    if (staleOnly) {
      const todayKey = toLocalDayKey(new Date().toISOString());
      list = list.filter(b => isStaleOpen(b, todayKey));
    }
    if (trimmedQuery) {
      const terms = trimmedQuery.split(/\s+/);
      list = list.filter(b => {
        const hay = betHaystack(b);
        return terms.every(t => hay.includes(t));
      });
    }
    list.sort((a, b) => {
      const da = new Date(a.date), db = new Date(b.date);
      const dayA = new Date(da.getFullYear(), da.getMonth(), da.getDate()).getTime();
      const dayB = new Date(db.getFullYear(), db.getMonth(), db.getDate()).getTime();
      return dayB - dayA;
    });
    return list;
  }, [bets, statusFilter, matchesSelectedDates, leagueFilter, sportsbookFilter, sportFilter, oddsFilter, legsFilter, noteFilter, stakeFilter, staleOnly, isStaleOpen, trimmedQuery, betHaystack]);

  // Settings > Open Bets First.
  const openFirst = settings.openBetsFirst;
  const openFirstRef = useRef(openFirst);
  openFirstRef.current = openFirst;

  const staleOpenBets = useMemo(() => {
    const todayKey = toLocalDayKey(new Date().toISOString());
    return bets.filter(b => isStaleOpen(b, todayKey));
  }, [bets, isStaleOpen]);

  const reviewStaleBets = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSearchOpen(false);
    setSearchQuery('');
    setSpecificDate(null);
    setSportFilter(null);
    setOddsFilter(null);
    setLegsFilter(null);
    setNoteFilter(null);
    setStakeFilter(null);
    setLeagueFilter('all');
    setSportsbookFilter('all');
    // Not a status filter: the set includes settled parlays with an open leg,
    // which no single status would match.
    setStatusFilter('all');
    setDateFilter('all');
    setStaleOnly(true);
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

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
    // Open Bets First: within each day the open ones go over the settled ones,
    // each lot in the order it was in.
    if (openFirst) {
      groups.forEach(g => {
        g.bets = [...g.bets.filter(b => b.status === 'pending'), ...g.bets.filter(b => b.status !== 'pending')];
      });
    }
    return groups;
  }, [filteredBets, openFirst]);

  // Drawn a page at a time, like a feed: the first PAGE_SIZE bets, then
  // another page each time the list nears its end — so "All" doesn't draw
  // every bet ever logged at once. Whole days only, so a day being reordered
  // is always all there. A new filter or search starts again from the top.
  const listKey = JSON.stringify([statusFilter, dateFilter, specificDate, leagueFilter, sportsbookFilter, sportFilter, oddsFilter, legsFilter, noteFilter, stakeFilter, staleOnly, trimmedQuery]);
  const [shown, setShown] = useState({ key: listKey, count: PAGE_SIZE });
  // Read as a first page the moment the filters change; then made so, so that
  // going back to an earlier filter starts from its top too.
  const shownCount = shown.key === listKey ? shown.count : PAGE_SIZE;
  useEffect(() => {
    setShown(prev => (prev.key === listKey ? prev : { key: listKey, count: PAGE_SIZE }));
  }, [listKey]);
  const shownGroups = useMemo(() => {
    const out: DateGroup[] = [];
    let n = 0;
    for (const group of groupedBets) {
      if (n >= shownCount) break;
      out.push(group);
      n += group.bets.length;
    }
    return out;
  }, [groupedBets, shownCount]);
  const shownTotal = useMemo(() => shownGroups.reduce((n, g) => n + g.bets.length, 0), [shownGroups]);
  const moreToShow = shownGroups.length < groupedBets.length;
  // How tall the list was when the next page was asked for: not asked again
  // until that page is drawn and the list has grown.
  const askedAt = useRef({ key: '', height: 0 });
  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!moreToShow) return;
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const fromEnd = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    if (fromEnd > layoutMeasurement.height * LOAD_AHEAD_SCREENS) return;
    if (askedAt.current.key === listKey && contentSize.height <= askedAt.current.height) return;
    askedAt.current = { key: listKey, height: contentSize.height };
    setShown({ key: listKey, count: shownTotal + PAGE_SIZE });
  }, [moreToShow, listKey, shownTotal]);

  // The card sums up the bets listed under it, whatever the filters: what the
  // settled ones made, and what's riding on the open ones. (All-Time Net is
  // the Dashboard's and Stats'.)
  const cardStats = useMemo(() => {
    const settled = filteredBets.filter(b => b.status !== 'pending');
    const open = filteredBets.filter(b => b.status === 'pending');
    return {
      net: settled.reduce((sum, b) => sum + b.profit, 0),
      openWagers: open.reduce((sum, b) => sum + realStake(b), 0),
      potentialPayout: open.reduce((sum, b) => sum + b.toWin, 0),
    };
  }, [filteredBets]);

  const specificDateLabel = useMemo(() => {
    if (!specificDate) return null;
    const [y, m, d] = specificDate.split('-').map(Number);
    const date = new Date(y, (m ?? 1) - 1, d ?? 1);
    if (isNaN(date.getTime())) return specificDate;
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }, [specificDate]);

  // Which bets those are, said once over the card: the dates as their chip
  // names them, and "Filtered" when anything else narrows the list.
  const narrowed = statusFilter !== 'all' || leagueFilter !== 'all' || sportsbookFilter !== 'all'
    || !!sportFilter || !!oddsFilter || !!legsFilter || !!noteFilter || !!stakeFilter || staleOnly;
  const scopeLabel = useMemo(() => {
    // A search looks across every date.
    if (trimmedQuery) return 'Search Results';
    const when = specificDate
      ? (specificDateLabel ?? specificDate)
      : dateFilter === 'all' ? 'All Time' : (DATE_FILTERS.find(f => f.value === dateFilter)?.label ?? 'All Time');
    return narrowed ? `${when} · Filtered` : when;
  }, [trimmedQuery, specificDate, specificDateLabel, dateFilter, narrowed]);

  // Nothing listed, and only the dates picked are why: said as that, not as a search that failed.
  const emptyByDate = !trimmedQuery && !narrowed && (!!specificDate || dateFilter !== 'all');
  const emptyTitle = !emptyByDate ? 'No bets found'
    : specificDate ? `No bets on ${specificDateLabel ?? specificDate}`
    : dateFilter === 'today' ? 'No bets today'
    : dateFilter === 'yesterday' ? 'No bets yesterday'
    : `No bets in the ${dateFilter === 'week' ? 'past week' : dateFilter === 'month' ? 'past month' : 'past year'}`;

  const formatAmount = useCallback((amount: number) => {
    if (settings.trackingMode === 'units') {
      const unitSize = settings.unitSize ?? 25;
      const units = unitSize > 0 ? amount / unitSize : 0;
      if (units === 0) return '0.00u';
      const sign = units > 0 ? '+' : '';
      return `${sign}${formatNumber(units, 2)}u`;
    }
    return formatCurrency(amount);
  }, [settings.trackingMode, settings.unitSize]);

  const formatAmountAbs = useCallback((amount: number) => {
    if (settings.trackingMode === 'units') {
      const unitSize = settings.unitSize ?? 25;
      const units = unitSize > 0 ? Math.abs(amount) / unitSize : 0;
      return `${formatNumber(units, 2)}u`;
    }
    return formatCurrencyAbs(amount);
  }, [settings.trackingMode, settings.unitSize]);

  // Read at the tap, so turning Sort on or off doesn't hand every slip a new handler (and a redraw).
  const selectingRef = useRef(selectMode);
  selectingRef.current = selectMode;
  const handleBetPress = useCallback((bet: Bet) => {
    if (sortingRef.current) return;
    if (selectingRef.current) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSelectedBetIds(prev => {
        const next = new Set(prev);
        if (next.has(bet.id)) next.delete(bet.id);
        else next.add(bet.id);
        return next;
      });
      return;
    }
    if (twoRef.current) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setDetailId(bet.id);
      return;
    }
    router.push({ pathname: '/bet-detail', params: { id: bet.id } });
  }, []);

  // Swiping a bet: an open one settles, right for Won and left for Lost; a won
  // or lost one goes back to Open the other way, or to a Push the same way
  // again; a pushed one goes left to Won, right to Lost. Only its result
  // changes — a parlay's legs are left as they are, since a promo can pay out
  // with a leg lost.
  // The last one swiped, for a few seconds, so a slip of the thumb can be taken back.
  const [lastSwiped, setLastSwiped] = useState<{ before: Bet; result: SwipeResult; at: number } | null>(null);
  const handleSettleBet = useCallback((bet: Bet, result: SwipeResult) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const at = new Date().toISOString();
    let before: Bet | null = null;
    editBets(current => current.map(b => {
      // Only while it still reads as it did when swiped.
      if (b.id !== bet.id || b.status !== bet.status) return b;
      before = b;
      const settled: Bet = { ...b, status: result, updatedAt: at };
      return { ...settled, profit: calculateProfit(settled) };
    }))
      .then(() => {
        const was: Bet | null = before;
        if (was) setLastSwiped({ before: was, result, at: Date.now() });
      })
      .catch(e => console.error('[Bets] settle failed', e));
  }, [editBets]);

  useEffect(() => {
    if (!lastSwiped) return;
    const t = setTimeout(() => setLastSwiped(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [lastSwiped]);

  // Back to how it was — only if it still reads as it was swiped, so an edit
  // made since is left alone.
  const undoSwipe = useCallback(() => {
    if (!lastSwiped) return;
    const { before, result } = lastSwiped;
    setLastSwiped(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void editBets(current => current.map(b => (
      b.id === before.id && b.status === result
        ? { ...b, status: before.status, profit: before.profit, updatedAt: before.updatedAt }
        : b
    ))).catch(e => console.error('[Bets] undo failed', e));
  }, [lastSwiped, editBets]);

  // Every few weeks, a nudge to save a copy off the phone: the backups kept on
  // it go if the app's deleted.
  const [reminder, setReminder] = useState<ReminderState | null>(null);
  useEffect(() => {
    let live = true;
    void loadReminder().then(r => { if (live) setReminder(r); });
    return () => { live = false; };
  }, []);
  const exportDue = !!reminder && exportReminderDue(new Date(), bets.length, reminder.lastExport, reminder.snoozedAt);
  const staleBannerOn = staleOpenBets.length > 0 && !staleDismissed && !selectMode;
  const saveCopy = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    exportBackup()
      .then(async () => setReminder(await loadReminder()))
      .catch(e => console.error('[Bets] copy not saved', e));
  }, []);
  const notNow = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void snoozeReminder().then(async () => setReminder(await loadReminder()));
  }, []);

  // Pressing and holding a bet turns reorder mode on — and off again.
  const handleBetLongPress = useCallback((_bet: Bet) => {
    if (selectMode) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setReorderMode(on => !on);
  }, [selectMode]);

  const handleExitSelectMode = useCallback(() => {
    setSelectMode(false);
    setSelectedBetIds(new Set());
  }, []);

  // The share icon turns picking bets to share on — ending reordering — and off again.
  const toggleSelectMode = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (selectMode) {
      handleExitSelectMode();
      return;
    }
    setReorderMode(false);
    setSelectMode(true);
  }, [selectMode, handleExitSelectMode]);

  // Every bet picked, in the list's order — picked under one filter or search
  // and shared under another, they're all still in.
  const pickedBets = useMemo(() => {
    const dayOf = (b: Bet) => {
      const d = new Date(b.date);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    };
    return bets.filter(b => selectedBetIds.has(b.id)).sort((a, b) => dayOf(b) - dayOf(a));
  }, [bets, selectedBetIds]);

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

  const clearOddsFilter = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setOddsFilter(null);
  }, []);

  const clearLegsFilter = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegsFilter(null);
  }, []);

  const clearNoteFilter = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setNoteFilter(null);
  }, []);

  const clearStakeFilter = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStakeFilter(null);
  }, []);

  const clearStaleOnly = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStaleOnly(false);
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
    // Drawn in the new order now; saved once the glide's going.
    setMovedOrder(newBets.map(b => b.id));
    if (saveMoveTimer.current) clearTimeout(saveMoveTimer.current);
    saveMoveTimer.current = setTimeout(saveMoves, 450);
  }, [bets, saveMoves]);

  groupedBetsRef.current = groupedBets;
  reorderGroupRef.current = reorderGroupInBets;

  /**
   * Moves one bet a single slot within its own date group. Bets are ordered per
   * day, so a card never crosses into another day's group — the arrow that would
   * do that is disabled instead.
   */
  const moveBet = useCallback((dateKey: string, fromIdx: number, direction: -1 | 1) => {
    const group = groupedBetsRef.current.find(g => g.dateKey === dateKey);
    if (!group) return;
    const toIdx = fromIdx + direction;
    if (toIdx < 0 || toIdx >= group.bets.length) return;
    // Open Bets First: an open bet stays among the open ones, a settled one among the settled.
    if (openFirstRef.current && (group.bets[toIdx].status === 'pending') !== (group.bets[fromIdx].status === 'pending')) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    movedByHand.current = true;
    const newGroup = [...group.bets];
    const [moved] = newGroup.splice(fromIdx, 1);
    newGroup.splice(toIdx, 0, moved);
    // Drawn where they were, in the same update as the new order, then gliding home.
    if (!motionReduced()) glideRows(flipOffsets(group.bets.map(b => b.id), newGroup.map(b => b.id), rowBoxes.current), moved.id);
    reorderGroupRef.current(dateKey, newGroup);
  }, [glideRows]);

  // With Open Bets First, a bet that's settled (or taken back to open) changes
  // places by itself. It glides there, as one moved by hand does: the same
  // bets in a day, in a new order, each drawn where it was and sent home.
  const shownOrder = useRef<Record<string, string[]>>({});
  useLayoutEffect(() => {
    const before = shownOrder.current;
    const now: Record<string, string[]> = {};
    shownGroups.forEach(g => { now[g.dateKey] = g.bets.map(b => b.id); });
    shownOrder.current = now;
    // A move with the arrows has started its own glide.
    if (movedByHand.current) {
      movedByHand.current = false;
      return;
    }
    if (!openFirstRef.current || motionReduced()) return;
    let offsets: Record<string, number> = {};
    Object.keys(now).forEach(key => {
      const was = before[key];
      const is = now[key];
      if (!was || was.length !== is.length || was.every((id, i) => id === is[i])) return;
      const there = new Set(was);
      if (!is.every(id => there.has(id))) return;
      offsets = { ...offsets, ...flipOffsets(was, is, rowBoxes.current) };
    });
    if (Object.keys(offsets).length > 0) glideRows(offsets);
  }, [shownGroups, glideRows]);

  const toggleReorderMode = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (saveMoveTimer.current) saveMoves();
    setReorderMode(prev => !prev);
  }, [saveMoves]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (statusFilter !== 'all') count++;
    if (specificDate || dateFilter !== 'all') count++;
    if (leagueFilter !== 'all') count++;
    if (sportsbookFilter !== 'all') count++;
    if (sportFilter) count++;
    if (oddsFilter) count++;
    if (legsFilter) count++;
    if (noteFilter) count++;
    if (stakeFilter) count++;
    if (staleOnly) count++;
    return count;
  }, [statusFilter, dateFilter, specificDate, leagueFilter, sportsbookFilter, sportFilter, oddsFilter, legsFilter, noteFilter, stakeFilter, staleOnly]);

  const netColor = cardStats.net > 0 ? Colors.win : cardStats.net < 0 ? Colors.loss : Colors.textMuted;

  const handleTogglePrivacy = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = !privacyMode;
    setPrivacyTapped(next);
    privacyPending.current = next;
    if (privacySave.current != null) clearTimeout(privacySave.current);
    privacySave.current = setTimeout(() => {
      privacySave.current = null;
      privacyPending.current = null;
      // Saved, and the setting speaks for itself again, in the same draw.
      updateSettings({ privacyMode: next });
      setPrivacyTapped(null);
    }, 450);
  };

  // What the last swipe made the bet, for its Undo: "Marked Pushed".
  const swiped = lastSwiped ? RESULT_LOOKS[lastSwiped.result] : null;

  // Privacy off: the toggle rides on the card, where it has always been.
  // Privacy on: the card is gone, so it falls back to the toolbar row, sized
  // like the other toolbar icons. Always the eye — grey while off, teal while
  // on, as every mode that's on is.
  // Only one of the two is ever mounted, so each renders a fixed icon.
  const cardPrivacyToggle = (
    <Key
      width={28}
      radius={8}
      onPress={handleTogglePrivacy}
      style={styles.privacyBtnCard}
      testID="privacy-mode-toggle"
      accessibilityLabel="Hide amounts"
    >
      <Eye size={16} color={Colors.textSecondary} />
    </Key>
  );

  // Hidden, the eye pops out in the toolbar, teal, as every mode that's on is.
  const toolbarPrivacyToggle = (
    <PopIn>
      <Key onPress={handleTogglePrivacy} testID="privacy-mode-toggle" accessibilityLabel="Show amounts">
        <Eye size={16} color={Colors.gradientTeal} />
      </Key>
    </PopIn>
  );

  // On the open Duo the card grows down its pane: more about the same bets.
  const summary = useMemo(() => summarize(filteredBets), [filteredBets]);
  const signed = (v: number) => (v > 0 ? Colors.win : v < 0 ? Colors.loss : Colors.textMuted);
  const more = two ? (
    <View style={styles.heroMore}>
      <View style={styles.heroMoreDivider} />
      <StatGrid
        items={[
          { label: 'Record', value: recordText(summary, n => formatNumber(n)), testID: 'bets-summary-record' },
          { label: 'Win %', value: `${formatNumber(summary.winRate, 1)}%` },
          { label: 'ROI', value: `${formatNumber(summary.roi, 1)}%`, color: signed(summary.roi) },
          { label: 'Wagered', value: formatAmountAbs(summary.wagered) },
          { label: 'Avg Wager', value: formatAmountAbs(summary.avgWager) },
          { label: 'Open Bets', value: formatNumber(summary.open) },
          { label: 'Biggest Win', value: formatAmount(summary.biggestWin), color: signed(summary.biggestWin) },
          { label: 'Biggest Loss', value: formatAmount(summary.biggestLoss), color: signed(summary.biggestLoss) },
          { label: 'Streak', value: streakText(summary.streak), color: summary.streak ? (summary.streak.kind === 'W' ? Colors.win : Colors.loss) : Colors.textMuted },
        ]}
      />
    </View>
  ) : null;

  // Privacy mode removes the card outright rather than blanking it, so nothing
  // on screen advertises that totals are being withheld.
  const profitCardBody = (
    <View style={styles.profitCardWrap}>
      <LinearGradient colors={[Colors.cardLight, Colors.card]} style={[styles.profitGradient, two && styles.profitTall]}>
        <Text style={styles.heroLabel} numberOfLines={1} testID="bets-summary-scope">{scopeLabel}</Text>
        <View style={styles.heroMetricsRow}>
          <View style={styles.heroMetricItem}>
            <Text style={styles.heroMetricLabel}>Net</Text>
            <AnimatedNumber
              style={[styles.heroMetricValue, { color: netColor }]}
              value={cardStats.net}
              format={formatAmount}
              testID="bets-summary-net"
            />
          </View>
          <View style={styles.heroMetricDivider} />
          <View style={styles.heroMetricItem}>
            <Text style={styles.heroMetricLabel}>Open Wagers</Text>
            <AnimatedNumber
              style={styles.heroMetricValue}
              value={cardStats.openWagers}
              format={formatAmountAbs}
              testID="bets-summary-open"
            />
          </View>
          <View style={styles.heroMetricDivider} />
          <View style={styles.heroMetricItem}>
            <Text style={styles.heroMetricLabel}>Potential</Text>
            <AnimatedNumber
              style={styles.heroMetricValue}
              value={cardStats.potentialPayout}
              format={formatAmountAbs}
              testID="bets-summary-potential"
            />
          </View>
        </View>
        {more}
      </LinearGradient>
      {!privacyMode && cardPrivacyToggle}
    </View>
  );
  // It folds away and the stakes fold into their odds; showing them brings it all back.
  const profitCard = <Collapse open={!privacyMode}>{profitCardBody}</Collapse>;

  return (
    <View ref={containerViewRef} style={styles.container}>
      {/* The header's see-through: the glow starts at the very top, behind it. */}
      <LitBackground id="bets" />
      <Stack.Screen options={{ headerShown: true, headerTitle: () => <Image source={require('@/assets/images/wordmark.png')} style={{ height: 23, width: 120 }} resizeMode="contain" />, headerTitleAlign: 'left' }} />

      {bets.length === 0 ? (
        <View style={{ flex: 1, paddingTop: headerHeight }}>
          <View style={[styles.noDataTopSection, { marginLeft: paneAt('left').left, width: paneAt('left').width }]}>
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
            <AddHint text="Tap + to add a bet" bounce={bounceAnim} style={styles.emptyHintContainer} textStyle={styles.emptyHintText} />
          </View>
        </View>
      ) : (
        <>
          {/* The list, under the card: moved down into the card's room while the
              card shows, and up into it while amounts are hidden (ListMotion). */}
          <Animated.View
            style={[
              styles.listArea,
              paneAt('right'),
              { top: headerHeight + 16, opacity: two || cardH > 0 || privacyMode ? 1 : 0, transform: [{ translateY: two ? 0 : listShift }] },
            ]}
          >
          {/* Filters, the eye, share, sort and search stay at the top; the list scrolls
              under them (and moves with them while amounts are hidden). */}
          <View style={[styles.toolbarDock, filtersExpanded && styles.toolbarDockOver]}>
            <View
              style={[styles.toolbarRow, filtersExpanded && styles.toolbarRowOver]}
              onLayout={e => setRowW(Math.round(e.nativeEvent.layout.width))}
            >
              {/* Search out, these step aside. */}
              <Animated.View
                pointerEvents={searchOpen ? 'none' : 'auto'}
                style={[
                  styles.toolbarLeft,
                  {
                    opacity: aside.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' }),
                    transform: [
                      { translateX: aside.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) },
                      { scale: aside.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) },
                    ],
                  },
                ]}
              >
                <Pressy
                  wide
                  style={[styles.filtersToggle, { boxShadow: premium.raisedDrop }]}
                  onLayout={e => setPillW(Math.round(e.nativeEvent.layout.width))}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setFiltersExpanded(e => !e);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: filtersExpanded }}
                  testID="filters-toggle"
                >
                  <KeyFace radius={10} />
                  {/* In a view of its own, so it's drawn over the key's face everywhere. */}
                  <View style={styles.filtersFace}>
                    <SlidersHorizontal size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />
                    <Text style={[styles.filtersToggleText, activeFilterCount > 0 && styles.filtersToggleTextActive]}>
                      Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                    </Text>
                    <ChevronDown size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />
                  </View>
                </Pressy>

                {privacyMode && toolbarPrivacyToggle}

                <View style={{ flex: 1 }} />

                <Key onPress={toggleSelectMode} accessibilityLabel="Share bets" testID="select-mode-btn">
                  {/* Teal while picking bets to share; tapping it again ends it. */}
                  <Share2 size={16} color={selectMode ? Colors.gradientTeal : Colors.textSecondary} />
                </Key>
                <Key
                  onPress={() => {
                    if (selectMode) handleExitSelectMode();
                    toggleReorderMode();
                  }}
                  accessibilityLabel="Reorder bets"
                  accessibilityState={{ selected: reorderMode }}
                  testID="reorder-mode-btn"
                >
                  {/* Teal while reordering, so it reads as on; tapping it again ends it. */}
                  <ArrowUpDown size={16} color={reorderMode ? Colors.gradientTeal : Colors.textSecondary} />
                </Key>
              </Animated.View>
              <Key
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setFiltersExpanded(false);
                  setSearchOpen(open => {
                    if (open) setSearchQuery('');
                    return !open;
                  });
                }}
                accessibilityLabel="Search bets"
                accessibilityState={{ expanded: searchOpen }}
                testID="search-toggle"
              >
                {/* Teal while there's a search, so it reads as on. */}
                <Search size={16} color={searchOpen || trimmedQuery ? Colors.gradientTeal : Colors.textSecondary} />
              </Key>

              {/* Search stretches out of its key into a field across the row. */}
              <GrowField open={searchOpen} width={rowW} testID="search-field">
                <Search size={14} color={Colors.textMuted} style={styles.searchIcon} />
                <TextInput
                  ref={searchInputRef}
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Team, bet, note, book…"
                  placeholderTextColor={Colors.placeholder}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  testID="bet-search-input"
                />
                <Pressy onPress={closeSearch} style={styles.searchClose} accessibilityRole="button" accessibilityLabel="Close search" testID="clear-search">
                  <X size={14} color={Colors.textSecondary} strokeWidth={2.4} />
                </Pressy>
              </GrowField>

              {/* Filters swells into a panel over the list; a tap anywhere else folds it back. */}
              <SwellPanel
                open={filtersExpanded}
                onClose={() => setFiltersExpanded(false)}
                width={rowW}
                closedWidth={pillW}
                closedHeight={31}
                testID="filters-panel"
                header={(
                  <Pressable
                    style={styles.filtersHeader}
                    onPress={() => setFiltersExpanded(false)}
                    accessibilityRole="button"
                    accessibilityLabel="Close filters"
                    testID="filters-close"
                  >
                    <SlidersHorizontal size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />
                    <Text style={[styles.filtersToggleText, activeFilterCount > 0 && styles.filtersToggleTextActive]}>
                      Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                    </Text>
                    <ChevronUp size={14} color={activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary} />
                  </Pressable>
                )}
              >
              <View style={styles.filtersPanelBody}>
                <Text style={styles.filterGroupLabel}>When</Text>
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
                        testID={`date-filter-${f.value}`}
                      >
                        <Text style={[styles.filterText, active && styles.filterTextActive]}>
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <Text style={styles.filterGroupLabel}>Result</Text>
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

                {availableLeagues.length > 0 && <Text style={styles.filterGroupLabel}>League</Text>}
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
                        testID={`league-filter-${l}`}
                      >
                        <Text style={[styles.filterText, leagueFilter === l && styles.filterTextActive]}>{l}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}

                {availableSportsbooks.length > 0 && <Text style={styles.filterGroupLabel}>Sportsbook</Text>}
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
              </SwellPanel>
            </View>
          </View>
          <View style={styles.scrollWell}>
            <ScrollView
              ref={scrollViewRef}
              contentContainerStyle={[styles.listContent, { paddingBottom: 40 + (privacyMode || two ? 0 : cardH) }]}
              onLayout={e => { listW.current = e.nativeEvent.layout.width - 32; }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              onScroll={e => {
                showEdge(e.nativeEvent.contentOffset.y);
                handleScroll(e);
              }}
              scrollEventThrottle={16}
              testID="bets-scroll"
            >

              {trimmedQuery.length > 0 && (
                <Text style={styles.searchNote}>
                  {filteredBets.length === 0
                    ? 'No bets match, searching all dates'
                    : `${formatNumber(filteredBets.length)} match${filteredBets.length === 1 ? '' : 'es'} across all dates`}
                </Text>
              )}

              {/* One nudge at a time: bets to settle first; the backup reminder once that's dealt with. */}
              {staleBannerOn && (
                <View style={styles.staleBanner}>
                  <Clock size={16} color={Colors.pending} />
                  <Text style={styles.staleText}>
                    {formatNumber(staleOpenBets.length)} bet{staleOpenBets.length === 1 ? '' : 's'} from earlier {staleOpenBets.length === 1 ? 'needs' : 'need'} settling
                  </Text>
                  <Pressable onPress={reviewStaleBets} hitSlop={6} testID="review-stale-bets">
                    <Text style={styles.staleAction}>Review</Text>
                  </Pressable>
                  <Pressable onPress={() => setStaleDismissed(true)} hitSlop={8} testID="dismiss-stale-bets">
                    <X size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
              )}

              {exportDue && !staleBannerOn && !selectMode && (
                <View style={styles.backupBanner} testID="export-reminder">
                  <ShieldCheck size={16} color={Colors.gradientTeal} />
                  <Text style={styles.staleText}>
                    Save a copy of your bets to Files, so they’re safe if the app is ever deleted
                  </Text>
                  <Pressable onPress={saveCopy} hitSlop={6} testID="export-reminder-save">
                    <Text style={styles.staleAction}>Save</Text>
                  </Pressable>
                  <Pressable onPress={notNow} hitSlop={8} testID="export-reminder-dismiss">
                    <X size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
              )}

              {(specificDate || sportFilter || oddsFilter || legsFilter || noteFilter || stakeFilter || staleOnly) && (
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
                  {oddsFilter && (
                    <Pressable style={styles.dayChip} onPress={clearOddsFilter} testID="clear-odds-filter">
                      <Text style={styles.dayChipText}>{oddsFilter}</Text>
                      <X size={13} color={Colors.textSecondary} />
                    </Pressable>
                  )}
                  {legsFilter && (
                    <Pressable style={styles.dayChip} onPress={clearLegsFilter} testID="clear-legs-filter">
                      <Text style={styles.dayChipText}>{legsFilter}</Text>
                      <X size={13} color={Colors.textSecondary} />
                    </Pressable>
                  )}
                  {noteFilter && (
                    <Pressable style={styles.dayChip} onPress={clearNoteFilter} testID="clear-note-filter">
                      <Text style={styles.dayChipText}>{noteFilter}</Text>
                      <X size={13} color={Colors.textSecondary} />
                    </Pressable>
                  )}
                  {stakeFilter && (
                    <Pressable style={styles.dayChip} onPress={clearStakeFilter} testID="clear-stake-filter">
                      <Text style={styles.dayChipText}>{stakeFilter === 'free' ? 'Free Bets' : 'Cash Bets'}</Text>
                      <X size={13} color={Colors.textSecondary} />
                    </Pressable>
                  )}
                  {staleOnly && (
                    <Pressable style={styles.dayChip} onPress={clearStaleOnly} testID="clear-stale-filter">
                      <Text style={styles.dayChipText}>Needs settling</Text>
                      <X size={13} color={Colors.textSecondary} />
                    </Pressable>
                  )}
                </View>
              )}


              {groupedBets.length === 0 ? (
                <View style={styles.filteredEmptyState}>
                  <View style={styles.filteredEmptyIcon}>
                    <ClipboardList size={36} color={Colors.textMuted} />
                  </View>
                  <Text style={styles.filteredEmptyTitle}>{emptyTitle}</Text>
                  <Text style={styles.filteredEmptySubtitle}>
                    {emptyByDate ? 'Tap + to add one, or pick other dates in Filters' : 'Try adjusting your filters'}
                  </Text>
                </View>
              ) : (
                <ListMotionContext.Provider value={motion}>
                <Sorting.Provider value={sortingRef}>
                  {shownGroups.map(group => (
                    <View key={group.dateKey} style={styles.dateGroup}>
                      <Text style={styles.dateGroupLabel}>{group.label}</Text>
                      <View style={reorderMode ? undefined : styles.rowsWide}>
                      {group.bets.map((bet, betIdx) => (
                        <BetRow
                          key={bet.id}
                          bet={bet}
                          dateKey={group.dateKey}
                          index={betIdx}
                          // Open Bets First: the open ones and the settled ones each have their own ends.
                          isFirst={betIdx === 0 || (openFirst && bet.status !== 'pending' && group.bets[betIdx - 1].status === 'pending')}
                          isLast={betIdx === group.bets.length - 1 || (openFirst && bet.status === 'pending' && group.bets[betIdx + 1].status !== 'pending')}
                          trackingMode={settings.trackingMode}
                          unitSize={settings.unitSize}
                          hideFreeAmount={privacyMode && partlyFree(bet)}
                          selectMode={selectMode}
                          isSelected={selectedBetIds.has(bet.id)}
                          shown={two && detailId === bet.id}
                          isNew={newBetId === bet.id}
                          onPressBet={handleBetPress}
                          onLongPressBet={handleBetLongPress}
                          onMove={moveBet}
                          onSettleBet={handleSettleBet}
                          styles={styles}
                          glide={glideOf(bet.id)}
                          lifted={!!lifted[bet.id]}
                          onBox={onRowBox}
                          landKey={landKey}
                        />
                      ))}
                      </View>
                    </View>
                  ))}
                  {moreToShow && (
                    <View style={styles.loadMore} testID="bets-load-more">
                      <ActivityIndicator color={Colors.gradientTeal} />
                    </View>
                  )}
                </Sorting.Provider>
                </ListMotionContext.Provider>
              )}
            </ScrollView>
            <Animated.View pointerEvents="none" style={[styles.edgeShadow, { opacity: edge }]} />
          </View>
          </Animated.View>

          {/* The card stays put over the top of the list, which scrolls under its
              edge. Hiding amounts carries it up and fades it rather than taking
              it out, so nothing has to be laid out again as it goes. */}
          {detailBet && (
            <View style={[styles.cardDock, paneAt('left'), { top: headerHeight }, styles.cardDockTall]} testID="bet-detail-pane">
              <DetailPane key={detailBet.id} bet={detailBet} onClose={() => setDetailId(null)} styles={styles} />
            </View>
          )}
          <Animated.View
            style={[styles.cardDock, paneAt('left'), { top: headerHeight }, two && styles.cardDockTall, cardLook, detailBet && styles.cardDockAway]}
            pointerEvents={privacyMode ? 'none' : 'box-none'}
            accessibilityElementsHidden={privacyMode}
            importantForAccessibility={privacyMode ? 'no-hide-descendants' : 'auto'}
          >
            {two ? (
              <ScrollView contentContainerStyle={styles.cardPaneTall} showsVerticalScrollIndicator={false}>
                <View onLayout={e => measureCard(e.nativeEvent.layout.height)}>{profitCardBody}</View>
              </ScrollView>
            ) : (
              <View onLayout={e => measureCard(e.nativeEvent.layout.height)}>{profitCardBody}</View>
            )}
          </Animated.View>

          {lastSwiped && swiped && !selectMode && (
            <UndoToast
              key={lastSwiped.at}
              icon={<swiped.Icon size={16} color={resultColor(Colors, lastSwiped.result)} strokeWidth={3} />}
              text={`Marked ${swiped.word} · ${betLabel(lastSwiped.before)}`}
              onUndo={undoSwipe}
              testID="settle-undo-bar"
              undoTestID="settle-undo"
            />
          )}

          {selectMode && selectedBetIds.size > 0 && (
            <View style={[styles.shareBar, paneAt('right')]}>
              {/* The big action: the dark key in the sunset ring, as Share as Image is. */}
              <RingKey
                style={styles.shareBarRing}
                contentStyle={styles.shareBarKey}
                onPress={handleOpenShare}
                sheenDelay={400}
                testID="share-bets-btn"
              >
                <Share2 size={16} color={ink.soft} />
                <Text style={[styles.shareBarBtnText, { color: ink.ink }]}>Share {formatNumber(selectedBetIds.size)} Bet{selectedBetIds.size !== 1 ? 's' : ''}</Text>
              </RingKey>
            </View>
          )}
        </>
      )}

      <ShareBetsSheet
        visible={shareSheetVisible}
        onClose={() => setShareSheetVisible(false)}
        bets={pickedBets}
        trackingMode={settings.trackingMode}
        unitSize={settings.unitSize ?? 25}
        initialPrivacyMode={privacyMode}
      />
    </View>
  );
}
