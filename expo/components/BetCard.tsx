import React, { useRef, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Easing, Pressable, GestureResponderEvent } from 'react-native';
import Stamp, { blendOver } from '@/components/premium/Stamp';
import { fadeTo, springTo } from '@/constants/motion';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { Bet, BetResult } from '@/types/bet';
import { formatNumber, formatOdds } from '@/utils/calculations';
import { splitNotes } from '@/utils/notes';
import Ticket, { tearDash, ticketEdge } from '@/components/Ticket';

/** How far a finger may travel between touch and release and still be a tap. */
const TAP_SLOP = 12;
/** Note badges shown on a card; past these, "+1". */
const MAX_NOTE_BADGES = 2;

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
  isNew?: boolean;
  staggerDelay?: number;
}

function getCardTint(status: BetResult, C: ColorScheme): string {
  switch (status) {
    case 'win': return C.winBg;
    case 'loss': return C.lossBg;
    case 'push': return C.pushBg;
    default: return C.card;
  }
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    // A ticket (components/Ticket): the stub, everything about the bet, above
    // the perforation, and the pick or the legs below it. It draws its own
    // card, edge and all, so the notches are holes.
    card: {
      marginBottom: 8,
    },
    stub: {
      paddingHorizontal: 14,
      paddingTop: 14,
    },
    body: {
      paddingHorizontal: 14,
      paddingBottom: 14,
      gap: 3,
    },
    infoRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    infoText: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '500' as const,
    },
    stamp: {
      marginVertical: -3,
      marginRight: 2,
    },
    statusLabel: {
      fontSize: 11,
      fontWeight: '700' as const,
      letterSpacing: 0.5,
      textTransform: 'uppercase' as const,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    stakeText: {
      color: C.textSecondary,
      fontSize: 13,
    },
    freeBadge: {
      backgroundColor: C.gradientFuschia,
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 4,
    },
    freeBadgeText: {
      color: C.background,
      fontSize: 9,
      fontWeight: '700' as const,
    },
    oddsText: {
      color: C.gradientTeal,
      fontSize: 13,
      fontWeight: '700' as const,
      letterSpacing: 0.2,
    },
    noteBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      flexShrink: 1,
    },
    noteBadge: {
      backgroundColor: C.gradientOrange,
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 4,
      maxWidth: 120,
      flexShrink: 1,
    },
    // Two side by side share the room one had.
    noteBadgeShared: {
      maxWidth: 96,
    },
    noteBadgeMore: {
      flexShrink: 0,
    },
    noteBadgeText: {
      color: C.background,
      fontSize: 9,
      fontWeight: '700' as const,
    },
    teamText: {
      color: C.textPrimary,
      fontSize: 13,
      flex: 1,
      fontWeight: '600' as const,
    },
    legRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 8,
    },
    legStatusDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    dotWin: {
      backgroundColor: C.win,
    },
    dotLoss: {
      backgroundColor: C.loss,
    },
    dotPush: {
      backgroundColor: C.push,
    },
    dotOpen: {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderColor: C.textMuted,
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
      borderColor: C.textMuted,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    checkboxSelected: {
      borderColor: C.gradientTeal,
      backgroundColor: C.gradientTeal,
    },
    checkboxInner: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: C.white,
    },
  });
}

