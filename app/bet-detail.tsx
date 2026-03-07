import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, Animated, useWindowDimensions, ActionSheetIOS, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Trash2, Save, X } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { BetResult } from '@/types/bet';
import { formatCurrency, formatUnits, formatOdds, calculateToWin } from '@/utils/calculations';

const RESULTS: { label: string; value: BetResult }[] = [
  { label: 'Open', value: 'pending' },
  { label: 'Win', value: 'win' },
  { label: 'Loss', value: 'loss' },
  { label: 'Push', value: 'push' },
];

export default function BetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bets, updateBet, deleteBet, settings } = useApp();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();

  const slideAnim = useRef(new Animated.Value(screenHeight)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const bet = useMemo(() => bets.find(b => b.id === id), [bets, id]);

  const [editResult, setEditResult] = useState<BetResult | null>(null);
  const [editStake, setEditStake] = useState('');
  const [editOdds, setEditOdds] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 65, friction: 11 }),
      Animated.timing(backdropAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [slideAnim, backdropAnim]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
      Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start(() => {
      router.back();
    });
  };

  if (!bet) {
    return (
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={styles.backdropPress} onPress={handleClose} />
        </Animated.View>
        <Animated.View style={[styles.sheetContainer, { transform: [{ translateY: slideAnim }], paddingBottom: insets.bottom }]}>
          <View style={styles.handleBar} />
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Bet not found</Text>
          </View>
        </Animated.View>
      </View>
    );
  }

  const startEditing = () => {
    setEditResult(bet.result);
    setEditStake(String(bet.stakeAmount));
    setEditOdds(bet.odds);
    setIsEditing(true);
  };

  const handleSave = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updateBet(bet.id, {
      result: editResult ?? bet.result,
      stakeAmount: parseFloat(editStake) || bet.stakeAmount,
      odds: editOdds || bet.odds,
    });
    setIsEditing(false);
  };

  const handleDelete = () => {
    Alert.alert('Delete Bet', 'Are you sure you want to delete this bet?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          deleteBet(bet.id);
          router.back();
        },
      },
    ]);
  };

  const resultColor = {
    pending: Colors.pending,
    win: Colors.win,
    loss: Colors.loss,
    push: Colors.push,
  }[bet.result];

  const resultBg = {
    pending: Colors.pendingBg,
    win: Colors.winBg,
    loss: Colors.lossBg,
    push: Colors.pushBg,
  }[bet.result];

  const resultLabel = {
    pending: 'OPEN',
    win: 'WON',
    loss: 'LOST',
    push: 'PUSHED',
  }[bet.result];

  const profitDisplay = settings.trackingMode === 'dollars'
    ? formatCurrency(bet.profit)
    : formatUnits(bet.profit, settings.unitSize);

  const toWin = calculateToWin(bet.odds, bet.stakeAmount);

  const d = new Date(bet.placedAt);
  const dateStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;

  return (
    <View style={styles.overlay}>
      <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
        <Pressable style={styles.backdropPress} onPress={handleClose} />
      </Animated.View>

      <Animated.View style={[styles.sheetContainer, { transform: [{ translateY: slideAnim }], paddingBottom: insets.bottom }]}>
        <View style={styles.handleBar} />

        <View style={styles.sheetHeader}>
          <Pressable onPress={handleDelete} style={styles.deleteBtn} testID="delete-bet">
            <Trash2 size={20} color={Colors.loss} />
          </Pressable>
          <Pressable onPress={handleClose} style={styles.closeBtn} testID="close-detail">
            <X size={20} color={Colors.textMuted} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} bounces={false}>

          <View style={styles.statusRow}>
            <Pressable
              onLongPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                if (Platform.OS === 'ios') {
                  ActionSheetIOS.showActionSheetWithOptions(
                    {
                      options: ['Cancel', 'Open', 'Win', 'Loss', 'Push'],
                      cancelButtonIndex: 0,
                    },
                    (buttonIndex) => {
                      const mapping: BetResult[] = ['pending', 'win', 'loss', 'push'];
                      if (buttonIndex > 0 && buttonIndex <= mapping.length) {
                        updateBet(bet.id, { result: mapping[buttonIndex - 1] });
                      }
                    }
                  );
                } else {
                  Alert.alert('Update Status', 'Select new bet status', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Open', onPress: () => updateBet(bet.id, { result: 'pending' }) },
                    { text: 'Win', onPress: () => updateBet(bet.id, { result: 'win' }) },
                    { text: 'Loss', onPress: () => updateBet(bet.id, { result: 'loss' }) },
                    { text: 'Push', onPress: () => updateBet(bet.id, { result: 'push' }) },
                  ]);
                }
              }}
              style={[styles.resultBadgeLarge, { backgroundColor: resultBg }]}
              testID="toggle-bet-status"
            >
              <Text style={[styles.resultBadgeText, { color: resultColor }]}>
                {resultLabel}
              </Text>
            </Pressable>
          </View>

          {bet.result !== 'pending' && (
            <View style={styles.profitCard}>
              <Text style={styles.profitLabel}>Profit / Loss</Text>
              <Text style={[styles.profitValue, { color: bet.profit === 0 ? Colors.textMuted : bet.profit > 0 ? Colors.win : Colors.loss }]}>
                {bet.profit === 0
                  ? (settings.trackingMode === 'dollars' ? '$0.00' : '0.00u')
                  : bet.profit < 0
                    ? (settings.trackingMode === 'dollars' ? `-${Math.abs(bet.profit).toFixed(2)}` : `-${(Math.abs(bet.profit) / (settings.unitSize || 1)).toFixed(2)}u`)
                    : profitDisplay}
              </Text>
            </View>
          )}

          <View style={styles.detailsCard}>
            <DetailRow label="Date" value={dateStr} />
            {bet.sportsbook && <DetailRow label="Sportsbook" value={bet.sportsbook} />}
            {bet.league && <DetailRow label="League" value={bet.league} />}
            {bet.isFreeBet && <DetailRow label="Free Bet" value="Yes" valueColor={Colors.white} />}
            <DetailRow label="Stake" value={`${bet.stakeAmount.toFixed(2)}`} />
            <DetailRow label="To Win" value={`${toWin.toFixed(2)}`} />
            <DetailRow label="Odds" value={formatOdds(bet.odds)} />
          </View>

          <View style={styles.legsCard}>
            <Text style={styles.legsTitle}>Selections</Text>
            {bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0 ? (
              bet.parlayLegs.map((leg) => (
                <View key={leg.id} style={styles.legItem}>
                  <Text style={styles.legTeamText} numberOfLines={1}>
                    {leg.team}{leg.betType ? ` ${leg.betType}` : ''}
                  </Text>
                  <View style={styles.legStatusRow}>
                    {(['pending', 'win', 'loss', 'push'] as BetResult[]).map((status) => (
                      <Pressable
                        key={status}
                        onPress={() => {
                          const updatedLegs = bet.parlayLegs!.map(l =>
                            l.id === leg.id ? { ...l, status } : l
                          );
                          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          updateBet(bet.id, { parlayLegs: updatedLegs });
                        }}
                        hitSlop={4}
                        testID={`leg-${leg.id}-${status}`}
                      >
                        <View style={[
                          styles.legStatusCircle,
                          status === 'win' ? styles.circleWin
                            : status === 'loss' ? styles.circleLoss
                            : status === 'push' ? styles.circlePush
                            : styles.circleOpen,
                          leg.status !== status && styles.circleDimmed,
                        ]} />
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.legRow}>
                <Text style={styles.legTeamText} numberOfLines={1}>
                  {bet.team ?? bet.sport}{bet.betType ? ` ${bet.betType}` : ''}
                </Text>
              </View>
            )}
          </View>

          {bet.note && (
            <View style={styles.noteCard}>
              <Text style={styles.noteLabel}>Notes</Text>
              <Text style={styles.noteText}>{bet.note}</Text>
            </View>
          )}

          {isEditing ? (
            <View style={styles.editSection}>
              <Text style={styles.editTitle}>Edit Bet</Text>

              <Text style={styles.editLabel}>Result</Text>
              <View style={styles.resultChips}>
                {RESULTS.map(r => (
                  <Pressable
                    key={r.value}
                    style={[
                      styles.resultChip,
                      editResult === r.value && {
                        borderColor: { pending: Colors.pending, win: Colors.win, loss: Colors.loss, push: Colors.push }[r.value],
                        backgroundColor: { pending: Colors.pendingBg, win: Colors.winBg, loss: Colors.lossBg, push: Colors.pushBg }[r.value],
                      },
                    ]}
                    onPress={() => setEditResult(r.value)}
                  >
                    <Text style={[styles.resultChipText, editResult === r.value && { color: { pending: Colors.pending, win: Colors.win, loss: Colors.loss, push: Colors.push }[r.value] }]}>
                      {r.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.editRow}>
                <View style={styles.editField}>
                  <Text style={styles.editLabel}>Odds</Text>
                  <TextInput style={styles.editInput} value={editOdds} onChangeText={setEditOdds} keyboardType="numbers-and-punctuation" />
                </View>
                <View style={styles.editField}>
                  <Text style={styles.editLabel}>Stake ($)</Text>
                  <TextInput style={styles.editInput} value={editStake} onChangeText={setEditStake} keyboardType="numeric" />
                </View>
              </View>

              <Pressable onPress={handleSave} testID="save-edit">
                <LinearGradient colors={[Colors.gradientPink, Colors.gradientOrange, Colors.gradientYellow]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.saveBtn}>
                  <Save size={18} color={Colors.white} />
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                </LinearGradient>
              </Pressable>
            </View>
          ) : (
            <Pressable style={styles.editBtn} onPress={startEditing}>
              <Text style={styles.editBtnText}>Edit Bet</Text>
            </Pressable>
          )}

          <View style={styles.bottomSpacer} />
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function DetailRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <View style={detailStyles.row}>
      <Text style={detailStyles.label}>{label}</Text>
      <Text style={[detailStyles.value, valueColor ? { color: valueColor } : undefined]}>{value}</Text>
    </View>
  );
}

const detailStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
  },
  label: {
    color: Colors.textMuted,
    fontSize: 14,
  },
  value: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '600' as const,
  },
});

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  backdropPress: {
    flex: 1,
  },
  sheetContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '90%',
    backgroundColor: Colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.textMuted,
    alignSelf: 'center',
    marginTop: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
  },
  deleteBtn: {
    padding: 4,
  },
  closeBtn: {
    padding: 4,
  },
  scrollContent: {
    padding: 16,
  },
  statusRow: {
    alignItems: 'center',
    marginBottom: 16,
  },
  resultBadgeLarge: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 10,
  },
  resultBadgeText: {
    fontSize: 14,
    fontWeight: '800' as const,
  },
  profitCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 12,
  },
  profitLabel: {
    color: Colors.textMuted,
    fontSize: 13,
    marginBottom: 4,
  },
  profitValue: {
    fontSize: 32,
    fontWeight: '800' as const,
  },
  detailsCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  noteCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  noteLabel: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600' as const,
    marginBottom: 6,
  },
  noteText: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  legsCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    gap: 4,
  },
  legsTitle: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600' as const,
    marginBottom: 6,
  },
  legRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingVertical: 4,
  },
  legTeamText: {
    color: Colors.white,
    fontSize: 13,
    flex: 1,
  },
  legItem: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingVertical: 6,
  },
  legStatusRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
  },
  legStatusCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  circleWin: {
    backgroundColor: Colors.win,
  },
  circleLoss: {
    backgroundColor: Colors.loss,
  },
  circlePush: {
    backgroundColor: '#FBBF24',
  },
  circleOpen: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Colors.textMuted,
  },
  circleDimmed: {
    opacity: 0.2,
  },
  editBtn: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  editBtnText: {
    color: Colors.gradientPink,
    fontSize: 15,
    fontWeight: '700' as const,
  },
  editSection: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginTop: 4,
    gap: 12,
  },
  editTitle: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700' as const,
  },
  editLabel: {
    color: Colors.textSecondary,
    fontSize: 12,
    marginBottom: 4,
  },
  resultChips: {
    flexDirection: 'row',
    gap: 6,
  },
  resultChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: Colors.cardLight,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  resultChipText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '700' as const,
  },
  editRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editField: {
    flex: 1,
  },
  editInput: {
    backgroundColor: Colors.inputBg,
    color: Colors.inputText,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  saveBtnText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '700' as const,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 16,
  },
  bottomSpacer: {
    height: 20,
  },
});
