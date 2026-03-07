import React, { useMemo, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Animated } from 'react-native';
import { Stack, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { TrendingUp, TrendingDown } from 'lucide-react-native';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import {
  calculateTotalProfit,
  calculateROI,
  calculateWinRate,
  getProfitOverTime,
  getProfitBySport,
  getBetTypeDistribution,
  formatCurrency,
  formatUnits,
} from '@/utils/calculations';
import StatCard from '@/components/StatCard';
import LineChart from '@/components/charts/LineChart';
import BarChart from '@/components/charts/BarChart';
import DonutChart from '@/components/charts/DonutChart';
import AppBackground from '@/components/AppBackground';
import GlassCard from '@/components/GlassCard';
import { Dimensions } from 'react-native';

const { width: SCREEN_W } = Dimensions.get('window');
const CHART_W = SCREEN_W - 48;

export default function DashboardScreen() {
  const { bets, settings, isLoading } = useApp();
  useEffect(() => {
    if (!isLoading && !settings.onboardingComplete) {
      router.replace('/onboarding');
    }
  }, [isLoading, settings.onboardingComplete]);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const totalProfit = useMemo(() => calculateTotalProfit(bets), [bets]);
  const roi = useMemo(() => calculateROI(bets), [bets]);
  const winRate = useMemo(() => calculateWinRate(bets), [bets]);
  const settledCount = useMemo(() => bets.filter(b => b.result !== 'pending').length, [bets]);
  const openCount = useMemo(() => bets.filter(b => b.result === 'pending').length, [bets]);
  const profitOverTime = useMemo(() => getProfitOverTime(bets), [bets]);
  const profitBySport = useMemo(() => getProfitBySport(bets), [bets]);
  const betTypeDistribution = useMemo(() => getBetTypeDistribution(bets), [bets]);

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const profitDisplay = settings.trackingMode === 'dollars'
    ? formatCurrency(totalProfit)
    : formatUnits(totalProfit, settings.unitSize);

  const sportBarData = useMemo(
    () => profitBySport.slice(0, 6).map(s => ({ label: s.sport, value: s.profit })),
    [profitBySport]
  );

  const isPositive = totalProfit >= 0;
  const profitTint = isPositive ? 'rgba(63, 233, 151, 0.14)' : 'rgba(255, 107, 107, 0.14)';

  return (
    <AppBackground>
      <Stack.Screen options={{ title: 'Dashboard', headerShown: true }} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={{ opacity: fadeAnim }}>
          <GlassCard style={styles.heroCard} tintColor={profitTint}>
            <LinearGradient
              colors={[
                isPositive ? 'rgba(63, 233, 151, 0.10)' : 'rgba(255, 107, 107, 0.10)',
                'transparent',
              ]}
              style={StyleSheet.absoluteFill}
            />
            <Text style={styles.heroLabel}>Total Profit</Text>
            <View style={styles.profitRow}>
              {isPositive ? (
                <TrendingUp size={30} color={Colors.win} />
              ) : (
                <TrendingDown size={30} color={Colors.loss} />
              )}
              <Text style={[styles.profitValue, { color: isPositive ? Colors.win : Colors.loss }]}>
                {profitDisplay}
              </Text>
            </View>
            <View style={styles.heroSubRow}>
              <Text style={styles.heroSubText}>
                {settledCount} settled · {openCount} open
              </Text>
            </View>
          </GlassCard>
        </Animated.View>

        <Animated.View style={[styles.statsRow, { opacity: fadeAnim }]}>
          <StatCard label="Win %" value={`${winRate.toFixed(1)}%`} color={winRate >= 50 ? Colors.win : Colors.loss} />
          <StatCard label="ROI" value={`${roi.toFixed(1)}%`} color={roi >= 0 ? Colors.win : Colors.loss} />
          <StatCard label="Bets" value={`${settledCount}`} />
        </Animated.View>

        {bets.length > 0 && (
          <>
            <GlassCard style={styles.chartCard}>
              <Text style={styles.chartTitle}>Profit Over Time</Text>
              <LineChart data={profitOverTime} width={CHART_W} height={180} />
            </GlassCard>

            <GlassCard style={styles.chartCard}>
              <Text style={styles.chartTitle}>Profit by Sport</Text>
              <BarChart data={sportBarData} width={CHART_W} height={160} />
            </GlassCard>

            <GlassCard style={styles.chartCard}>
              <Text style={styles.chartTitle}>Bet Type Distribution</Text>
              <DonutChart data={betTypeDistribution} size={180} />
            </GlassCard>
          </>
        )}

        {bets.length === 0 && (
          <GlassCard style={styles.emptyCard}>
            <Text style={styles.emptyEmoji}>📊</Text>
            <Text style={styles.emptyTitle}>No bets yet</Text>
            <Text style={styles.emptySubtitle}>
              Tap the + button to add your first bet and start tracking your performance
            </Text>
          </GlassCard>
        )}

        <View style={styles.bottomSpacer} />
      </ScrollView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
  },
  heroCard: {
    padding: 24,
    marginBottom: 12,
    borderRadius: 24,
  },
  heroLabel: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '500' as const,
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  profitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  profitValue: {
    fontSize: 40,
    fontWeight: '800' as const,
    letterSpacing: -1.5,
  },
  heroSubRow: {
    marginTop: 12,
  },
  heroSubText: {
    color: Colors.textMuted,
    fontSize: 13,
    letterSpacing: 0.2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  chartCard: {
    padding: 18,
    marginBottom: 12,
    borderRadius: 22,
  },
  chartTitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600' as const,
    marginBottom: 14,
    letterSpacing: 0.2,
  },
  emptyCard: {
    padding: 48,
    borderRadius: 24,
    alignItems: 'center',
    marginTop: 20,
    gap: 12,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 4,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: 20,
    fontWeight: '700' as const,
  },
  emptySubtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  bottomSpacer: {
    height: 100,
  },
});
