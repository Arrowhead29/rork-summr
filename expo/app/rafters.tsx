import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Text } from '@/components/MonoText';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Line } from 'react-native-svg';
import { ChevronLeft, Eye, Share2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Bet } from '@/types/bet';
import BetCard from '@/components/BetCard';
import ShareBetsSheet from '@/components/ShareBetsSheet';
import SunsetRing from '@/components/SunsetRing';
import LitBackground, { useHeaderOffset } from '@/components/premium/LitBackground';
import SlideRing from '@/components/premium/SlideRing';
import PickKey from '@/components/premium/PickKey';
import RingKey, { useRingInk } from '@/components/premium/RingKey';
import { usePremium } from '@/components/premium/tokens';
import { formatCurrency, formatOdds, formatUnits } from '@/utils/calculations';
import { rafters, RaftersList, RAFTERS_SPOTS } from '@/utils/rafters';
import { motionReduced, springConfig } from '@/constants/motion';

const LISTS = ['odds', 'payout'] as const;
const LIST_LABEL: Record<RaftersList, string> = { odds: 'Longest Odds', payout: 'Biggest Payout' };
const LIST_LINE: Record<RaftersList, string> = {
  odds: 'The longest shots you’ve ever hit.',
  payout: 'The biggest wins you’ve ever cashed.',
};

/** The room either side of the slip in front, where the next ones show. */
const SIDE = 34;
const PAGE_MAX = 360;
const GAP = 12;
/** The rafter the slips hang from, and the wire from its hook down to a slip. */
const BEAM_H = 18;
const WIRE_H = 38;
const HOOK = 10;
/** How far in from a slip's sides its wire meets it. */
const WIRE_IN = 30;
/** A slip's swing, each way, for one unit of its swing value. */
const SWING_DEG = 2.5;
/** How hard the slips are set swinging as the rail stops. */
const KICK = 16;
const RIVET_GAP = 46;

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    content: {
      paddingTop: 10,
    },
    toggleRow: {
      alignItems: 'center' as const,
    },
    listKey: {
      paddingHorizontal: 16,
    },
    line: {
      color: C.textMuted,
      fontSize: 12,
      textAlign: 'center' as const,
      marginTop: 10,
      marginBottom: 18,
    },
    // The rafter runs on past both ends, so it's there however far the list is pulled.
    beam: {
      position: 'absolute' as const,
      top: 0,
      left: -800,
      right: -800,
      height: BEAM_H,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      overflow: 'hidden' as const,
      boxShadow: isDark ? '0px 8px 16px rgba(0,0,0,0.55)' : '0px 5px 12px rgba(15,23,42,0.16)',
    },
    beamLip: {
      position: 'absolute' as const,
      left: 0,
      right: 0,
      top: 0,
      height: 1,
      backgroundColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.95)',
    },
    beamFoot: {
      position: 'absolute' as const,
      left: 0,
      right: 0,
      bottom: 0,
      height: 2,
      backgroundColor: isDark ? 'rgba(0,0,0,0.5)' : 'rgba(15,23,42,0.16)',
    },
    rivet: {
      width: 4,
      height: 4,
      borderRadius: 2,
      marginRight: RIVET_GAP - 4,
      backgroundColor: isDark ? '#0E1222' : '#AEB9C8',
      boxShadow: isDark ? '0px 1px 0px rgba(255,255,255,0.10)' : '0px 1px 0px rgba(255,255,255,0.9)',
    },
    spot: {
      paddingTop: BEAM_H,
    },
    hook: {
      position: 'absolute' as const,
      top: BEAM_H - HOOK / 2,
      width: HOOK,
      height: HOOK,
      borderRadius: HOOK / 2,
      borderWidth: 2,
      borderColor: isDark ? '#6A77A6' : '#7C8BA1',
      backgroundColor: C.background,
    },
    // A plate hung under the slip by two links: its place, and what earned it.
    plaque: {
      borderRadius: 12,
      ...(isDark ? { boxShadow: '0px 8px 18px rgba(0,0,0,0.4)' } : { boxShadow: '0px 4px 10px rgba(15,23,42,0.10)' }),
    },
    plaqueLink: {
      position: 'absolute' as const,
      top: -9,
      width: 2,
      height: 11,
      borderRadius: 1,
      backgroundColor: isDark ? '#465074' : '#94A3B8',
    },
    plaqueRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      paddingVertical: 9,
      paddingLeft: 14,
      paddingRight: 14,
      gap: 12,
    },
    rank: {
      fontSize: 30,
      lineHeight: 36,
      fontWeight: '800' as const,
      letterSpacing: -1,
    },
    plaqueRule: {
      width: 1,
      alignSelf: 'stretch' as const,
      backgroundColor: C.border,
    },
    plaqueText: {
      flex: 1,
    },
    plaqueValue: {
      color: C.win,
      fontSize: 20,
      lineHeight: 25,
      fontWeight: '800' as const,
    },
    plaqueSub: {
      color: C.textMuted,
      fontSize: 11,
      lineHeight: 15,
    },
    // Nothing hung here yet: a bare hook, and the outline of where a slip would go.
    ghost: {
      marginTop: WIRE_H,
      height: 132,
      borderRadius: 16,
      borderWidth: 1.5,
      borderStyle: 'dashed' as const,
      borderColor: isDark ? '#2B3350' : '#CBD5E1',
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      paddingHorizontal: 24,
      marginBottom: 8,
    },
    ghostText: {
      color: C.textMuted,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center' as const,
    },
    dots: {
      flexDirection: 'row' as const,
      justifyContent: 'center' as const,
      gap: 9,
      marginTop: 18,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: isDark ? '#0E2A2E' : '#CDEBE9',
      ...(isDark ? { boxShadow: 'inset 0px 1px 2px rgba(0,0,0,0.7)' } : null),
    },
    dotLit: {
      ...StyleSheet.absoluteFill,
      borderRadius: 4,
      backgroundColor: C.gradientTeal,
      ...(isDark ? { boxShadow: '0px 0px 6px rgba(0,229,214,0.75)' } : null),
    },
    dock: {
      position: 'absolute' as const,
      left: 16,
      right: 16,
    },
    shareKey: {
      paddingVertical: 14,
      gap: 8,
    },
    shareText: {
      fontSize: 15,
      fontWeight: '700' as const,
      letterSpacing: 0.3,
    },
    // Header keys: a fixed square with the icon centred, so iOS's glass round
    // each sits evenly (as Settings' back and the gear do).
    headerKey: {
      width: 40,
      height: 40,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
  });
}

