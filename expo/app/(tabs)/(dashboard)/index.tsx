import React, { useMemo, useRef, useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Animated, Image, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Text } from '@/components/MonoText';
import { Stack, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ticket, ChevronDown } from 'lucide-react-native';

import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import {
  calculateTotalProfit,
  calculateROI,
  calculateWinRate,
  getProfitOverTime,
  getTodayProfit,
  getOpenWagers,
  getPotentialPayout,
  formatCurrency,
  formatSlipAmount,
  formatNumber,
  formatUnits,
} from '@/utils/calculations';
import StatCard from '@/components/StatCard';
import AnimatedNumber from '@/components/AnimatedNumber';
import LineChart from '@/components/charts/LineChart';
import ProfitCalendar from '@/components/ProfitCalendar';
import LitBackground, { useHeaderOffset } from '@/components/premium/LitBackground';
import Odometer from '@/components/premium/Odometer';
import Rise from '@/components/premium/Rise';
import Scope, { SCOPE_PAD } from '@/components/premium/Scope';
import { useTabReturn, useTabTop } from '@/components/premium/useTabReturn';
import { recordSegments, roiSegments, winSegments } from '@/components/premium/LedMeter';
import { fadeTo, springTo } from '@/constants/motion';
import { EDGE, usePanes } from '@/components/premium/usePanes';
import StatGrid from '@/components/premium/StatGrid';
import { netIn, recordText, streakText, summarize } from '@/utils/summary';

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    scrollContent: {
      padding: 16,
    },
    // The All-Time Net card stays put; everything below scrolls under its edge.
    heroDock: {
      paddingHorizontal: 16,
      paddingTop: 16,
      zIndex: 2,
    },
    belowHero: {
      paddingHorizontal: 16,
      paddingTop: 12,
    },
    edgeShadow: {
      position: 'absolute' as const,
      left: 16,
      right: 16,
      top: 0,
      height: 18,
      boxShadow: 'inset 0px 14px 12px -10px rgba(0,0,0,0.55)',
    },
    // Lit from above: its top edge catches the glow.
    heroCard: {
      borderRadius: 20,
      ...(isDark ? { ...DARK_CARD_BORDER, borderTopColor: 'rgba(255,186,140,0.24)', boxShadow: '0px 20px 40px rgba(0,0,0,0.45)', marginBottom: 12 } : { marginBottom: 12, ...Shadows.card }),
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
    profitValue: {
      fontSize: 38,
      fontWeight: '800' as const,
      letterSpacing: -1,
      marginBottom: 4,
    },
    divider: {
      height: 1,
      backgroundColor: C.border,
      marginVertical: 14,
    },
    metricsRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    metricItem: {
      flex: 1,
      alignItems: 'center',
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
    metricValueNeutral: {
      fontSize: 15,
      fontWeight: '700' as const,
      color: C.textPrimary,
    },
    statsRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 16,
    },
    chartCard: {
      backgroundColor: C.card,
      borderRadius: 18,
      padding: 18,
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER, marginBottom: 12 } : { marginBottom: 12, ...Shadows.card }),
    },
    chartTitle: {
      color: C.textSecondary,
      fontSize: 14,
      fontWeight: '600' as const,
      marginBottom: 14,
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
    bottomSpacer: {
      height: 40,
    },
    // One pane's room, or the one column's: its content 16pt in from either side.
    pane: {
      position: 'absolute' as const,
      top: 0,
      bottom: 0,
    },
    calendarPane: {
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    // The left pane on the open Duo: the card grows to fill what the tiles under it leave.
    tallPane: {
      flexGrow: 1,
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 24,
    },
    fill: {
      flexGrow: 1,
    },
    heroTall: {
      flexGrow: 1,
      justifyContent: 'space-between' as const,
    },
    heroMore: {
      marginTop: 4,
    },
    chartCenter: {
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      width: '100%' as const,
    },
  });
}



