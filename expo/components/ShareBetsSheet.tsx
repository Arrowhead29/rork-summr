import React, { useRef, useState, useCallback, useMemo } from 'react';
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
import { X, Share2, Eye } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { Bet, BetResult } from '@/types/bet';
import { formatOdds } from '@/utils/calculations';
import { splitNotes } from '@/utils/notes';
import Stamp, { blendOver } from '@/components/premium/Stamp';
import RingKey from '@/components/premium/RingKey';
import Toggle from '@/components/premium/Toggle';
import Pop from '@/components/premium/Pop';
import BetCode from '@/components/premium/BetCode';

interface Props {
  visible: boolean;
  onClose: () => void;
  bets: Bet[];
  trackingMode: 'dollars' | 'units';
  unitSize: number;
  initialPrivacyMode?: boolean;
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

function getCardTint(status: BetResult, C: ColorScheme): string {
  switch (status) {
    case 'win': return C.winBg;
    case 'loss': return C.lossBg;
    case 'push': return C.pushBg;
    default: return C.card;
  }
}

function getCardBorder(status: BetResult, C: ColorScheme): string {
  switch (status) {
    case 'win': return C.win + '55';
    case 'loss': return C.loss + '55';
    case 'push': return C.push + '55';
    default: return C.border;
  }
}

function fmt(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtWithDollar(n: number): string {
  return '$' + fmt(n);
}

interface BetShareCardProps {
  bet: Bet;
  isLast: boolean;
  privacyMode: boolean;
  /** Sharing just this one: it carries its Summr code. */
  withCode?: boolean;
}

function makeShareCardStyles(C: ColorScheme) {
  return StyleSheet.create({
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
      backgroundColor: C.textMuted,
    },
    dateText: {
      color: C.textSecondary,
      fontSize: 11,
      fontWeight: '500' as const,
    },
    bookText: {
      color: C.textSecondary,
      fontSize: 11,
      fontWeight: '500' as const,
    },
    leagueText: {
      color: C.textSecondary,
      fontSize: 11,
      fontWeight: '500' as const,
    },
    statusChip: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 7,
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
      color: C.textSecondary,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    oddsText: {
      color: C.gradientTeal,
      fontSize: 14,
      fontWeight: '700' as const,
      letterSpacing: 0.2,
    },
    freeBadge: {
      backgroundColor: C.gradientFuschia,
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 4,
      marginRight: 6,
    },
    freeBadgeText: {
      fontSize: 9,
      fontWeight: '700' as const,
    },
    notesBadges: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      justifyContent: 'flex-end' as const,
      gap: 4,
      marginLeft: 4,
      flexShrink: 1,
      maxWidth: '55%',
    },
    notesBadge: {
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 4,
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
      color: C.textPrimary,
      fontSize: 13,
      fontWeight: '600' as const,
      flex: 1,
    },
  });
}

function BetShareCard({ bet, isLast, privacyMode, withCode = false }: BetShareCardProps) {
  const Colors = useColors();
  const shareCardStyles = useMemo(() => makeShareCardStyles(Colors), [Colors]);
  const d = new Date(bet.date);
  const dateStr = String(d.getMonth() + 1) + '/' + String(d.getDate()) + '/' + String(d.getFullYear()).slice(-2);
  const statusColor = getStatusColor(bet.status, Colors);
  const statusLabel = getStatusLabel(bet.status);
  const cardBg = getCardTint(bet.status, Colors);
  const cardBorder = getCardBorder(bet.status, Colors);

  const isParlay = bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0;
  const singleLegColor = getStatusColor(bet.status, Colors);
  const notes = splitNotes(bet.note);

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
        {bet.status === 'pending' ? (
          <View style={[shareCardStyles.statusChip, { backgroundColor: statusColor + '1A' }]}>
            <Text style={[shareCardStyles.statusText, { color: statusColor }]}>{statusLabel}</Text>
          </View>
        ) : (
          // A settled bet goes out stamped with its result (no date on the stamp).
          <Stamp label={statusLabel.toUpperCase()} color={statusColor} size="md" delay={320} paper={blendOver(cardBg, Colors.background)} style={{ marginVertical: -4 }} testID={`share-stamp-${bet.id}`} />
        )}
      </View>

      <View style={shareCardStyles.amountOddsRow}>
        {bet.isFreeBet && (
          <View style={shareCardStyles.freeBadge}>
            <Text style={[shareCardStyles.freeBadgeText, { color: Colors.background }]}>FREE</Text>
          </View>
        )}
        <Pop trigger={privacyMode} kind="label" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          {privacyMode ? (
            <Text style={shareCardStyles.oddsText}>{formatOdds(bet.odds)}</Text>
          ) : (
            <>
              <Text style={shareCardStyles.amountText}>{fmtWithDollar(bet.amount) + ' to win ' + fmtWithDollar(bet.toWin)} </Text>
              <Text style={shareCardStyles.oddsText}>({formatOdds(bet.odds)})</Text>
            </>
          )}
        </Pop>
        {notes.length > 0 ? (
          <View style={shareCardStyles.notesBadges}>
            {notes.map(n => (
              <View key={n} style={[shareCardStyles.notesBadge, { backgroundColor: Colors.gradientOrange }]}>
                <Text style={[shareCardStyles.notesBadgeText, { color: Colors.background }]} numberOfLines={1}>{n.toUpperCase()}</Text>
              </View>
            ))}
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
                  {leg.team}{leg.betType ? ' ' + leg.betType : ''}
                </Text>
              </View>
            );
          })
        ) : (
          <View style={shareCardStyles.legRow}>
            <View style={[shareCardStyles.legDot, { backgroundColor: singleLegColor }]} />
            <Text style={shareCardStyles.legText} numberOfLines={1}>
              {bet.team ?? bet.sport}{bet.betType ? ' ' + bet.betType : ''}
            </Text>
          </View>
        )}
      </View>
      {withCode && (
        <View style={{ marginTop: 12 }}>
          <BetCode id={bet.id} color={Colors.textSecondary} testID="share-bet-code" />
        </View>
      )}
    </View>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    handleBar: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: C.textMuted,
      alignSelf: 'center' as const,
      marginTop: 10,
    },
    header: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 14,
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
    closeBtn: {
      padding: 4,
    },
    privacyRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
      backgroundColor: C.card,
    },
    privacyRowLeft: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 7,
    },
    privacyRowLabel: {
      color: C.textSecondary,
      fontSize: 13,
      fontWeight: '600' as const,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 48,
    },
    captureContainer: {
      backgroundColor: C.background,
      borderRadius: 20,
      overflow: 'hidden' as const,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: C.border,
    },
    brandHeader: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      backgroundColor: C.card,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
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
      backgroundColor: C.textMuted,
    },
    brandSub: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '500' as const,
      letterSpacing: 0.3,
    },
    brandDate: {
      color: C.textMuted,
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
      borderTopColor: C.border,
      alignItems: 'center' as const,
      backgroundColor: C.card,
    },
    footerText: {
      color: C.textMuted,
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
    // A dark key inside the sunset ring, as tall as the old button.
    exportKey: {
      paddingVertical: 13,
      gap: 8,
    },
    exportBtnText: {
      color: '#F1F5F9',
      fontSize: 15,
      fontWeight: '700' as const,
      letterSpacing: 0.3,
    },
  });
}

