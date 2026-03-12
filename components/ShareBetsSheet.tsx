import React, { useRef, useCallback, useState, useMemo } from 'react';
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
import { X, Share2, Eye, EyeOff } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { Bet, BetResult } from '@/types/bet';
import { formatOdds } from '@/utils/calculations';

interface Props {
  visible: boolean;
  onClose: () => void;
  bets: Bet[];
  trackingMode: 'dollars' | 'units';
  unitSize: number;
}

function getStatusColor(status: BetResult, C: ColorScheme): string {
  switch (status) {
    case 'win': return C.win;
    case 'loss': return C.loss;
    case 'push': return C.push;
    default: return C.textMuted;
  }
}

function getStatusLabel(status: BetResult): string {
  switch (status) {
    case 'win': return 'WON';
    case 'loss': return 'LOST';
    case 'push': return 'PUSH';
    default: return 'OPEN';
  }
}

function getCardTint(status: BetResult): string {
  switch (status) {
    case 'win': return 'rgba(0, 178, 169, 0.10)';
    case 'loss': return 'rgba(239, 66, 111, 0.10)';
    case 'push': return 'rgba(255, 130, 0, 0.10)';
    default: return '#161B2E';
  }
}

function getCardBorder(status: BetResult): string {
  switch (status) {
    case 'win': return 'rgba(0, 178, 169, 0.32)';
    case 'loss': return 'rgba(239, 66, 111, 0.32)';
    case 'push': return 'rgba(255, 130, 0, 0.32)';
    default: return 'transparent';
  }
}

function fmt(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

interface BetShareCardProps {
  bet: Bet;
  isLast: boolean;
  privacyMode: boolean;
}

const shareCardStyles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    gap: 8,
  },
  cardNotLast: {
    marginBottom: 10,
  },
  topRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
  },
  metaRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
    flex: 1,
    marginRight: 8,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#64748B',
  },
  dateText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '500' as const,
  },
  bookText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '500' as const,
  },
  leagueText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '500' as const,
  },
  statusChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800' as const,
    letterSpacing: 0.5,
  },
  amountOddsRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 2,
  },
  amountText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600' as const,
  },
  oddsText: {
    color: '#00B2A9',
    fontSize: 14,
    fontWeight: '700' as const,
    letterSpacing: 0.2,
  },
  freeBadge: {
    backgroundColor: '#EF426F',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginRight: 6,
  },
  freeBadgeText: {
    fontSize: 9,
    fontWeight: '700' as const,
  },
  notesBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginLeft: 4,
    maxWidth: 120,
  },
  notesBadgeText: {
    fontSize: 9,
    fontWeight: '700' as const,
  },
  parlayLegs: {
    gap: 4,
  },
  legRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 7,
  },
  legDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  legText: {
    color: '#F1F5F9',
    fontSize: 13,
    fontWeight: '600' as const,
    flex: 1,
  },
});

