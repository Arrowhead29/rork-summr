import React, { useState, useRef, useCallback, useMemo, useEffect, useContext } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Animated,
  Image,
  Pressable,
  GestureResponderEvent,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Text } from '@/components/MonoText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import { Tag, ChevronDown, ChevronUp, SlidersHorizontal, ArrowUpDown, BookmarkMinus, BookmarkPlus, Trash2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { sportForLeague } from '@/constants/sports';
import { Promo } from '@/types/bet';
import PromoSheet from '@/components/PromoSheet';
import SwipeActions, { SwipeAction } from '@/components/SwipeActions';
import UndoToast from '@/components/UndoToast';
import { formatFigure, formatNumber, formatSlipAmount } from '@/utils/calculations';
import { insertPromo, isSavedPromo, promoLabel } from '@/utils/promos';
import ArrowColumn, { ARROWS_W } from '@/components/premium/ArrowColumn';
import { ListMotionContext, makeListMotion, useSortMotion } from '@/components/premium/listMotion';
import { Box, flipOffsets, GlideView, useGlides, type Glide } from '@/components/premium/glide';
import { fadeTo, motionReduced } from '@/constants/motion';
import LitBackground, { useHeaderOffset } from '@/components/premium/LitBackground';
import Pressy from '@/components/premium/Pressy';
import Key from '@/components/premium/Key';
import KeyFace from '@/components/premium/KeyFace';
import SwellPanel from '@/components/premium/SwellPanel';
import { usePremium } from '@/components/premium/tokens';
import { useTabTop } from '@/components/premium/useTabReturn';
import { EDGE, usePanes } from '@/components/premium/usePanes';
import FilterCard from '@/components/premium/FilterCard';

/** The Filters key's height, and the panel's top row once it's grown out of it. */
const TOGGLE_H = 31;

/** How far a finger may travel between touch and release and still be a tap. */
const TAP_SLOP = 12;

/** How long the Undo stays up after a promo's swiped. */
const UNDO_MS = 5000;

/** What a swipe did: right saves for later (or, saved, puts it back); left clears. */
type PromoSwipe = 'save' | 'unsave' | 'clear';

interface PromoCardProps {
  promo: Promo;
  onPress: (promo: Promo) => void;
  /** Press and hold: reorder mode on, or off again. */
  onLongPress: () => void;
  isNew?: boolean;
  staggerDelay?: number;
  /** In Sort: its details keep to the lines they took, so the card stays as tall as it was. */
  sorting?: boolean;
}

