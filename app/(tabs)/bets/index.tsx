import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { Stack, router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { Bet, BetResult } from '@/types/bet';
import BetCard from '@/components/BetCard';
import AppBackground from '@/components/AppBackground';
import GlassCard from '@/components/GlassCard';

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
    <AppBackground>
      <Stack.Screen options={{ title: 'History', headerShown: true }} />

      <View style={styles.filterRow}>
        {FILTERS.map(f => {
          const isActive = filter === f.value;
          const activeTint =
            f.value === 'win' ? 'rgba(63, 233, 151, 0.22)' :
            f.value === 'loss' ? 'rgba(255, 107, 107, 0.22)' :
            f.value === 'push' ? 'rgba(251, 191, 36, 0.22)' :
            f.value === 'pending' ? 'rgba(100, 116, 139, 0.22)' :
            'rgba(255, 138, 80, 0.22)';

          return (
            <Pressable
              key={f.value}
              onPress={() => handleFilterChange(f.value)}
            >
              <GlassCard
                style={[styles.filterChip]}
                tintColor={isActive ? activeTint : undefined}
              >
                <Text style={[styles.filterText, isActive && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </GlassCard>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={filteredBets}
        keyExtractor={item => item.id}
        renderItem={renderBet}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <GlassCard style={styles.emptyCard}>
            <Text style={styles.emptyEmoji}>📋</Text>
            <Text style={styles.emptyTitle}>
              {filter === 'all' ? 'No bets yet' : `No ${filter} bets`}
            </Text>
            <Text style={styles.emptySubtitle}>
              {filter === 'all'
                ? 'Add your first bet to get started'
                : 'Try changing the filter'}
            </Text>
          </GlassCard>
        }
      />
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  filterText: {
    color: Colors.textMuted,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  filterTextActive: {
    color: Colors.textPrimary,
  },
  listContent: {
    padding: 16,
    paddingTop: 4,
    paddingBottom: 100,
  },
  emptyCard: {
    padding: 48,
    borderRadius: 24,
    alignItems: 'center',
    gap: 10,
    marginTop: 40,
  },
  emptyEmoji: {
    fontSize: 40,
    marginBottom: 4,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontWeight: '700' as const,
  },
  emptySubtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
});
