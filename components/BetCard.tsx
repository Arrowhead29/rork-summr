import React, { useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Colors, Shadows } from '@/constants/colors';
import { Bet, BetResult } from '@/types/bet';
import { formatOdds } from '@/utils/calculations';

interface BetCardProps {
  bet: Bet;
  trackingMode: 'dollars' | 'units';
  unitSize: number;
  onPress: () => void;
  onLongPress?: () => void;
  privacyMode?: boolean;
  reorderMode?: boolean;
  selectMode?: boolean;
  isSelected?: boolean;
}

function getCardTint(status: BetResult): string {
  switch (status) {
    case 'win': return 'rgba(0, 178, 169, 0.08)';
    case 'loss': return 'rgba(223, 28, 121, 0.08)';
    case 'push': return 'rgba(244, 123, 32, 0.08)';
    default: return Colors.card;
  }
}

function getCardBorderColor(status: BetResult): string {
  switch (status) {
    case 'win': return 'rgba(0, 178, 169, 0.30)';
    case 'loss': return 'rgba(223, 28, 121, 0.30)';
    case 'push': return 'rgba(244, 123, 32, 0.30)';
    default: return 'transparent';
  }
}

export default React.memo(function BetCard({ bet, onPress, onLongPress, privacyMode = false, reorderMode = false, selectMode = false, isSelected = false }: BetCardProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, tension: 100, friction: 10 }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 100, friction: 10 }).start();
  };

  const handlePress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  const handleLongPress = () => {
    if (onLongPress) {
      onLongPress();
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onPress();
    }
  };

  const d = new Date(bet.date);
  const dateStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;

  const statusLabel = bet.status === 'pending' ? 'Open' : bet.status === 'win' ? 'Won' : bet.status === 'loss' ? 'Lost' : 'Pushed';

  const toWin = bet.toWin;

  const fmt = (n: number | undefined | null) => {
    if (n == null || isNaN(n)) return '0.00';
    if (Number.isInteger(n)) {
      return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    }
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const cardBg = bet.status !== 'pending' ? getCardTint(bet.status) : Colors.card;
  const cardBorder = bet.status !== 'pending' ? getCardBorderColor(bet.status) : 'transparent';

  const statusColor = bet.status === 'win' ? Colors.win
    : bet.status === 'loss' ? Colors.loss
    : bet.status === 'push' ? Colors.push
    : Colors.textMuted;

  const selectBorderColor = isSelected ? Colors.gradientTeal : 'transparent';
  const selectBg = isSelected ? 'rgba(0,178,169,0.10)' : cardBg;

  return (
    <Pressable
      onPress={reorderMode ? undefined : handlePress}
      onLongPress={reorderMode ? undefined : handleLongPress}
      onPressIn={reorderMode ? undefined : handlePressIn}
      onPressOut={reorderMode ? undefined : handlePressOut}
      delayLongPress={500}
      testID={`bet-card-${bet.id}`}
    >
      <Animated.View style={[styles.card, { backgroundColor: selectMode ? selectBg : cardBg, borderColor: selectMode ? selectBorderColor : cardBorder, transform: [{ scale: scaleAnim }] }]}>
        <View style={styles.infoRow}>
          <Text style={styles.infoText}>{dateStr} - {bet.sportsbook ?? 'Unknown'}{bet.league ? ` - ${bet.league}` : ''}</Text>
          <View style={styles.infoRowRight}>
            {selectMode && (
              <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                {isSelected && <View style={styles.checkboxInner} />}
              </View>
            )}
            <Text style={[styles.statusLabel, { color: statusColor }]}>{statusLabel}</Text>
          </View>
        </View>
        <View style={styles.betInfo}>
          <View style={styles.topRow}>
            {bet.isFreeBet && (
              <View style={styles.freeBadge}>
                <Text style={styles.freeBadgeText}>FREE</Text>
              </View>
            )}
            {privacyMode ? (
              <Text style={styles.stakeText} numberOfLines={1}>{formatOdds(bet.odds)}</Text>
            ) : (
              <Text style={styles.stakeText} numberOfLines={1}>${fmt(bet.amount)} to win ${fmt(toWin)} ({formatOdds(bet.odds)})</Text>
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
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    ...Shadows.subtle,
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
  statusLabel: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 0.5,
    textTransform: 'uppercase' as const,
  },
  betInfo: {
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
    flex: 1,
  },
  freeBadge: {
    backgroundColor: Colors.gradientFuschia,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  freeBadgeText: {
    color: Colors.background,
    fontSize: 9,
    fontWeight: '700' as const,
  },
  noteBadge: {
    backgroundColor: Colors.gradientOrange,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    maxWidth: 120,
  },
  noteBadgeText: {
    color: Colors.background,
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
    backgroundColor: Colors.push,
  },
  dotOpen: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Colors.textMuted,
  },
  infoRowRight: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: Colors.textMuted,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  checkboxSelected: {
    borderColor: Colors.gradientTeal,
    backgroundColor: Colors.gradientTeal,
  },
  checkboxInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.background,
  },
});
