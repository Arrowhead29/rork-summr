import React, { useRef, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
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

function getCardBorderColor(status: BetResult): string {
  switch (status) {
    case 'win': return 'rgba(0, 178, 169, 0.30)';
    case 'loss': return 'rgba(223, 28, 121, 0.30)';
    case 'push': return 'rgba(244, 123, 32, 0.30)';
    default: return 'transparent';
  }
}

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    card: {
      borderRadius: 16,
      padding: 14,
      ...(isDark ? {
        ...DarkShadows.subtle,
        ...DARK_CARD_BORDER,
        marginBottom: 8,
      } : {
        marginBottom: 8,
        borderWidth: 1,
        borderColor: 'transparent',
        ...Shadows.subtle,
      }),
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
    noteBadge: {
      backgroundColor: C.gradientOrange,
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 4,
      maxWidth: 120,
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
      justifyContent: 'space-between' as const,
    },
    legStatusDot: {
      width: 14,
      height: 14,
      borderRadius: 7,
      marginLeft: 8,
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
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const entranceOpacity = useRef(new Animated.Value(0)).current;
  const entranceTranslateY = useRef(new Animated.Value(isNew ? 32 : 16)).current;
  const entranceScale = useRef(new Animated.Value(isNew ? 0.9 : 1)).current;

  useEffect(() => {
    if (isNew) {
      Animated.sequence([
        Animated.delay(staggerDelay),
        Animated.parallel([
          Animated.timing(entranceOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
          Animated.spring(entranceTranslateY, { toValue: 0, tension: 65, friction: 10, useNativeDriver: true }),
          Animated.spring(entranceScale, { toValue: 1, tension: 65, friction: 10, useNativeDriver: true }),
        ]),
      ]).start();
    } else {
      Animated.sequence([
        Animated.delay(staggerDelay),
        Animated.parallel([
          Animated.timing(entranceOpacity, { toValue: 1, duration: 260, useNativeDriver: true }),
          Animated.timing(entranceTranslateY, { toValue: 0, duration: 260, useNativeDriver: true }),
        ]),
      ]).start();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const cardBg = bet.status !== 'pending' ? getCardTint(bet.status, Colors) : Colors.card;
  const cardBorder = bet.status !== 'pending' ? getCardBorderColor(bet.status) : 'transparent';

  const statusColor = bet.status === 'win' ? Colors.win
    : bet.status === 'loss' ? Colors.loss
    : bet.status === 'push' ? Colors.push
    : Colors.textMuted;

  const selectBorderColor = isSelected ? Colors.gradientTeal : 'transparent';
  const selectBg = isSelected ? 'rgba(0,178,169,0.10)' : cardBg;

  const glowBg = selectMode ? selectBg : cardBg;
  const dynamicCardStyle = (() => {
    const bc = selectMode ? selectBorderColor : cardBorder;
    if (bc !== 'transparent') {
      if (isDark) {
        return {
          backgroundColor: glowBg,
          borderTopColor: bc,
          borderBottomColor: bc,
          borderLeftColor: bc,
          borderRightColor: bc,
          transform: [{ scale: scaleAnim }],
        };
      }
      return { backgroundColor: glowBg, borderColor: bc, borderWidth: 1, transform: [{ scale: scaleAnim }] };
    }
    return { backgroundColor: glowBg, transform: [{ scale: scaleAnim }] };
  })();

  const cardInner = (
    <Animated.View style={[styles.card, dynamicCardStyle]}>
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
              <Text style={styles.oddsText} numberOfLines={1}>{formatOdds(bet.odds)}</Text>
            ) : (
              <>
                <Text style={styles.stakeText} numberOfLines={1}>${fmt(bet.amount)} to win ${fmt(toWin)} </Text>
                <Text style={styles.oddsText}>({formatOdds(bet.odds)})</Text>
              </>
            )}
            <View style={{ flex: 1 }} />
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
      <Pressable
        onPress={reorderMode ? undefined : handlePress}
        onLongPress={reorderMode ? undefined : handleLongPress}
        onPressIn={reorderMode ? undefined : handlePressIn}
        onPressOut={reorderMode ? undefined : handlePressOut}
        delayLongPress={500}
        testID={`bet-card-${bet.id}`}
      >
        {cardInner}
      </Pressable>
    </Animated.View>
  );
});
