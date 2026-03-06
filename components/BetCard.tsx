import React, { useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { Bet } from '@/types/bet';

import { formatCurrency, formatUnits, formatOdds, calculateToWin } from '@/utils/calculations';

interface BetCardProps {
  bet: Bet;
  trackingMode: 'dollars' | 'units';
  unitSize: number;
  onPress: () => void;
}

export default React.memo(function BetCard({ bet, trackingMode, unitSize, onPress }: BetCardProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, tension: 100, friction: 10 }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 100, friction: 10 }).start();
  };

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  const resultColor = {
    win: Colors.win,
    loss: Colors.loss,
    push: Colors.push,
    pending: Colors.pending,
  }[bet.result];

  const resultBg = {
    win: Colors.winBg,
    loss: Colors.lossBg,
    push: Colors.pushBg,
    pending: Colors.pendingBg,
  }[bet.result];

  const profitDisplay = trackingMode === 'dollars'
    ? formatCurrency(bet.profit)
    : formatUnits(bet.profit, unitSize);

  const d = new Date(bet.placedAt);
  const dateStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;

  const statusLabel = bet.result === 'pending' ? 'Pending' : bet.result === 'win' ? 'Won' : bet.result === 'loss' ? 'Lost' : 'Push';
  const toWin = calculateToWin(bet.odds, bet.stakeAmount);

  return (
    <Pressable onPress={handlePress} onPressIn={handlePressIn} onPressOut={handlePressOut} testID={`bet-card-${bet.id}`}>
      <Animated.View style={[styles.card, { transform: [{ scale: scaleAnim }] }]}>
        <View style={styles.infoRow}>
          <Text style={styles.infoText}>{dateStr} - {bet.sportsbook ?? 'Unknown'}</Text>
          <Text style={styles.infoText}>{statusLabel}</Text>
        </View>
        <View style={styles.mainRow}>
        <View style={styles.leftSection}>
          <View style={styles.betInfo}>
            <View style={styles.topRow}>
              <Text style={styles.betType} numberOfLines={1}>${bet.stakeAmount.toFixed(0)} to win ${toWin.toFixed(0)}</Text>
              {bet.isFreeBet && (
                <View style={styles.freeBadge}>
                  <Text style={styles.freeBadgeText}>FREE</Text>
                </View>
              )}
              {bet.isParlay && (
                <View style={styles.parlayBadge}>
                  <Text style={styles.parlayBadgeText}>PARLAY</Text>
                </View>
              )}
            </View>
            <Text style={styles.teamText} numberOfLines={1}>
              {bet.team ?? bet.sport}{bet.betType ? ` ${bet.betType}` : ''}
            </Text>
            <View style={styles.metaRow}>
              <Text style={styles.metaText}>{formatOdds(bet.odds)}</Text>
              <Text style={styles.metaText}>•</Text>
              <Text style={styles.metaText}>${bet.stakeAmount.toFixed(0)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.rightSection}>
          <View style={[styles.resultBadge, { backgroundColor: resultBg }]}>
            <Text style={[styles.resultText, { color: resultColor }]}>
              {bet.result === 'pending' ? 'PEND' : bet.result.toUpperCase()}
            </Text>
          </View>
          {bet.result !== 'pending' && (
            <Text style={[styles.profitText, { color: bet.profit >= 0 ? Colors.win : Colors.loss }]}>
              {profitDisplay}
            </Text>
          )}
          <ChevronRight size={16} color={Colors.textMuted} />
        </View>
        </View>
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  infoText: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '500' as const,
  },
  mainRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  betInfo: {
    flex: 1,
    gap: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  betType: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600' as const,
  },
  freeBadge: {
    backgroundColor: Colors.gradientYellow,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  freeBadgeText: {
    color: Colors.black,
    fontSize: 9,
    fontWeight: '700' as const,
  },
  parlayBadge: {
    backgroundColor: Colors.gradientPink,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  parlayBadgeText: {
    color: Colors.white,
    fontSize: 9,
    fontWeight: '700' as const,
  },
  teamText: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    color: Colors.textMuted,
    fontSize: 11,
  },
  rightSection: {
    alignItems: 'flex-end',
    gap: 4,
    marginLeft: 8,
  },
  resultBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  resultText: {
    fontSize: 10,
    fontWeight: '700' as const,
  },
  profitText: {
    fontSize: 15,
    fontWeight: '700' as const,
  },
});
