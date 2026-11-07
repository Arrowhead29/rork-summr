import React, { useMemo, useRef, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert, Animated, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Trash2, X, Pencil, Copy, Share2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { BetResult } from '@/types/bet';
import { formatOdds, generateId } from '@/utils/calculations';
import { splitNotes } from '@/utils/notes';
import EditBetSheet from '@/components/EditBetSheet';
import ShareBetsSheet from '@/components/ShareBetsSheet';
import Ticket, { tearDash, ticketEdge } from '@/components/Ticket';
import { SheetGrab, pulledPastTop, useSheetDrag } from '@/components/SheetDrag';
import Stamp, { blendOver } from '@/components/premium/Stamp';
import { springTo } from '@/constants/motion';

/** An amount as the bet's card in the list writes it: whole dollars bare, cents when there are any. */
function cardAmount(n: number | undefined | null): string {
  if (n == null || isNaN(n)) return '0.00';
  return Number.isInteger(n)
    ? n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
    : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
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
      backgroundColor: C.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      overflow: 'hidden',
    },
    handleBar: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: C.textMuted,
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
      borderBottomColor: C.border,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    deleteBtn: {
      padding: 4,
    },
    editIconBtn: {
      padding: 4,
    },
    copyIconBtn: {
      padding: 4,
    },
    closeBtn: {
      padding: 4,
    },
    scrollContent: {
      padding: 16,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
      gap: 8,
    },
    statusOption: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
    },
    statusOptionText: {
      fontSize: 13,
      fontWeight: '800' as const,
    },
    statusOptionDimmed: {
      opacity: 0.4,
    },
    // The bet as a bigger copy of its slip in the list: everything about it
    // above the perforation, its legs below.
    slip: {
      marginBottom: 12,
    },
    slipStub: {
      paddingHorizontal: 18,
      paddingTop: 16,
    },
    slipInfoRow: {
      flexDirection: 'row' as const,
      justifyContent: 'space-between' as const,
      alignItems: 'center' as const,
      gap: 8,
      marginBottom: 10,
    },
    slipInfo: {
      flex: 1,
      color: C.textMuted,
      fontSize: 13,
      fontWeight: '500' as const,
    },
    slipStatus: {
      fontSize: 13,
      fontWeight: '700' as const,
      letterSpacing: 0.5,
      textTransform: 'uppercase' as const,
    },
    slipStakeRow: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      alignItems: 'center' as const,
      gap: 6,
    },
    slipStake: {
      color: C.textSecondary,
      fontSize: 15,
    },
    slipOdds: {
      color: C.gradientTeal,
      fontSize: 15,
      fontWeight: '700' as const,
      letterSpacing: 0.2,
    },
    // Every note, where the card has room for two: wrapping, right-aligned.
    slipNotes: {
      marginLeft: 'auto' as const,
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      justifyContent: 'flex-end' as const,
      gap: 4,
      maxWidth: '100%' as const,
    },
    slipBadge: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 5,
      maxWidth: '100%' as const,
    },
    slipFreeBadge: {
      backgroundColor: C.gradientFuschia,
    },
    slipNoteBadge: {
      backgroundColor: C.gradientOrange,
    },
    slipBadgeText: {
      color: C.background,
      fontSize: 10,
      fontWeight: '700' as const,
    },
    slipBody: {
      paddingHorizontal: 18,
      paddingBottom: 12,
    },
    legTeamText: {
      color: C.textPrimary,
      fontSize: 14,
      flex: 1,
      fontWeight: '600' as const,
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
      backgroundColor: C.win,
    },
    circleLoss: {
      backgroundColor: C.loss,
    },
    circlePush: {
      backgroundColor: '#FBBF24',
    },
    circleOpen: {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderColor: C.textMuted,
    },
    circleDimmed: {
      opacity: 0.2,
    },
    emptyState: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 40,
    },
    emptyText: {
      color: C.textMuted,
      fontSize: 16,
    },
    bottomSpacer: {
      height: 20,
    },
  });
}

