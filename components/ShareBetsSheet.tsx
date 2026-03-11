import React, { useRef, useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
  Platform,
  ActivityIndicator,
  Share,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { X, TrendingUp, TrendingDown, Minus } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { Bet } from '@/types/bet';
import { formatOdds } from '@/utils/calculations';

interface Props {
  visible: boolean;
  onClose: () => void;
  bets: Bet[];
  trackingMode: 'dollars' | 'units';
  unitSize: number;
}

function fmtMoney(amount: number): string {
  return Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtSigned(amount: number, trackingMode: 'dollars' | 'units', unitSize: number): string {
  if (trackingMode === 'units') {
    const u = unitSize > 0 ? amount / unitSize : 0;
    return (u >= 0 ? '+' : '') + u.toFixed(2) + 'u';
  }
  return (amount >= 0 ? '+' : '-') + '$' + fmtMoney(amount);
}

export default function ShareBetsSheet({ visible, onClose, bets, trackingMode, unitSize }: Props) {
  const captureViewRef = useRef<View>(null);
  const [exporting, setExporting] = useState(false);

  const settledBets = bets.filter(b => b.status !== 'pending');
  const wins = settledBets.filter(b => b.status === 'win').length;
  const losses = settledBets.filter(b => b.status === 'loss').length;
  const pushes = settledBets.filter(b => b.status === 'push').length;
  const pending = bets.filter(b => b.status === 'pending').length;
  const netProfit = settledBets.reduce((sum, b) => sum + b.profit, 0);
  const winRate = settledBets.length > 0 ? (wins / settledBets.length) * 100 : 0;

  const today = new Date();
  const dateStr = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const netColor = netProfit > 0 ? Colors.win : netProfit < 0 ? Colors.loss : Colors.textMuted;

  const handleExport = useCallback(async () => {
    if (!captureViewRef.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setExporting(true);
    try {
      if (Platform.OS === 'web') {
        const lines = [
          'SUMMR — Bet Export',
          dateStr,
          '',
          `Record: ${wins}W / ${losses}L${pushes > 0 ? ` / ${pushes}P` : ''}${pending > 0 ? ` / ${pending} Open` : ''}`,
          `Net P&L: ${fmtSigned(netProfit, trackingMode, unitSize)}`,
          `Win Rate: ${winRate.toFixed(1)}%`,
          '',
          ...bets.map(b => {
            const d = new Date(b.date);
            const dStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
            const label = b.isParlay && b.parlayLegs
              ? b.parlayLegs.map(l => l.team).join(' / ')
              : (b.team ?? b.sport);
            const status = b.status === 'win' ? 'WON' : b.status === 'loss' ? 'LOST' : b.status === 'push' ? 'PUSH' : 'OPEN';
            const pnl = b.status !== 'pending' ? ` ${fmtSigned(b.profit, trackingMode, unitSize)}` : '';
            return `${dStr}  ${label}  ${formatOdds(b.odds)}  ${status}${pnl}`;
          }),
        ];
        await Share.share({ message: lines.join('\n') });
        return;
      }
      const uri = await captureRef(captureViewRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
      });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share Bets' });
      } else {
        await Share.share({ url: uri });
      }
    } catch (e) {
      console.log('[ShareBetsSheet] export error', e);
    } finally {
      setExporting(false);
    }
  }, [bets, netProfit, wins, losses, pushes, pending, winRate, trackingMode, unitSize, dateStr]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Share Bets</Text>
          <Pressable onPress={onClose} style={styles.closeBtn} testID="share-sheet-close">
            <X size={20} color={Colors.textSecondary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View ref={captureViewRef} style={styles.card} collapsable={false}>
            <View style={styles.cardHeader}>
              <View style={styles.brandRow}>
                <Text style={styles.brandName}>SUMMR</Text>
                <View style={styles.brandDot} />
                <Text style={styles.brandSub}>Bet Tracker</Text>
              </View>
              <Text style={styles.cardDate}>{dateStr}</Text>
            </View>

            <View style={styles.statsBar}>
              <View style={styles.statItem}>
                <Text style={styles.statValue} numberOfLines={1}>{fmtSigned(netProfit, trackingMode, unitSize)}</Text>
                <Text style={styles.statLabel}>Net P&L</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{winRate.toFixed(0)}%</Text>
                <Text style={styles.statLabel}>Win Rate</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{bets.length}</Text>
                <Text style={styles.statLabel}>Bets</Text>
              </View>
            </View>

            <View style={styles.recordRow}>
              <View style={styles.recordChip}>
                <View style={[styles.recordDot, { backgroundColor: Colors.win }]} />
                <Text style={styles.recordText}>{wins}W</Text>
              </View>
              <View style={styles.recordChip}>
                <View style={[styles.recordDot, { backgroundColor: Colors.loss }]} />
                <Text style={styles.recordText}>{losses}L</Text>
              </View>
              {pushes > 0 && (
                <View style={styles.recordChip}>
                  <View style={[styles.recordDot, { backgroundColor: Colors.push }]} />
                  <Text style={styles.recordText}>{pushes}P</Text>
                </View>
              )}
              {pending > 0 && (
                <View style={styles.recordChip}>
                  <View style={[styles.recordDot, { backgroundColor: Colors.textMuted }]} />
                  <Text style={styles.recordText}>{pending} Open</Text>
                </View>
              )}
            </View>

            <View style={styles.divider} />

            {bets.map((bet, idx) => {
              const d = new Date(bet.date);
              const dStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
              const label = bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0
                ? bet.parlayLegs.map(l => l.team).join(' + ')
                : (bet.team ?? bet.sport);
              const statusColor = bet.status === 'win' ? Colors.win
                : bet.status === 'loss' ? Colors.loss
                : bet.status === 'push' ? Colors.push
                : Colors.textMuted;
              const statusLabel = bet.status === 'win' ? 'W' : bet.status === 'loss' ? 'L' : bet.status === 'push' ? 'P' : '—';
              const pnl = bet.status !== 'pending' ? fmtSigned(bet.profit, trackingMode, unitSize) : null;
              const isLast = idx === bets.length - 1;

              return (
                <View key={bet.id} style={[styles.betRow, isLast && styles.betRowLast]}>
                  <View style={styles.betLeft}>
                    <Text style={styles.betDate}>{dStr}</Text>
                    <Text style={styles.betLabel} numberOfLines={1}>{label}</Text>
                  </View>
                  <View style={styles.betRight}>
                    <Text style={styles.betOdds}>{formatOdds(bet.odds)}</Text>
                    <View style={[styles.betStatusChip, { borderColor: statusColor + '55', backgroundColor: statusColor + '18' }]}>
                      <Text style={[styles.betStatusText, { color: statusColor }]}>{statusLabel}</Text>
                    </View>
                    {pnl ? (
                      <Text style={[styles.betPnl, { color: statusColor }]} numberOfLines={1}>{pnl}</Text>
                    ) : (
                      <Text style={[styles.betPnl, { color: Colors.textMuted }]}>—</Text>
                    )}
                  </View>
                </View>
              );
            })}

            <View style={styles.cardFooter}>
              <View style={[styles.netRow, { borderColor: netColor + '44', backgroundColor: netColor + '14' }]}>
                {netProfit > 0
                  ? <TrendingUp size={14} color={netColor} />
                  : netProfit < 0
                  ? <TrendingDown size={14} color={netColor} />
                  : <Minus size={14} color={netColor} />}
                <Text style={[styles.netLabel, { color: netColor }]}>
                  {fmtSigned(netProfit, trackingMode, unitSize)}
                </Text>
              </View>
            </View>
          </View>

          <Pressable
            style={[styles.exportBtn, exporting && styles.exportBtnDisabled]}
            onPress={handleExport}
            disabled={exporting}
            testID="export-btn"
          >
            {exporting
              ? <ActivityIndicator color={Colors.background} size="small" />
              : <Text style={styles.exportBtnText}>Export as Image</Text>}
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTitle: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '700' as const,
  },
  closeBtn: {
    padding: 4,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    overflow: 'hidden' as const,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
    backgroundColor: Colors.cardLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandName: {
    color: Colors.gradientTeal,
    fontSize: 14,
    fontWeight: '900' as const,
    letterSpacing: 2.5,
  },
  brandDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.textMuted,
  },
  brandSub: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '500' as const,
    letterSpacing: 0.3,
  },
  cardDate: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '500' as const,
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  statValue: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontWeight: '800' as const,
    letterSpacing: -0.5,
  },
  statLabel: {
    color: Colors.textMuted,
    fontSize: 9,
    fontWeight: '600' as const,
    letterSpacing: 0.8,
    textTransform: 'uppercase' as const,
  },
  statDivider: {
    width: 1,
    height: 36,
    backgroundColor: Colors.border,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  recordChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  recordDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  recordText: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700' as const,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: 18,
  },
  betRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  betRowLast: {
    borderBottomWidth: 0,
  },
  betLeft: {
    flex: 1,
    gap: 2,
    marginRight: 12,
  },
  betDate: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '500' as const,
  },
  betLabel: {
    color: Colors.textPrimary,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  betRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  betOdds: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700' as const,
    minWidth: 36,
    textAlign: 'right' as const,
  },
  betStatusChip: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  betStatusText: {
    fontSize: 10,
    fontWeight: '800' as const,
  },
  betPnl: {
    fontSize: 12,
    fontWeight: '700' as const,
    minWidth: 60,
    textAlign: 'right' as const,
  },
  cardFooter: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    alignItems: 'flex-end',
    backgroundColor: Colors.cardLight,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  netRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  netLabel: {
    fontSize: 15,
    fontWeight: '800' as const,
    letterSpacing: -0.3,
  },
  exportBtn: {
    backgroundColor: Colors.gradientTeal,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportBtnDisabled: {
    opacity: 0.6,
  },
  exportBtnText: {
    color: Colors.background,
    fontSize: 15,
    fontWeight: '700' as const,
    letterSpacing: 0.3,
  },
});