type Styles = ReturnType<typeof makeStyles>;

/** The rafter itself: a steel beam, lit along its top, riveted along its length. */
const Beam = React.memo(function Beam({ width, styles, isDark }: { width: number; styles: Styles; isDark: boolean }) {
  const rivets = Math.ceil(width / RIVET_GAP);
  return (
    <View pointerEvents="none" style={styles.beam} testID="rafters-beam">
      <LinearGradient
        colors={isDark ? ['#30385C', '#1D2239', '#14182B'] : ['#F8FAFC', '#E2E8F0', '#CBD5E1']}
        style={StyleSheet.absoluteFill}
      />
      {Array.from({ length: rivets }, (_, i) => <View key={i} style={styles.rivet} />)}
      <View style={styles.beamLip} />
      <View style={styles.beamFoot} />
    </View>
  );
});

/** The wire a slip hangs by: from the hook down to either side of its top edge. */
const Wires = React.memo(function Wires({ width, isDark }: { width: number; isDark: boolean }) {
  const color = isDark ? '#465074' : '#94A3B8';
  return (
    <Svg width={width} height={WIRE_H} pointerEvents="none">
      <Line x1={width / 2} y1={HOOK / 2 - 1} x2={WIRE_IN} y2={WIRE_H} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Line x1={width / 2} y1={HOOK / 2 - 1} x2={width - WIRE_IN} y2={WIRE_H} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
});

/** The plate under a slip: its place in the Rafters, the figure that earned it, and what goes with it. */
const Plaque = React.memo(function Plaque({ rank, value, sub, open = false, styles, testID }: {
  rank: number;
  value: string;
  sub: string;
  /** Nothing's hung at this place yet. */
  open?: boolean;
  styles: Styles;
  testID?: string;
}) {
  const C = useColors();
  return (
    <View style={styles.plaque} testID={testID}>
      <View style={[styles.plaqueLink, { left: '22%' }]} />
      <View style={[styles.plaqueLink, { right: '22%' }]} />
      {/* The best of them all wears the sunset ring. */}
      <SunsetRing on={rank === 1 && !open} radius={12} fill={C.card}>
        <View style={styles.plaqueRow}>
          <Text style={[styles.rank, { color: open ? C.textMuted : rank === 1 ? C.gradientOrange : C.textSecondary }]}>#{rank}</Text>
          <View style={styles.plaqueRule} />
          <View style={styles.plaqueText}>
            <Text style={[styles.plaqueValue, open && { color: C.textMuted }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
            <Text style={styles.plaqueSub} numberOfLines={1}>{sub}</Text>
          </View>
        </View>
      </SunsetRing>
    </View>
  );
});

/**
 * What hangs at a place: the slip on its wire, and its plate under it. Kept to
 * itself, so swiping along the rail (which only changes which one's in front)
 * redraws none of them.
 */
const Hung = React.memo(function Hung({ bet, rank, list, width, isDark, trackingMode, unitSize, hideAmounts, money, onOpen, styles }: {
  bet: Bet;
  rank: number;
  list: RaftersList;
  width: number;
  isDark: boolean;
  trackingMode: 'dollars' | 'units';
  unitSize: number;
  /** Privacy Mode: no amounts, on the slip or on its plate. */
  hideAmounts: boolean;
  money: (v: number) => string;
  onOpen: (id: string) => void;
  styles: Styles;
}) {
  const open = useCallback(() => onOpen(bet.id), [onOpen, bet.id]);
  const odds = formatOdds(bet.odds);
  const won = money(bet.profit);
  const day = new Date(bet.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  // The figure that earned the place, then what goes with it ("won $92.50", the plus sign
  // said by "won"). With amounts hidden the price stands in for the payout.
  const value = list === 'odds' || hideAmounts ? odds : won;
  const sub = hideAmounts ? day : list === 'odds' ? `won ${won.replace(/^\+/, '')} · ${day}` : `at ${odds} · ${day}`;
  return (
    <>
      <Wires width={width} isDark={isDark} />
      {/* The slip itself, as it is on Bets; a tap opens the bet. */}
      <BetCard bet={bet} trackingMode={trackingMode} unitSize={unitSize} onPress={open} privacyMode={hideAmounts} still />
      <Plaque rank={rank} value={value} sub={sub} styles={styles} testID={`rafters-plaque-${rank}`} />
    </>
  );
});

/** Nothing hung here yet: the outline of where a slip would go, and a blank plate. */
const OpenSpot = React.memo(function OpenSpot({ rank, styles }: { rank: number; styles: Styles }) {
  return (
    <View testID={`rafters-open-${rank}`}>
      <View style={styles.ghost}>
        <Text style={styles.ghostText}>Your next big hit{'\n'}goes here.</Text>
      </View>
      <Plaque rank={rank} value="—" sub="Open spot" open styles={styles} />
    </View>
  );
});

/**
 * The Rafters: the player's five best winning slips, hung from a rafter like
 * banners, lit from above. One wall for the longest odds that hit and one for
 * the biggest payouts; swipe along the rafter from #1 to #5. Each slip swings
 * a little as the rail stops, on the spring of the animation style in use.
 * Always all-time: no filter reaches up here. Privacy Mode does: with it on,
 * no amounts show, on the slips or their plates.
 */
export default function RaftersScreen() {
  const { bets, settings, updateSettings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const T = usePremium();
  const ink = useRingInk();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const headerHeight = useHeaderOffset();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const params = useLocalSearchParams<{ list?: string; id?: string }>();

  const pageW = Math.min(PAGE_MAX, screenW - SIDE * 2);
  const side = (screenW - pageW) / 2;
  const step = pageW + GAP;

  const [list, setList] = useState<RaftersList>(params.list === 'payout' ? 'payout' : 'odds');
  const hung = useMemo(() => rafters(bets, list), [bets, list]);
  // Every place on the wall, hung or not.
  const spots = useMemo<(Bet | null)[]>(
    () => Array.from({ length: RAFTERS_SPOTS }, (_, i) => hung[i] ?? null),
    [hung],
  );

  // Opened from one slip (a Stats highlight): the rafter starts on it.
  const [index, setIndex] = useState(() => {
    const at = params.id ? hung.findIndex(b => b.id === params.id) : -1;
    return at > 0 ? at : 0;
  });
  const startAt = useRef(index).current;
  const at = useRef(index);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollX = useRef(new Animated.Value(startAt * step)).current;
  // And if the bets weren't read in yet when it opened, it goes to that slip once they are.
  const sought = useRef<string | null>(params.id ?? null);
  useEffect(() => {
    if (!sought.current) return;
    const i = hung.findIndex(b => b.id === sought.current);
    if (i < 0) return;
    sought.current = null;
    if (i === at.current) return;
    at.current = i;
    setIndex(i);
    scrollRef.current?.scrollTo({ x: i * step, animated: false });
  }, [hung, step]);

  // Each slip's swing (0 hanging straight) and its way in (0 up out of sight, 1 hung).
  const swings = useRef(Array.from({ length: RAFTERS_SPOTS }, () => new Animated.Value(0))).current;
  const drops = useRef(Array.from({ length: RAFTERS_SPOTS }, () => new Animated.Value(motionReduced() ? 1 : 0))).current;

  // What hangs at each place: down from behind the rafter as it comes in, and
  // turned about its hook as it swings.
  const hang = useMemo(() => swings.map((swing, i) => ({
    transformOrigin: 'top',
    opacity: drops[i].interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [
      { translateY: drops[i].interpolate({ inputRange: [0, 1], outputRange: [-22, 0] }) },
      { rotate: swing.interpolate({ inputRange: [-1, 1], outputRange: [`-${SWING_DEG}deg`, `${SWING_DEG}deg`] }) },
    ],
  })), [swings, drops]);

  // A wall's slips come down off the rafter one after another, each let go a
  // little to one side, so it swings in and settles.
  useEffect(() => {
    if (motionReduced()) {
      swings.forEach(v => v.setValue(0));
      drops.forEach(v => v.setValue(1));
      return;
    }
    const anims = swings.map((v, i) => {
      // From the one in front outward, so that's the first to land.
      const wait = Math.abs(i - at.current) * 80;
      v.setValue(i % 2 === 0 ? 1.5 : -1.5);
      drops[i].setValue(0);
      return Animated.parallel([
        Animated.timing(drops[i], { toValue: 1, duration: 280, delay: wait, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.spring(v, { toValue: 0, ...springConfig('goo'), delay: wait, useNativeDriver: true }),
      ], { stopTogether: false });
    });
    const all = Animated.parallel(anims, { stopTogether: false });
    all.start();
    return () => all.stop();
    // Only a change of wall hangs them again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list]);

  // The rail stops and what hangs from it swings on: forward the way it was
  // going, then back, settling with the style's spring.
  const kick = useCallback((dir: number) => {
    if (motionReduced()) return;
    swings.forEach(v => {
      Animated.spring(v, { toValue: 0, velocity: dir * KICK, ...springConfig('goo'), useNativeDriver: true }).start();
    });
  }, [swings]);

  const settle = useCallback((x: number) => {
    // Moved by hand: it's no longer on its way to the slip it was opened for.
    sought.current = null;
    const next = Math.max(0, Math.min(RAFTERS_SPOTS - 1, Math.round(x / step)));
    if (next === at.current) return;
    const dir = next > at.current ? 1 : -1;
    at.current = next;
    setIndex(next);
    void Haptics.selectionAsync();
    kick(dir);
  }, [step, kick]);

  // Let go mid-swipe, the rail's already on its way to the next slip: they swing from here.
  const onScrollEndDrag = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    settle(e.nativeEvent.targetContentOffset?.x ?? e.nativeEvent.contentOffset.x);
  }, [settle]);
  const onMomentumScrollEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    settle(e.nativeEvent.contentOffset.x);
  }, [settle]);

  const pickList = useCallback((next: RaftersList) => {
    if (next === list) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    sought.current = null;
    at.current = 0;
    setIndex(0);
    scrollRef.current?.scrollTo({ x: 0, animated: false });
    setList(next);
  }, [list]);

  const money = useCallback((v: number) => (
    settings.trackingMode === 'units' ? formatUnits(v, settings.unitSize ?? 25) : formatCurrency(v)
  ), [settings.trackingMode, settings.unitSize]);

  // Privacy Mode, right here: the same setting the eye on Bets turns on and off.
  const hideAmounts = settings.privacyMode;
  const togglePrivacy = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateSettings({ privacyMode: !hideAmounts });
  }, [updateSettings, hideAmounts]);

  const openBet = useCallback((id: string) => {
    router.push({ pathname: '/bet-detail', params: { id } } as never);
  }, []);

  const [shareOpen, setShareOpen] = useState(false);
  const current = spots[index];
  const shareBets = useMemo(() => (current ? [current] : []), [current]);

  // Where the rail is, told to Animated as it moves (on the phone's own thread) to light the dots.
  // Made once, not each time the screen's drawn.
  const onScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true }),
    [scrollX],
  );
  const railStart = useMemo(() => ({ x: startAt * step, y: 0 }), [startAt, step]);
  const railContent = useMemo(() => ({ paddingHorizontal: side, gap: GAP, paddingBottom: 26 }), [side]);

  const dockH = 54;
  const dockBottom = insets.bottom + 12;

  return (
    // The header's see-through: the glow that lights the slips starts at the very top, behind it.
    <View style={[styles.container, { paddingTop: headerHeight }]}>
      {/* Its own back key (as Settings has) and, opposite, the eye for Privacy Mode. */}
      <Stack.Screen
        options={{
          headerBackVisible: false,
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={6} style={styles.headerKey} accessibilityRole="button" accessibilityLabel="Back" testID="rafters-back">
              <ChevronLeft size={24} color={Colors.textPrimary} />
            </Pressable>
          ),
          headerRight: () => (
            <Pressable
              onPress={togglePrivacy}
              hitSlop={6}
              style={styles.headerKey}
              accessibilityRole="switch"
              accessibilityLabel="Privacy Mode"
              accessibilityState={{ checked: hideAmounts }}
              testID="rafters-privacy"
            >
              <Eye size={20} color={hideAmounts ? Colors.gradientTeal : Colors.textSecondary} />
            </Pressable>
          ),
        }}
      />
      <LitBackground id="rafters" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: dockBottom + dockH + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Which wall: one sunset ring that slides to it, as the breakdowns on Stats. */}
        <View style={styles.toggleRow}>
          <SlideRing
            keys={LISTS}
            value={list}
            radius={10}
            gap={6}
            testID="rafters-list-ring"
            render={(k, on) => (
              <PickKey label={LIST_LABEL[k]} on={on} onPress={() => pickList(k)} role="button" style={styles.listKey} testID={`rafters-list-${k}`} />
            )}
          />
        </View>
        <Text style={styles.line}>{LIST_LINE[list]}</Text>

        <Animated.ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={step}
          snapToAlignment="start"
          contentOffset={railStart}
          contentContainerStyle={railContent}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onScrollEndDrag={onScrollEndDrag}
          onMomentumScrollEnd={onMomentumScrollEnd}
          testID="rafters-rail"
        >
          {spots.map((bet, i) => {
            const rank = i + 1;
            return (
              <View key={i} style={[styles.spot, { width: pageW }]} testID={`rafters-spot-${rank}`}>
                {/* What hangs at this place (a slip, its wire and its plate) is one
                    thing hung from the hook, and swings about it together. The
                    place itself stays whatever hangs there, so a slip changing
                    under it never cuts its way in short. */}
                <Animated.View style={hang[i]}>
                  {bet ? (
                    <Hung
                      key={`${list}-${bet.id}`}
                      bet={bet}
                      rank={rank}
                      list={list}
                      width={pageW}
                      isDark={isDark}
                      trackingMode={settings.trackingMode}
                      unitSize={settings.unitSize ?? 25}
                      hideAmounts={settings.privacyMode}
                      money={money}
                      onOpen={openBet}
                      styles={styles}
                    />
                  ) : (
                    <OpenSpot key="open" rank={rank} styles={styles} />
                  )}
                </Animated.View>
              </View>
            );
          })}
          {/* Over the slips, so they come down from behind it; and on it, a hook for each place. */}
          <Beam width={RAFTERS_SPOTS * step + side * 2 + 1600} styles={styles} isDark={isDark} />
          {spots.map((_, i) => (
            <View key={`hook-${i}`} pointerEvents="none" style={[styles.hook, { left: side + i * step + pageW / 2 - HOOK / 2 }]} />
          ))}
        </Animated.ScrollView>

        {/* Which of the five is in front: a light for each, lit as the rail passes it. */}
        <View style={styles.dots} accessible accessibilityLabel={`Slip ${index + 1} of ${RAFTERS_SPOTS}`}>
          {spots.map((_, i) => (
            <View key={i} style={styles.dot}>
              <Animated.View
                style={[
                  styles.dotLit,
                  {
                    opacity: scrollX.interpolate({
                      inputRange: [(i - 1) * step, i * step, (i + 1) * step],
                      outputRange: [0, 1, 0],
                      extrapolate: 'clamp',
                    }),
                  },
                ]}
              />
            </View>
          ))}
        </View>
      </ScrollView>

      {/* To show one off: the slip in front, shared as its image. */}
      {current && (
        <View style={[styles.dock, { bottom: dockBottom }]}>
          <RingKey
            contentStyle={styles.shareKey}
            drop={T.ringShadow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShareOpen(true);
            }}
            sheenDelay={900}
            accessibilityRole="button"
            testID="rafters-share"
          >
            <Share2 size={16} color={ink.soft} />
            <Text style={[styles.shareText, { color: ink.ink }]}>Share This Slip</Text>
          </RingKey>
        </View>
      )}

      <ShareBetsSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        bets={shareBets}
        trackingMode={settings.trackingMode}
        unitSize={settings.unitSize ?? 25}
        initialPrivacyMode={settings.privacyMode}
      />
    </View>
  );
}
