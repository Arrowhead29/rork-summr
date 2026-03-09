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
import { calculateToWin } from '@/utils/calculations';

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
  const betDate = new Date(bet.placedAt);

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
  const { bets, settings, updateBet } = useApp();
  const [statusFilter, setStatusFilter] = useState<BetResult | 'all'>('all');
  const [dateFilter, setDateFilter] = useState<DateRange>('all');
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
      (a, b) => new Date(b.placedAt).getTime() - new Date(a.placedAt).getTime()
    );
    if (statusFilter !== 'all') list = list.filter(b => b.result === statusFilter);
    list = list.filter(b => isInDateRange(b, dateFilter));
    if (leagueFilter !== 'all') {
      list = list.filter(b => (b.league || b.sport) === leagueFilter);
    }
    if (sportsbookFilter !== 'all') {
      list = list.filter(b => b.sportsbook === sportsbookFilter);
    }
    return list;
  }, [bets, statusFilter, dateFilter, leagueFilter, sportsbookFilter]);

  const profitStats = useMemo(() => {
    if (statusFilter === 'pending') {
      const openWagers = filteredBets.reduce((sum, b) => sum + b.stakeAmount, 0);
      const potentialPayout = filteredBets.reduce((sum, b) => sum + calculateToWin(b.odds, b.stakeAmount), 0);
      return { type: 'pending' as const, openWagers, potentialPayout, count: filteredBets.length };
    }
    const settled = filteredBets.filter(b => b.result !== 'pending');
    const pending = filteredBets.filter(b => b.result === 'pending');
    const totalProfit = settled.reduce((sum, b) => sum + b.profit, 0);
    const openWagers = statusFilter === 'all' ? pending.reduce((sum, b) => sum + b.stakeAmount, 0) : 0;
    return { type: 'settled' as const, totalProfit, count: filteredBets.length, openWagers: statusFilter === 'all' ? openWagers : null };
  }, [filteredBets, statusFilter]);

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

  const handleUpdateStatus = useCallback((id: string, result: BetResult) => {
    updateBet(id, { result });
  }, [updateBet]);

  const renderBet = useCallback(({ item }: { item: Bet }) => (
    <BetCard
      bet={item}
      trackingMode={settings.trackingMode}
      unitSize={settings.unitSize}
      onPress={() => handleBetPress(item)}
      onUpdateStatus={handleUpdateStatus}
    />
  ), [settings.trackingMode, settings.unitSize, handleBetPress, handleUpdateStatus]);

  const profitColor = useMemo(() => {
    if (profitStats.type === 'pending') return Colors.push;
    if (profitStats.totalProfit > 0) return Colors.win;
    if (profitStats.totalProfit < 0) return Colors.loss;
    return Colors.textMuted;
  }, [profitStats]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (statusFilter !== 'all') count++;
    if (dateFilter !== 'all') count++;
    if (leagueFilter !== 'all') count++;
    if (sportsbookFilter !== 'all') count++;
    return count;
  }, [statusFilter, dateFilter, leagueFilter, sportsbookFilter]);

  const ListHeader = useMemo(() => (
    <View>
      <View style={styles.profitCardWrap}>
        <LinearGradient colors={[Colors.cardLight, Colors.card]} style={styles.profitGradient}>
          {profitStats.type === 'pending' ? (
            <>
              <Text style={styles.heroLabel}>Open Bets</Text>
              <Text style={[styles.heroValue, { color: Colors.push }]}>
                ${fmtMoney(profitStats.openWagers)}
              </Text>
              <View style={styles.heroDivider} />
              <View style={styles.heroMetricsRow}>
                <View style={styles.heroMetricItem}>
                  <Text style={styles.heroMetricLabel}>Potential</Text>
                  <Text style={[styles.heroMetricValue, { color: Colors.textPrimary }]}>
                    +${fmtMoney(profitStats.potentialPayout)}
                  </Text>
                </View>
                <View style={styles.heroMetricDivider} />
                <View style={styles.heroMetricItem}>
                  <Text style={styles.heroMetricLabel}>Open Bets</Text>
                  <Text style={[styles.heroMetricValue, { color: Colors.textPrimary }]}>
                    {profitStats.count.toLocaleString()}
                  </Text>
                </View>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.heroLabel}>
                {statusFilter === 'all' ? 'All-Time Net' :
                 statusFilter === 'win' ? 'Total Winnings' :
                 statusFilter === 'loss' ? 'Total Losses' : 'Net Profit'}
              </Text>
              <Text style={[styles.heroValue, { color: profitColor }]}>
                {formatAmount(profitStats.totalProfit)}
              </Text>
              <View style={styles.heroDivider} />
              <View style={styles.heroMetricsRow}>
                {statusFilter === 'all' && profitStats.openWagers !== null && (
                  <>
                    <View style={styles.heroMetricItem}>
                      <Text style={styles.heroMetricLabel}>Open Wagers</Text>
                      <Text style={[styles.heroMetricValue, { color: Colors.push }]}>
                        ${fmtMoney(profitStats.openWagers)}
                      </Text>
                    </View>
                    <View style={styles.heroMetricDivider} />
                  </>
                )}
                <View style={styles.heroMetricItem}>
                  <Text style={styles.heroMetricLabel}>Bets</Text>
                  <Text style={[styles.heroMetricValue, { color: Colors.textPrimary }]}>
                    {profitStats.count.toLocaleString()}
                  </Text>
                </View>
              </View>
            </>
          )}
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
  ), [profitStats, profitColor, statusFilter, formatAmount, filtersExpanded, activeFilterCount, handleStatusFilter, handleDateFilter, handleLeagueFilter, handleSportsbookFilter, availableLeagues, availableSportsbooks, dateFilter, leagueFilter, sportsbookFilter]);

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
    marginBottom: 4,
  },
  profitGradient: {
    borderRadius: 20,
    padding: 16,
  },
  heroLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '500' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  heroValue: {
    fontSize: 32,
    fontWeight: '800' as const,
    letterSpacing: -1,
    marginBottom: 2,
  },
  heroDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 12,
  },
  heroMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroMetricItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  heroMetricDivider: {
    width: 1,
    height: 28,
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
    paddingTop: 8,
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
