import React, { useMemo, useRef, useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Animated, Dimensions, Image } from 'react-native';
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
  getBreakdown,
  getDistribution,
  getTodayProfit,
  getOpenWagers,
  getPotentialPayout,
  formatCurrency,
  formatCurrencyAbs,
  formatUnits,
} from '@/utils/calculations';
import StatCard from '@/components/StatCard';
import AnimatedNumber from '@/components/AnimatedNumber';
import LineChart from '@/components/charts/LineChart';
import BarChart from '@/components/charts/BarChart';
import DonutChart from '@/components/charts/DonutChart';
import ProfitCalendar from '@/components/ProfitCalendar';

const { width: SCREEN_W } = Dimensions.get('window');
const CHART_W = SCREEN_W - 48;
const CAROUSEL_W = SCREEN_W - 32;
const CAROUSEL_CHART_W = CAROUSEL_W - 36;
// Taller than it used to be to make room for the rotated category labels and
// the metric/sort controls above the bars.
const BAR_CHART_H = 230;

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    scrollContent: {
      padding: 16,
    },
    heroCard: {
      borderRadius: 20,
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER, marginBottom: 12 } : { marginBottom: 12, ...Shadows.card }),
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
    chartCenter: {
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      width: '100%' as const,
    },
    barChartMargin: {
      marginTop: 12,
    },
    carouselOuterWrapper: {
      marginBottom: 12,
      overflow: 'visible' as const,
    },
    carouselCard: {
      backgroundColor: C.card,
      borderRadius: 18,
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : { ...Shadows.card }),
    },
    carouselSlide: {
      width: CAROUSEL_W,
      padding: 18,
    },
    carouselDotsRow: {
      flexDirection: 'row' as const,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
      gap: 6,
      paddingTop: 10,
      marginBottom: 0,
    },
    dot: {
      height: 6,
      borderRadius: 3,
      backgroundColor: C.border,
    },
    dotActive: {
      backgroundColor: C.gradientTeal,
    },
  });
}

interface CarouselSlide {
  title: string;
  /**
   * A function form receives whether this slide is the one on screen, letting a
   * chart replay its entry animation when the user swipes to it.
   */
  content: React.ReactNode | ((active: boolean) => React.ReactNode);
}

