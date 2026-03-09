import React, { useMemo, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Animated, Dimensions } from 'react-native';
import { Stack, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BarChart2 } from 'lucide-react-native';

import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import {
  calculateTotalProfit,
  calculateROI,
  calculateWinRate,
  getProfitOverTime,
  getProfitBySport,
  getLeagueDistribution,
  formatCurrency,
  formatUnits,
} from '@/utils/calculations';
import StatCard from '@/components/StatCard';
import LineChart from '@/components/charts/LineChart';
import BarChart from '@/components/charts/BarChart';
import DonutChart from '@/components/charts/DonutChart';
import ProfitCalendar from '@/components/ProfitCalendar';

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
  const leagueDistribution = useMemo(() => getLeagueDistribution(bets), [bets]);

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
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

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Dashboard', headerShown: true }} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[styles.heroCard, { opacity: fadeAnim }]}>
          <LinearGradient
            colors={[Colors.cardLight, Colors.card]}
            style={styles.heroGradient}
          >
            <Text style={styles.heroLabel}>Total Profit</Text>
            <View style={styles.profitRow}>
              <Text style={[styles.profitValue, { color: isPositive ? Colors.win : Colors.loss }]}>
                {profitDisplay}
              </Text>
            </View>
            <View style={styles.heroSubRow}>
              <Text style={styles.heroSubText}>
                {settledCount} settled • {openCount} open
              </Text>
            </View>
          </LinearGradient>
        </Animated.View>

        <Animated.View style={[styles.statsRow, { opacity: fadeAnim }]}>
          <StatCard label="Win %" value={`${winRate.toFixed(1)}%`} color={winRate >= 50 ? Colors.win : Colors.loss} />
          <StatCard label="ROI" value={`${roi.toFixed(1)}%`} color={roi >= 0 ? Colors.win : Colors.loss} />
          <StatCard label="Bets" value={`${settledCount}`} />
        </Animated.View>

        {bets.length > 0 && (
          <>
            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>Daily P&L Calendar</Text>
              <ProfitCalendar
                bets={bets}
                trackingMode={settings.trackingMode}
                unitSize={settings.unitSize}
              />
            </View>

            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>Profit Over Time</Text>
              <LineChart data={profitOverTime} width={CHART_W} height={180} />
            </View>

            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>Profit by Sport</Text>
              <BarChart data={sportBarData} width={CHART_W} height={160} />
            </View>

            <View style={styles.chartCard}>
              <Text style={styles.chartTitle}>League Distribution</Text>
              <DonutChart data={leagueDistribution} size={180} />
            </View>
          </>
        )}

        {bets.length === 0 && (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <BarChart2 size={44} color={Colors.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>No bets yet</Text>
            <Text style={styles.emptySubtitle}>
              Tap the + button to add your first bet and start tracking your performance
            </Text>
          </View>
        )}

        <View style={styles.bottomSpacer} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: 16,
  },
  heroCard: {
    marginBottom: 12,
  },
  heroGradient: {
    borderRadius: 20,
    padding: 24,
  },
  heroLabel: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '500' as const,
    marginBottom: 6,
  },
  profitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  profitValue: {
    fontSize: 38,
    fontWeight: '800' as const,
    letterSpacing: -1,
  },
  heroSubRow: {
    marginTop: 10,
  },
  heroSubText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  chartCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 18,
    marginBottom: 12,
  },
  chartTitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600' as const,
    marginBottom: 14,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyIcon: {
    marginBottom: 16,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: 20,
    fontWeight: '700' as const,
    marginBottom: 8,
  },
  emptySubtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  bottomSpacer: {
    height: 40,
  },
});
