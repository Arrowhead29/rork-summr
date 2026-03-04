import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Trash2, Save } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { BetResult } from '@/types/bet';
import { SPORT_EMOJIS } from '@/constants/sports';
import { formatCurrency, formatUnits, formatOdds, calculateToWin } from '@/utils/calculations';

const RESULTS: { label: string; value: BetResult }[] = [
  { label: 'Pending', value: 'pending' },
  { label: 'Win', value: 'win' },
  { label: 'Loss', value: 'loss' },
  { label: 'Push', value: 'push' },
];

export default function BetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bets, updateBet, deleteBet, settings } = useApp();

  const bet = useMemo(() => bets.find(b => b.id === id), [bets, id]);

  const [editResult, setEditResult] = useState<BetResult | null>(null);
  const [editStake, setEditStake] = useState('');
  const [editOdds, setEditOdds] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  if (!bet) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ title: 'Bet Detail', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.textPrimary, headerShadowVisible: false }} />
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Bet not found</Text>
        </View>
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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

  const profitDisplay = settings.trackingMode === 'dollars'
    ? formatCurrency(bet.profit)
    : formatUnits(bet.profit, settings.unitSize);

  const toWin = calculateToWin(bet.odds, bet.stakeAmount);

  const dateStr = new Date(bet.placedAt).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Bet Detail',
          headerStyle: { backgroundColor: Colors.background },
          headerTintColor: Colors.textPrimary,
          headerShadowVisible: false,
          headerRight: () => (
            <Pressable onPress={handleDelete} style={styles.deleteBtn}>
              <Trash2 size={20} color={Colors.loss} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.heroSection}>
          <View style={styles.sportRow}>
            <Text style={styles.sportEmoji}>{SPORT_EMOJIS[bet.sport] ?? '🎯'}</Text>
            <View>
              <Text style={styles.sportName}>{bet.sport}</Text>
              {bet.league && <Text style={styles.leagueText}>{bet.league}</Text>}
            </View>
          </View>

          <View style={[styles.resultBadgeLarge, { backgroundColor: resultBg }]}>
            <Text style={[styles.resultBadgeText, { color: resultColor }]}>
              {bet.result.toUpperCase()}
            </Text>
          </View>
        </View>

        {bet.result !== 'pending' && (
          <View style={styles.profitCard}>
            <Text style={styles.profitLabel}>Profit / Loss</Text>
            <Text style={[styles.profitValue, { color: bet.profit >= 0 ? Colors.win : Colors.loss }]}>
              {profitDisplay}
            </Text>
          </View>
        )}

        <View style={styles.detailsCard}>
          <DetailRow label="Bet Type" value={bet.betType} />
          {bet.team && <DetailRow label="Team" value={bet.team} />}
          <DetailRow label="Odds" value={formatOdds(bet.odds)} />
          <DetailRow label="Stake" value={`$${bet.stakeAmount.toFixed(2)}`} />
          <DetailRow label="To Win" value={`$${toWin.toFixed(2)}`} />
          {bet.sportsbook && <DetailRow label="Sportsbook" value={bet.sportsbook} />}
          <DetailRow label="Date" value={dateStr} />
          {bet.isFreeBet && <DetailRow label="Free Bet" value="Yes" valueColor={Colors.gradientYellow} />}
        </View>

        {bet.note && (
          <View style={styles.noteCard}>
            <Text style={styles.noteLabel}>Notes</Text>
            <Text style={styles.noteText}>{bet.note}</Text>
          </View>
        )}

        {bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0 && (
          <View style={styles.parlayCard}>
            <Text style={styles.parlayTitle}>Parlay Legs</Text>
            {bet.parlayLegs.map((leg, i) => (
              <View key={leg.id} style={styles.parlayLeg}>
                <Text style={styles.parlayLegNum}>Leg {i + 1}</Text>
                <Text style={styles.parlayLegTeam}>{leg.team || 'No team'}</Text>
                <Text style={styles.parlayLegType}>{leg.betType || 'No type'}</Text>
              </View>
            ))}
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
              <LinearGradient colors={[Colors.gradientPink, Colors.gradientOrange]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.saveBtn}>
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
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  deleteBtn: {
    padding: 4,
  },
  scrollContent: {
    padding: 16,
  },
  heroSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sportEmoji: {
    fontSize: 36,
  },
  sportName: {
    color: Colors.textPrimary,
    fontSize: 20,
    fontWeight: '700' as const,
  },
  leagueText: {
    color: Colors.textMuted,
    fontSize: 13,
    marginTop: 2,
  },
  resultBadgeLarge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  resultBadgeText: {
    fontSize: 13,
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
  parlayCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    gap: 10,
  },
  parlayTitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  parlayLeg: {
    backgroundColor: Colors.cardLight,
    borderRadius: 10,
    padding: 12,
    gap: 2,
  },
  parlayLegNum: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600' as const,
  },
  parlayLegTeam: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  parlayLegType: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  editBtn: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  editBtnText: {
    color: Colors.gradientOrange,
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
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 16,
  },
  bottomSpacer: {
    height: 40,
  },
});
