import React, { useRef, useState, useCallback, useMemo } from 'react';
import {
  View,
  StyleSheet,
  Modal,
  ScrollView,
  Platform,
  ActivityIndicator,
  Share,
  Animated,
  Easing,
  Image,
} from 'react-native';
import { Text } from '@/components/MonoText';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { X, Share2, Eye } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { Bet, BetResult } from '@/types/bet';
import { formatOdds, formatSlipAmount } from '@/utils/calculations';
import { splitNotes } from '@/utils/notes';
import Stamp, { blendOver } from '@/components/premium/Stamp';
import RingKey, { useRingInk } from '@/components/premium/RingKey';
import Toggle from '@/components/premium/Toggle';
import Pop from '@/components/premium/Pop';
import BetCode from '@/components/premium/BetCode';
import Key from '@/components/premium/Key';
import Rise from '@/components/premium/Rise';
import Fold from '@/components/premium/Fold';
import Ticket from '@/components/Ticket';
import { receipt } from '@/constants/fonts';
import { motionReduced, springTo } from '@/constants/motion';

/**
 * The share image follows the app's light or dark mode and takes the bet's
 * colour, like a slip in the list. It has no background of its own, so every
 * fill is solid: each tint is worked out over the app's background.
 */
const SLIP_DARK = {
  ink: '#F1F5F9', muted: '#8291A7', stakeInk: '#94A3B8', oddsInk: '#00B2A9', rule: 'rgba(255,255,255,0.10)',
  fill: { win: '#09222B', loss: '#251424', push: '#271C17', pending: '#161B2E' },
  edge: { win: '#182F38', loss: '#322231', push: '#342925', pending: '#24293B' },
  tear: { win: '#24515C', loss: '#5A2E42', push: '#5A4130', pending: '#2C3358' },
  stamp: { win: '#00B2A9', loss: '#EF426F', push: '#FF8200', pending: '#8291A7' },
  dot: { win: '#00B2A9', loss: '#EF426F', push: '#FF8200', pending: '#8291A7' },
  grain: 0.3,
  // A dark code doesn't scan, so in dark mode it sits on a light label.
  codeInk: '#0F172A', codeLabel: '#E9EEF5',
};
const SLIP_LIGHT = {
  ink: '#0F172A', muted: '#475569', stakeInk: '#1E293B', oddsInk: '#00665F', rule: 'rgba(15,23,42,0.18)',
  fill: { win: '#C6E5E4', loss: '#F1D2DB', push: '#F2DDC8', pending: '#FFFFFF' },
  edge: { win: 'rgba(0,148,140,0.35)', loss: 'rgba(214,56,96,0.35)', push: 'rgba(217,107,0,0.35)', pending: 'rgba(15,23,42,0.12)' },
  tear: { win: 'rgba(0,148,140,0.45)', loss: 'rgba(214,56,96,0.45)', push: 'rgba(217,107,0,0.45)', pending: '#CBD5E1' },
  stamp: { win: '#00857E', loss: '#C42F56', push: '#C25F00', pending: '#475569' },
  dot: { win: '#00948C', loss: '#D63860', push: '#D96B00', pending: '#64748B' },
  grain: 0.22,
  codeInk: '#0F172A', codeLabel: 'transparent',
};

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

/** Writes an amount as the slips do: in dollars, or in units with Tracking Mode on units. */
type Money = (n: number) => string;

