import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { Stack, router } from 'expo-router';
import { ClipboardList } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { Bet, BetResult } from '@/types/bet';
import BetCard from '@/components/BetCard';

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
