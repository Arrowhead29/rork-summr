import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Alert, Modal } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { Bet, BetResult } from '@/types/bet';
import { router } from 'expo-router';
import { formatOdds } from '@/utils/calculations';
import { Pencil, Trash2, Circle, Trophy, TrendingDown, Minus, X } from 'lucide-react-native';

interface BetCardProps {
  bet: Bet;
  trackingMode: 'dollars' | 'units';
  unitSize: number;
  onPress: () => void;
  onUpdateStatus?: (id: string, result: BetResult) => void;
  onDelete?: (id: string) => void;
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

export default React.memo(function BetCard({ bet, onPress, onUpdateStatus, onDelete }: BetCardProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const [actionSheetVisible, setActionSheetVisible] = useState(false);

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
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setActionSheetVisible(true);
  };

  const handleEdit = () => {
    setActionSheetVisible(false);
    setTimeout(() => {
      router.push({ pathname: '/edit-bet', params: { id: bet.id } });
    }, 200);
  };

  const handleDelete = () => {
    setActionSheetVisible(false);
    setTimeout(() => {
      Alert.alert('Delete Bet', 'Are you sure you want to delete this bet?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete?.(bet.id) },
      ]);
    }, 200);
  };

  const handleStatusSelect = (status: BetResult) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActionSheetVisible(false);
    onUpdateStatus?.(bet.id, status);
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

  return (
    <>
      <Pressable
        onPress={handlePress}
        onLongPress={handleLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        delayLongPress={400}
        testID={`bet-card-${bet.id}`}
      >
        <Animated.View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder, transform: [{ scale: scaleAnim }] }]}>
          <View style={styles.infoRow}>
            <Text style={styles.infoText}>{dateStr} - {bet.sportsbook ?? 'Unknown'}{bet.league ? ` - ${bet.league}` : ''}</Text>
            <Text style={[styles.statusLabel, { color: statusColor }]}>{statusLabel}</Text>
          </View>
          <View style={styles.betInfo}>
            <View style={styles.topRow}>
              {bet.isFreeBet && (
                <View style={styles.freeBadge}>
                  <Text style={styles.freeBadgeText}>FREE</Text>
                </View>
              )}
              <Text style={styles.stakeText} numberOfLines={1}>${fmt(bet.amount)} to win ${fmt(toWin)} ({formatOdds(bet.odds)})</Text>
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

      <Modal
        visible={actionSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setActionSheetVisible(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setActionSheetVisible(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Bet Actions</Text>
              <Pressable onPress={() => setActionSheetVisible(false)} hitSlop={10} style={styles.sheetClosePressable}>
                <View style={styles.sheetCloseBtn}>
                  <X size={14} color={Colors.textSecondary} />
                </View>
              </Pressable>
            </View>

            <View style={styles.statusSection}>
              <Text style={styles.sectionLabel}>Set Status</Text>
              <View style={styles.statusRow}>
                <Pressable
                  style={[styles.statusBtn, bet.status === 'pending' && styles.statusBtnActiveOpen]}
                  onPress={() => handleStatusSelect('pending')}
                >
                  <Circle size={16} color={bet.status === 'pending' ? Colors.white : Colors.textMuted} />
                  <Text style={[styles.statusBtnText, bet.status === 'pending' && styles.statusBtnTextActive]}>Open</Text>
                </Pressable>
                <Pressable
                  style={[styles.statusBtn, bet.status === 'win' && styles.statusBtnActiveWin]}
                  onPress={() => handleStatusSelect('win')}
                >
                  <Trophy size={16} color={bet.status === 'win' ? Colors.white : Colors.textMuted} />
                  <Text style={[styles.statusBtnText, bet.status === 'win' && styles.statusBtnTextActive]}>Won</Text>
                </Pressable>
                <Pressable
                  style={[styles.statusBtn, bet.status === 'loss' && styles.statusBtnActiveLoss]}
                  onPress={() => handleStatusSelect('loss')}
                >
                  <TrendingDown size={16} color={bet.status === 'loss' ? Colors.white : Colors.textMuted} />
                  <Text style={[styles.statusBtnText, bet.status === 'loss' && styles.statusBtnTextActive]}>Lost</Text>
                </Pressable>
                <Pressable
                  style={[styles.statusBtn, bet.status === 'push' && styles.statusBtnActivePush]}
                  onPress={() => handleStatusSelect('push')}
                >
                  <Minus size={16} color={bet.status === 'push' ? Colors.white : Colors.textMuted} />
                  <Text style={[styles.statusBtnText, bet.status === 'push' && styles.statusBtnTextActive]}>Push</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.divider} />

            <Pressable style={styles.actionRow} onPress={handleEdit}>
              <View style={styles.actionIconWrap}>
                <Pencil size={18} color={Colors.gradientPink} />
              </View>
              <Text style={styles.actionText}>Edit Bet</Text>
            </Pressable>

            <Pressable style={styles.actionRow} onPress={handleDelete}>
              <View style={[styles.actionIconWrap, styles.actionIconDelete]}>
                <Trash2 size={18} color={Colors.loss} />
              </View>
              <Text style={[styles.actionText, styles.actionTextDelete]}>Delete Bet</Text>
            </Pressable>

            <View style={styles.sheetBottomPad} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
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
    backgroundColor: Colors.gradientOrange,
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
    backgroundColor: Colors.gradientYellow,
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
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 0,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    position: 'relative',
  },
  sheetTitle: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700' as const,
  },
  sheetClosePressable: {
    position: 'absolute',
    right: 16,
  },
  sheetCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusSection: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  sectionLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.7,
    marginBottom: 12,
  },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.cardLight,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  statusBtnActiveOpen: {
    backgroundColor: Colors.pending,
    borderColor: Colors.pending,
  },
  statusBtnActiveWin: {
    backgroundColor: Colors.win,
    borderColor: Colors.win,
  },
  statusBtnActiveLoss: {
    backgroundColor: Colors.loss,
    borderColor: Colors.loss,
  },
  statusBtnActivePush: {
    backgroundColor: Colors.push,
    borderColor: Colors.push,
  },
  statusBtnText: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600' as const,
  },
  statusBtnTextActive: {
    color: Colors.white,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: 20,
    marginBottom: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 14,
  },
  actionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Colors.gradientPink + '18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconDelete: {
    backgroundColor: Colors.loss + '18',
  },
  actionText: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '500' as const,
  },
  actionTextDelete: {
    color: Colors.loss,
  },
  sheetBottomPad: {
    height: 36,
  },
});