export default function BetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bets, updateBet, deleteBet, addBet, canAddBet, settings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);

  const [editSheetBetId, setEditSheetBetId] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();

  const slideAnim = useRef(new Animated.Value(screenHeight)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const bet = useMemo(() => bets.find(b => b.id === id), [bets, id]);
  // Shared as a picture, the same way as bets picked from the list.
  const [shareOpen, setShareOpen] = useState(false);
  const shareBets = useMemo(() => (bet ? [bet] : []), [bet]);

  useEffect(() => {
    Animated.parallel([
      springTo(slideAnim, 0, 'sheet'),
      Animated.timing(backdropAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [slideAnim, backdropAnim]);

  // Once it's closing it's closing: a second tap mustn't go back twice.
  const closing = useRef(false);

  /** Slides the sheet away, then does `after`, if anything, and goes back. */
  const closeThen = (after?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
      Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start(() => {
      after?.();
      router.back();
    });
  };

  const handleClose = () => closeThen();

  // Pulled down, by its top or past the top of what's in it, it closes as the X closes it.
  const sheetDrag = useSheetDrag(slideAnim, handleClose, 'detail-drag');

  if (!bet) {
    return (
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={styles.backdropPress} onPress={handleClose} />
        </Animated.View>
        <Animated.View style={[styles.sheetContainer, { transform: [{ translateY: slideAnim }], paddingBottom: insets.bottom }]}>
          <SheetGrab gesture={sheetDrag}>
            <View style={styles.handleBar} />
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>Bet not found</Text>
            </View>
          </SheetGrab>
        </Animated.View>
      </View>
    );
  }

  const notes = splitNotes(bet.note);

  // Asked first: a bet deleted is gone for good.
  const handleDelete = () => {
    Alert.alert('Delete Bet', 'Are you sure you want to delete this bet?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          // The sheet slides away, then the bet goes: no "Bet not found" on the way out.
          const deleting = bet.id;
          closeThen(() => deleteBet(deleting));
        },
      },
    ]);
  };

  const handleDuplicate = () => {
    if (!canAddBet) {
      Alert.alert('Bet Limit Reached', 'You have hit the free bet limit. Upgrade to Pro or delete a bet to add more.', [
        { text: 'OK' },
      ]);
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addBet({
      ...bet,
      date: new Date().toISOString(),
      status: 'pending',
      parlayLegs: bet.parlayLegs?.map(l => ({ ...l, id: generateId(), status: 'pending' as BetResult })) ?? null,
    });
    router.back();
  };

  const d = new Date(bet.date);
  const dateStr = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
  // Its result, colour and tint, and its free part, as its card in the list has them.
  const statusLabel = bet.status === 'pending' ? 'Open' : bet.status === 'win' ? 'Won' : bet.status === 'loss' ? 'Lost' : 'Pushed';
  const statusColor = bet.status === 'win' ? Colors.win
    : bet.status === 'loss' ? Colors.loss
    : bet.status === 'push' ? Colors.push
    : Colors.textMuted;
  const slipTint = bet.status === 'win' ? Colors.winBg
    : bet.status === 'loss' ? Colors.lossBg
    : bet.status === 'push' ? Colors.pushBg
    : Colors.card;
  const freeAmount = bet.freeBetAmount ?? (bet.isFreeBet ? bet.amount : 0);
  const fullyFree = freeAmount > 0 && freeAmount >= bet.amount;

  return (
    <View style={styles.overlay}>
      <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
        <Pressable style={styles.backdropPress} onPress={handleClose} />
      </Animated.View>

      <Animated.View style={[styles.sheetContainer, { transform: [{ translateY: slideAnim }], paddingBottom: insets.bottom }]}>
        <SheetGrab gesture={sheetDrag}>
          <View style={styles.handleBar} />

          <View style={styles.sheetHeader}>
            <View style={styles.headerLeft}>
              <Pressable onPress={handleDelete} style={styles.deleteBtn} testID="delete-bet">
                <Trash2 size={20} color={Colors.loss} />
              </Pressable>
              <Pressable
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setEditSheetBetId(bet.id);
                }}
                style={styles.editIconBtn}
                testID="edit-bet-icon"
              >
                <Pencil size={20} color="#F47B20" />
              </Pressable>
              <Pressable onPress={handleDuplicate} style={styles.copyIconBtn} testID="duplicate-bet" hitSlop={4}>
                <Copy size={20} color={Colors.gradientTeal} />
              </Pressable>
              <Pressable
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShareOpen(true);
                }}
                style={styles.copyIconBtn}
                testID="share-bet"
                hitSlop={4}
              >
                <Share2 size={20} color={Colors.textSecondary} />
              </Pressable>
            </View>
            <Pressable onPress={handleClose} style={styles.closeBtn} testID="close-detail">
              <X size={20} color={Colors.textMuted} />
            </Pressable>
          </View>
        </SheetGrab>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          onScrollEndDrag={e => { if (pulledPastTop(e)) handleClose(); }}
        >

          <View style={styles.statusRow}>
            {(['win', 'loss', 'push', 'pending'] as BetResult[]).map((s) => {
              const label = { pending: 'OPEN', win: 'WON', loss: 'LOST', push: 'PUSHED' }[s];
              const color = { pending: Colors.pending, win: Colors.win, loss: Colors.loss, push: Colors.push }[s];
              const bg = { pending: Colors.pendingBg, win: Colors.winBg, loss: Colors.lossBg, push: Colors.pushBg }[s];
              const isSelected = bet.status === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    updateBet(bet.id, { status: s });
                  }}
                  style={[styles.statusOption, isSelected && { backgroundColor: bg }]}
                  testID={`status-${s}`}
                >
                  <Text style={[styles.statusOptionText, { color: isSelected ? color : Colors.textMuted }, !isSelected && styles.statusOptionDimmed]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Ticket
            fill={slipTint}
            edge={ticketEdge(Colors, isDark)}
            dash={tearDash(Colors, isDark, bet.status)}
            notch={10}
            above={12}
            below={4}
            inset={18}
            style={styles.slip}
            stubStyle={styles.slipStub}
            bodyStyle={styles.slipBody}
            testID="bet-slip"
            stub={(
              <>
                <View style={styles.slipInfoRow}>
                  <Text style={styles.slipInfo} numberOfLines={1}>
                    {dateStr} - {bet.sportsbook ?? 'Unknown'}{bet.league ? ` - ${bet.league}` : ''}
                  </Text>
                  {bet.status === 'pending' ? (
                    <Text style={[styles.slipStatus, { color: statusColor }]} testID="bet-slip-status">{statusLabel}</Text>
                  ) : (
                    // Settled, the stamp is the result: it thunks on, and again when the result changes.
                    <Stamp label={statusLabel.toUpperCase()} color={statusColor} size="md" delay={420} playKey={bet.status} paper={blendOver(slipTint, Colors.background)} style={{ marginVertical: -6, marginRight: -2 }} testID="bet-slip-stamp" />
                  )}
                </View>
                <View style={styles.slipStakeRow}>
                  {freeAmount > 0 && (
                    <View style={[styles.slipBadge, styles.slipFreeBadge]}>
                      <Text style={styles.slipBadgeText}>{fullyFree ? 'FREE' : `$${cardAmount(freeAmount)} FREE`}</Text>
                    </View>
                  )}
                  <Text style={styles.slipStake}>${cardAmount(bet.amount)} to win ${cardAmount(bet.toWin)} </Text>
                  <Text style={styles.slipOdds}>({formatOdds(bet.odds)})</Text>
                  {notes.length > 0 && (
                    <View style={styles.slipNotes} testID="bet-detail-notes">
                      {notes.map(n => (
                        <View key={n} style={[styles.slipBadge, styles.slipNoteBadge]}>
                          <Text style={styles.slipBadgeText} numberOfLines={1}>{n.toUpperCase()}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </>
            )}
          >
            {bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0 ? (
              bet.parlayLegs.map((leg) => (
                <View key={leg.id} style={styles.legItem}>
                  <Text style={styles.legTeamText} numberOfLines={1}>
                    {leg.team}{leg.betType ? ` ${leg.betType}` : ''}
                  </Text>
                  <View style={styles.legStatusRow}>
                    {(['win', 'loss', 'push', 'pending'] as BetResult[]).map((status) => (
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
              <View style={styles.legItem}>
                <Text style={styles.legTeamText} numberOfLines={1}>
                  {bet.team ?? bet.sport}{bet.betType ? ` ${bet.betType}` : ''}
                </Text>
              </View>
            )}
          </Ticket>

          <View style={styles.bottomSpacer} />
        </ScrollView>
      </Animated.View>

      <EditBetSheet betId={editSheetBetId} onClose={() => setEditSheetBetId(null)} />
      <ShareBetsSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        bets={shareBets}
        trackingMode={settings.trackingMode}
        unitSize={settings.unitSize ?? 25}
        initialPrivacyMode={settings.privacyMode}
      />
    </View>
  );
}