export default function DashboardScreen() {
  const { bets, settings, isLoading } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);

  useEffect(() => {
    if (!isLoading && !settings.onboardingComplete) {
      router.replace('/onboarding');
    }
  }, [isLoading, settings.onboardingComplete]);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const bounceAnim = useRef(new Animated.Value(0)).current;
  const headerHeight = useHeaderOffset();
  // One column on a phone; on the open Duo, two panes either side of the fold.
  const { two, colW, leftX, rightX } = usePanes();
  const chartW = colW - 16;
  const paneAt = (x: number) => ({ left: x - EDGE, width: colW + EDGE * 2 });
  // Back from another tab, what changes lands again: the tiles, their meters, the days and the chart.
  const back = useTabReturn('(dashboard)');
  // A tap on the Dashboard tab while it's showing: back to the top.
  const scrollRef = useRef<ScrollViewInstance>(null);
  useTabTop(scrollRef);
  // The net rolls up once the card has landed; tap it to roll it again.
  const [rollKey, setRollKey] = useState(0);
  // The card stays put and the rest scrolls under its edge, with a soft shadow once it moves.
  const edge = useRef(new Animated.Value(0)).current;
  const edgeOn = useRef(false);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const on = e.nativeEvent.contentOffset.y > 1;
    if (on === edgeOn.current) return;
    edgeOn.current = on;
    fadeTo(edge, on ? 1 : 0, 180).start();
  };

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
  const heroTranslateY = fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [22, 0] });
  const heroScale = fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] });
  const heroOpacity = fadeAnim.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });

  const totalProfit = useMemo(() => calculateTotalProfit(bets), [bets]);
  const todayProfit = useMemo(() => getTodayProfit(bets), [bets]);
  const openWagers = useMemo(() => getOpenWagers(bets), [bets]);
  const potentialPayout = useMemo(() => getPotentialPayout(bets), [bets]);
  const roi = useMemo(() => calculateROI(bets), [bets]);
  const winRate = useMemo(() => calculateWinRate(bets), [bets]);
  const totalCount = useMemo(() => bets.length, [bets]);
  const profitOverTime = useMemo(() => getProfitOverTime(bets), [bets]);
  const record = useMemo(() => ({
    wins: bets.filter(b => b.status === 'win').length,
    losses: bets.filter(b => b.status === 'loss').length,
  }), [bets]);

  useEffect(() => {
    springTo(fadeAnim, 1, 'spring', { useNativeDriver: false, delay: 40 }).start();
    const t = setTimeout(() => setRollKey(1), 260);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // What was won or lost carries its sign; what's staked, or stands to be won, doesn't.
  const fmt = (amount: number, showSign = true) => {
    if (!showSign) return formatSlipAmount(amount, settings.trackingMode, settings.unitSize);
    return settings.trackingMode === 'units' ? formatUnits(amount, settings.unitSize) : formatCurrency(amount);
  };



  const profitColor = totalProfit > 0 ? Colors.win : totalProfit < 0 ? Colors.loss : Colors.textMuted;

  // On the open Duo the card has the left pane, and grows to fill it with more of the story.
  const tall = two && bets.length > 0;
  const summary = useMemo(() => summarize(bets), [bets]);
  const signed = (v: number) => (v > 0 ? Colors.win : v < 0 ? Colors.loss : Colors.textMuted);
  const weekNet = useMemo(() => netIn(bets, 'week'), [bets]);
  const monthNet = useMemo(() => netIn(bets, 'month'), [bets]);
  const yearNet = useMemo(() => netIn(bets, 'year'), [bets]);
  const more = tall ? (
    <View style={styles.heroMore}>
      <View style={styles.divider} />
      <StatGrid
        items={[
          { label: 'Prev Week', value: fmt(weekNet), color: signed(weekNet), testID: 'dashboard-week' },
          { label: 'Prev Month', value: fmt(monthNet), color: signed(monthNet) },
          { label: 'Prev Year', value: fmt(yearNet), color: signed(yearNet) },
          { label: 'Record', value: recordText(summary, n => formatNumber(n)), testID: 'dashboard-record' },
          { label: 'Wagered', value: fmt(summary.wagered, false) },
          { label: 'Avg Wager', value: fmt(summary.avgWager, false) },
          { label: 'Biggest Win', value: fmt(summary.biggestWin), color: signed(summary.biggestWin) },
          { label: 'Biggest Loss', value: fmt(summary.biggestLoss), color: signed(summary.biggestLoss) },
          { label: 'Streak', value: streakText(summary.streak), color: summary.streak ? (summary.streak.kind === 'W' ? Colors.win : Colors.loss) : Colors.textMuted },
        ]}
      />
    </View>
  ) : null;

  const heroCard = (
    <Animated.View style={[{ opacity: heroOpacity, transform: [{ translateY: heroTranslateY }, { scale: heroScale }] }, tall && styles.fill]}>
      <View style={[styles.heroCard, tall && styles.fill]}>
      <LinearGradient
        colors={[Colors.cardLight, Colors.card]}
        style={[styles.heroGradient, tall && styles.heroTall]}
      >
        <Text style={styles.heroSectionLabel}>All-Time Net</Text>
        <Odometer
          text={fmt(totalProfit)}
          style={[styles.profitValue, { color: profitColor }]}
          lineHeight={46}
          playKey={rollKey}
          onPress={() => setRollKey(k => k + 1)}
          // The card's face where the figure sits, for the wheels to fade into.
          fadeColor={isDark ? '#1A203A' : '#F6F8FB'}
          testID="dashboard-net"
        />

        <View style={styles.divider} />

        <View style={styles.metricsRow}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Today’s Net</Text>
            <AnimatedNumber
              style={[styles.metricValue, { color: todayProfit > 0 ? Colors.win : todayProfit < 0 ? Colors.loss : Colors.textMuted }]}
              value={todayProfit}
              format={(v) => fmt(v)}
              countFrom={0}
              startDelay={380}
            />
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Open Wagers</Text>
            <AnimatedNumber
              style={styles.metricValueNeutral}
              value={openWagers}
              format={(v) => fmt(v, false)}
              countFrom={0}
              startDelay={380}
            />
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Potential</Text>
            <AnimatedNumber
              style={[styles.metricValue, { color: Colors.textPrimary }]}
              value={potentialPayout}
              format={(v) => fmt(v, false)}
              countFrom={0}
              startDelay={380}
            />
          </View>
        </View>
        {more}
      </LinearGradient>
      </View>
    </Animated.View>
  );

  const statsRow = (
    <View style={styles.statsRow}>
      <StatCard label="Win %" value={winRate} format={(v) => `${formatNumber(v, 1)}%`} staggerDelay={120} countFrom={0} meter={winSegments(winRate)} replayKey={back} />
      <StatCard label="ROI" value={roi} format={(v) => `${formatNumber(v, 1)}%`} color={roi >= 0 ? Colors.win : Colors.loss} staggerDelay={170} countFrom={0} meter={roiSegments(roi)} replayKey={back} />
      <StatCard label="Bets" value={totalCount} format={(v) => formatNumber(v)} staggerDelay={220} countFrom={0} meter={recordSegments(record.wins, record.losses)} replayKey={back} />
    </View>
  );

  const calendar = (
    <Rise index={4} delay={60} replay={back}>
      <ProfitCalendar
        bets={bets}
        trackingMode={settings.trackingMode}
        unitSize={settings.unitSize}
        replayKey={back}
        width={colW}
      />
    </Rise>
  );

  const chart = (
    <Rise index={5} delay={60} replay={back}>
      <View style={styles.chartCard}>
        <Text style={styles.chartTitle}>Profit Over Time</Text>
        {/* The chart sits on an oscilloscope's screen, its trace glowing. */}
        <Scope>
          <View style={styles.chartCenter}>
            <LineChart key={chartW} data={profitOverTime} width={isDark ? chartW - SCOPE_PAD * 2 : chartW} height={180} trackingMode={settings.trackingMode} unitSize={settings.unitSize} draw replayKey={back} />
          </View>
        </Scope>
      </View>
    </Rise>
  );

  return (
    // The header's see-through: the glow starts at the very top, behind it,
    // and everything else starts below it.
    <View style={[styles.container, { paddingTop: headerHeight }]}>
      <LitBackground id="dash" />
      <Stack.Screen options={{ headerShown: true, headerTitle: () => <Image source={require('@/assets/images/wordmark.png')} style={{ height: 23, width: 120 }} resizeMode="contain" />, headerTitleAlign: 'left' }} />

      {bets.length === 0 ? (
        <View style={{ flex: 1 }}>
          <View style={[styles.scrollContent, paneAt(leftX)]}>
            {heroCard}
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
              <Text style={styles.emptySubtitle}>Start tracking your bets{`\n`}to see your performance</Text>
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
        two ? (
          // On the open Duo: the card, grown tall, on the left; the calendar and
          // the chart under it on the right.
          <View style={{ flex: 1 }}>
            <View style={[styles.pane, paneAt(leftX)]}>
              <ScrollView
                ref={scrollRef}
                contentContainerStyle={styles.tallPane}
                showsVerticalScrollIndicator={false}
              >
                {heroCard}
                {statsRow}
              </ScrollView>
            </View>
            <View style={[styles.pane, paneAt(rightX)]}>
              <ScrollView contentContainerStyle={styles.calendarPane} showsVerticalScrollIndicator={false}>
                {calendar}
                {chart}
                <View style={styles.bottomSpacer} />
              </ScrollView>
            </View>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            {/* The card stays put; what's under it scrolls. */}
            <View style={[styles.pane, paneAt(leftX)]}>
              <View style={styles.heroDock}>{heroCard}</View>
              <View style={{ flex: 1 }}>
                <ScrollView
                  ref={scrollRef}
                  contentContainerStyle={styles.belowHero}
                  showsVerticalScrollIndicator={false}
                  onScroll={onScroll}
                  scrollEventThrottle={16}
                >
                  {statsRow}
                  {calendar}
                  {chart}
                  <View style={styles.bottomSpacer} />
                </ScrollView>
                <Animated.View pointerEvents="none" style={[styles.edgeShadow, { opacity: edge }]} />
              </View>
            </View>
          </View>
        )
      )}
    </View>
  );
}