export default function ShareBetsSheet({ visible, onClose, bets, initialPrivacyMode = false }: Props) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const captureViewRef = useRef<View>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [privacyMode, setPrivacyMode] = useState<boolean>(initialPrivacyMode);

  React.useEffect(() => {
    if (visible) setPrivacyMode(initialPrivacyMode);
  }, [visible, initialPrivacyMode]);

  const today = new Date();
  const dateStr = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const handleExport = useCallback(async () => {
    if (!captureViewRef.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setExporting(true);
    try {
      if (Platform.OS === 'web') {
        const lines = [
          'SUMMR \u2014 My Bets',
          dateStr,
          '',
          ...bets.map(b => {
            const d = new Date(b.date);
            const dStr = String(d.getMonth() + 1) + '/' + String(d.getDate()) + '/' + String(d.getFullYear()).slice(-2);
            const label = b.isParlay && b.parlayLegs && b.parlayLegs.length > 0
              ? b.parlayLegs.map(l => l.team).join(' + ')
              : (b.team ?? b.sport);
            const book = b.sportsbook ?? '';
            const league = b.league ?? '';
            const status = getStatusLabel(b.status);
            return dStr + '  ' + label + '  ' + formatOdds(b.odds) + '  ' + fmtWithDollar(b.amount) + ' to win ' + fmtWithDollar(b.toWin) + '  [' + book + (league ? ' \u00b7 ' + league : '') + ']  ' + status;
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
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: bets.length === 1 ? 'Share Bet' : 'Share Bets' });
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
    // A page sheet: swiped down to close, as iOS sheets are.
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.handleBar} testID="share-sheet-handle" />
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{bets.length === 1 ? 'Share Bet' : 'Share Bets'}</Text>
          <Pressable onPress={onClose} style={styles.closeBtn} testID="share-sheet-close">
            <X size={20} color={Colors.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.privacyRow}>
          <View style={styles.privacyRowLeft}>
            <Eye size={15} color={privacyMode ? Colors.gradientTeal : Colors.textMuted} />
            <Text style={[styles.privacyRowLabel, privacyMode && { color: Colors.gradientTeal }]}>Privacy Mode</Text>
          </View>
          <Toggle value={privacyMode} onValueChange={togglePrivacy} testID="share-privacy-toggle" />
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
                  withCode={bets.length === 1}
                />
              ))}
            </View>

            <View style={styles.captureFooter}>
              <Text style={styles.footerText}>summr.app</Text>
            </View>
          </View>

          <RingKey
            style={exporting ? styles.exportBtnDisabled : undefined}
            contentStyle={styles.exportKey}
            onPress={handleExport}
            disabled={exporting}
            sheenDelay={600}
            testID="export-btn"
          >
            {exporting ? (
              <ActivityIndicator color="#F1F5F9" size="small" />
            ) : (
              <>
                <Share2 size={16} color="#CBD5E1" />
                <Text style={styles.exportBtnText}>Share as Image</Text>
              </>
            )}
          </RingKey>
        </ScrollView>
      </View>
    </Modal>
  );
}