function CarouselChartCard({ slides }: { slides: CarouselSlide[] }) {
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const isJumping = useRef(false);

  const extendedSlides = useMemo(
    () => [slides[slides.length - 1], ...slides, slides[0]],
    [slides]
  );

  useEffect(() => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ x: CAROUSEL_W, animated: false });
    }, 0);
  }, []);

  const handleMomentumScrollEnd = useCallback(
    (e: { nativeEvent: { contentOffset: { x: number } } }) => {
      if (isJumping.current) return;
      const rawIndex = Math.round(e.nativeEvent.contentOffset.x / CAROUSEL_W);

      if (rawIndex === 0) {
        isJumping.current = true;
        const jumpTo = slides.length;
        setActiveIndex(slides.length - 1);
        scrollRef.current?.scrollTo({ x: jumpTo * CAROUSEL_W, animated: false });
        setTimeout(() => { isJumping.current = false; }, 50);
      } else if (rawIndex === extendedSlides.length - 1) {
        isJumping.current = true;
        setActiveIndex(0);
        scrollRef.current?.scrollTo({ x: CAROUSEL_W, animated: false });
        setTimeout(() => { isJumping.current = false; }, 50);
      } else {
        setActiveIndex(rawIndex - 1);
      }
    },
    [slides.length, extendedSlides.length]
  );

  return (
    <View style={styles.carouselOuterWrapper}>
      <View style={styles.carouselCard}>
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            decelerationRate="fast"
            onMomentumScrollEnd={handleMomentumScrollEnd}
          >
            {extendedSlides.map((slide, i) => {
              // extendedSlides is [last, ...slides, first] for the wrap-around,
              // so shift by one to get the real slide this copy stands for.
              const realIndex = (i - 1 + slides.length) % slides.length;
              return (
                <View key={i} style={styles.carouselSlide}>
                  <Text style={styles.chartTitle}>{slide.title}</Text>
                  {typeof slide.content === 'function'
                    ? slide.content(realIndex === activeIndex)
                    : slide.content}
                </View>
              );
            })}
          </ScrollView>
      </View>
      <View style={styles.carouselDotsRow}>
        {slides.map((_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { width: i === activeIndex ? 18 : 6 },
              i === activeIndex ? styles.dotActive : null,
            ]}
          />
        ))}
      </View>
    </View>
  );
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
  const chartsOpacity = useRef(new Animated.Value(0)).current;
  const chartsTranslateY = useRef(new Animated.Value(18)).current;
  const calendarOpacity = useRef(new Animated.Value(0)).current;
  const calendarTranslateY = useRef(new Animated.Value(18)).current;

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
  const heroTranslateY = fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });

  const totalProfit = useMemo(() => calculateTotalProfit(bets), [bets]);
  const todayProfit = useMemo(() => getTodayProfit(bets), [bets]);
  const openWagers = useMemo(() => getOpenWagers(bets), [bets]);
  const potentialPayout = useMemo(() => getPotentialPayout(bets), [bets]);
  const roi = useMemo(() => calculateROI(bets), [bets]);
  const winRate = useMemo(() => calculateWinRate(bets), [bets]);
  const totalCount = useMemo(() => bets.length, [bets]);
  const profitOverTime = useMemo(() => getProfitOverTime(bets), [bets]);
  const leagueDistribution = useMemo(() => getDistribution(bets, b => b.league || b.sport || 'Other'), [bets]);
  const sportDistribution = useMemo(() => getDistribution(bets, b => b.sport || 'Other'), [bets]);
  const sportsbookDistribution = useMemo(() => getDistribution(bets, b => b.sportsbook || 'Other'), [bets]);

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    Animated.sequence([
      Animated.delay(200),
      Animated.parallel([
        Animated.timing(calendarOpacity, { toValue: 1, duration: 350, useNativeDriver: true }),
        Animated.timing(calendarTranslateY, { toValue: 0, duration: 350, useNativeDriver: true }),
      ]),
    ]).start();
    Animated.sequence([
      Animated.delay(360),
      Animated.parallel([
        Animated.timing(chartsOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(chartsTranslateY, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fmt = (amount: number, showSign = true) => {
    if (settings.trackingMode === 'units') {
      return formatUnits(amount, settings.unitSize);
    }
    if (!showSign) {
      return formatCurrencyAbs(amount);
    }
    return formatCurrency(amount);
  };

  // getBreakdown carries the record and stake behind each bar, which is what the
  // tap-to-inspect tooltip reports alongside the profit.
  // Not sliced here — the chart sorts the full set before taking its top bars,
  // so "most bets" doesn't rank only the most profitable handful.
  const toBarData = useCallback(
    (stats: ReturnType<typeof getBreakdown>) =>
      stats.map(s => ({
        label: s.key,
        value: s.profit,
        wins: s.wins,
        losses: s.losses,
        pushes: s.pushes,
        settled: s.settled,
        staked: s.staked,
      })),
    []
  );

  const inspectCategory = useCallback((kind: 'league' | 'sport' | 'sportsbook', value: string) => {
    router.push({ pathname: '/bets', params: { [kind]: value, n: String(Date.now()) } } as never);
  }, []);

  const leagueBarData = useMemo(
    () => toBarData(getBreakdown(bets, b => b.league || b.sport || 'Other')),
    [bets, toBarData]
  );

  const sportBarData = useMemo(
    () => toBarData(getBreakdown(bets, b => b.sport || 'Other')),
    [bets, toBarData]
  );

  const sportsbookBarData = useMemo(
    () => toBarData(getBreakdown(bets.filter(b => b.sportsbook), b => b.sportsbook as string)),
    [bets, toBarData]
  );

  const profitColor = totalProfit > 0 ? Colors.win : totalProfit < 0 ? Colors.loss : Colors.textMuted;

  const heroCard = (
    <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: heroTranslateY }] }}>
      <View style={styles.heroCard}>
      <LinearGradient
        colors={[Colors.cardLight, Colors.card]}
        style={styles.heroGradient}
      >
        <Text style={styles.heroSectionLabel}>All-Time Net</Text>
        <AnimatedNumber
          style={[styles.profitValue, { color: profitColor }]}
          value={totalProfit}
          format={(v) => fmt(v)}
        />

        <View style={styles.divider} />

        <View style={styles.metricsRow}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Today's Net</Text>
            <AnimatedNumber
              style={[styles.metricValue, { color: todayProfit > 0 ? Colors.win : todayProfit < 0 ? Colors.loss : Colors.textMuted }]}
              value={todayProfit}
              format={(v) => fmt(v)}
            />
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Open Wagers</Text>
            <AnimatedNumber
              style={styles.metricValueNeutral}
              value={openWagers}
              format={(v) => fmt(v, false)}
            />
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Potential</Text>
            <AnimatedNumber
              style={[styles.metricValue, { color: Colors.textPrimary }]}
              value={potentialPayout}
              format={(v) => fmt(v, false)}
            />
          </View>
        </View>
      </LinearGradient>
      </View>
    </Animated.View>
  );

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: true, headerTitle: () => <Image source={require('@/assets/images/wordmark.png')} style={{ height: 23, width: 120 }} resizeMode="contain" />, headerTitleAlign: 'left' }} />

      {bets.length === 0 ? (
        <View style={{ flex: 1 }}>
          <View style={styles.scrollContent}>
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
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {heroCard}

          <View style={styles.statsRow}>
            <StatCard label="Win %" value={winRate} format={(v) => `${v.toFixed(1)}%`} color={winRate >= 50 ? Colors.win : Colors.loss} staggerDelay={120} />
            <StatCard label="ROI" value={roi} format={(v) => `${v.toFixed(1)}%`} color={roi >= 0 ? Colors.win : Colors.loss} staggerDelay={190} />
            <StatCard label="Bets" value={totalCount} format={(v) => v.toLocaleString()} staggerDelay={260} />
          </View>

          <Animated.View style={{ opacity: calendarOpacity, transform: [{ translateY: calendarTranslateY }] }}>
            <ProfitCalendar
              bets={bets}
              trackingMode={settings.trackingMode}
              unitSize={settings.unitSize}
            />
          </Animated.View>

          <Animated.View style={{ opacity: chartsOpacity, transform: [{ translateY: chartsTranslateY }] }}>
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>Profit Over Time</Text>
            <View style={styles.chartCenter}>
              <LineChart data={profitOverTime} width={CHART_W} height={180} trackingMode={settings.trackingMode} unitSize={settings.unitSize} />
            </View>
          </View>

          <CarouselChartCard
            slides={[
              {
                title: 'Profit by League',
                content: (active: boolean) => (
                  <View style={styles.barChartMargin}>
                    <BarChart data={leagueBarData} width={CAROUSEL_CHART_W} height={BAR_CHART_H} trackingMode={settings.trackingMode} unitSize={settings.unitSize} active={active} onInspect={l => inspectCategory('league', l)} />
                  </View>
                ),
              },
              {
                title: 'Profit by Sport',
                content: (active: boolean) => (
                  <View style={styles.barChartMargin}>
                    <BarChart data={sportBarData} width={CAROUSEL_CHART_W} height={BAR_CHART_H} trackingMode={settings.trackingMode} unitSize={settings.unitSize} active={active} onInspect={s => inspectCategory('sport', s)} />
                  </View>
                ),
              },
              {
                title: 'Profit by Sportsbook',
                content: (active: boolean) => (
                  <View style={styles.barChartMargin}>
                    <BarChart data={sportsbookBarData} width={CAROUSEL_CHART_W} height={BAR_CHART_H} trackingMode={settings.trackingMode} unitSize={settings.unitSize} active={active} onInspect={b => inspectCategory('sportsbook', b)} />
                  </View>
                ),
              },
            ]}
          />

          <CarouselChartCard
            slides={[
              {
                title: 'League Distribution',
                content: (active: boolean) => <DonutChart data={leagueDistribution} size={180} active={active} trackingMode={settings.trackingMode} unitSize={settings.unitSize} onInspect={l => inspectCategory('league', l)} />,
              },
              {
                title: 'Sport Distribution',
                content: (active: boolean) => <DonutChart data={sportDistribution} size={180} active={active} trackingMode={settings.trackingMode} unitSize={settings.unitSize} onInspect={s => inspectCategory('sport', s)} />,
              },
              {
                title: 'Sportsbook Distribution',
                content: (active: boolean) => <DonutChart data={sportsbookDistribution} size={180} active={active} trackingMode={settings.trackingMode} unitSize={settings.unitSize} onInspect={b => inspectCategory('sportsbook', b)} />,
              },
            ]}
          />
          </Animated.View>

          <View style={styles.bottomSpacer} />
        </ScrollView>
      )}
    </View>
  );
}
