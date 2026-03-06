import React, { useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';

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

  const profitDisplay = trackingMode === 'dollars'
    ? formatCurrency(bet.profit)
    : formatUnits(bet.profit, unitSize);

  const d = new Date(bet.placedAt);
  const dateStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;

  const statusLabel = bet.result === 'pending' ? 'Open' : bet.result === 'win' ? 'Won' : bet.result === 'loss' ? 'Lost' : 'Pushed';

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
              <Text style={styles.stakeText} numberOfLines={1}>${bet.stakeAmount.toFixed(0)} to win ${toWin.toFixed(0)} ({formatOdds(bet.odds)})</Text>
              {bet.isFreeBet && (
                <View style={styles.freeBadge}>
                  <Text style={styles.freeBadgeText}>FREE</Text>
                </View>
              )}
              {bet.note ? (
                <View style={styles.noteBadge}>
                  <Text style={styles.noteBadgeText} numberOfLines={1}>{bet.note.toUpperCase()}</Text>
                </View>
              ) : null}
            </View>
            {bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0 ? (
              bet.parlayLegs.map((leg) => (
                <View key={leg.id} style={styles.legRow}>
                  <Text style={styles.teamText} numberOfLines={1}>
                    {leg.team}{leg.betType ? ` ${leg.betType}` : ''}
                  </Text>
                  <View style={[
                    styles.legStatusDot,
                    leg.status === 'win' ? styles.dotWin
                      : leg.status === 'loss' ? styles.dotLoss
                      : leg.status === 'push' ? styles.dotPush
                      : styles.dotOpen,
                  ]} />
                </View>
              ))
            ) : (
              <Text style={styles.teamText} numberOfLines={1}>
                {bet.team ?? bet.sport}{bet.betType ? ` ${bet.betType}` : ''}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.rightSection}>
          {bet.result !== 'pending' && (
            <Text style={[styles.profitText, { color: bet.profit >= 0 ? Colors.win : Colors.loss }]}>
              {profitDisplay}
            </Text>
          )}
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
  stakeText: {
    color: Colors.textSecondary,
    fontSize: 13,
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
  noteBadge: {
    backgroundColor: Colors.gradientPink,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    maxWidth: 120,
  },
  noteBadgeText: {
    color: Colors.black,
    fontSize: 9,
    fontWeight: '700' as const,
  },
  teamText: {
    color: Colors.white,
    fontSize: 13,
    flex: 1,
  },
  legRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
  },
  legStatusDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: 8,
  },
  dotWin: {
    backgroundColor: Colors.win,
  },
  dotLoss: {
    backgroundColor: Colors.loss,
  },
  dotPush: {
    backgroundColor: '#FBBF24',
  },
  dotOpen: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Colors.textMuted,
  },

  rightSection: {
    alignItems: 'flex-end',
    gap: 4,
    marginLeft: 8,
  },

  profitText: {
    fontSize: 15,
    fontWeight: '700' as const,
  },
});
