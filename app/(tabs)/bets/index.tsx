import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router } from 'expo-router';
import { ClipboardList, SlidersHorizontal, ChevronDown } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { Bet, BetResult } from '@/types/bet';
import BetCard from '@/components/BetCard';

function fmtMoney(amount: number): string {
  return Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type DateRange = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'year';

const STATUS_FILTERS: { label: string; value: BetResult | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Open', value: 'pending' },
  { label: 'Won', value: 'win' },
  { label: 'Lost', value: 'loss' },
  { label: 'Pushed', value: 'push' },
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
  if (range === 'week') {
    const cutoff = new Date(now);
    cutoff.setDate(now.getDate() - 7);
    return betDate >= cutoff;
  }
  if (range === 'month') {
    const cutoff = new Date(now);
    cutoff.setDate(now.getDate() - 30);
    return betDate >= cutoff;
  }
  if (range === 'year') {
    const cutoff = new Date(now);
    cutoff.setFullYear(now.getFullYear() - 1);
    return betDate >= cutoff;
  }
  return true;
}

export default function BetsScreen() {
  const { bets, settings, updateBet, deleteBet } = useApp();
  const [statusFilter, setStatusFilter] = useState<BetResult | 'all'>('all');
  const [dateFilter, setDateFilter] = useState<DateRange>('today');
  const [leagueFilter, setLeagueFilter] = useState<string>('all');
  const [sportsbookFilter, setSportsbookFilter] = useState<string>('all');
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  const availableLeagues = useMemo(() => {
    const set = new Set<string>();
    bets.forEach(b => {
      const l = b.league || b.sport;
      if (l) set.add(l);
    });
    return Array.from(set).sort();
  }, [bets]);

  const availableSportsbooks = useMemo(() => {
    const set = new Set<string>();
    bets.forEach(b => {
      if (b.sportsbook) set.add(b.sportsbook);
    });
    return Array.from(set).sort();
  }, [bets]);

  const filteredBets = useMemo(() => {
    let list = [...bets].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    if (statusFilter !== 'all') list = list.filter(b => b.status === statusFilter);
    list = list.filter(b => isInDateRange(b, dateFilter));
    if (leagueFilter !== 'all') {
      list = list.filter(b => (b.league || b.sport) === leagueFilter);
    }
    if (sportsbookFilter !== 'all') {
      list = list.filter(b => b.sportsbook === sportsbookFilter);
    }
    return list;
  }, [bets, statusFilter, dateFilter, leagueFilter, sportsbookFilter]);

  const cardStats = useMemo(() => {
    const allSettled = bets.filter(b => b.status !== 'pending');
    const allTimeProfit = allSettled.reduce((sum, b) => sum + b.profit, 0);

    const now = new Date();
    const todaySettled = allSettled.filter(b => new Date(b.date).toDateString() === now.toDateString());
    const todayProfit = todaySettled.reduce((sum, b) => sum + b.profit, 0);

    const filteredSettled = filteredBets.filter(b => b.status !== 'pending');
    const periodProfit = filteredSettled.reduce((sum, b) => sum + b.profit, 0);

    const datePending = bets.filter(b => b.status === 'pending' && isInDateRange(b, dateFilter));
    const openWagers = datePending.filter(b => !b.isFreeBet).reduce((sum, b) => sum + b.amount, 0);
    const potentialPayout = datePending.reduce((sum, b) => sum + b.toWin, 0);

    return { allTimeProfit, todayProfit, periodProfit, openWagers, potentialPayout };
  }, [bets, filteredBets, dateFilter]);

  const periodLabel = useMemo(() => {
    switch (dateFilter) {
      case 'today': return "Today's Net";
      case 'yesterday': return "Yesterday's Net";
      case 'week': return "Week's Net";
      case 'month': return "Month's Net";
      case 'year': return "Year's Net";
      default: return "Today's Net";
    }
  }, [dateFilter]);

  const formatAmount = useCallback((amount: number) => {
    if (settings.trackingMode === 'units') {
      const unitSize = settings.unitSize ?? 25;
      const units = unitSize > 0 ? amount / unitSize : 0;
      const sign = units >= 0 ? '+' : '';
      return `${sign}${units.toFixed(2)}u`;
    }
    const sign = amount >= 0 ? '+' : '-';
    return `${sign}$${fmtMoney(amount)}`;
  }, [settings.trackingMode, settings.unitSize]);

  const formatAmountAbs = useCallback((amount: number) => {
    if (settings.trackingMode === 'units') {
      const unitSize = settings.unitSize ?? 25;
      const units = unitSize > 0 ? Math.abs(amount) / unitSize : 0;
      return `${units.toFixed(2)}u`;
    }
    return `$${fmtMoney(Math.abs(amount))}`;
  }, [settings.trackingMode, settings.unitSize]);

  const handleBetPress = useCallback((bet: Bet) => {
    router.push({ pathname: '/bet-detail', params: { id: bet.id } });
  }, []);

  const handleStatusFilter = useCallback((value: BetResult | 'all') => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStatusFilter(value);
  }, []);

  const handleDateFilter = useCallback((value: DateRange) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDateFilter(value);
  }, []);

  const handleLeagueFilter = useCallback((value: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLeagueFilter(value);
  }, []);

  const handleSportsbookFilter = useCallback((value: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSportsbookFilter(value);
  }, []);

  const handleUpdateStatus = useCallback((id: string, status: BetResult) => {
    updateBet(id, { status });
  }, [updateBet]);

  const handleDeleteBet = useCallback((id: string) => {
    deleteBet(id);
  }, [deleteBet]);

  const renderBet = useCallback(({ item }: { item: Bet }) => (
    <BetCard
      bet={item}
      trackingMode={settings.trackingMode}
      unitSize={settings.unitSize}
      onPress={() => handleBetPress(item)}
      onUpdateStatus={handleUpdateStatus}
      onDelete={handleDeleteBet}
    />
  ), [settings.trackingMode, settings.unitSize, handleBetPress, handleUpdateStatus, handleDeleteBet]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (statusFilter !== 'all') count++;
    if (dateFilter !== 'all') count++;
    if (leagueFilter !== 'all') count++;
    if (sportsbookFilter !== 'all') count++;
    return count;
  }, [statusFilter, dateFilter, leagueFilter, sportsbookFilter]);

  const allTimeProfitColor = cardStats.allTimeProfit > 0 ? Colors.win : cardStats.allTimeProfit < 0 ? Colors.loss : Colors.textMuted;
  const displayedPeriodProfit = dateFilter === 'all' ? cardStats.todayProfit : cardStats.periodProfit;
  const periodProfitColor = displayedPeriodProfit > 0 ? Colors.win : displayedPeriodProfit < 0 ? Colors.loss : Colors.textMuted;

  const ListHeader = useMemo(() => (
    <View>
      <View style={styles.profitCardWrap}>
        <LinearGradient colors={[Colors.cardLight, Colors.card]} style={styles.profitGradient}>
          <Text style={styles.heroLabel}>All-Time Net</Text>
          <Text style={[styles.heroValue, { color: allTimeProfitColor }]}>
            {formatAmount(cardStats.allTimeProfit)}
          </Text>
          <View style={styles.heroDivider} />
          <View style={styles.heroMetricsRow}>
            <View style={styles.heroMetricItem}>
              <Text style={styles.heroMetricLabel}>{periodLabel}</Text>
              <Text style={[styles.heroMetricValue, { color: periodProfitColor }]}>
                {formatAmount(displayedPeriodProfit)}
              </Text>
            </View>
            <View style={styles.heroMetricDivider} />
            <View style={styles.heroMetricItem}>
              <Text style={styles.heroMetricLabel}>Open Wagers</Text>
              <Text style={[styles.heroMetricValue, { color: Colors.textPrimary }]}>
                {formatAmountAbs(cardStats.openWagers)}
              </Text>
            </View>
            <View style={styles.heroMetricDivider} />
            <View style={styles.heroMetricItem}>
              <Text style={styles.heroMetricLabel}>Potential</Text>
              <Text style={[styles.heroMetricValue, { color: Colors.textPrimary }]}>
                {formatAmountAbs(cardStats.potentialPayout)}
              </Text>
            </View>
          </View>
        </LinearGradient>
      </View>

      <Pressable
        style={styles.filtersToggle}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setFiltersExpanded(e => !e);
        }}
        testID="filters-toggle"
      >
        <SlidersHorizontal size={14} color={activeFilterCount > 0 ? Colors.gradientPink : Colors.textSecondary} />
        <Text style={[styles.filtersToggleText, activeFilterCount > 0 && styles.filtersToggleTextActive]}>
          Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </Text>
        <ChevronDown
          size={14}
          color={activeFilterCount > 0 ? Colors.gradientPink : Colors.textSecondary}
          style={{ transform: [{ rotate: filtersExpanded ? '180deg' : '0deg' }] }}
        />
      </Pressable>

      {filtersExpanded && (
        <View style={styles.filtersContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {DATE_FILTERS.map(f => (
              <Pressable
                key={f.value}
                style={[styles.filterChip, dateFilter === f.value && styles.filterChipActive]}
                onPress={() => handleDateFilter(f.value)}
              >
                <Text style={[styles.filterText, dateFilter === f.value && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            ))}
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
                <Text style={[styles.filterText, leagueFilter === 'all' && styles.filterTextActive]}>
                  All
                </Text>
              </Pressable>
              {availableLeagues.map(l => (
                <Pressable
                  key={l}
                  style={[styles.filterChip, leagueFilter === l && styles.filterChipActive]}
                  onPress={() => handleLeagueFilter(l)}
                >
                  <Text style={[styles.filterText, leagueFilter === l && styles.filterTextActive]}>
                    {l}
                  </Text>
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
                <Text style={[styles.filterText, sportsbookFilter === 'all' && styles.filterTextActive]}>
                  All
                </Text>
              </Pressable>
              {availableSportsbooks.map(s => (
                <Pressable
                  key={s}
                  style={[styles.filterChip, sportsbookFilter === s && styles.filterChipActive]}
                  onPress={() => handleSportsbookFilter(s)}
                >
                  <Text style={[styles.filterText, sportsbookFilter === s && styles.filterTextActive]}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  ), [cardStats, allTimeProfitColor, periodProfitColor, periodLabel, displayedPeriodProfit, formatAmount, formatAmountAbs, filtersExpanded, activeFilterCount, handleStatusFilter, handleDateFilter, handleLeagueFilter, handleSportsbookFilter, availableLeagues, availableSportsbooks, dateFilter, leagueFilter, sportsbookFilter, statusFilter]);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Bets', headerShown: true }} />

      <FlatList
        data={filteredBets}
        keyExtractor={item => item.id}
        renderItem={renderBet}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <ClipboardList size={36} color={Colors.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>No bets found</Text>
            <Text style={styles.emptySubtitle}>Try adjusting your filters</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  filtersToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    paddingVertical: 8,
    marginBottom: 4,
  },
  filtersToggleText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600' as const,
    flex: 1,
  },
  filtersToggleTextActive: {
    color: Colors.gradientPink,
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
    backgroundColor: Colors.card,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  filterChipActive: {
    borderColor: Colors.gradientPink,
    backgroundColor: Colors.cardLight,
  },
  filterText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600' as const,
  },
  filterTextActive: {
    color: Colors.textPrimary,
  },
  profitCardWrap: {
    marginBottom: 12,
  },
  profitGradient: {
    borderRadius: 20,
    padding: 20,
  },
  heroLabel: {
    color: Colors.textMuted,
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
    backgroundColor: Colors.border,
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
    backgroundColor: Colors.border,
  },
  heroMetricLabel: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '500' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  heroMetricValue: {
    fontSize: 15,
    fontWeight: '700' as const,
  },
  listContent: {
    padding: 16,
    paddingTop: 16,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    marginBottom: 12,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontWeight: '700' as const,
    marginBottom: 6,
  },
  emptySubtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
});
