import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView, Alert, type ScrollViewProps } from 'react-native';
import { Text } from '@/components/MonoText';
import { Trash2, X, Pencil, Copy, Share2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Bet, BetResult } from '@/types/bet';
import { formatOdds, formatSlipAmount, generateId } from '@/utils/calculations';
import { splitNotes } from '@/utils/notes';
import EditBetSheet from '@/components/EditBetSheet';
import ShareBetsSheet from '@/components/ShareBetsSheet';
import Ticket, { tearDash, ticketEdge } from '@/components/Ticket';
import Stamp, { blendOver } from '@/components/premium/Stamp';
import Key from '@/components/premium/Key';
import Rise from '@/components/premium/Rise';
import ResultKeys from '@/components/premium/ResultKeys';
import LegLights from '@/components/premium/LegLights';
import { receipt } from '@/constants/fonts';

/**
 * A bet in full: its toolbar (Delete, Edit, Duplicate, Share, Close), its
 * result keys, and its slip with every leg. It comes up as a sheet over the
 * list (app/bet-detail) or, on the open Duo, sits in the left pane beside the
 * list the way Mail shows a message beside its inbox (the Bets tab).
 */

/** Its parts land in turn as it comes up. */
const PART_RISE = { delay: 140, step: 60, distance: 22 } as const;
/** Each of the toolbar's keys. */
const CAP = { width: 36, radius: 10 } as const;

export interface LegPicks {
  /** A leg's light moves the moment it's tapped; the pick's saved a moment later. */
  pickLeg: (legId: string, status: BetResult) => void;
  /** Saves any picks still waiting, now. */
  saveLegPicks: () => void;
}

/**
 * A leg's light moves the moment it's tapped; the legs are saved a moment
 * later, all the taps together, once the light has settled: saving redraws
 * everything that reads the bets. Anything else done to the bet saves them
 * first, and so does going.
 */
export function useLegPicks(bet: Bet | undefined): LegPicks {
  const { updateBet } = useApp();
  const legPicks = useRef<Record<string, BetResult>>({});
  const legSave = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestBet = useRef(bet);
  latestBet.current = bet;
  const latestUpdate = useRef(updateBet);
  latestUpdate.current = updateBet;
  const saveLegPicks = useCallback(() => {
    if (legSave.current != null) clearTimeout(legSave.current);
    legSave.current = null;
    const picks = legPicks.current;
    legPicks.current = {};
    const b = latestBet.current;
    if (!b?.parlayLegs || Object.keys(picks).length === 0) return;
    latestUpdate.current(b.id, { parlayLegs: b.parlayLegs.map(l => (picks[l.id] ? { ...l, status: picks[l.id] } : l)) });
  }, []);
  const pickLeg = useCallback((legId: string, status: BetResult) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    legPicks.current[legId] = status;
    if (legSave.current != null) clearTimeout(legSave.current);
    legSave.current = setTimeout(saveLegPicks, 900);
  }, [saveLegPicks]);
  useEffect(() => () => saveLegPicks(), [saveLegPicks]);
  return useMemo(() => ({ pickLeg, saveLegPicks }), [pickLeg, saveLegPicks]);
}

interface BetDetailBodyProps {
  bet: Bet;
  legs: LegPicks;
  /** Close: the X, and after Delete (`after` deletes it, once it's gone). */
  onClose: (after?: () => void) => void;
  /** After Duplicate: the sheet goes back to the list; the pane stays as it is. */
  onDuplicated?: () => void;
  /** How long the stamp waits the first time: for the sheet to come up. */
  stampDelay?: number;
  /** Around the toolbar: the sheet's grab handle, so it can be pulled down by it. */
  wrapToolbar?: (toolbar: React.ReactElement) => React.ReactNode;
  onScrollEndDrag?: ScrollViewProps['onScrollEndDrag'];
  /** Share is up over it (the sheet steps back a little), or down again. */
  onShareOpenChange?: (open: boolean) => void;
}