interface BetShareCardProps {
  bet: Bet;
  isLast: boolean;
  privacyMode: boolean;
  /** Sharing just this one: it carries its Summr code. */
  withCode?: boolean;
  money: Money;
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

function BetShareCard({ bet, isLast, privacyMode, withCode = false, money }: BetShareCardProps) {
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
              <Text style={shareCardStyles.amountText}>{money(bet.amount) + ' to win ' + money(bet.toWin)} </Text>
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

const WORD: Record<Exclude<BetResult, 'pending'>, string> = { win: 'WON', loss: 'LOST', push: 'PUSHED' };

/**
 * One bet, shared on its own: the image is its slip, notches and all. Its
 * stub carries the Summr mark, the day it's shared and everything about the
 * bet; it's stamped with its result (no date on the stamp), and under its legs
 * is its Summr code, to import it straight into someone else's Summr.
 */
function ShareSlip({ bet, privacyMode, money }: { bet: Bet; privacyMode: boolean; money: Money }) {
  const isDark = useIsDark();
  const P = isDark ? SLIP_DARK : SLIP_LIGHT;
  const d = new Date(bet.date);
  const dateStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
  const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
  const notes = splitNotes(bet.note);
  const freeAmount = bet.freeBetAmount ?? (bet.isFreeBet ? bet.amount : 0);
  const legs = bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0
    ? bet.parlayLegs.map(l => ({ id: l.id, name: `${l.team}${l.betType ? ` ${l.betType}` : ''}`, status: l.status }))
    : [{ id: 'pick', name: `${bet.team ?? bet.sport}${bet.betType ? ` ${bet.betType}` : ''}`, status: bet.status }];
  return (
    <Ticket
      fill={P.fill[bet.status]}
      edge={P.edge[bet.status]}
      dash={P.tear[bet.status]}
      grain={P.grain}
      notch={9}
      above={4}
      below={8}
      inset={16}
      stubStyle={slip.stub}
      bodyStyle={slip.body}
      testID="share-slip"
      stub={(
        <>
          <Image source={require('@/assets/images/wordmark.png')} style={slip.logo} resizeMode="contain" accessibilityLabel="Summr" />
          <Text style={[slip.tagline, { color: P.muted }]}>BET TRACKER · {today}</Text>
          <View style={[slip.rule, { borderColor: P.rule }]} />
          <Text style={[slip.info, { color: P.muted }]} numberOfLines={1}>
            {dateStr} - {bet.sportsbook ?? 'Unknown'}{bet.league ? ` - ${bet.league}` : ''}
          </Text>
          <View style={slip.stakeRow}>
            {freeAmount > 0 && (
              <View style={[slip.badge, slip.freeBadge]}>
                <Text style={slip.badgeText}>FREE</Text>
              </View>
            )}
            {/* Privacy Mode: the stake folds away and the odds slide into its place. */}
            <View style={slip.stakeLine}>
              <Fold folded={privacyMode}>
                <Text style={[slip.stake, { color: P.stakeInk }]} numberOfLines={1}>
                  {money(bet.amount)} to win {money(bet.toWin)}
                </Text>
              </Fold>
              <Fold folded={privacyMode}><Text style={[slip.odds, { color: P.oddsInk }]}>(</Text></Fold>
              <Text style={[slip.odds, { color: P.oddsInk }]}>{formatOdds(bet.odds)}</Text>
              <Fold folded={privacyMode}><Text style={[slip.odds, { color: P.oddsInk }]}>)</Text></Fold>
            </View>
            {/* To the right of the stake; under it, on a line of their own, when there's no room beside it. */}
            {notes.length > 0 && (
              <View style={slip.notes}>
                {notes.map(n => (
                  <View key={n} style={[slip.badge, slip.noteBadge]}>
                    <Text style={slip.badgeText} numberOfLines={1}>{n.toUpperCase()}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
          {/* Settled, it's stamped with its result once the slip has dropped in. */}
          {bet.status !== 'pending' && (
            <Stamp
              label={WORD[bet.status]}
              color={P.stamp[bet.status]}
              size="lg"
              delay={760}
              paper={P.fill[bet.status]}
              style={slip.stamp}
              testID={`share-stamp-${bet.id}`}
            />
          )}
        </>
      )}
    >
      <View style={slip.legs}>
        {legs.map(l => (
          <View key={l.id} style={slip.legRow}>
            <View
              style={[
                slip.legDot,
                l.status === 'pending'
                  ? { borderWidth: 1.5, borderColor: P.dot.pending }
                  : { backgroundColor: P.dot[l.status] },
              ]}
            />
            <Text style={[slip.legName, { color: P.ink }]} numberOfLines={1}>{l.name}</Text>
          </View>
        ))}
      </View>
      <View style={slip.codeBlock}>
        <View style={[slip.codeLabel, { backgroundColor: P.codeLabel, paddingVertical: isDark ? 8 : 0, paddingHorizontal: isDark ? 10 : 0 }]}>
          <BetCode id={bet.id} width={246} height={36} color={P.codeInk} showText={false} testID="share-bet-code" />
        </View>
        <Text style={[slip.importLine, { color: P.muted }]}>IMPORT INTO SUMMR TO ADD THIS BET</Text>
        <Text style={[slip.site, { color: P.muted }]}>summr.app</Text>
      </View>
    </Ticket>
  );
}

const slip = StyleSheet.create({
  stub: { height: 128, paddingTop: 20, paddingHorizontal: 22 },
  body: { paddingBottom: 20 },
  logo: { height: 20, width: 88 },
  tagline: { marginTop: 6, fontSize: 9, lineHeight: 11, letterSpacing: 2, ...receipt(600) },
  rule: { height: 0, marginTop: 14, marginBottom: 12, borderTopWidth: 1, borderStyle: 'dashed' },
  info: { fontSize: 11.5, lineHeight: 15, ...receipt(500) },
  stakeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 6, minHeight: 17, marginTop: 8 },
  notes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 4, marginLeft: 'auto', maxWidth: '100%' },
  stakeLine: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  stake: { fontSize: 13, lineHeight: 17, marginRight: 8, ...receipt(500) },
  odds: { fontSize: 13, lineHeight: 17, ...receipt(700) },
  badge: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3 },
  freeBadge: { backgroundColor: '#EF426F' },
  noteBadge: { backgroundColor: '#FF8200', flexShrink: 1 },
  badgeText: { color: '#0A0E1A', fontSize: 8.5, lineHeight: 12, ...receipt(700) },
  stamp: { position: 'absolute', top: 18, right: 20 },
  legs: { paddingHorizontal: 22, gap: 7 },
  legRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legDot: { width: 9, height: 9, borderRadius: 4.5 },
  legName: { flex: 1, fontSize: 13, lineHeight: 18, ...receipt(600) },
  codeBlock: { marginTop: 20, paddingHorizontal: 22, alignItems: 'center' },
  codeLabel: { borderRadius: 8 },
  importLine: { marginTop: 8, paddingLeft: 1.2, fontSize: 8.5, lineHeight: 11, letterSpacing: 1.2, ...receipt(600) },
  site: { marginTop: 8, paddingLeft: 1.8, fontSize: 9, lineHeight: 11, letterSpacing: 1.8, ...receipt(600) },
});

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
      marginVertical: -11,
      marginRight: -10,
    },
    slipRoom: {
      marginBottom: 16,
    },
    // Lifted, the slip casts a deeper shadow.
    liftShadow: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: 16,
      boxShadow: '0px 18px 22px rgba(0,0,0,0.45)',
    },
    flash: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: 16,
      backgroundColor: '#FFFFFF',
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

export default function ShareBetsSheet({ visible, onClose, bets, trackingMode, unitSize, initialPrivacyMode = false }: Props) {
  const money = useCallback<Money>(n => formatSlipAmount(n, trackingMode, unitSize), [trackingMode, unitSize]);
  const ink = useRingInk();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const captureViewRef = useRef<View>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [privacyMode, setPrivacyMode] = useState<boolean>(initialPrivacyMode);
  const single = bets.length === 1;

  // Share as Image: the slip lifts off the sheet and a flash runs over it, as
  // if it were being captured. Both sit outside what's captured.
  const lift = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const snap = useCallback(() => {
    if (motionReduced()) return;
    lift.setValue(0);
    flash.setValue(0.75);
    Animated.parallel([
      Animated.sequence([
        springTo(lift, 1, 'spring'),
        Animated.delay(240),
        springTo(lift, 0, 'spring'),
      ]),
      Animated.timing(flash, { toValue: 0, duration: 420, delay: 60, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [lift, flash]);

  React.useEffect(() => {
    if (visible) setPrivacyMode(initialPrivacyMode);
  }, [visible, initialPrivacyMode]);

  const today = new Date();
  const dateStr = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const handleExport = useCallback(async () => {
    if (!captureViewRef.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    snap();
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
            return dStr + '  ' + label + '  ' + formatOdds(b.odds) + '  ' + money(b.amount) + ' to win ' + money(b.toWin) + '  [' + book + (league ? ' \u00b7 ' + league : '') + ']  ' + status;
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
  }, [bets, dateStr, snap, money]);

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
          <Key onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close" testID="share-sheet-close">
            <X size={18} color={Colors.textSecondary} />
          </Key>
        </View>

        <Rise index={0} delay={150} step={70} distance={26}>
          <View style={styles.privacyRow}>
            <View style={styles.privacyRowLeft}>
              <Eye size={15} color={privacyMode ? Colors.gradientTeal : Colors.textMuted} />
              <Text style={[styles.privacyRowLabel, privacyMode && { color: Colors.gradientTeal }]}>Privacy Mode</Text>
            </View>
            <Toggle value={privacyMode} onValueChange={togglePrivacy} testID="share-privacy-toggle" />
          </View>
        </Rise>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {single ? (
            // Just this one: the image is its slip, which drops in and gets stamped.
            <Rise index={1} delay={150} step={70} distance={26} style={styles.slipRoom}>
              <Animated.View
                style={{
                  transform: [
                    { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) },
                    { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }) },
                  ],
                }}
              >
                <Animated.View pointerEvents="none" style={[styles.liftShadow, { opacity: lift }]} />
                <View ref={captureViewRef} collapsable={false}>
                  <ShareSlip bet={bets[0]} privacyMode={privacyMode} money={money} />
                </View>
                <Animated.View pointerEvents="none" style={[styles.flash, { opacity: flash }]} />
              </Animated.View>
            </Rise>
          ) : (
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
                  money={money}
                />
              ))}
            </View>

            <View style={styles.captureFooter}>
              <Text style={styles.footerText}>summr.app</Text>
            </View>
          </View>
          )}

          <Rise index={2} delay={150} step={70} distance={26}>
          <RingKey
            style={exporting ? styles.exportBtnDisabled : undefined}
            contentStyle={styles.exportKey}
            onPress={handleExport}
            disabled={exporting}
            sheenDelay={600}
            testID="export-btn"
          >
            {exporting ? (
              <ActivityIndicator color={ink.ink} size="small" />
            ) : (
              <>
                <Share2 size={16} color={ink.soft} />
                <Text style={[styles.exportBtnText, { color: ink.ink }]}>Share as Image</Text>
              </>
            )}
          </RingKey>
          </Rise>
        </ScrollView>
      </View>
    </Modal>
  );
}