function PromoCard({ promo, onPress, onLongPress, isNew = false, staggerDelay = 0, sorting = false }: PromoCardProps) {
  const Colors = useColors();
  // The most it can be bet with, as a slip writes a stake: whole dollars stay
  // whole ($25), cents show both places ($12.80), and in units it's units.
  const { settings } = useApp();
  const maxBet = formatSlipAmount(promo.maxBet, settings.trackingMode, settings.unitSize ?? 25);
  // Whether the list is in Sort, read as the card's tapped: a tap in Sort does nothing.
  const motion = useContext(ListMotionContext);
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const entranceOpacity = useRef(new Animated.Value(0)).current;
  const entranceTranslateY = useRef(new Animated.Value(isNew ? 30 : 14)).current;
  const entranceScale = useRef(new Animated.Value(isNew ? 0.9 : 1)).current;

  useEffect(() => {
    if (isNew) {
      Animated.sequence([
        Animated.delay(staggerDelay),
        Animated.parallel([
          Animated.timing(entranceOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
          Animated.spring(entranceTranslateY, { toValue: 0, tension: 65, friction: 10, useNativeDriver: true }),
          Animated.spring(entranceScale, { toValue: 1, tension: 65, friction: 10, useNativeDriver: true }),
        ]),
      ]).start();
    } else {
      Animated.sequence([
        Animated.delay(staggerDelay),
        Animated.parallel([
          Animated.timing(entranceOpacity, { toValue: 1, duration: 280, useNativeDriver: true }),
          Animated.timing(entranceTranslateY, { toValue: 0, duration: 280, useNativeDriver: true }),
        ]),
      ]).start();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Where the finger landed, so a release can tell a tap from a short drag.
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const handlePressIn = useCallback((e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    pressOriginRef.current = Number.isFinite(pageX) && Number.isFinite(pageY) ? { x: pageX, y: pageY } : null;
    Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  /** A release more than TAP_SLOP from the touch was a scroll, not a tap. In Sort, a tap does nothing. */
  const handlePress = useCallback((e: GestureResponderEvent) => {
    if (motion?.sorting.current) return;
    const origin = pressOriginRef.current;
    pressOriginRef.current = null;
    const { pageX, pageY } = e.nativeEvent;
    if (origin && Number.isFinite(pageX) && Number.isFinite(pageY)) {
      if (Math.hypot(pageX - origin.x, pageY - origin.y) > TAP_SLOP) return;
    }
    onPress(promo);
  }, [onPress, promo, motion]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  const [metaLines, setMetaLines] = useState(2);
  const metaParts: string[] = [];
  if (promo.leagues.length > 0) metaParts.push(promo.leagues.join(', '));
  if (promo.percentage > 0) metaParts.push(`${formatFigure(promo.percentage)}%`);
  if (promo.details) metaParts.push(promo.details);

  return (
    <Animated.View style={{
      opacity: entranceOpacity,
      transform: [
        { translateY: entranceTranslateY },
        { scale: isNew ? entranceScale : scaleAnim },
      ],
    }}>
      {/* As on Bets: a tap opens the promo, and pressing and holding turns
          reorder mode on — and, while it's on, off again; a tap then does
          nothing, so it can't open the edit sheet over the arrows. */}
      <Pressable
        style={styles.promoCard}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        onLongPress={onLongPress}
        delayLongPress={500}
        testID={`promo-card-${promo.id}`}
      >
        <View style={styles.promoCardTop}>
          <View style={styles.promoTitle}>
            <Text style={styles.promoSportsbook} numberOfLines={1}>{promo.sportsbook}</Text>
            {promo.free && (
              <View style={[styles.tag, styles.freeTag]} testID={`promo-free-${promo.id}`}>
                <Text style={styles.tagText}>FREE</Text>
              </View>
            )}
            {promo.live && (
              <View style={[styles.tag, styles.liveTag]} testID={`promo-live-${promo.id}`}>
                <Text style={styles.tagText}>LIVE</Text>
              </View>
            )}
          </View>
          {promo.maxBet > 0 && <Text style={styles.promoMaxBet}>{maxBet}</Text>}
        </View>
        {metaParts.length > 0 && (
          // Narrower in Sort, the details would wrap onto another line and the card
          // would grow, shoving the list down as Sort comes on. Instead they keep the
          // lines they had, cut short as a slip's are on Bets.
          <Text
            style={styles.promoMetaLine}
            numberOfLines={sorting ? metaLines : 2}
            onTextLayout={sorting ? undefined : e => setMetaLines(Math.min(2, Math.max(1, e.nativeEvent.lines.length)))}
            testID={`promo-meta-${promo.id}`}
          >
            {metaParts.join('  ·  ')}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

/**
 * One promo in the list, with Sort's keys beside it (none for a saved one,
 * which keeps its place). Turning Sort on or off, the list's room changes
 * once and every card narrows (or widens) on the native driver, as on Bets,
 * keeping its height; the keys pop out natively. A moved promo glides to its
 * new place. Memoized, so a move redraws only the rows it changes.
 */
const PromoRow = React.memo(function PromoRow({
  promo, index, isSaved, showSavedHeader, savedCount, isFirst, isLast, isNew, staggerDelay, sorting,
  onPress, onLongPress, onMove, onSwipe, swipeRight, swipeLeft, glide, lifted, onBox, styles,
}: {
  promo: Promo;
  /** Its place among the promos that can be moved. */
  index: number;
  isSaved: boolean;
  /** The first saved promo carries the divider above it. */
  showSavedHeader: boolean;
  savedCount: number;
  isFirst: boolean;
  isLast: boolean;
  isNew: boolean;
  staggerDelay: number;
  /** Sort's on: the card keeps its height (its details are cut short rather than wrapped). */
  sorting: boolean;
  onPress: (promo: Promo) => void;
  onLongPress: () => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onSwipe: (promo: Promo, action: PromoSwipe) => void;
  swipeRight: SwipeAction;
  swipeLeft: SwipeAction;
  glide?: Glide;
  lifted: boolean;
  onBox: (id: string, box: Box) => void;
  styles: ReturnType<typeof makeStyles>;
}) {
  const motion = useContext(ListMotionContext);
  const onAction = useCallback((key: string) => onSwipe(promo, key as PromoSwipe), [onSwipe, promo]);
  const onUp = useCallback(() => onMove(index, -1), [onMove, index]);
  const onDown = useCallback(() => onMove(index, 1), [onMove, index]);
  const arrowIDs = useMemo(() => ({ up: `promo-move-up-${promo.id}`, down: `promo-move-down-${promo.id}` }), [promo.id]);
  return (
    <GlideView
      glide={glide}
      lifted={lifted}
      onLayout={e => onBox(promo.id, { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })}
    >
      {showSavedHeader && (
        <View style={styles.savedHeader} testID="promo-saved-header">
          <Text style={styles.savedHeaderText}>Saved for later · {formatNumber(savedCount)}</Text>
        </View>
      )}
      <View style={styles.promoRowInner}>
        {/* Sort: the card makes room for its keys, laid out at once and drawn
            narrowing from where it was (ListMotion), its left edge put. */}
        <Animated.View style={[styles.promoCardWrap, motion?.slipStyle]}>
          <SwipeActions
            enabled
            blocked={motion?.sorting}
            right={swipeRight}
            left={swipeLeft}
            onAction={onAction}
            radius={14}
            testID={`promo-swipe-${promo.id}`}
          >
            <PromoCard promo={promo} onPress={onPress} onLongPress={onLongPress} isNew={isNew} staggerDelay={staggerDelay} sorting={sorting} />
          </SwipeActions>
        </Animated.View>
        {/* Sort's up and down keys pop out beside it, as tall as the card allows; the ends stay off. */}
        {!isSaved && (
          <ArrowColumn upOff={isFirst} downOff={isLast} onUp={onUp} onDown={onDown} testIDs={arrowIDs} bottom={0} gap={4} />
        )}
      </View>
    </GlideView>
  );
});

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    safeArea: {
      flex: 1,
    },
    listContent: {
      padding: 16,
      paddingTop: 12,
      gap: 12,
    },
    // Where the toolbar's pinned, over the top of the list.
    toolbarDock: {
      paddingHorizontal: 16,
      paddingTop: 16,
      zIndex: 1,
    },
    // While the filter panel's out it lies over the promos.
    toolbarDockOver: {
      zIndex: 5,
    },
    scrollWell: {
      flex: 1,
    },
    edgeShadow: {
      position: 'absolute',
      left: 16,
      right: 16,
      top: 0,
      height: 18,
      boxShadow: 'inset 0px 14px 12px -10px rgba(0,0,0,0.55)',
    },
    toolbarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      zIndex: 1,
    },
    // While the filter panel's out it lies over the promos below.
    toolbarRowOver: {
      zIndex: 5,
    },
    filtersToggle: {
      height: TOGGLE_H,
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
      height: TOGGLE_H,
      paddingLeft: 11,
      alignSelf: 'flex-start',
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
      letterSpacing: 0.8,
      marginTop: 6,
      marginLeft: 2,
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
      color: C.gradientTeal,
    },
    rows: {
      gap: 12,
    },
    // A pane's room, or the one column's.
    pane: {
      position: 'absolute' as const,
      top: 0,
      bottom: 0,
    },
    // The filter card's pane on the open Duo, level with the toolbar beside it.
    filterPane: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 24,
    },
    // In the filter card there's room for the chips to wrap rather than scroll.
    filterWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingVertical: 3,
      gap: 6,
    },
    // Room for Sort's keys, always, as on Bets: while Sort's off the rows are
    // that much wider (rowsWide) and the keys sit past the list's clipped edge.
    rowsWide: {
      marginRight: -ARROWS_W,
    },
    promoRowInner: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    promoCardWrap: {
      flex: 1,
      marginRight: ARROWS_W,
    },
    savedHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 2,
      paddingTop: 4,
      marginBottom: 2,
    },
    savedHeaderText: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.8,
    },
    promoCard: {
      backgroundColor: C.card,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
      ...(isDark ? { ...DarkShadows.subtle, ...DARK_CARD_BORDER } : { borderWidth: 0.5, borderColor: C.border, ...Shadows.subtle }),
    },
    promoCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: 6,
    },
    promoTitle: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    promoSportsbook: {
      flexShrink: 1,
      color: C.textPrimary,
      fontSize: 16,
      fontWeight: '700' as const,
      letterSpacing: -0.2,
    },
    promoMaxBet: {
      color: C.win,
      fontSize: 15,
      fontWeight: '700' as const,
    },
    // Tags as on a bet card: FREE in our red, LIVE in our orange.
    tag: {
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 4,
    },
    freeTag: {
      backgroundColor: C.gradientFuschia,
    },
    liveTag: {
      backgroundColor: C.gradientOrange,
    },
    tagText: {
      color: C.background,
      fontSize: 9,
      fontWeight: '700' as const,
    },
    promoMetaLine: {
      color: C.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    filteredEmptyState: {
      alignItems: 'center' as const,
      paddingVertical: 60,
    },
    filteredEmptyTitle: {
      color: C.textPrimary,
      fontSize: 18,
      fontWeight: '700' as const,
      marginTop: 12,
      marginBottom: 6,
    },
    filteredEmptySubtitle: {
      color: C.textSecondary,
      fontSize: 14,
    },
    emptyWrapper: {
      flex: 1,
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
  });
}

export default function PromosScreen() {
  const { promos: storedPromos, settings, deletePromo, updatePromo, reorderPromos } = useApp();
  // A move with Sort shows at once and is saved a moment later, once its glide
  // is under way, as on Bets: saving redraws everything that reads the promos,
  // and the glide shouldn't wait on that. Until then they're drawn in the new order.
  const [movedOrder, setMovedOrder] = useState<string[] | null>(null);
  const promos = useMemo(() => {
    if (!movedOrder) return storedPromos;
    const byId = new Map(storedPromos.map(p => [p.id, p]));
    const placed = new Set(movedOrder);
    const ordered = movedOrder.map(id => byId.get(id)).filter((p): p is Promo => !!p);
    // Anything added meanwhile keeps its place at the top.
    return [...storedPromos.filter(p => !placed.has(p.id)), ...ordered];
  }, [storedPromos, movedOrder]);
  const latestPromos = useRef(promos);
  latestPromos.current = promos;
  const moved = useRef(movedOrder);
  moved.current = movedOrder;
  const saveMoveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveMoves = useCallback(() => {
    if (saveMoveTimer.current) clearTimeout(saveMoveTimer.current);
    saveMoveTimer.current = null;
    if (moved.current) reorderPromos(latestPromos.current);
    setMovedOrder(null);
  }, [reorderPromos]);
  useEffect(() => () => {
    if (saveMoveTimer.current) {
      clearTimeout(saveMoveTimer.current);
      reorderPromos(latestPromos.current);
    }
  }, [reorderPromos]);
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const [showSheet, setShowSheet] = useState(false);
  const [editingPromo, setEditingPromo] = useState<Promo | null>(null);
  const [newPromoId, setNewPromoId] = useState<string | null>(null);
  const prevPromoIdsRef = useRef<Set<string>>(new Set());
  const isFirstPromoRenderRef = useRef(true);

  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const premium = usePremium();
  const headerHeight = useHeaderOffset();
  // One column on a phone; on the open Duo, two panes either side of the fold.
  const { two, colW, leftX, rightX } = usePanes();
  const paneAt = (x: number) => ({ left: x - EDGE, width: colW + EDGE * 2 });
  // Opened on the open Duo, the filters are a card that's always out: no panel to leave open.
  useEffect(() => { if (two) setFiltersExpanded(false); }, [two]);
  // The toolbar's width and the Filters key's, for the panel to grow from one to the other.
  const [rowW, setRowW] = useState(0);
  const [pillW, setPillW] = useState(104);
  // A tap on the Promos tab while it's showing: back to the top.
  const scrollRef = useRef<ScrollViewInstance>(null);
  // A shade along the list's top edge once it's scrolled under the pinned toolbar, as on Bets.
  const edge = useRef(new Animated.Value(0)).current;
  const edgeOn = useRef(false);
  const showEdge = useCallback((y: number) => {
    const on = y > 1;
    if (on === edgeOn.current) return;
    edgeOn.current = on;
    fadeTo(edge, on ? 1 : 0, 180).start();
  }, [edge]);
  useTabTop(scrollRef);
  const [sportsbookFilter, setSportsbookFilter] = useState<string>('all');
  const [leagueFilter, setLeagueFilter] = useState<string>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [reorderMode, setReorderMode] = useState(false);

  // What every card follows when Sort turns on or off (see ListMotion), as on Bets.
  const [motion] = useState(() => makeListMotion(false, reorderMode));
  motion.sorting.current = reorderMode;
  // A card's width with Sort off: the list's, inside its padding.
  const listW = useRef(0);
  useSortMotion(motion, reorderMode, listW);

  // A promo moved with Sort lifts and glides past its neighbour; the others make way.
  const { glideOf, lifted, start: glideRows } = useGlides('spring');
  const rowBoxes = useRef<Record<string, Box | undefined>>({});
  const onRowBox = useCallback((id: string, box: Box) => { rowBoxes.current[id] = box; }, []);

  const bounceAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounceAnim, { toValue: 1, duration: 550, useNativeDriver: true }),
        Animated.timing(bounceAnim, { toValue: 0, duration: 550, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bounceAnim]);

  const arrowTranslateY = bounceAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 8] });

  const handleEditPromo = useCallback((promo: Promo) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingPromo(promo);
    setShowSheet(true);
  }, []);

  const handleDeletePromo = useCallback((id: string) => {
    deletePromo(id);
    setShowSheet(false);
    setEditingPromo(null);
  }, [deletePromo]);

  const handleCloseSheet = useCallback(() => {
    setShowSheet(false);
    setEditingPromo(null);
  }, []);

  useEffect(() => {
    if (isFirstPromoRenderRef.current) {
      isFirstPromoRenderRef.current = false;
      prevPromoIdsRef.current = new Set(promos.map(p => p.id));
      return;
    }
    const prevIds = prevPromoIdsRef.current;
    let foundNew: string | null = null;
    for (const promo of promos) {
      if (!prevIds.has(promo.id)) {
        foundNew = promo.id;
        break;
      }
    }
    if (foundNew) {
      setNewPromoId(foundNew);
      const timer = setTimeout(() => setNewPromoId(null), 2000);
      prevPromoIdsRef.current = new Set(promos.map(p => p.id));
      return () => clearTimeout(timer);
    }
    prevPromoIdsRef.current = new Set(promos.map(p => p.id));
  }, [promos]);

  const customLeagues = settings.customLeagues;

  /** Only the sportsbooks, sports and leagues actually on the board right now. */
  const availableSportsbooks = useMemo(() => {
    const set = new Set<string>();
    promos.forEach(p => { if (p.sportsbook) set.add(p.sportsbook); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [promos]);

  const availableLeagues = useMemo(() => {
    const set = new Set<string>();
    promos.forEach(p => p.leagues.forEach(l => { if (l) set.add(l); }));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [promos]);

  const availableSports = useMemo(() => {
    const set = new Set<string>();
    promos.forEach(p => p.leagues.forEach(l => {
      const sport = sportForLeague(l, customLeagues);
      if (sport) set.add(sport);
    }));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [promos, customLeagues]);

  /**
   * A promo with no leagues on it is a book-wide offer, so it stays visible
   * under a league or sport filter — it is usable on that bet too. Only promos
   * tied to *other* leagues drop out.
   */
  const visiblePromos = useMemo(() => {
    return promos.filter(p => {
      if (sportsbookFilter !== 'all' && p.sportsbook !== sportsbookFilter) return false;
      if (leagueFilter !== 'all' && p.leagues.length > 0 && !p.leagues.includes(leagueFilter)) return false;
      if (sportFilter !== 'all' && p.leagues.length > 0
        && !p.leagues.some(l => sportForLeague(l, customLeagues) === sportFilter)) return false;
      return true;
    });
  }, [promos, sportsbookFilter, leagueFilter, sportFilter, customLeagues]);

  const activePromos = useMemo(() => visiblePromos.filter(p => !isSavedPromo(p)), [visiblePromos]);
  const savedPromos = useMemo(() => visiblePromos.filter(isSavedPromo), [visiblePromos]);
  const listData = useMemo(() => [...activePromos, ...savedPromos], [activePromos, savedPromos]);

  // What the swipes show behind a card: right saves it for later — or, saved,
  // puts it back with the others — and left clears it.
  const swipeSave = useMemo<SwipeAction>(() => ({ key: 'save', label: 'SAVE', Icon: BookmarkPlus, color: Colors.gradientTeal }), [Colors]);
  const swipeUnsave = useMemo<SwipeAction>(() => ({ key: 'unsave', label: 'UNSAVE', Icon: BookmarkMinus, color: Colors.gradientTeal }), [Colors]);
  const swipeClear = useMemo<SwipeAction>(() => ({ key: 'clear', label: 'CLEAR', Icon: Trash2, color: Colors.loss }), [Colors]);

  // The last one swiped, for a few seconds, so a slip of the thumb can be taken back.
  const [lastSwiped, setLastSwiped] = useState<{ promo: Promo; index: number; action: PromoSwipe; at: number } | null>(null);

  // Steady from draw to draw (the list is read when it's called), so a swipe
  // or a move doesn't redraw every row.
  const handlePromoSwipe = useCallback((promo: Promo, action: PromoSwipe) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const index = latestPromos.current.findIndex(p => p.id === promo.id);
    if (action === 'clear') deletePromo(promo.id);
    // Saved or not from here on; a promo once marked used is just one or the other now.
    else updatePromo(promo.id, { saved: action === 'save', used: undefined });
    setLastSwiped({ promo, index, action, at: Date.now() });
  }, [deletePromo, updatePromo]);

  useEffect(() => {
    if (!lastSwiped) return;
    const t = setTimeout(() => setLastSwiped(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [lastSwiped]);

  // Back to how it was: a cleared promo back in its place, a moved one back where it was.
  const undoSwipe = useCallback(() => {
    if (!lastSwiped) return;
    const { promo, index, action } = lastSwiped;
    setLastSwiped(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (action === 'clear') reorderPromos(insertPromo(promos, promo, index));
    else if (promos.some(p => p.id === promo.id)) updatePromo(promo.id, { saved: promo.saved, used: promo.used });
  }, [lastSwiped, promos, reorderPromos, updatePromo]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (sportsbookFilter !== 'all') count++;
    if (leagueFilter !== 'all') count++;
    if (sportFilter !== 'all') count++;
    return count;
  }, [sportsbookFilter, leagueFilter, sportFilter]);

  /**
   * Writes a reordered *active* list back into the full one. What's on screen
   * may be filtered and never includes saved promos, so the two that moved swap
   * the slots they hold in the full array and everything else keeps its place.
   */
  const reorderActive = useCallback((newActive: Promo[]) => {
    const ids = new Set(newActive.map(p => p.id));
    const positions: number[] = [];
    promos.forEach((p, idx) => {
      if (ids.has(p.id)) positions.push(idx);
    });
    const next = [...promos];
    positions.forEach((pos, i) => {
      next[pos] = newActive[i];
    });
    // Drawn in the new order now; saved once the glide's going.
    setMovedOrder(next.map(p => p.id));
    if (saveMoveTimer.current) clearTimeout(saveMoveTimer.current);
    saveMoveTimer.current = setTimeout(saveMoves, 450);
  }, [promos, saveMoves]);

  const activePromosRef = useRef<Promo[]>(activePromos);
  const reorderActiveRef = useRef(reorderActive);
  activePromosRef.current = activePromos;
  reorderActiveRef.current = reorderActive;

  /** Moves one promo a single slot up or down the list you can see. */
  const movePromo = useCallback((fromIdx: number, direction: -1 | 1) => {
    const active = activePromosRef.current;
    const toIdx = fromIdx + direction;
    if (toIdx < 0 || toIdx >= active.length) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = [...active];
    const [movedPromo] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, movedPromo);
    // Drawn where they were, in the same update as the new order, then gliding home.
    if (!motionReduced()) glideRows(flipOffsets(active.map(p => p.id), next.map(p => p.id), rowBoxes.current), movedPromo.id);
    reorderActiveRef.current(next);
  }, [glideRows]);

  const toggleReorderMode = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (saveMoveTimer.current) saveMoves();
    setReorderMode(prev => !prev);
  }, [saveMoves]);

  // Press and hold a promo, as on Bets: reorder mode on, or off again.
  const handlePromoLongPress = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (saveMoveTimer.current) saveMoves();
    setReorderMode(prev => !prev);
  }, [saveMoves]);

  // The filter card's Clear all, on the open Duo.
  const clearFilters = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSportsbookFilter('all');
    setSportFilter('all');
    setLeagueFilter('all');
  }, []);
  const pickFilter = useCallback((set: (v: string) => void, value: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    set(value);
  }, []);

  const renderFilterRow = (
    label: string,
    options: string[],
    value: string,
    set: (v: string) => void,
    testID: string,
    wrap = false,
  ) => {
    if (options.length === 0) return null;
    const Row = wrap ? View : ScrollView;
    const rowProps = wrap
      ? { style: styles.filterWrap }
      : { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: styles.filterRow };
    return (
      <View>
        <Text style={styles.filterGroupLabel}>{label}</Text>
        <Row {...rowProps}>
          <Pressable
            style={[styles.filterChip, value === 'all' && styles.filterChipActive]}
            onPress={() => pickFilter(set, 'all')}
            testID={`${testID}-all`}
          >
            <Text style={[styles.filterText, value === 'all' && styles.filterTextActive]}>All</Text>
          </Pressable>
          {options.map(o => (
            <Pressable
              key={o}
              style={[styles.filterChip, value === o && styles.filterChipActive]}
              onPress={() => pickFilter(set, o)}
            >
              <Text style={[styles.filterText, value === o && styles.filterTextActive]}>{o}</Text>
            </Pressable>
          ))}
        </Row>
      </View>
    );
  };

  // Held as an element rather than as a component, so FlatList reconciles it in
  // place — a fresh component type each render would reset the filter rows'
  // horizontal scroll every time any state changed.
  const filterTint = activeFilterCount > 0 ? Colors.gradientTeal : Colors.textSecondary;
  const filtersLabel = `Filters${activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}`;
  const listHeader = (
    <View
      style={[styles.toolbarRow, filtersExpanded && styles.toolbarRowOver]}
      onLayout={e => setRowW(Math.round(e.nativeEvent.layout.width))}
    >
      {!two && (
        <>
          {/* A raised key, as on Bets and Stats, that swells into the filter panel. */}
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
            testID="promo-filters-toggle"
          >
            <KeyFace radius={10} />
            {/* In a view of its own, so it's drawn over the key's face everywhere. */}
            <View style={styles.filtersFace}>
              <SlidersHorizontal size={14} color={filterTint} />
              <Text style={[styles.filtersToggleText, activeFilterCount > 0 && styles.filtersToggleTextActive]}>{filtersLabel}</Text>
              <ChevronDown size={14} color={filterTint} />
            </View>
          </Pressy>
        </>
      )}

      <View style={{ flex: 1 }} />

      <Key
        onPress={toggleReorderMode}
        accessibilityLabel="Reorder promos"
        accessibilityState={{ selected: reorderMode }}
        testID="promo-reorder-btn"
      >
        {/* Teal while reordering, so it reads as on; tapping it again ends it. */}
        <ArrowUpDown size={16} color={reorderMode ? Colors.gradientTeal : Colors.textSecondary} />
      </Key>

      {!two && (
        <>
          {/* The panel lies over the promos below; a tap anywhere else folds it back. */}
          <SwellPanel
            open={filtersExpanded}
            onClose={() => setFiltersExpanded(false)}
            // The row's measured width, or until it's measured, the screen less its margins (which is what it is).
            width={rowW || colW}
            closedWidth={pillW}
            closedHeight={TOGGLE_H}
            testID="promo-filters-panel"
            header={(
              <Pressable
                style={styles.filtersHeader}
                onPress={() => setFiltersExpanded(false)}
                accessibilityRole="button"
                accessibilityLabel="Close filters"
                testID="promo-filters-close"
              >
                <SlidersHorizontal size={14} color={filterTint} />
                <Text style={[styles.filtersToggleText, activeFilterCount > 0 && styles.filtersToggleTextActive]}>{filtersLabel}</Text>
                <ChevronUp size={14} color={filterTint} />
              </Pressable>
            )}
          >
            <View style={styles.filtersPanelBody}>
              {renderFilterRow('Sportsbook', availableSportsbooks, sportsbookFilter, setSportsbookFilter, 'promo-filter-book')}
              {renderFilterRow('Sport', availableSports, sportFilter, setSportFilter, 'promo-filter-sport')}
              {renderFilterRow('League', availableLeagues, leagueFilter, setLeagueFilter, 'promo-filter-league')}
            </View>
          </SwellPanel>
        </>
      )}
    </View>
  );

  // One promo's row, at its place in the list (the active ones, then the saved).
  const promoRow = (item: Promo, index: number) => {
    const isSaved = isSavedPromo(item);
    return (
      <PromoRow
        key={item.id}
        promo={item}
        index={index}
        isSaved={isSaved}
        // The saved promos come after the active ones, so the
        // first of them is the one that carries the divider.
        showSavedHeader={isSaved && index === activePromos.length}
        savedCount={savedPromos.length}
        isFirst={index === 0}
        isLast={index === activePromos.length - 1}
        isNew={newPromoId === item.id}
        staggerDelay={newPromoId === item.id ? 0 : Math.min(index * 50, 350)}
        sorting={reorderMode}
        onPress={handleEditPromo}
        onLongPress={handlePromoLongPress}
        onMove={movePromo}
        onSwipe={handlePromoSwipe}
        swipeRight={isSaved ? swipeUnsave : swipeSave}
        swipeLeft={swipeClear}
        glide={isSaved ? undefined : glideOf(item.id)}
        lifted={!!lifted[item.id]}
        onBox={onRowBox}
        styles={styles}
      />
    );
  };

  return (
    // The header's see-through, as on the other tabs: the glow starts at the
    // very top, behind the logo and the gear, and the page starts below it.
    <View style={[styles.container, { paddingTop: headerHeight }]}>
      <LitBackground id="promos" />
      <Stack.Screen
        options={{
          headerShown: true,
          headerTitle: () => <Image source={require('@/assets/images/wordmark.png')} style={{ height: 23, width: 120 }} resizeMode="contain" />, headerTitleAlign: 'left',
        }}
      />
      <SafeAreaView style={styles.safeArea} edges={[]}>

        {promos.length === 0 ? (
          <View style={styles.emptyWrapper}>
            <View style={styles.emptyOverlay} pointerEvents="none">
              <View style={styles.emptyMainContent}>
                <View style={styles.emptyIconWrapper}>
                  <LinearGradient
                    colors={[Colors.gradientTeal + '30', Colors.gradientFuschia + '30']}
                    style={styles.emptyIconBg}
                  >
                    <Tag size={36} color={Colors.gradientTeal} />
                  </LinearGradient>
                </View>
                <Text style={styles.emptyTitle}>No Promos Yet</Text>
                <Text style={styles.emptySubtitle}>Track available sportsbook promos{'\n'}and boosts in one place</Text>
              </View>
              <View style={styles.emptyHintContainer}>
                <Text style={styles.emptyHintText}>Tap + to add a promo</Text>
                <Animated.View style={{ transform: [{ translateY: arrowTranslateY }] }}>
                  <ChevronDown size={20} color={Colors.gradientTeal} />
                </Animated.View>
              </View>
            </View>
          </View>
        ) : (
          <>
          {/* Filters and sort stay at the top; the promos scroll under them. On
              the open Duo the filters are a card of their own in the left pane,
              and the promos have the right. */}
          {two && (
            <View style={[styles.pane, paneAt(leftX)]}>
              <ScrollView contentContainerStyle={styles.filterPane} showsVerticalScrollIndicator={false}>
                <FilterCard active={activeFilterCount} onClear={clearFilters} testID="promo-filter-card">
                  {renderFilterRow('Sportsbook', availableSportsbooks, sportsbookFilter, setSportsbookFilter, 'promo-filter-book', true)}
                  {renderFilterRow('Sport', availableSports, sportFilter, setSportFilter, 'promo-filter-sport', true)}
                  {renderFilterRow('League', availableLeagues, leagueFilter, setLeagueFilter, 'promo-filter-league', true)}
                </FilterCard>
              </ScrollView>
            </View>
          )}
          <View style={[styles.pane, paneAt(two ? rightX : leftX)]}>
            <View style={[styles.toolbarDock, filtersExpanded && styles.toolbarDockOver]}>
              {listHeader}
            </View>
            <View style={styles.scrollWell}>
            <ScrollView
              ref={scrollRef}
              contentContainerStyle={styles.listContent}
              onLayout={e => { listW.current = e.nativeEvent.layout.width - 32; }}
              onScroll={e => showEdge(e.nativeEvent.contentOffset.y)}
              scrollEventThrottle={16}
              showsVerticalScrollIndicator={false}
            >
              {listData.length === 0 ? (
                <View style={styles.filteredEmptyState}>
                  <Tag size={36} color={Colors.textMuted} />
                  <Text style={styles.filteredEmptyTitle}>No promos match</Text>
                  <Text style={styles.filteredEmptySubtitle}>Try adjusting your filters</Text>
                </View>
              ) : (
                <ListMotionContext.Provider value={motion}>
                  {/* Not sorted: the array is already newest-first (a new promo goes
                      on the front), and leaving it alone is what lets the moves stick. */}
                  <View style={[styles.rows, !reorderMode && styles.rowsWide]}>
                    {listData.map(promoRow)}
                  </View>
                </ListMotionContext.Provider>
              )}
            </ScrollView>
            <Animated.View pointerEvents="none" style={[styles.edgeShadow, { opacity: edge }]} />
            </View>
          </View>
          </>
        )}
      </SafeAreaView>

      {lastSwiped && (
        <UndoToast
          key={lastSwiped.at}
          icon={lastSwiped.action === 'clear'
            ? <Trash2 size={16} color={Colors.loss} strokeWidth={2.5} />
            : lastSwiped.action === 'save'
              ? <BookmarkPlus size={16} color={Colors.gradientTeal} strokeWidth={2.5} />
              : <BookmarkMinus size={16} color={Colors.gradientTeal} strokeWidth={2.5} />}
          text={`${lastSwiped.action === 'clear' ? 'Cleared' : lastSwiped.action === 'save' ? 'Saved for later' : 'Unsaved'} · ${promoLabel(lastSwiped.promo)}`}
          onUndo={undoSwipe}
          testID="promo-undo-bar"
          undoTestID="promo-undo"
        />
      )}

      <PromoSheet
        visible={showSheet}
        editingPromo={editingPromo}
        onClose={handleCloseSheet}
        onDelete={handleDeletePromo}
      />
    </View>
  );
}