export default function BetDetailBody({ bet, legs, onClose, onDuplicated, stampDelay: firstDelay = 560, wrapToolbar, onScrollEndDrag, onShareOpenChange }: BetDetailBodyProps) {
  const { deleteBet, addBet, updateBet, settings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const { pickLeg, saveLegPicks } = legs;

  const [editSheetBetId, setEditSheetBetId] = useState<string | null>(null);
  // Shared as a picture, the same way as bets picked from the list.
  const [shareOpen, setShareOpenState] = useState(false);
  const setShareOpen = (open: boolean) => {
    setShareOpenState(open);
    onShareOpenChange?.(open);
  };
  const shareBets = useMemo(() => [bet], [bet]);

  // The stamp waits for the sheet the first time; a result picked here stamps at once.
  const stampDelay = useRef(firstDelay);
  const firstStatus = useRef<string | null>(null);
  if (firstStatus.current === null) firstStatus.current = bet.status;
  if (firstStatus.current !== bet.status) stampDelay.current = 0;

  const notes = splitNotes(bet.note);

  // Asked first: a bet deleted is gone for good.
  const handleDelete = () => {
    Alert.alert('Delete this bet?', 'It can’t be brought back.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          // It goes away, then the bet goes: no "Bet not found" on the way out.
          const deleting = bet.id;
          saveLegPicks();
          onClose(() => deleteBet(deleting));
        },
      },
    ]);
  };

  const handleDuplicate = () => {
    saveLegPicks();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addBet({
      ...bet,
      date: new Date().toISOString(),
      status: 'pending',
      parlayLegs: bet.parlayLegs?.map(l => ({ ...l, id: generateId(), status: 'pending' as BetResult })) ?? null,
    });
    onDuplicated?.();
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
  // As the bet's card in the list writes it: in dollars, or in units with Tracking Mode on units.
  const cardAmount = (n: number | undefined | null) => formatSlipAmount(n, settings.trackingMode, settings.unitSize ?? 25);

  // The toolbar: raised keys that go down as they're pressed.
  const toolbar = (
    <Rise index={0} {...PART_RISE} style={styles.sheetHeader}>
      <View style={styles.headerLeft}>
        <Key {...CAP} onPress={handleDelete} accessibilityLabel="Delete bet" testID="delete-bet">
          <Trash2 size={18} color={Colors.loss} />
        </Key>
        <Key
          {...CAP}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            saveLegPicks();
            setEditSheetBetId(bet.id);
          }}
          accessibilityLabel="Edit bet"
          testID="edit-bet-icon"
        >
          <Pencil size={18} color="#F47B20" />
        </Key>
        <Key {...CAP} onPress={handleDuplicate} accessibilityLabel="Duplicate bet" testID="duplicate-bet">
          <Copy size={18} color={Colors.gradientTeal} />
        </Key>
        <Key
          {...CAP}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            saveLegPicks();
            setShareOpen(true);
          }}
          accessibilityLabel="Share bet"
          testID="share-bet"
        >
          <Share2 size={18} color={Colors.textSecondary} />
        </Key>
      </View>
      <Key {...CAP} onPress={() => { saveLegPicks(); onClose(); }} accessibilityLabel="Close" testID="close-detail">
        <X size={18} color={Colors.textMuted} />
      </Key>
    </Rise>
  );

  return (
    <>
      {wrapToolbar ? wrapToolbar(toolbar) : toolbar}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScrollEndDrag={onScrollEndDrag}
      >

        {/* The result that's on sits in a pressed-in well, which slides to the one picked. */}
        <Rise index={1} {...PART_RISE} style={styles.statusRow}>
          <ResultKeys
            value={bet.status}
            onChange={s => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              updateBet(bet.id, { status: s });
            }}
          />
        </Rise>

        <Rise index={2} {...PART_RISE}>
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
                {/* Settled, the stamp is the result: it thunks on, and again when the result changes. Open, nothing. */}
                {bet.status !== 'pending' && (
                  <Stamp label={statusLabel.toUpperCase()} color={statusColor} size="md" delay={stampDelay.current} playKey={bet.status} paper={blendOver(slipTint, Colors.background)} style={{ marginVertical: -6, marginRight: -2 }} testID="bet-slip-stamp" />
                )}
              </View>
              <View style={styles.slipStakeRow}>
                {freeAmount > 0 && (
                  <View style={[styles.slipBadge, styles.slipFreeBadge]}>
                    <Text style={styles.slipBadgeText}>{fullyFree ? 'FREE' : `${cardAmount(freeAmount)} FREE`}</Text>
                  </View>
                )}
                <Text style={styles.slipStake}>{cardAmount(bet.amount)} to win {cardAmount(bet.toWin)} </Text>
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
            bet.parlayLegs.map((leg) => {
              const name = `${leg.team}${leg.betType ? ` ${leg.betType}` : ''}`;
              return (
                <View key={leg.id} style={styles.legItem}>
                  {/* Here a leg's read in full: a long one runs on to a second or third line, its lights beside it. */}
                  <Text style={styles.legTeamText} numberOfLines={3}>{name}</Text>
                  {/* Its four results as lights: the lit one is a drop of light that slides to the one tapped. */}
                  <LegLights
                    value={leg.status}
                    name={name}
                    testIDPrefix={`leg-${leg.id}`}
                    onPick={status => pickLeg(leg.id, status)}
                  />
                </View>
              );
            })
          ) : (
            <View style={styles.legItem}>
              <Text style={styles.legTeamText} numberOfLines={3}>
                {bet.team ?? bet.sport}{bet.betType ? ` ${bet.betType}` : ''}
              </Text>
            </View>
          )}
        </Ticket>
        </Rise>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <EditBetSheet betId={editSheetBetId} onClose={() => setEditSheetBetId(null)} />
      <ShareBetsSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        bets={shareBets}
        trackingMode={settings.trackingMode}
        unitSize={settings.unitSize ?? 25}
        initialPrivacyMode={settings.privacyMode}
      />
    </>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 8,
      paddingTop: 4,
      paddingBottom: 8,
      borderBottomWidth: 0.5,
      borderBottomColor: C.border,
    },
    // The toolbar's keys sit side by side, each in its own 44-point room.
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    scrollContent: {
      padding: 16,
    },
    statusRow: {
      alignItems: 'center',
      marginBottom: 16,
    },
    // The bet as a bigger copy of its slip in the list: everything about it
    // above the perforation, its legs below. It stands up off the sheet.
    slip: {
      marginBottom: 12,
      borderRadius: 16,
      boxShadow: '0px 12px 24px rgba(0,0,0,0.35)',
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
      lineHeight: 16,
      ...receipt(500),
    },
    slipStatus: {
      fontSize: 13,
      lineHeight: 16,
      letterSpacing: 0.5,
      textTransform: 'uppercase' as const,
      ...receipt(700),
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
      lineHeight: 20,
      ...receipt(500),
    },
    slipOdds: {
      color: C.gradientTeal,
      fontSize: 15,
      lineHeight: 20,
      ...receipt(700),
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
      lineHeight: 14,
      ...receipt(700),
    },
    slipBody: {
      paddingHorizontal: 18,
      paddingTop: 2,
      paddingBottom: 14,
    },
    legTeamText: {
      color: C.textPrimary,
      fontSize: 14,
      lineHeight: 18,
      flex: 1,
      ...receipt(600),
    },
    legItem: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 10,
      minHeight: 32,
    },
    bottomSpacer: {
      height: 20,
    },
  });
}
