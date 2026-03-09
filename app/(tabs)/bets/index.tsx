import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { Stack, router } from 'expo-router';
import { ClipboardList } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { Bet, BetResult } from '@/types/bet';
import BetCard from '@/components/BetCard';
import { calculateToWin } from '@/utils/calculations';

function fmtMoney(amount: number): string {
  return Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const FILTERS: { label: string; value: BetResult | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Open', value: 'pending' },
  { label: 'Won', value: 'win' },
  { label: 'Lost', value: 'loss' },
  { label: 'Pushed', value: 'push' },
];

export default function HistoryScreen() {
  const { bets, settings, updateBet } = useApp();
  const [filter, setFilter] = useState<BetResult | 'all'>('all');

  const filteredBets = useMemo(() => {
    const sorted = [...bets].sort(
      (a, b) => new Date(b.placedAt).getTime() - new Date(a.placedAt).getTime()
    );
    if (filter === 'all') return sorted;
    return sorted.filter(b => b.result === filter);
  }, [bets, filter]);

  const profitStats = useMemo(() => {
    if (filter === 'pending') {
      const openWagers = filteredBets.reduce((sum, b) => sum + b.stakeAmount, 0);
      const potentialPayout = filteredBets.reduce((sum, b) => sum + calculateToWin(b.odds, b.stakeAmount), 0);
      return { type: 'pending' as const, openWagers, potentialPayout, count: filteredBets.length };
    }
    const settled = filteredBets.filter(b => b.result !== 'pending');
    const pending = filteredBets.filter(b => b.result === 'pending');
    const totalProfit = settled.reduce((sum, b) => sum + b.profit, 0);
    const openWagers = filter === 'all' ? pending.reduce((sum, b) => sum + b.stakeAmount, 0) : 0;
    return { type: 'settled' as const, totalProfit, count: filteredBets.length, openWagers: filter === 'all' ? openWagers : null };
  }, [filteredBets, filter]);

  const formatAmount = useCallback((amount: number) => {
    if (settings.trackingMode === 'units') {
      const unitSize = settings.unitSize ?? 25;
      const units = unitSize > 0 ? amount / unitSize : 0;
      const sign = units >= 0 ? '+' : '';
      return `${sign}${units.toFixed(2)}u`;
    }
    const sign = amount >= 0 ? '+' : '-';
    return `${sign}${fmtMoney(amount)}`;
  }, [settings.trackingMode, settings.unitSize]);

  const handleBetPress = useCallback((bet: Bet) => {
    router.push({ pathname: '/bet-detail', params: { id: bet.id } });
  }, []);

  const handleFilterChange = useCallback((value: BetResult | 'all') => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFilter(value);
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

  const ListHeader = useMemo(() => (
    <View style={styles.profitCard}>
      {profitStats.type === 'pending' ? (
        <View style={styles.profitRow}>
          <View style={styles.profitItem}>
            <Text style={styles.profitItemLabel}>Open Wagers</Text>
            <Text style={[styles.profitItemValue, { color: Colors.push }]}>
              ${fmtMoney(profitStats.openWagers)}
            </Text>
          </View>
          <View style={styles.profitDividerV} />
          <View style={styles.profitItem}>
            <Text style={styles.profitItemLabel}>Potential Payout</Text>
            <Text style={[styles.profitItemValue, { color: Colors.win }]}>
              +${fmtMoney(profitStats.potentialPayout)}
            </Text>
          </View>
          <View style={styles.profitDividerV} />
          <View style={styles.profitItem}>
            <Text style={styles.profitItemLabel}>Open Bets</Text>
            <Text style={[styles.profitItemValue, { color: Colors.textPrimary }]}>
              {profitStats.count.toLocaleString()}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.profitRow}>
          <View style={styles.profitItem}>
            <Text style={styles.profitItemLabel}>
              {filter === 'all' ? 'All-Time Profit' :
               filter === 'win' ? 'Total Winnings' :
               filter === 'loss' ? 'Total Losses' : 'Net Profit'}
            </Text>
            <Text style={[styles.profitMainValue, { color: profitColor }]}>
              {formatAmount(profitStats.totalProfit)}
            </Text>
          </View>
          {filter === 'all' && profitStats.openWagers !== null && (
            <>
              <View style={styles.profitDividerV} />
              <View style={styles.profitItem}>
                <Text style={styles.profitItemLabel}>Open Wagers</Text>
                <Text style={[styles.profitItemValue, { color: Colors.push }]}>
                  ${fmtMoney(profitStats.openWagers)}
                </Text>
              </View>
            </>
          )}
          <View style={styles.profitDividerV} />
          <View style={styles.profitItem}>
            <Text style={styles.profitItemLabel}>Bets</Text>
            <Text style={[styles.profitItemValue, { color: Colors.textPrimary }]}>
              {profitStats.count.toLocaleString()}
            </Text>
          </View>
        </View>
      )}
    </View>
  ), [profitStats, profitColor, filter, formatAmount]);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Bets', headerShown: true }} />

      <View style={styles.filterRow}>
        {FILTERS.map(f => (
          <Pressable
            key={f.value}
            style={[styles.filterChip, filter === f.value && styles.filterChipActive]}
            onPress={() => handleFilterChange(f.value)}
          >
            <Text style={[styles.filterText, filter === f.value && styles.filterTextActive]}>
              {f.label}
            </Text>
          </Pressable>
        ))}
      </View>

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
            <Text style={styles.emptyTitle}>
              {filter === 'all' ? 'No bets yet' : `No ${filter} bets`}
            </Text>
            <Text style={styles.emptySubtitle}>
              {filter === 'all'
                ? 'Add your first bet to get started'
                : 'Try changing the filter'}
            </Text>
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
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: Colors.card,
  },
  filterChipActive: {
    backgroundColor: Colors.gradientPink,
  },
  filterText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  filterTextActive: {
    color: Colors.white,
  },
  profitCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    marginBottom: 12,
    paddingVertical: 16,
    paddingHorizontal: 12,
  },
  profitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  profitItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  profitDividerV: {
    width: 1,
    height: 36,
    backgroundColor: Colors.border,
  },
  profitItemLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '500' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  profitItemValue: {
    fontSize: 18,
    fontWeight: '700' as const,
  },
  profitMainValue: {
    fontSize: 22,
    fontWeight: '800' as const,
    letterSpacing: -0.5,
  },
  listContent: {
    padding: 16,
    paddingTop: 4,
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