function BetShareCard({ bet, isLast, privacyMode }: BetShareCardProps) {
  const Colors = useColors();
  const d = new Date(bet.date);
  const dateStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
  const statusColor = getStatusColor(bet.status, Colors);
  const statusLabel = getStatusLabel(bet.status);
  const cardBg = getCardTint(bet.status);
  const cardBorder = getCardBorder(bet.status);

  const isParlay = bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0;
  const singleLegColor = getStatusColor(bet.status, Colors);

  return (
    <View style={[
      shareCardStyles.card,
      { backgroundColor: cardBg, borderColor: cardBorder },
      !isLast && shareCardStyles.cardNotLast,
    ]}>
      <View style={shareCardStyles.topRow}>
        <View style={shareCardStyles.metaRow}>
          <Text style={shareCardStyles.dateText}>{dateStr}</Text>
          {bet.sportsbook ? (
            <><View style={shareCardStyles.dot} /><Text style={shareCardStyles.bookText}>{bet.sportsbook}</Text></>
          ) : null}
          {bet.league ? (
            <><View style={shareCardStyles.dot} /><Text style={shareCardStyles.leagueText}>{bet.league}</Text></>
          ) : null}
        </View>
        <View style={[shareCardStyles.statusChip, { borderColor: statusColor + '55', backgroundColor: statusColor + '1A' }]}>
          <Text style={[shareCardStyles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
      </View>

      <View style={shareCardStyles.amountOddsRow}>
        {bet.isFreeBet && (
          <View style={shareCardStyles.freeBadge}>
            <Text style={[shareCardStyles.freeBadgeText, { color: '#FFFFFF' }]}>FREE</Text>
          </View>
        )}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Text style={shareCardStyles.amountText}>
            {privacyMode ? '••• to win •••' : `\${fmt(bet.amount)} to win \${fmt(bet.toWin)}`}
          </Text>
          {!privacyMode && (
            <Text style={shareCardStyles.oddsText}>({formatOdds(bet.odds)})</Text>
          )}
        </View>
        {bet.note ? (
          <View style={[shareCardStyles.notesBadge, { backgroundColor: '#F47B20' }]}>
            <Text style={[shareCardStyles.notesBadgeText, { color: Colors.background }]} numberOfLines={1}>{bet.note.toUpperCase()}</Text>
          </View>
        ) : null}
      </View>

      <View style={shareCardStyles.parlayLegs}>
        {isParlay ? (
          bet.parlayLegs!.map((leg) => {
            const legColor = getStatusColor(leg.status, Colors);
            return (
              <View key={leg.id} style={shareCardStyles.legRow}>
                <View style={[shareCardStyles.legDot, { backgroundColor: legColor }]} />
                <Text style={shareCardStyles.legText} numberOfLines={1}>
                  {leg.team}{leg.betType ? ` ${leg.betType}` : ''}
                </Text>
              </View>
            );
          })
        ) : (
          <View style={shareCardStyles.legRow}>
            <View style={[shareCardStyles.legDot, { backgroundColor: singleLegColor }]} />
            <Text style={shareCardStyles.legText} numberOfLines={1}>
              {bet.team ?? bet.sport}{bet.betType ? ` ${bet.betType}` : ''}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    header: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
    },
    headerTitle: {
      color: C.textPrimary,
      fontSize: 17,
      fontWeight: '700' as const,
    },
    headerActions: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 8,
    },
    privacyBtn: {
      padding: 4,
    },
    closeBtn: {
      padding: 4,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 48,
    },
    captureContainer: {
      backgroundColor: '#0A0E1A',
      borderRadius: 20,
      overflow: 'hidden' as const,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: '#232847',
    },
    brandHeader: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      backgroundColor: '#161B2E',
      borderBottomWidth: 1,
      borderBottomColor: '#232847',
    },
    brandRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
    },
    brandName: {
      color: '#00B2A9',
      fontSize: 13,
      fontWeight: '900' as const,
      letterSpacing: 2.5,
    },
    brandDot: {
      width: 3,
      height: 3,
      borderRadius: 1.5,
      backgroundColor: '#64748B',
    },
    brandSub: {
      color: '#64748B',
      fontSize: 11,
      fontWeight: '500' as const,
      letterSpacing: 0.3,
    },
    brandDate: {
      color: '#64748B',
      fontSize: 11,
      fontWeight: '500' as const,
    },
    betsContainer: {
      padding: 14,
    },
    captureFooter: {
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: '#232847',
      alignItems: 'center' as const,
      backgroundColor: '#161B2E',
    },
    footerText: {
      color: '#64748B',
      fontSize: 10,
      fontWeight: '600' as const,
      letterSpacing: 1.2,
    },
    exportBtn: {
      backgroundColor: C.gradientTeal,
      paddingVertical: 15,
      borderRadius: 14,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      flexDirection: 'row' as const,
      gap: 8,
    },
    exportBtnDisabled: {
      opacity: 0.6,
    },
    exportBtnText: {
      color: C.white,
      fontSize: 15,
      fontWeight: '700' as const,
      letterSpacing: 0.3,
    },
  });
}