export default React.memo(function BetCard({ bet, onPress, onLongPress, privacyMode = false, reorderMode = false, selectMode = false, isSelected = false, isNew = false, staggerDelay = 0 }: BetCardProps) {
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  // Where the finger landed, so a release can tell a tap from a short drag.
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const entranceOpacity = useRef(new Animated.Value(0)).current;
  const entranceTranslateY = useRef(new Animated.Value(isNew ? 32 : 16)).current;
  const entranceScale = useRef(new Animated.Value(isNew ? 0.9 : 1)).current;

  useEffect(() => {
    if (isNew) {
      Animated.sequence([
        Animated.delay(staggerDelay),
        Animated.parallel([
          fadeTo(entranceOpacity, 1, 220),
          springTo(entranceTranslateY, 0, 'spring'),
          springTo(entranceScale, 1, 'spring'),
        ]),
      ]).start();
    } else {
      Animated.sequence([
        Animated.delay(staggerDelay),
        Animated.parallel([
          fadeTo(entranceOpacity, 1, 240),
          springTo(entranceTranslateY, 0, 'spring'),
        ]),
      ]).start();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePressIn = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    pressOriginRef.current = Number.isFinite(pageX) && Number.isFinite(pageY) ? { x: pageX, y: pageY } : null;
    Animated.timing(scaleAnim, { toValue: 0.975, duration: 110, easing: Easing.bezier(0.3, 0, 0.4, 1), useNativeDriver: true }).start();
  };

  const handlePressOut = () => {
    springTo(scaleAnim, 1, 'spring').start();
  };

  const handlePress = (e: GestureResponderEvent) => {
    const origin = pressOriginRef.current;
    pressOriginRef.current = null;
    const { pageX, pageY } = e.nativeEvent;
    // A drag too small for the list to claim as a scroll still ends in a
    // release over this card, which used to read as a tap. If the finger
    // travelled at all, it was a scroll attempt. Missing coordinates fall
    // through and open the bet, so this can never block a real tap.
    if (origin && Number.isFinite(pageX) && Number.isFinite(pageY)) {
      const travelled = Math.hypot(pageX - origin.x, pageY - origin.y);
      if (travelled > TAP_SLOP) return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // The slip lifts off the list as its sheet comes up, then settles back.
    if (!reorderMode && !selectMode) {
      Animated.sequence([
        Animated.timing(scaleAnim, { toValue: 1.035, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        springTo(scaleAnim, 1, 'spring'),
      ]).start();
    }
    onPress();
  };

  const handleLongPress = () => {
    if (onLongPress) {
      onLongPress();
    } else if (!reorderMode) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onPress();
    }
  };

  const d = new Date(bet.date);
  const dateStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;

  const statusLabel = bet.status === 'pending' ? 'Open' : bet.status === 'win' ? 'Won' : bet.status === 'loss' ? 'Lost' : 'Pushed';

  const toWin = bet.toWin;
  // A stake can be part cash, part promo. Legacy bets only carry the boolean.
  const freeAmount = bet.freeBetAmount ?? (bet.isFreeBet ? bet.amount : 0);
  const fullyFree = freeAmount > 0 && freeAmount >= bet.amount;

  const fmt = (n: number | undefined | null) => {
    if (n == null || isNaN(n)) return '0.00';
    if (Number.isInteger(n)) {
      return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    }
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const cardBg = bet.status !== 'pending' ? getCardTint(bet.status, Colors) : Colors.card;
  // Each note its own badge; past two, a count of the rest.
  const notes = splitNotes(bet.note);

  const statusColor = bet.status === 'win' ? Colors.win
    : bet.status === 'loss' ? Colors.loss
    : bet.status === 'push' ? Colors.push
    : Colors.textMuted;

  const selectBg = isSelected ? 'rgba(0,178,169,0.10)' : cardBg;

  const glowBg = selectMode ? selectBg : cardBg;

  const cardInner = (
    <Animated.View style={[styles.card, { transform: [{ scale: scaleAnim }] }]}>
      <Ticket
        fill={glowBg}
        edge={ticketEdge(Colors, isDark)}
        dash={tearDash(Colors, isDark, bet.status)}
        notch={8}
        above={4}
        below={4}
        inset={14}
        stubStyle={styles.stub}
        bodyStyle={styles.body}
        testID={`bet-ticket-${bet.id}`}
        stub={(
          <>
            <View style={styles.infoRow}>
              <Text style={styles.infoText}>{dateStr} - {bet.sportsbook ?? 'Unknown'}{bet.league ? ` - ${bet.league}` : ''}</Text>
              <View style={styles.infoRowRight}>
                {selectMode && (
                  <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                    {isSelected && <View style={styles.checkboxInner} />}
                  </View>
                )}
                {bet.status === 'pending' ? (
                  <Text style={[styles.statusLabel, { color: statusColor }]}>{statusLabel}</Text>
                ) : (
                  // A settled slip carries its stamp.
                  <Stamp label={statusLabel.toUpperCase()} color={statusColor} size="sm" delay={staggerDelay + 280} paper={blendOver(glowBg, Colors.background)} style={styles.stamp} testID={`bet-stamp-${bet.id}`} />
                )}
              </View>
            </View>
            <View style={styles.topRow}>
              {freeAmount > 0 && (
                <View style={styles.freeBadge}>
                  {/* The amount is part of the stake, so it stays hidden under
                      privacy mode the same way the stake line does. */}
                  <Text style={styles.freeBadgeText}>
                    {fullyFree || privacyMode ? 'FREE' : `$${fmt(freeAmount)} FREE`}
                  </Text>
                </View>
              )}
              {privacyMode ? (
                <Text style={styles.oddsText} numberOfLines={1}>{formatOdds(bet.odds)}</Text>
              ) : (
                <>
                  <Text style={styles.stakeText} numberOfLines={1}>${fmt(bet.amount)} to win ${fmt(toWin)} </Text>
                  <Text style={styles.oddsText}>({formatOdds(bet.odds)})</Text>
                </>
              )}
              <View style={{ flex: 1 }} />
              {notes.length > 0 ? (
                <View style={styles.noteBadges} testID={`bet-notes-${bet.id}`}>
                  {notes.slice(0, MAX_NOTE_BADGES).map(n => (
                    <View key={n} style={[styles.noteBadge, notes.length > 1 && styles.noteBadgeShared]}>
                      <Text style={styles.noteBadgeText} numberOfLines={1}>{n.toUpperCase()}</Text>
                    </View>
                  ))}
                  {notes.length > MAX_NOTE_BADGES && (
                    <View style={[styles.noteBadge, styles.noteBadgeMore]}>
                      <Text style={styles.noteBadgeText}>+{formatNumber(notes.length - MAX_NOTE_BADGES)}</Text>
                    </View>
                  )}
                </View>
              ) : null}
            </View>
          </>
        )}
      >
        {bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0 ? (
          bet.parlayLegs.map((leg) => (
            <View key={leg.id} style={styles.legRow} testID={`bet-leg-${leg.id}`}>
              <View testID={`bet-leg-dot-${leg.id}`} style={[
                styles.legStatusDot,
                leg.status === 'win' ? styles.dotWin
                  : leg.status === 'loss' ? styles.dotLoss
                  : leg.status === 'push' ? styles.dotPush
                  : styles.dotOpen,
              ]} />
              <Text style={styles.teamText} numberOfLines={1}>
                {leg.team}{leg.betType ? ` ${leg.betType}` : ''}
              </Text>
            </View>
          ))
        ) : (
          <Text style={styles.teamText} numberOfLines={1}>
            {bet.team ?? bet.sport}{bet.betType ? ` ${bet.betType}` : ''}
          </Text>
        )}
      </Ticket>
    </Animated.View>
  );

  return (
    <Animated.View
      style={{
        opacity: entranceOpacity,
        transform: [
          { translateY: entranceTranslateY },
          { scale: isNew ? entranceScale : 1 },
        ],
      }}
    >
      {/* In reorder mode a tap does nothing, but pressing and holding still
          works: it's how reorder mode is left, the same way it was entered. */}
      <Pressable
        onPress={reorderMode ? undefined : handlePress}
        onLongPress={handleLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        delayLongPress={500}
        testID={`bet-card-${bet.id}`}
      >
        {cardInner}
      </Pressable>
    </Animated.View>
  );
});
