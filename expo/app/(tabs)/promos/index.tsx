import React, { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import type { ListRenderItemInfo } from 'react-native';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  FlatList,
  ScrollView,
  Animated,
  Image,
  Pressable,
  GestureResponderEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import { Tag, Check, ChevronDown, ChevronUp, SlidersHorizontal, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { sportForLeague } from '@/constants/sports';
import { Promo } from '@/types/bet';
import PromoSheet from '@/components/PromoSheet';

function formatCurrency(value: number): string {
  if (!value) return '$0';
  return '$' + value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** How far a finger may travel between touch and release and still be a tap. */
const TAP_SLOP = 12;

interface PromoCardProps {
  promo: Promo;
  onPress: (promo: Promo) => void;
  reorderMode?: boolean;
  isNew?: boolean;
  staggerDelay?: number;
}

function PromoCard({ promo, onPress, reorderMode = false, isNew = false, staggerDelay = 0 }: PromoCardProps) {
  const Colors = useColors();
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

  /** A release more than TAP_SLOP from the touch was a scroll, not a tap. */
  const handlePress = useCallback((e: GestureResponderEvent) => {
    const origin = pressOriginRef.current;
    pressOriginRef.current = null;
    const { pageX, pageY } = e.nativeEvent;
    if (origin && Number.isFinite(pageX) && Number.isFinite(pageY)) {
      if (Math.hypot(pageX - origin.x, pageY - origin.y) > TAP_SLOP) return;
    }
    onPress(promo);
  }, [onPress, promo]);

  const handleLongPress = useCallback(() => {
    onPress(promo);
  }, [onPress, promo]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  const metaParts: string[] = [];
  if (promo.leagues.length > 0) metaParts.push(promo.leagues.join(', '));
  if (promo.percentage > 0) metaParts.push(`${promo.percentage}%`);
  if (promo.details) metaParts.push(promo.details);

  return (
    <Animated.View style={{
      opacity: entranceOpacity,
      transform: [
        { translateY: entranceTranslateY },
        { scale: isNew ? entranceScale : scaleAnim },
      ],
    }}>
      <Pressable
        style={styles.promoCard}
        // While the arrows are up a tap belongs to reordering, not to opening
        // the edit sheet on top of it.
        onPressIn={reorderMode ? undefined : handlePressIn}
        onPressOut={reorderMode ? undefined : handlePressOut}
        onPress={reorderMode ? undefined : handlePress}
        onLongPress={reorderMode ? undefined : handleLongPress}
        delayLongPress={350}
      >
        <View style={styles.promoCardTop}>
          <Text style={styles.promoSportsbook} numberOfLines={1}>{promo.sportsbook}</Text>
          {promo.maxBet > 0 && <Text style={styles.promoMaxBet}>{formatCurrency(promo.maxBet)}</Text>}
        </View>
        {metaParts.length > 0 && (
          <Text style={styles.promoMetaLine} numberOfLines={2}>{metaParts.join('  ·  ')}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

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
      gap: 12,
    },
    toolbarRow: {
      flexDirection: 'row',
      alignItems: 'center',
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
    iconBtn: {
      padding: 8,
    },
    reorderDoneBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: C.cardLight,
      ...(isDark ? DarkShadows.subtle : Shadows.subtle),
    },
    reorderDoneText: {
      color: C.gradientTeal,
      fontSize: 12,
      fontWeight: '700' as const,
    },
    filtersContainer: {
      gap: 2,
      marginTop: 2,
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
    promoRowInner: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    promoCardWrap: {
      flex: 1,
    },
    arrowCol: {
      gap: 6,
      paddingLeft: 8,
      paddingRight: 2,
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
    // Exactly as wide as the arrow column (8 + 34 + 2) and as the used button
    // with its margin (10 + 34), so every row lines up in any mode.
    arrowColSpacer: {
      width: 44,
    },
    useBtn: {
      width: 34,
      height: 34,
      borderRadius: 9,
      marginLeft: 10,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: C.card,
      ...(isDark ? DarkShadows.subtle : Shadows.subtle),
    },
    useBtnActive: {
      backgroundColor: C.gradientTeal,
    },
    promoCardUsed: {
      opacity: 0.45,
    },
    usedHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 2,
      paddingTop: 4,
      marginBottom: 2,
    },
    usedHeaderText: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.8,
    },
    usedClearText: {
      color: C.loss,
      fontSize: 12,
      fontWeight: '700' as const,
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
    promoSportsbook: {
      flex: 1,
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
  const { promos, settings, deletePromo, deletePromos, updatePromo, reorderPromos } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const [showSheet, setShowSheet] = useState(false);
  const [editingPromo, setEditingPromo] = useState<Promo | null>(null);
  const [newPromoId, setNewPromoId] = useState<string | null>(null);
  const prevPromoIdsRef = useRef<Set<string>>(new Set());
  const isFirstPromoRenderRef = useRef(true);

  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [sportsbookFilter, setSportsbookFilter] = useState<string>('all');
  const [leagueFilter, setLeagueFilter] = useState<string>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [reorderMode, setReorderMode] = useState(false);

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

  const activePromos = useMemo(() => visiblePromos.filter(p => !p.used), [visiblePromos]);
  const usedPromos = useMemo(() => visiblePromos.filter(p => p.used), [visiblePromos]);
  const listData = useMemo(() => [...activePromos, ...usedPromos], [activePromos, usedPromos]);

  /** One tap to burn a promo: it dims and drops to the bottom of the board. */
  const togglePromoUsed = useCallback((promo: Promo) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updatePromo(promo.id, { used: !promo.used });
  }, [updatePromo]);

  /**
   * Clears the used promos you can currently see — never ones a filter is
   * hiding, since deleting something off-screen is no way to end the day.
   */
  const clearUsed = useCallback(() => {
    const ids = usedPromos.map(p => p.id);
    if (ids.length === 0) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(
      'Clear used promos',
      `Remove ${ids.length} used promo${ids.length === 1 ? '' : 's'}? This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => deletePromos(ids) },
      ],
    );
  }, [usedPromos, deletePromos]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (sportsbookFilter !== 'all') count++;
    if (leagueFilter !== 'all') count++;
    if (sportFilter !== 'all') count++;
    return count;
  }, [sportsbookFilter, leagueFilter, sportFilter]);

  /**
   * Writes a reordered *active* list back into the full one. What's on screen
   * may be filtered and never includes used promos, so the two that moved swap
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
    reorderPromos(next);
  }, [promos, reorderPromos]);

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
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    reorderActiveRef.current(next);
  }, []);

  const toggleReorderMode = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setReorderMode(prev => !prev);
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
  ) => {
    if (options.length === 0) return null;
    return (
      <View>
        <Text style={styles.filterGroupLabel}>{label}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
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
        </ScrollView>
      </View>
    );
  };

  // Held as an element rather than as a component, so FlatList reconciles it in
  // place — a fresh component type each render would reset the filter rows'
  // horizontal scroll every time any state changed.
  const listHeader = (
    <View>
      <View style={styles.toolbarRow}>
        <Pressable
          style={styles.filtersToggle}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setFiltersExpanded(e => !e);
          }}
          testID="promo-filters-toggle"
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

        {reorderMode ? (
          <Pressable style={styles.reorderDoneBtn} onPress={toggleReorderMode} testID="promo-reorder-done">
            <Text style={styles.reorderDoneText}>Done</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.iconBtn} onPress={toggleReorderMode} testID="promo-reorder-btn">
            <ArrowUpDown size={16} color={Colors.textSecondary} />
          </Pressable>
        )}
      </View>

      {filtersExpanded && (
        <View style={styles.filtersContainer}>
          {renderFilterRow('Sportsbook', availableSportsbooks, sportsbookFilter, setSportsbookFilter, 'promo-filter-book')}
          {renderFilterRow('Sport', availableSports, sportFilter, setSportFilter, 'promo-filter-sport')}
          {renderFilterRow('League', availableLeagues, leagueFilter, setLeagueFilter, 'promo-filter-league')}
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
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
          <FlatList
            // Not sorted: the array is already newest-first (a new promo goes on
            // the front), and leaving it alone is what lets the arrows stick.
            data={listData}
            keyExtractor={item => item.id}
            ListHeaderComponent={listHeader}
            ListEmptyComponent={(
              <View style={styles.filteredEmptyState}>
                <Tag size={36} color={Colors.textMuted} />
                <Text style={styles.filteredEmptyTitle}>No promos match</Text>
                <Text style={styles.filteredEmptySubtitle}>Try adjusting your filters</Text>
              </View>
            )}
            renderItem={({ item, index }: ListRenderItemInfo<Promo>) => {
              const isUsed = !!item.used;
              // The used promos are appended after the active ones, so the
              // first of them is the one that carries the divider.
              const showUsedHeader = isUsed && index === activePromos.length;
              const isFirst = index === 0;
              const isLast = index === activePromos.length - 1;
              return (
                <View>
                  {showUsedHeader && (
                    <View style={styles.usedHeader}>
                      <Text style={styles.usedHeaderText}>Used · {usedPromos.length}</Text>
                      <Pressable onPress={clearUsed} hitSlop={10} testID="promo-clear-used">
                        <Text style={styles.usedClearText}>Clear</Text>
                      </Pressable>
                    </View>
                  )}
                  <View style={styles.promoRowInner}>
                    <View style={[styles.promoCardWrap, isUsed && styles.promoCardUsed]}>
                      <PromoCard
                        promo={item}
                        onPress={handleEditPromo}
                        reorderMode={reorderMode}
                        isNew={newPromoId === item.id}
                        staggerDelay={newPromoId === item.id ? 0 : Math.min(index * 50, 350)}
                      />
                    </View>
                    {!reorderMode && (
                      <Pressable
                        style={[styles.useBtn, isUsed && styles.useBtnActive]}
                        onPress={() => togglePromoUsed(item)}
                        hitSlop={4}
                        testID={`promo-toggle-used-${item.id}`}
                      >
                        <Check size={18} color={isUsed ? Colors.white : Colors.textMuted} strokeWidth={2.5} />
                      </Pressable>
                    )}
                    {reorderMode && isUsed && <View style={styles.arrowColSpacer} />}
                    {reorderMode && !isUsed && (
                      <View style={styles.arrowCol}>
                        <Pressable
                          style={[styles.arrowBtn, isFirst && styles.arrowBtnDisabled]}
                          onPress={() => movePromo(index, -1)}
                          disabled={isFirst}
                          hitSlop={4}
                          testID={`promo-move-up-${item.id}`}
                        >
                          <ArrowUp size={18} color={isFirst ? Colors.textMuted : Colors.gradientTeal} strokeWidth={2.5} />
                        </Pressable>
                        <Pressable
                          style={[styles.arrowBtn, isLast && styles.arrowBtnDisabled]}
                          onPress={() => movePromo(index, 1)}
                          disabled={isLast}
                          hitSlop={4}
                          testID={`promo-move-down-${item.id}`}
                        >
                          <ArrowDown size={18} color={isLast ? Colors.textMuted : Colors.gradientTeal} strokeWidth={2.5} />
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              );
            }}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )}
      </SafeAreaView>

      <PromoSheet
        visible={showSheet}
        editingPromo={editingPromo}
        onClose={handleCloseSheet}
        onDelete={handleDeletePromo}
      />
    </View>
  );
}