export default function ShareBetsSheet({ visible, onClose, bets }: Props) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const captureViewRef = useRef<View>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);

  const today = new Date();
  const dateStr = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const handleExport = useCallback(async () => {
    if (!captureViewRef.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setExporting(true);
    try {
      if (Platform.OS === 'web') {
        const lines = [
          'SUMMR — My Bets',
          dateStr,
          '',
          ...bets.map(b => {
            const d = new Date(b.date);
            const dStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
            const label = b.isParlay && b.parlayLegs && b.parlayLegs.length > 0
              ? b.parlayLegs.map(l => l.team).join(' + ')
              : (b.team ?? b.sport);
            const book = b.sportsbook ?? '';
            const league = b.league ?? '';
            const status = getStatusLabel(b.status);
            return `${dStr}  ${label}  ${formatOdds(b.odds)}  $${fmt(b.amount)} to win $${fmt(b.toWin)}  [${book}${league ? ` · ${league}` : ''}]  ${status}`;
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
  }, [bets, dateStr]);

  const togglePrivacy = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPrivacyMode(prev => !prev);
  }, []);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Share Bets</Text>
          <View style={styles.headerActions}>
            <Pressable onPress={togglePrivacy} style={styles.privacyBtn} testID="share-privacy-toggle">
              {privacyMode
                ? <EyeOff size={19} color={Colors.gradientTeal} />
                : <Eye size={19} color={Colors.textMuted} />
              }
            </Pressable>
            <Pressable onPress={onClose} style={styles.closeBtn} testID="share-sheet-close">
              <X size={20} color={Colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View ref={captureViewRef} style={styles.captureContainer} collapsable={false}>
            <View style={styles.brandHeader}>
              <View style={styles.brandRow}>
                <Text style={styles.brandName}>SUMMR</Text>
                <View style={styles.brandDot} />
                <Text style={styles.brandSub}>Bet Tracker</Text>
              </View>
              <Text style={styles.brandDate}>{dateStr}</Text>
            </View>

            <View style={styles.betsContainer}>
              {bets.map((bet, idx) => (
                <BetShareCard
                  key={bet.id}
                  bet={bet}
                  isLast={idx === bets.length - 1}
                  privacyMode={privacyMode}
                />
              ))}
            </View>

            <View style={styles.captureFooter}>
              <Text style={styles.footerText}>summr.app</Text>
            </View>
          </View>

          <Pressable
            style={[styles.exportBtn, exporting && styles.exportBtnDisabled]}
            onPress={handleExport}
            disabled={exporting}
            testID="export-btn"
          >
            {exporting ? (
              <ActivityIndicator color={Colors.white} size="small" />
            ) : (
              <>
                <Share2 size={16} color={Colors.white} />
                <Text style={styles.exportBtnText}>Share as Image</Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
 + fmt(bet.amount) + ' to win 

      <View style={shareCardStyles.parlayLegs}>
        {isParlay ? (
          bet.parlayLegs!.map((leg) => {
            const legColor = getStatusColor(leg.status, Colors);
            return (
              <View key={leg.id} style={shareCardStyles.legRow}>
                <View style={[shareCardStyles.legDot, { backgroundColor: legColor }]} />
                <Text style={shareCardStyles.legText} numberOfLines={1}>
                  {leg.team}{leg.betType ? ` ${leg.betType}` : ''}
                </Text>
              </View>
            );
          })
        ) : (
          <View style={shareCardStyles.legRow}>
            <View style={[shareCardStyles.legDot, { backgroundColor: singleLegColor }]} />
            <Text style={shareCardStyles.legText} numberOfLines={1}>
              {bet.team ?? bet.sport}{bet.betType ? ` ${bet.betType}` : ''}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    header: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
    },
    headerTitle: {
      color: C.textPrimary,
      fontSize: 17,
      fontWeight: '700' as const,
    },
    headerActions: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 8,
    },
    privacyBtn: {
      padding: 4,
    },
    closeBtn: {
      padding: 4,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 48,
    },
    captureContainer: {
      backgroundColor: '#0A0E1A',
      borderRadius: 20,
      overflow: 'hidden' as const,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: '#232847',
    },
    brandHeader: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      backgroundColor: '#161B2E',
      borderBottomWidth: 1,
      borderBottomColor: '#232847',
    },
    brandRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
    },
    brandName: {
      color: '#00B2A9',
      fontSize: 13,
      fontWeight: '900' as const,
      letterSpacing: 2.5,
    },
    brandDot: {
      width: 3,
      height: 3,
      borderRadius: 1.5,
      backgroundColor: '#64748B',
    },
    brandSub: {
      color: '#64748B',
      fontSize: 11,
      fontWeight: '500' as const,
      letterSpacing: 0.3,
    },
    brandDate: {
      color: '#64748B',
      fontSize: 11,
      fontWeight: '500' as const,
    },
    betsContainer: {
      padding: 14,
    },
    captureFooter: {
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: '#232847',
      alignItems: 'center' as const,
      backgroundColor: '#161B2E',
    },
    footerText: {
      color: '#64748B',
      fontSize: 10,
      fontWeight: '600' as const,
      letterSpacing: 1.2,
    },
    exportBtn: {
      backgroundColor: C.gradientTeal,
      paddingVertical: 15,
      borderRadius: 14,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      flexDirection: 'row' as const,
      gap: 8,
    },
    exportBtnDisabled: {
      opacity: 0.6,
    },
    exportBtnText: {
      color: C.white,
      fontSize: 15,
      fontWeight: '700' as const,
      letterSpacing: 0.3,
    },
  });
}

export default function ShareBetsSheet({ visible, onClose, bets }: Props) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const captureViewRef = useRef<View>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);

  const today = new Date();
  const dateStr = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const handleExport = useCallback(async () => {
    if (!captureViewRef.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setExporting(true);
    try {
      if (Platform.OS === 'web') {
        const lines = [
          'SUMMR — My Bets',
          dateStr,
          '',
          ...bets.map(b => {
            const d = new Date(b.date);
            const dStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
            const label = b.isParlay && b.parlayLegs && b.parlayLegs.length > 0
              ? b.parlayLegs.map(l => l.team).join(' + ')
              : (b.team ?? b.sport);
            const book = b.sportsbook ?? '';
            const league = b.league ?? '';
            const status = getStatusLabel(b.status);
            return `${dStr}  ${label}  ${formatOdds(b.odds)}  $${fmt(b.amount)} to win $${fmt(b.toWin)}  [${book}${league ? ` · ${league}` : ''}]  ${status}`;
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
  }, [bets, dateStr]);

  const togglePrivacy = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPrivacyMode(prev => !prev);
  }, []);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Share Bets</Text>
          <View style={styles.headerActions}>
            <Pressable onPress={togglePrivacy} style={styles.privacyBtn} testID="share-privacy-toggle">
              {privacyMode
                ? <EyeOff size={19} color={Colors.gradientTeal} />
                : <Eye size={19} color={Colors.textMuted} />
              }
            </Pressable>
            <Pressable onPress={onClose} style={styles.closeBtn} testID="share-sheet-close">
              <X size={20} color={Colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View ref={captureViewRef} style={styles.captureContainer} collapsable={false}>
            <View style={styles.brandHeader}>
              <View style={styles.brandRow}>
                <Text style={styles.brandName}>SUMMR</Text>
                <View style={styles.brandDot} />
                <Text style={styles.brandSub}>Bet Tracker</Text>
              </View>
              <Text style={styles.brandDate}>{dateStr}</Text>
            </View>

            <View style={styles.betsContainer}>
              {bets.map((bet, idx) => (
                <BetShareCard
                  key={bet.id}
                  bet={bet}
                  isLast={idx === bets.length - 1}
                  privacyMode={privacyMode}
                />
              ))}
            </View>

            <View style={styles.captureFooter}>
              <Text style={styles.footerText}>summr.app</Text>
            </View>
          </View>

          <Pressable
            style={[styles.exportBtn, exporting && styles.exportBtnDisabled]}
            onPress={handleExport}
            disabled={exporting}
            testID="export-btn"
          >
            {exporting ? (
              <ActivityIndicator color={Colors.white} size="small" />
            ) : (
              <>
                <Share2 size={16} color={Colors.white} />
                <Text style={styles.exportBtnText}>Share as Image</Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
 + fmt(bet.toWin))}
          </Text>
          <Text style={shareCardStyles.oddsText}> ({formatOdds(bet.odds)})</Text>
        </View>
        {bet.note ? (
          <View style={[shareCardStyles.notesBadge, { backgroundColor: Colors.gradientOrange }]}>
            <Text style={[shareCardStyles.notesBadgeText, { color: Colors.background }]} numberOfLines={1}>{bet.note.toUpperCase()}</Text>
          </View>
        ) : null}
      </View>

      <View style={shareCardStyles.parlayLegs}>
        {isParlay ? (
          bet.parlayLegs!.map((leg) => {
            const legColor = getStatusColor(leg.status, Colors);
            return (
              <View key={leg.id} style={shareCardStyles.legRow}>
                <View style={[shareCardStyles.legDot, { backgroundColor: legColor }]} />
                <Text style={shareCardStyles.legText} numberOfLines={1}>
                  {leg.team}{leg.betType ? ` ${leg.betType}` : ''}
                </Text>
              </View>
            );
          })
        ) : (
          <View style={shareCardStyles.legRow}>
            <View style={[shareCardStyles.legDot, { backgroundColor: singleLegColor }]} />
            <Text style={shareCardStyles.legText} numberOfLines={1}>
              {bet.team ?? bet.sport}{bet.betType ? ` ${bet.betType}` : ''}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    header: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
    },
    headerTitle: {
      color: C.textPrimary,
      fontSize: 17,
      fontWeight: '700' as const,
    },
    headerActions: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 8,
    },
    privacyBtn: {
      padding: 4,
    },
    closeBtn: {
      padding: 4,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 48,
    },
    captureContainer: {
      backgroundColor: '#0A0E1A',
      borderRadius: 20,
      overflow: 'hidden' as const,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: '#232847',
    },
    brandHeader: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      backgroundColor: '#161B2E',
      borderBottomWidth: 1,
      borderBottomColor: '#232847',
    },
    brandRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
    },
    brandName: {
      color: '#00B2A9',
      fontSize: 13,
      fontWeight: '900' as const,
      letterSpacing: 2.5,
    },
    brandDot: {
      width: 3,
      height: 3,
      borderRadius: 1.5,
      backgroundColor: '#64748B',
    },
    brandSub: {
      color: '#64748B',
      fontSize: 11,
      fontWeight: '500' as const,
      letterSpacing: 0.3,
    },
    brandDate: {
      color: '#64748B',
      fontSize: 11,
      fontWeight: '500' as const,
    },
    betsContainer: {
      padding: 14,
    },
    captureFooter: {
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: '#232847',
      alignItems: 'center' as const,
      backgroundColor: '#161B2E',
    },
    footerText: {
      color: '#64748B',
      fontSize: 10,
      fontWeight: '600' as const,
      letterSpacing: 1.2,
    },
    exportBtn: {
      backgroundColor: C.gradientTeal,
      paddingVertical: 15,
      borderRadius: 14,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      flexDirection: 'row' as const,
      gap: 8,
    },
    exportBtnDisabled: {
      opacity: 0.6,
    },
    exportBtnText: {
      color: C.white,
      fontSize: 15,
      fontWeight: '700' as const,
      letterSpacing: 0.3,
    },
  });
}

export default function ShareBetsSheet({ visible, onClose, bets }: Props) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const captureViewRef = useRef<View>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);

  const today = new Date();
  const dateStr = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const handleExport = useCallback(async () => {
    if (!captureViewRef.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setExporting(true);
    try {
      if (Platform.OS === 'web') {
        const lines = [
          'SUMMR — My Bets',
          dateStr,
          '',
          ...bets.map(b => {
            const d = new Date(b.date);
            const dStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
            const label = b.isParlay && b.parlayLegs && b.parlayLegs.length > 0
              ? b.parlayLegs.map(l => l.team).join(' + ')
              : (b.team ?? b.sport);
            const book = b.sportsbook ?? '';
            const league = b.league ?? '';
            const status = getStatusLabel(b.status);
            return `${dStr}  ${label}  ${formatOdds(b.odds)}  $${fmt(b.amount)} to win $${fmt(b.toWin)}  [${book}${league ? ` · ${league}` : ''}]  ${status}`;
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
  }, [bets, dateStr]);

  const togglePrivacy = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPrivacyMode(prev => !prev);
  }, []);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Share Bets</Text>
          <View style={styles.headerActions}>
            <Pressable onPress={togglePrivacy} style={styles.privacyBtn} testID="share-privacy-toggle">
              {privacyMode
                ? <EyeOff size={19} color={Colors.gradientTeal} />
                : <Eye size={19} color={Colors.textMuted} />
              }
            </Pressable>
            <Pressable onPress={onClose} style={styles.closeBtn} testID="share-sheet-close">
              <X size={20} color={Colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View ref={captureViewRef} style={styles.captureContainer} collapsable={false}>
            <View style={styles.brandHeader}>
              <View style={styles.brandRow}>
                <Text style={styles.brandName}>SUMMR</Text>
                <View style={styles.brandDot} />
                <Text style={styles.brandSub}>Bet Tracker</Text>
              </View>
              <Text style={styles.brandDate}>{dateStr}</Text>
            </View>

            <View style={styles.betsContainer}>
              {bets.map((bet, idx) => (
                <BetShareCard
                  key={bet.id}
                  bet={bet}
                  isLast={idx === bets.length - 1}
                  privacyMode={privacyMode}
                />
              ))}
            </View>

            <View style={styles.captureFooter}>
              <Text style={styles.footerText}>summr.app</Text>
            </View>
          </View>

          <Pressable
            style={[styles.exportBtn, exporting && styles.exportBtnDisabled]}
            onPress={handleExport}
            disabled={exporting}
            testID="export-btn"
          >
            {exporting ? (
              <ActivityIndicator color={Colors.white} size="small" />
            ) : (
              <>
                <Share2 size={16} color={Colors.white} />
                <Text style={styles.exportBtnText}>Share as Image</Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
