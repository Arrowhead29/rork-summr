import React, { useRef, useMemo, useEffect, useContext, useState } from 'react';
import { View, StyleSheet, Animated, Easing, Pressable, GestureResponderEvent } from 'react-native';
import { Text } from '@/components/MonoText';
import Stamp, { blendOver } from '@/components/premium/Stamp';
import { ListMotionContext } from '@/components/premium/listMotion';
import { fadeTo, springTo } from '@/constants/motion';
import { receipt } from '@/constants/fonts';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { Bet, BetResult } from '@/types/bet';
import { formatNumber, formatOdds, formatSlipAmount } from '@/utils/calculations';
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
  /** Its details are open beside the list (the open Duo): its edge lights up teal. */
  shown?: boolean;
  isNew?: boolean;
  staggerDelay?: number;
  /** Changed, the slip lands again (coming back to the tab): a shorter rise. */
  landKey?: number;
  /** It doesn't land by itself: whatever it's on brings it in (a slip hung in the Rafters). */
  still?: boolean;
}

function getCardTint(status: BetResult, C: ColorScheme): string {
  switch (status) {
    case 'win': return C.winBg;
    case 'loss': return C.lossBg;
    case 'push': return C.pushBg;
    default: return C.card;
  }
}

/** A settled leg's light: lit a little hotter where the light catches it, and glowing. */
const LEG_LED = {
  win: { image: 'radial-gradient(circle at 35% 30%, #D9FFFB 0%, #2EE6D9 38%, #00B2A9 100%)', glow: '0px 0px 6px rgba(0,229,214,0.75)' },
  loss: { image: 'radial-gradient(circle at 35% 30%, #FFE1E8 0%, #FF6A8E 38%, #EF426F 100%)', glow: '0px 0px 6px rgba(255,92,134,0.7)' },
  push: { image: 'radial-gradient(circle at 35% 30%, #FFF3CF 0%, #FFD45C 38%, #FBBF24 100%)', glow: '0px 0px 6px rgba(251,191,36,0.65)' },
} as const;

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    // A ticket (components/Ticket): the stub, everything about the bet, above
    // the perforation, and the pick or the legs below it. It draws its own
    // card, edge and all, so the notches are holes.
    card: {
      marginBottom: 8,
    },
    // The slip stands up off the screen, a soft drop under it.
    lift: {
      borderRadius: 16,
      boxShadow: '0px 12px 24px rgba(0,0,0,0.35)',
    },
    // On light, a soft shadow under each slip: it sits up off the page as it does on dark.
    liftLight: {
      borderRadius: 16,
      boxShadow: '0px 1px 2px rgba(15,23,42,0.07), 0px 6px 16px rgba(15,23,42,0.07)',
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
      lineHeight: 14,
      ...receipt(500),
    },
    stamp: {
      marginVertical: -3,
      marginRight: 2,
    },
    statusLabel: {
      fontSize: 11,
      lineHeight: 14,
      letterSpacing: 0.5,
      textTransform: 'uppercase' as const,
      ...receipt(700),
    },
    // The stake and its notes. The amounts are never cut short for the notes'
    // sake: with no room beside them, the notes drop to a line of their own.
    topRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 6,
      rowGap: 5,
    },
    stakeText: {
      color: C.textSecondary,
      fontSize: 13,
      lineHeight: 17,
      ...receipt(500),
    },
    stakeGap: {
      marginRight: 8,
    },
    // The odds always show whole; the notes give way first.
    noShrink: {
      flexShrink: 0,
    },
    // The stake and the odds after it, on one line; hiding amounts folds the stake (and the odds' brackets) away.
    stakeLine: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
    },
    unmeasured: {
      opacity: 0,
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
      lineHeight: 12,
      ...receipt(700),
    },
    oddsText: {
      color: C.gradientTeal,
      fontSize: 13,
      lineHeight: 17,
      ...receipt(700),
    },
    noteBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
      flexShrink: 1,
      marginLeft: 'auto',
      maxWidth: '100%',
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
      lineHeight: 12,
      ...receipt(700),
    },
    teamText: {
      color: C.textPrimary,
      fontSize: 13,
      lineHeight: 17,
      flex: 1,
      ...receipt(600),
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
    // Picking bets to share: the circle sits in the line it's on without making
    // it any taller (16 high in a 14 line), so nothing on the slip moves as it shows.
    checkbox: {
      width: 16,
      height: 16,
      marginVertical: -1,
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

/**
 * The stake and the odds after it. Hiding amounts fades the stake and the
 * odds' brackets and slides the odds over into the stake's place: laid out
 * once, with everything showing, and moved by `hidden` (0 showing, 1 hidden)
 * on the native driver, so the slip itself never redraws for it.
 */
function StakeLine({ stake, odds, hidden, hiddenNow, styles, testID }: {
  stake: string;
  odds: string;
  hidden: Animated.Value;
  /** Hidden as it's drawn: until it's measured, it isn't shown, rather than shown wrong. */
  hiddenNow: boolean;
  styles: ReturnType<typeof makeStyles>;
  testID?: string;
}) {
  const [shift, setShift] = useState<number | null>(null);
  const stakeX = useRef<number | null>(null);
  const oddsX = useRef<number | null>(null);
  const measured = () => {
    if (stakeX.current == null || oddsX.current == null) return;
    const s = Math.round(oddsX.current - stakeX.current);
    setShift(prev => (prev === s ? prev : s));
  };
  // One after the other, so the odds never slide over the stake: hiding, the
  // stake fades and then the odds move over; showing, the odds move back and
  // then the stake fades in.
  const fade = useMemo(() => hidden.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' }), [hidden]);
  const slide = useMemo(
    () => (shift == null ? null : { transform: [{ translateX: hidden.interpolate({ inputRange: [0.3, 1], outputRange: [0, -shift], extrapolate: 'clamp' }) }] }),
    [hidden, shift],
  );
  return (
    <View style={[styles.stakeLine, shift == null && hiddenNow && styles.unmeasured]}>
      <Animated.View
        testID={testID}
        style={{ opacity: fade, flexShrink: 1 }}
        onLayout={e => {
          stakeX.current = e.nativeEvent.layout.x;
          measured();
        }}
      >
        <Text style={[styles.stakeText, styles.stakeGap]} numberOfLines={1}>{stake}</Text>
      </Animated.View>
      <Animated.View style={{ opacity: fade }}>
        <Text style={styles.oddsText}>(</Text>
      </Animated.View>
      <Animated.View
        style={[styles.noShrink, slide]}
        onLayout={e => {
          oddsX.current = e.nativeEvent.layout.x;
          measured();
        }}
      >
        <Text style={styles.oddsText} numberOfLines={1}>{odds}</Text>
      </Animated.View>
      <Animated.View style={[{ opacity: fade }, slide]}>
        <Text style={styles.oddsText}>)</Text>
      </Animated.View>
    </View>
  );
}

/**
 * Whether the list is in Sort, read when a slip's tapped rather than drawn:
 * turning Sort on or off then needn't redraw every slip in the list.
 */
export const Sorting = React.createContext<{ current: boolean }>({ current: false });

export default React.memo(function BetCard({ bet, trackingMode, unitSize, onPress, onLongPress, privacyMode = false, reorderMode = false, selectMode = false, isSelected = false, shown = false, isNew = false, staggerDelay = 0, landKey = 0, still = false }: BetCardProps) {
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  // Where the finger landed, so a release can tell a tap from a short drag.
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);

  // The list lands one slip at a time: each rises a little way, a little
  // smaller, and springs into place. A new bet drops in from further.
  const entranceOpacity = useRef(new Animated.Value(still ? 1 : 0)).current;
  const entranceTranslateY = useRef(new Animated.Value(still ? 0 : isNew ? 32 : 22)).current;
  const entranceScale = useRef(new Animated.Value(still ? 1 : isNew ? 0.9 : 0.95)).current;

  useEffect(() => {
    if (still) return;
    const a = Animated.sequence([
      Animated.delay(staggerDelay),
      Animated.parallel([
        fadeTo(entranceOpacity, 1, isNew ? 220 : 240),
        springTo(entranceTranslateY, 0, 'spring'),
        springTo(entranceScale, 1, 'spring'),
      ]),
    ]);
    a.start();
    return () => a.stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back on the tab, the slips in view rise again, a shorter way.
  const firstLand = useRef(landKey);
  useEffect(() => {
    if (landKey === firstLand.current) return;
    entranceOpacity.setValue(0);
    entranceTranslateY.setValue(12);
    entranceScale.setValue(1);
    const a = Animated.sequence([
      Animated.delay(staggerDelay),
      Animated.parallel([fadeTo(entranceOpacity, 1, 200), springTo(entranceTranslateY, 0, 'spring')]),
    ]);
    a.start();
    return () => a.stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landKey]);

  const handlePressIn = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    pressOriginRef.current = Number.isFinite(pageX) && Number.isFinite(pageY) ? { x: pageX, y: pageY } : null;
    Animated.timing(scaleAnim, { toValue: 0.975, duration: 110, easing: Easing.bezier(0.3, 0, 0.4, 1), useNativeDriver: true }).start();
  };

  const handlePressOut = () => {
    springTo(scaleAnim, 1, 'spring').start();
  };

  // Hiding amounts: the list's own value when there's a list (it moves every
  // slip at once, without redrawing them), or this card's, from its prop.
  const motion = useContext(ListMotionContext);
  const ownPrivacy = useRef(new Animated.Value(privacyMode ? 1 : 0)).current;
  useEffect(() => {
    ownPrivacy.setValue(privacyMode ? 1 : 0);
  }, [privacyMode, ownPrivacy]);
  const privacy = motion?.privacy ?? ownPrivacy;
  const privacyNow = motion ? motion.privacyOn.current : privacyMode;

  const sortingRef = useContext(Sorting);
  const sorting = () => reorderMode || sortingRef.current;

  const handlePress = (e: GestureResponderEvent) => {
    // In Sort a tap does nothing.
    if (sorting()) return;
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
    if (!selectMode) {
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
    } else if (!sorting()) {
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

  // In dollars or in units, as Settings > Tracking Mode has it.
  const amt = (n: number | undefined | null) => formatSlipAmount(n, trackingMode, unitSize);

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
        style={isDark ? styles.lift : styles.liftLight}
        fill={glowBg}
        edge={shown ? Colors.gradientTeal : ticketEdge(Colors, isDark)}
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
                {/* A settled slip carries its stamp; an open one carries nothing. */}
                {bet.status !== 'pending' && (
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
                    {fullyFree || privacyMode ? 'FREE' : `${amt(freeAmount)} FREE`}
                  </Text>
                </View>
              )}
              {/* Hiding amounts folds the stake away and the odds slide into its place. */}
              <StakeLine
                stake={`${amt(bet.amount)} to win ${amt(toWin)}`}
                odds={formatOdds(bet.odds)}
                hidden={privacy}
                hiddenNow={privacyNow}
                styles={styles}
                testID={`bet-stake-${bet.id}`}
              />
              {/* Over to the right; and under the stake, on a line of their own, when the two won't fit side by side. */}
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
              {/* Settled legs are lit like LEDs; an open one is an empty ring. */}
              <View testID={`bet-leg-dot-${leg.id}`} style={[
                styles.legStatusDot,
                leg.status === 'win' ? styles.dotWin
                  : leg.status === 'loss' ? styles.dotLoss
                  : leg.status === 'push' ? styles.dotPush
                  : styles.dotOpen,
                isDark && leg.status !== 'pending' && { experimental_backgroundImage: LEG_LED[leg.status].image, boxShadow: LEG_LED[leg.status].glow },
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
        onPress={handlePress}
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
