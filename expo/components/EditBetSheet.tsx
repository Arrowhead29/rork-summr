import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { springTo } from '@/constants/motion';
import RingKey, { ringKeyFace, useRingInk } from '@/components/premium/RingKey';
import { View, StyleSheet, ScrollView, Pressable, Platform, KeyboardAvoidingView, Modal, FlatList, Animated, useWindowDimensions } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Text } from '@/components/MonoText';
import { LinearGradient } from 'expo-linear-gradient';
import { X, Plus, Trash2, ChevronDown, Calendar, Check, Pencil, ArrowUp, ArrowDown, CopyPlus } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sheetFrame, usePanes } from '@/components/premium/usePanes';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ColorScheme, Shadows, DarkShadows } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { BetResult, ParlayLeg } from '@/types/bet';
import { buildLeagueOptions, buildSportsbookOptions, sportForLeague } from '@/constants/sports';
import { generateId, calculateOddsFromStakeAndToWin, formatOdds } from '@/utils/calculations';
import { knownNotes, notesToSave } from '@/utils/notes';
import SuggestionRow from '@/components/SuggestionRow';
import NoteTags from '@/components/NoteTags';
import { FreePartRow, FreeStakePicker, StakeKind, freePart, stakeKindOf } from '@/components/FreeStake';
import { ModalSheet, SheetGrab, SheetSlide, pulledPastTop, useSheetDrag } from '@/components/SheetDrag';
import Key from '@/components/premium/Key';
import TintKey from '@/components/premium/TintKey';
import Pressy from '@/components/premium/Pressy';
import { Well, WellButton, WellInput } from '@/components/premium/Well';
import { usePremium } from '@/components/premium/tokens';
import { MissingField, missingFields, stillNeeded } from '@/utils/betForm';
import useKeyboardUp from '@/components/premium/useKeyboardUp';
import useRevealFocused from '@/components/premium/useRevealFocused';
import KeyboardDownKey from '@/components/premium/KeyboardDownKey';
import {
  teamSuggestions,
  betTypeSuggestions,
  sportsbookSuggestions,
  leagueSuggestions,
  filterSuggestions,
  filterEnabled,
} from '@/utils/suggestions';

/** The hard edge under a leg's raised arrows, as on Add Bet. */
const LEG_ARROW_DROP = '0px 1px 0px rgba(0,0,0,0.6)';

interface EditBetSheetProps {
  betId: string | null;
  onClose: () => void;
}

// Vertical gap between saved leg rows, and the row height to assume until a row
// has actually reported its own via onLayout.

interface BetLeg {
  id: string;
  team: string;
  betType: string;
  saved: boolean;
  wasEverSaved: boolean;
  savedTeam: string;
  savedBetType: string;
  status?: BetResult;
}

type PickerMode = 'sportsbook' | 'league' | null;

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'] as const;

/**
 * The date wheels: every row the same height, and the same stretch of them
 * showing, so the picked month, day and year can each be scrolled to the
 * middle exactly.
 */
const WHEEL_ROW_H = 40;
const WHEEL_H = 252;

/** How far a wheel scrolls to put its `row`th row in the middle. */
function wheelOffset(row: number): number {
  return Math.max(0, row * WHEEL_ROW_H - (WHEEL_H - WHEEL_ROW_H) / 2);
}

// Each wheel repeats its rows five times over, so there's always room to
// scroll either way; the picked one is shown in the middle copy.
function monthRow(month: number): number {
  return 2 * 12 + month;
}

function dayRow(daysInMonth: number, day: number): number {
  return 2 * daysInMonth + day - 1;
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function formatDateDisplay(date: Date): string {
  const m = MONTHS[date.getMonth()];
  const d = date.getDate();
  const y = date.getFullYear();
  return `${m} ${d}, ${y}`;
}

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    gestureRoot: {
      flex: 1,
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0,0,0,0.6)',
    },
    backdropPress: {
      flex: 1,
    },
    keyboardAvoidingContainer: {
      flex: 1,
      justifyContent: 'flex-end' as const,
      pointerEvents: 'box-none' as const,
    },
    sheetContainer: {
      maxHeight: '92%',
      backgroundColor: C.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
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
      justifyContent: 'center',
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 14,
      borderBottomWidth: 0.5,
      borderBottomColor: C.border,
    },
    sheetTitle: {
      color: C.textPrimary,
      fontSize: 17,
      fontWeight: '700' as const,
    },
    closeBtn: {
      position: 'absolute',
      right: 8,
      top: 1,
    },
    // Across from the close key, while the keyboard's up.
    keyboardBtn: {
      position: 'absolute',
      left: 8,
      top: 1,
    },
    scrollContent: {
      padding: 20,
      paddingBottom: 18,
    },
    // Save Changes stays in reach under the form, as Save Bet does on Add Bet.
    // Out of the way while the keyboard's up, where it would sit right under the
    // form's own keys (Save Leg); back as the keyboard goes.
    dockAway: {
      display: 'none',
    },
    saveDock: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 14,
      borderTopWidth: 0.5,
      borderTopColor: C.border,
    },
    stillNeeded: {
      color: C.loss,
      fontSize: 12,
      lineHeight: 16,
      textAlign: 'center',
      marginBottom: 8,
    },
    fieldGap: {
      marginTop: 12,
    },
    dateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 14,
      gap: 10,
    },
    dateText: {
      flex: 1,
      color: C.inputText,
      fontSize: 15,
    },
    pickerBtn: {
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    pickerValue: {
      color: C.inputText,
      fontSize: 15,
      flex: 1,
      marginRight: 8,
    },
    pickerPlaceholder: {
      color: C.placeholder,
      fontSize: 15,
      flex: 1,
    },
    input: {
      backgroundColor: C.inputBg,
      color: C.inputText,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      fontSize: 15,
      borderWidth: 1,
      borderColor: C.inputBorder,
    },
    row: {
      flexDirection: 'row',
      gap: 10,
    },
    halfInput: {
      flex: 1,
    },
    legEditActions: {
      flexDirection: 'column' as const,
      gap: 8,
      marginTop: 2,
    },
    savedLegRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
    },
    savedLegFace: {
      borderRadius: 10,
    },
    legArrowCol: {
      gap: 2,
      paddingLeft: 4,
      justifyContent: 'center',
    },
    savedLegInfo: {
      flex: 1,
      marginRight: 10,
    },
    savedLegTeam: {
      color: C.textPrimary,
      fontSize: 15,
      fontWeight: '600' as const,
    },
    savedLegType: {
      color: C.textMuted,
      fontSize: 13,
      marginTop: 2,
    },
    savedLegActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    // Each one a full fingertip wide, side by side without their reach overlapping.
    legActionBtn: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    oddsDisplay: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 16,
    },
    oddsPlaceholder: {
      color: C.placeholder,
      fontSize: 15,
    },
    oddsValue: {
      color: C.inputText,
      fontSize: 15,
    },
    saveBtn: {
      paddingVertical: 16,
      borderRadius: 14,
      alignItems: 'center',
      ...(isDark ? DarkShadows.button : Shadows.button),
    },
    saveBtnText: {
      color: C.white,
      fontSize: 17,
      fontWeight: '700' as const,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.6)',
      justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: C.background,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingBottom: 40,
      maxHeight: '60%',
    },
    modalHandle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: C.textMuted,
      alignSelf: 'center',
      marginTop: 10,
      marginBottom: 8,
    },
    modalTitleRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: 10,
      paddingHorizontal: 20,
      borderBottomWidth: 0.5,
      borderBottomColor: C.border,
      position: 'relative',
    },
    modalTitle: {
      color: C.textPrimary,
      fontSize: 17,
      fontWeight: '700' as const,
      textAlign: 'center',
    },
    modalDoneBtn: {
      position: 'absolute',
      right: 20,
      top: 10,
      paddingVertical: 4,
    },
    modalDoneText: {
      color: C.gradientTeal,
      fontSize: 16,
      fontWeight: '600' as const,
    },
    modalList: {
      flexGrow: 0,
    },
    modalOption: {
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderBottomWidth: 0.5,
      borderBottomColor: C.border,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    modalOptionSelected: {
      backgroundColor: C.gradientTeal + '15',
    },
    modalOptionText: {
      color: C.textPrimary,
      fontSize: 16,
    },
    modalOptionTextSelected: {
      color: C.gradientTeal,
      fontWeight: '600' as const,
    },
    datePickerContent: {
      backgroundColor: C.background,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingBottom: 40,
    },
    datePickerHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderBottomWidth: 0.5,
      borderBottomColor: C.border,
    },
    datePickerTitle: {
      color: C.textPrimary,
      fontSize: 17,
      fontWeight: '700' as const,
    },
    dateCancelText: {
      color: C.textMuted,
      fontSize: 16,
    },
    dateConfirmText: {
      color: C.gradientTeal,
      fontSize: 16,
      fontWeight: '600' as const,
    },
    dateColumnsRow: {
      flexDirection: 'row',
      height: WHEEL_H,
      paddingHorizontal: 10,
      marginTop: 8,
    },
    dateColumn: {
      flex: 2,
    },
    dateColumnNarrow: {
      flex: 1,
    },
    dateCell: {
      height: WHEEL_ROW_H,
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: 8,
      marginHorizontal: 2,
    },
    dateCellActive: {
      backgroundColor: C.gradientTeal + '20',
    },
    dateCellText: {
      color: C.textSecondary,
      fontSize: 15,
      textAlign: 'center',
    },
    dateCellTextActive: {
      color: C.gradientTeal,
      fontWeight: '700' as const,
    },
  });
}

export default function EditBetSheet({ betId, onClose }: EditBetSheetProps) {
  const ink = useRingInk();
  const premium = usePremium();
  const { bets, updateBet, settings } = useApp();
  // Notes on bets already saved, to pick from rather than type again.
  const noteChoices = useMemo(() => knownNotes(bets), [bets]);
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const insets = useSafeAreaInsets();
  // A phone's full width; on the open Duo, over the right pane.
  const frame = sheetFrame(usePanes());
  const { height: screenHeight } = useWindowDimensions();

  const slideAnim = useRef(new Animated.Value(screenHeight)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const visible = betId !== null;
  const bet = useMemo(() => bets.find(b => b.id === betId), [bets, betId]);

  const [placedDate, setPlacedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());
  const [sportsbook, setSportsbook] = useState('');
  const [sports, setSports] = useState<string[]>([]);
  const [leagues, setLeagues] = useState<string[]>([]);
  // Cash, a free bet, or part free — and for part free, the free part as typed.
  const [stakeKind, setStakeKind] = useState<StakeKind>('cash');
  const [freeAmount, setFreeAmount] = useState('');
  const [legs, setLegs] = useState<BetLeg[]>([]);
  const [editingLegId, setEditingLegId] = useState<string | null>(null);
  const [stake, setStake] = useState('');
  const [toWinInput, setToWinInput] = useState('');
  const [note, setNote] = useState('');
  // A note typed and not added yet: Save adds it.
  const [noteDraft, setNoteDraft] = useState('');
  /**
   * Which leg field the cursor is in, as `<legId>:<field>`, so only that one
   * shows its shortcuts. Cleared on focus moving elsewhere rather than on blur:
   * a blur fires before the chip's own press and would swallow the tap.
   */
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const [activeModal, setActiveModal] = useState<PickerMode>(null);
  const monthScrollRef = useRef<ScrollViewInstance>(null);
  const sheetScrollRef = useRef<ScrollViewInstance>(null);
  const dayScrollRef = useRef<ScrollViewInstance>(null);
  const yearScrollRef = useRef<ScrollViewInstance>(null);
  const prevDayCountRef = useRef(0);
  // Where each wheel starts when the picker opens: on the date already set.
  const [wheelStart, setWheelStart] = useState({ month: 0, day: 0, year: 0 });

  const populateFromBet = useCallback(() => {
    if (!bet) return;
    setPlacedDate(new Date(bet.date));
    setTempDate(new Date(bet.date));
    setSportsbook(bet.sportsbook ?? '');
    const initialLeagues = bet.league ? bet.league.split(', ').filter(Boolean) : [];
    setLeagues(initialLeagues);
    const initialSports = initialLeagues.length > 0
      ? Array.from(new Set(initialLeagues.map(l => sportForLeague(l, settings.customLeagues ?? [])).filter(Boolean)))
      : bet.sport ? [bet.sport] : [];
    setSports(initialSports);
    const free = bet.freeBetAmount ?? (bet.isFreeBet ? bet.amount : 0);
    const kind = stakeKindOf(bet.amount, free);
    setStakeKind(kind);
    setFreeAmount(kind === 'part' ? String(free) : '');
    setStake(String(bet.amount));
    setToWinInput(bet.toWin > 0 ? String(bet.toWin) : '');
    setNote(bet.note ?? '');
    setNoteDraft('');
    if (bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0) {
      setLegs(bet.parlayLegs.map(l => ({
        id: l.id, team: l.team, betType: l.betType,
        saved: true, wasEverSaved: true, savedTeam: l.team, savedBetType: l.betType, status: l.status,
      })));
    } else {
      const legId = generateId();
      setLegs([{ id: legId, team: bet.team ?? '', betType: bet.betType, saved: true, wasEverSaved: true, savedTeam: bet.team ?? '', savedBetType: bet.betType }]);
    }
    setEditingLegId(null);
  }, [bet]);

  useEffect(() => {
    if (visible && bet) {
      populateFromBet();
      Animated.parallel([
        springTo(slideAnim, 0, 'sheet'),
        Animated.timing(backdropAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]).start();
    } else if (!visible) {
      Animated.parallel([
        Animated.timing(slideAnim, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
        Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, bet, screenHeight, slideAnim, backdropAnim, populateFromBet]);

  const handleClose = useCallback(() => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
      Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start(() => { onClose(); });
  }, [slideAnim, backdropAnim, screenHeight, onClose]);

  // Pulled down, by its top or past the top of what's in it, it closes as the X closes it.
  const sheetDrag = useSheetDrag(slideAnim, handleClose, 'edit-bet-drag');


  // The free part of the stake: all of it for a free bet, what's typed for part free.
  const stakeNum = parseFloat(stake) || 0;
  const freeBetAmount = useMemo(() => freePart(stakeKind, stakeNum, freeAmount), [stakeKind, stakeNum, freeAmount]);

  const calculatedOdds = useMemo(() => {
    const s = parseFloat(stake);
    const tw = parseFloat(toWinInput);
    if (s > 0 && tw > 0) return calculateOddsFromStakeAndToWin(s, tw);
    return '';
  }, [stake, toWinInput]);

  // What a bet can't be saved without, as on Add Bet: once Save Changes has
  // been tried, each missing one is marked on its field until it's filled in.
  const lacking = useMemo(() => missingFields({
    leagues: sports.length,
    line: legs[0]?.betType ?? '',
    wager: stake,
    toWin: toWinInput,
  }), [sports.length, legs, stake, toWinInput]);
  const [asked, setAsked] = useState(false);
  const marked = (field: MissingField) => asked && lacking.includes(field);

  const handleSave = useCallback(() => {
    if (!bet) return;
    if (lacking.length > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setAsked(true);
      if (lacking.includes('league')) sheetScrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    const primaryLeg = legs[0];

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const isParlay = legs.length > 1;
    const originalLegsMap = new Map(bet.parlayLegs?.map(l => [l.id, l.status]) ?? []);
    const parlayLegs: ParlayLeg[] | null = isParlay
      ? legs.map(l => ({ id: l.id, team: l.team, betType: l.betType, status: l.status ?? originalLegsMap.get(l.id) ?? 'pending' as const }))
      : null;

    updateBet(bet.id, {
      sport: sports.join(', '),
      betType: primaryLeg.betType,
      odds: calculatedOdds,
      amount: parseFloat(stake),
      toWin: parseFloat(toWinInput),
      status: bet.status,
      team: primaryLeg.team || null,
      league: leagues.length > 0 ? leagues.join(', ') : null,
      sportsbook: sportsbook || null,
      note: notesToSave(note, noteDraft),
      isFreeBet: freeBetAmount >= stakeNum && stakeNum > 0,
      freeBetAmount,
      isParlay,
      parlayLegs,
      date: placedDate.toISOString(),
    });
    handleClose();
  }, [lacking, bet, sports, legs, calculatedOdds, stake, toWinInput, leagues, sportsbook, note, noteDraft, freeBetAmount, stakeNum, placedDate, updateBet, handleClose]);

  /**
   * Moves one saved leg a single slot. Unsaved legs always sit at the end, so
   * only the saved block is reordered and the rest is reattached after it.
   */
  const moveLeg = useCallback((savedIdx: number, direction: -1 | 1) => {
    setLegs(prev => {
      const saved = prev.filter(l => l.saved);
      const unsaved = prev.filter(l => !l.saved);
      const toIdx = savedIdx + direction;
      if (toIdx < 0 || toIdx >= saved.length) return prev;
      const newSaved = [...saved];
      const [moved] = newSaved.splice(savedIdx, 1);
      newSaved.splice(toIdx, 0, moved);
      return [...newSaved, ...unsaved];
    });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const addLeg = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newId = generateId();
    setLegs(prev => [...prev, { id: newId, team: '', betType: '', saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' }]);
    setEditingLegId(newId);
  }, []);

  // Duplicate: a copy of the leg comes in under it, open to change what's
  // different (another line on the same player, say). Cancel throws it away.
  // It's a new leg, so it starts pending whatever the one it came from did.
  const duplicateLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newId = generateId();
    setLegs(prev => {
      const at = prev.findIndex(l => l.id === id);
      if (at < 0) return prev;
      const copy: BetLeg = { id: newId, team: prev[at].team, betType: prev[at].betType, saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' };
      return [...prev.slice(0, at + 1), copy, ...prev.slice(at + 1)];
    });
    setEditingLegId(newId);
  }, []);

  // A leg saved with nothing in it: its two fields are marked, until one's filled in.
  const [emptyLeg, setEmptyLeg] = useState<string | null>(null);
  // Opened again, nothing's marked missing until Save Changes is tried again.
  useEffect(() => {
    if (!visible) return;
    setAsked(false);
    setEmptyLeg(null);
  }, [visible]);
  const keyboardUp = useKeyboardUp();
  // What's being typed stays in sight, on a short screen too (the Duo folded).
  const { scrollProps: revealProps } = useRevealFocused(sheetScrollRef);
  const saveLeg = useCallback((id: string) => {
    const leg = legs.find(l => l.id === id);
    if (!leg?.team.trim() && !leg?.betType.trim()) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setEmptyLeg(id);
      return;
    }
    setEmptyLeg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegs(prev => prev.map(l => l.id === id ? { ...l, saved: true, wasEverSaved: true, savedTeam: l.team, savedBetType: l.betType } : l));
    setEditingLegId(null);
    setFocusedField(null);
  }, [legs]);

  const startEditLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingLegId(id);
    setLegs(prev => prev.map(l => l.id === id ? { ...l, saved: false } : l));
  }, []);

  const cancelLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegs(prev => {
      const leg = prev.find(l => l.id === id);
      if (!leg) return prev;
      if (leg.wasEverSaved) return prev.map(l => l.id === id ? { ...l, team: l.savedTeam, betType: l.savedBetType, saved: true } : l);
      const filtered = prev.filter(l => l.id !== id);
      return filtered.length > 0 ? filtered : prev;
    });
    setEditingLegId(null);
  }, []);

  const updateLeg = useCallback((id: string, field: keyof BetLeg, value: string) => {
    setLegs(prev => prev.map(l => l.id === id ? { ...l, [field]: value } : l));
  }, []);

  const removeLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegs(prev => { const f = prev.filter(l => l.id !== id); return f.length > 0 ? f : prev; });
    if (editingLegId === id) setEditingLegId(null);
  }, [editingLegId]);

  const openPicker = useCallback((type: PickerMode) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveModal(type);
  }, []);

  const enabledSportsbooksList = useMemo(
    (): string[] => buildSportsbookOptions(settings.enabledSportsbooks ?? [], settings.customSportsbooks ?? []),
    [settings.enabledSportsbooks, settings.customSportsbooks]
  );

  const enabledLeaguesList = useMemo(
    (): string[] => buildLeagueOptions(settings.enabledLeagues ?? [], settings.customLeagues ?? []),
    [settings.enabledLeagues, settings.customLeagues]
  );

  // Everything the two free-text fields can offer, worked out once from the
  // bets already logged rather than on every keystroke.
  const teamPool = useMemo(() => teamSuggestions(bets), [bets]);
  const betTypePool = useMemo(() => betTypeSuggestions(bets), [bets]);
  const bookShortcuts = useMemo(
    () => filterEnabled(sportsbookSuggestions(bets), enabledSportsbooksList),
    [bets, enabledSportsbooksList]
  );
  const leagueShortcuts = useMemo(
    () => filterEnabled(leagueSuggestions(bets), enabledLeaguesList),
    [bets, enabledLeaguesList]
  );

  /** Adds a league from a shortcut chip, keeping the derived sports in step. */
  const pickLeagueShortcut = useCallback((value: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (leagues.includes(value)) return;
    const updated = [...leagues, value];
    setLeagues(updated);
    setSports(Array.from(new Set(
      updated.map(l => sportForLeague(l, settings.customLeagues ?? [])).filter(Boolean)
    )));
  }, [leagues, settings.customLeagues]);

  const getModalTitle = (): string => {
    switch (activeModal) {
      case 'sportsbook': return 'Select Sportsbook';
      case 'league': return 'Select League(s)';
      default: return '';
    }
  };

  const handleModalSelect = (value: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    switch (activeModal) {
      case 'league': {
        const alreadySelected = leagues.includes(value);
        if (alreadySelected) {
          const updated = leagues.filter(l => l !== value);
          setLeagues(updated);
          setSports(Array.from(new Set(updated.map(l => sportForLeague(l, settings.customLeagues ?? [])).filter(Boolean))));
        } else {
          const updated = [...leagues, value];
          setLeagues(updated);
          setSports(Array.from(new Set(updated.map(l => sportForLeague(l, settings.customLeagues ?? [])).filter(Boolean))));
        }
        return;
      }
      case 'sportsbook':
        setSportsbook(value);
        setActiveModal(null);
        break;
    }
  };

  const leaguesDisplay = leagues.length > 0 ? leagues.join(', ') : '';

  const datePickerYears = useMemo(() => {
    const current = new Date().getFullYear();
    const years: number[] = [];
    for (let y = current + 50; y >= current - 5; y--) years.push(y);
    return years;
  }, []);

  const datePickerDays = useMemo(() => {
    const count = getDaysInMonth(tempDate.getFullYear(), tempDate.getMonth());
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [tempDate]);

  const yearRow = useCallback((y: number) => {
    const at = datePickerYears.indexOf(y);
    return at >= 0 ? 2 * datePickerYears.length + at : -1;
  }, [datePickerYears]);

  const openDatePicker = useCallback(() => {
    const date = new Date(placedDate);
    const count = getDaysInMonth(date.getFullYear(), date.getMonth());
    const year = yearRow(date.getFullYear());
    const start = {
      month: wheelOffset(monthRow(date.getMonth())),
      day: wheelOffset(dayRow(count, date.getDate())),
      year: year >= 0 ? wheelOffset(year) : 0,
    };
    prevDayCountRef.current = count;
    setTempDate(date);
    setWheelStart(start);
    setShowDatePicker(true);
    // And once they're up, in case a wheel didn't start where it was told.
    setTimeout(() => {
      monthScrollRef.current?.scrollTo({ y: start.month, animated: false });
      dayScrollRef.current?.scrollTo({ y: start.day, animated: false });
      yearScrollRef.current?.scrollTo({ y: start.year, animated: false });
    }, 50);
  }, [placedDate, yearRow]);
  const confirmDate = useCallback(() => { setPlacedDate(new Date(tempDate)); setShowDatePicker(false); }, [tempDate]);
  const setTempMonth = useCallback((m: number) => {
    const next = new Date(tempDate); next.setMonth(m);
    const maxDay = getDaysInMonth(next.getFullYear(), m);
    if (next.getDate() > maxDay) next.setDate(maxDay);
    setTempDate(next);
    setTimeout(() => {
      monthScrollRef.current?.scrollTo({ y: wheelOffset(monthRow(m)), animated: true });
    }, 10);
  }, [tempDate]);
  const setTempDay = useCallback((d: number) => {
    const next = new Date(tempDate); next.setDate(d); setTempDate(next);
    const count = getDaysInMonth(next.getFullYear(), next.getMonth());
    setTimeout(() => {
      dayScrollRef.current?.scrollTo({ y: wheelOffset(dayRow(count, d)), animated: true });
    }, 10);
  }, [tempDate]);
  const setTempYear = useCallback((y: number) => {
    const next = new Date(tempDate); next.setFullYear(y);
    const maxDay = getDaysInMonth(y, next.getMonth());
    if (next.getDate() > maxDay) next.setDate(maxDay);
    setTempDate(next);
    const row = yearRow(y);
    if (row >= 0) {
      setTimeout(() => {
        yearScrollRef.current?.scrollTo({ y: wheelOffset(row), animated: true });
      }, 10);
    }
  }, [tempDate, yearRow]);

  // A month with a different number of days reshuffles the day wheel's rows:
  // put the picked day back in the middle.
  useEffect(() => {
    if (!showDatePicker) return;
    const count = datePickerDays.length;
    if (prevDayCountRef.current !== count) {
      prevDayCountRef.current = count;
      const day = tempDate.getDate();
      setTimeout(() => {
        dayScrollRef.current?.scrollTo({ y: wheelOffset(dayRow(count, day)), animated: false });
      }, 30);
    }
  }, [datePickerDays, showDatePicker, tempDate]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose} statusBarTranslucent>
      {/* A Modal is outside the app's own gesture root, so it has one of its own. */}
      <GestureHandlerRootView style={styles.gestureRoot}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={styles.backdropPress} onPress={handleClose} />
        </Animated.View>

        <SheetSlide y={slideAnim} testID="edit-bet-slide">
          <KeyboardAvoidingView style={styles.keyboardAvoidingContainer} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} pointerEvents="box-none">
            <View style={[styles.sheetContainer, { paddingBottom: insets.bottom, marginLeft: frame.left, width: frame.width }]} testID="edit-bet-sheet">
              <SheetGrab gesture={sheetDrag}>
                <View style={styles.handleBar} />
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>Edit Bet</Text>
                  <KeyboardDownKey up={keyboardUp} color={Colors.textMuted} style={styles.keyboardBtn} testID="hide-keyboard" />
                  <Key onPress={handleClose} style={styles.closeBtn} accessibilityLabel="Close" testID="close-edit-bet">
                    <X size={18} color={Colors.textMuted} />
                  </Key>
                </View>
              </SheetGrab>

              <ScrollView
                ref={sheetScrollRef}
                {...revealProps}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onScrollEndDrag={e => { if (pulledPastTop(e)) handleClose(); }}
              >

                <WellButton style={styles.dateRow} onPress={openDatePicker} accessibilityLabel="Date placed" testID="date-picker-btn">
                  <Calendar size={18} color={Colors.textMuted} />
                  <Text style={styles.dateText}>{formatDateDisplay(placedDate)}</Text>
                  <ChevronDown size={16} color={Colors.textMuted} />
                </WellButton>

                <View style={[styles.row, styles.fieldGap]}>
                  <WellButton style={[styles.pickerBtn, styles.halfInput]} onPress={() => openPicker('sportsbook')} accessibilityLabel="Sportsbook" testID="sportsbook-picker">
                    <Text style={sportsbook ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>{sportsbook || 'Sportsbook'}</Text>
                    <ChevronDown size={18} color={Colors.textMuted} />
                  </WellButton>
                  <WellButton style={[styles.pickerBtn, styles.halfInput]} missing={marked('league')} onPress={() => openPicker('league')} accessibilityLabel="League" testID="league-picker">
                    <Text style={leaguesDisplay ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>{leaguesDisplay || 'League(s)'}</Text>
                    <ChevronDown size={18} color={Colors.textMuted} />
                  </WellButton>
                </View>

                {!sportsbook && (
                  <SuggestionRow values={bookShortcuts} onPick={setSportsbook} testIDPrefix="book-shortcut" />
                )}
                {leagues.length === 0 && (
                  <SuggestionRow values={leagueShortcuts} onPick={pickLeagueShortcut} testIDPrefix="league-shortcut" />
                )}

                <View style={styles.fieldGap}>
                  {(() => {
                    const savedLegs = legs.filter(l => l.saved);
                    return legs.map((leg, i) => {
                      const isEditing = !leg.saved || editingLegId === leg.id;
                      if (isEditing) {
                        return (
                          <View key={leg.id} style={{ gap: 10 }}>
                            <WellInput
                              style={styles.input}
                              missing={emptyLeg === leg.id && !leg.team.trim() && !leg.betType.trim()}
                              value={leg.team}
                              onChangeText={v => updateLeg(leg.id, 'team', v)}
                              onFocus={() => setFocusedField(`${leg.id}:team`)}
                              placeholder="Player(s) / Team(s)"
                              placeholderTextColor={Colors.placeholder}
                              testID={`leg-team-${i}`}
                            />
                            {focusedField === `${leg.id}:team` && (
                              <SuggestionRow
                                values={filterSuggestions(teamPool, leg.team)}
                                onPick={v => updateLeg(leg.id, 'team', v)}
                                testIDPrefix={`team-suggestion-${i}`}
                              />
                            )}
                            <WellInput
                              style={styles.input}
                              missing={(emptyLeg === leg.id && !leg.team.trim() && !leg.betType.trim()) || (i === 0 && marked('line'))}
                              value={leg.betType}
                              onChangeText={v => updateLeg(leg.id, 'betType', v)}
                              onFocus={() => setFocusedField(`${leg.id}:betType`)}
                              placeholder="Line"
                              placeholderTextColor={Colors.placeholder}
                              testID={`leg-bettype-${i}`}
                            />
                            {focusedField === `${leg.id}:betType` && (
                              <SuggestionRow
                                values={filterSuggestions(betTypePool, leg.betType)}
                                onPick={v => updateLeg(leg.id, 'betType', v)}
                                testIDPrefix={`line-suggestion-${i}`}
                              />
                            )}
                            <View style={styles.legEditActions}>
                              <TintKey label="Save Leg" onPress={() => saveLeg(leg.id)} testID={`save-leg-${i}`} />
                              {(leg.wasEverSaved || legs.length > 1) && (
                                <TintKey label="Cancel" tint="orange" onPress={() => cancelLeg(leg.id)} testID={`cancel-leg-${i}`} />
                              )}
                            </View>
                          </View>
                        );
                      }
                      const savedIdx = savedLegs.findIndex(l => l.id === leg.id);
                      const isFirstLeg = savedIdx === 0;
                      const isLastLeg = savedIdx === savedLegs.length - 1;
                      const showReorder = savedLegs.length > 1;
                      return (
                        <View key={leg.id} style={{ marginBottom: 10 }}>
                          <View style={[styles.savedLegRow, { boxShadow: premium.rowDrop }]} testID={`leg-row-${leg.id}`}>
                            <LinearGradient colors={premium.rowFace} style={[StyleSheet.absoluteFill, styles.savedLegFace]} pointerEvents="none" />
                            <View style={[StyleSheet.absoluteFill, styles.savedLegFace, { boxShadow: premium.rowLip }]} pointerEvents="none" />
                            <View style={styles.savedLegInfo}>
                              <Text style={styles.savedLegTeam} numberOfLines={1}>{leg.team || 'No Team'}</Text>
                              <Text style={styles.savedLegType} numberOfLines={1}>{leg.betType || 'No Line'}</Text>
                            </View>
                            <View style={styles.savedLegActions}>
                              <Pressy onPress={() => startEditLeg(leg.id)} style={styles.legActionBtn} accessibilityRole="button" accessibilityLabel="Edit leg" testID={`leg-edit-${leg.id}`}>
                                <Pencil size={15} color={Colors.gradientOrange} />
                              </Pressy>
                              <Pressy onPress={() => duplicateLeg(leg.id)} style={styles.legActionBtn} accessibilityRole="button" accessibilityLabel="Duplicate leg" testID={`leg-duplicate-${leg.id}`}>
                                <CopyPlus size={15} color={Colors.gradientTeal} />
                              </Pressy>
                              <Pressy onPress={() => removeLeg(leg.id)} style={styles.legActionBtn} accessibilityRole="button" accessibilityLabel="Remove leg" testID={`leg-remove-${leg.id}`}>
                                <Trash2 size={15} color={Colors.loss} />
                              </Pressy>
                              {/* Reordering, with the other things done to a leg — at the
                                  start of the row the arrows read as over and under. */}
                              {showReorder && (
                                <View style={styles.legArrowCol}>
                                  <Key
                                    width={24}
                                    height={20}
                                    radius={6}
                                    hit={0}
                                    squash={[0.82, 0.76]}
                                    drop={LEG_ARROW_DROP}
                                    onPress={() => moveLeg(savedIdx, -1)}
                                    disabled={isFirstLeg}
                                    hitSlop={6}
                                    accessibilityLabel="Move leg up"
                                    testID={`leg-up-${leg.id}`}
                                  >
                                    <ArrowUp size={14} color={isFirstLeg ? Colors.textMuted : Colors.gradientTeal} strokeWidth={2.5} />
                                  </Key>
                                  <Key
                                    width={24}
                                    height={20}
                                    radius={6}
                                    hit={0}
                                    squash={[0.82, 0.76]}
                                    drop={LEG_ARROW_DROP}
                                    onPress={() => moveLeg(savedIdx, 1)}
                                    disabled={isLastLeg}
                                    hitSlop={6}
                                    accessibilityLabel="Move leg down"
                                    testID={`leg-down-${leg.id}`}
                                  >
                                    <ArrowDown size={14} color={isLastLeg ? Colors.textMuted : Colors.gradientTeal} strokeWidth={2.5} />
                                  </Key>
                                </View>
                              )}
                            </View>
                          </View>
                        </View>
                      );
                    });
                  })()}
                  {legs.every(l => l.saved) && (
                    <TintKey
                      label="Add Leg"
                      onPress={addLeg}
                      icon={c => <Plus size={16} color={c} strokeWidth={2.4} />}
                      testID="add-leg"
                    />
                  )}
                </View>

                <View style={styles.fieldGap}>
                  <FreeStakePicker kind={stakeKind} onChange={setStakeKind} />
                </View>

                <View style={[styles.row, styles.fieldGap]}>
                  {/* Each keeps its name over the number once there's one in it. */}
                  <WellInput wellStyle={styles.halfInput} style={styles.input} label="Wager ($)" missing={marked('wager')} value={stake} onChangeText={setStake} placeholder="Wager ($)" placeholderTextColor={Colors.placeholder} keyboardType="decimal-pad" testID="stake-input" />
                  <WellInput wellStyle={styles.halfInput} style={styles.input} label="To Win ($)" missing={marked('toWin')} value={toWinInput} onChangeText={setToWinInput} placeholder="To Win ($)" placeholderTextColor={Colors.placeholder} keyboardType="decimal-pad" testID="towin-input" />
                </View>

                {stakeKind === 'part' && (
                  <View style={styles.fieldGap}>
                    <FreePartRow
                      value={freeAmount}
                      onChangeText={setFreeAmount}
                      stake={stakeNum}
                      inputStyle={styles.input}
                      placeholderTextColor={Colors.placeholder}
                      well
                    />
                  </View>
                )}

                <Well style={[styles.oddsDisplay, styles.fieldGap]}>
                  <Text style={styles.oddsPlaceholder}>Odds</Text>
                  <Text style={styles.oddsValue}>{calculatedOdds ? formatOdds(calculatedOdds) : '—'}</Text>
                </Well>

                <View style={styles.fieldGap}>
                  <NoteTags
                    value={note}
                    onChange={setNote}
                    draft={noteDraft}
                    onChangeDraft={setNoteDraft}
                    known={noteChoices}
                    inputStyle={styles.input}
                    placeholderTextColor={Colors.placeholder}
                    scrollRef={sheetScrollRef}
                    well
                  />
                </View>
              </ScrollView>

              <View style={[styles.saveDock, keyboardUp && styles.dockAway]}>
                {asked && lacking.length > 0 && (
                  <Text style={styles.stillNeeded} testID="edit-bet-needed">{stillNeeded(lacking)}</Text>
                )}
                <RingKey onPress={handleSave} testID="save-edit-bet" contentStyle={ringKeyFace}>
                  <Text style={[styles.saveBtnText, { color: ink.ink }]}>Save Changes</Text>
                </RingKey>
              </View>
            </View>
          </KeyboardAvoidingView>
        </SheetSlide>

        <ModalSheet
          visible={activeModal !== null}
          onClose={() => setActiveModal(null)}
          overlayStyle={styles.modalOverlay}
          contentStyle={styles.modalContent}
          header={(
            <>
              <View style={styles.modalHandle} />
              <View style={styles.modalTitleRow}>
                <Text style={styles.modalTitle}>{getModalTitle()}</Text>
                {activeModal === 'league' && (
                  <Pressable onPress={() => setActiveModal(null)} style={styles.modalDoneBtn}>
                    <Text style={styles.modalDoneText}>Done</Text>
                  </Pressable>
                )}
              </View>
            </>
          )}
        >
          {activeModal === 'sportsbook' && (
            <FlatList data={enabledSportsbooksList} keyExtractor={(item) => item}
              renderItem={({ item }) => {
                const selected = sportsbook === item;
                return (
                  <Pressable style={[styles.modalOption, selected && styles.modalOptionSelected]} onPress={() => handleModalSelect(item)}>
                    <Text style={[styles.modalOptionText, selected && styles.modalOptionTextSelected]}>{item}</Text>
                  </Pressable>
                );
              }}
              showsVerticalScrollIndicator={false} style={styles.modalList}
              onScrollEndDrag={e => { if (pulledPastTop(e)) setActiveModal(null); }}
            />
          )}
          {activeModal === 'league' && (
            <FlatList data={enabledLeaguesList} keyExtractor={item => item}
              renderItem={({ item }) => {
                const selected = leagues.includes(item);
                return (
                  <Pressable style={[styles.modalOption, selected && styles.modalOptionSelected]} onPress={() => handleModalSelect(item)}>
                    <Text style={[styles.modalOptionText, selected && styles.modalOptionTextSelected]}>{item}</Text>
                    {selected && <Check size={18} color={Colors.gradientTeal} />}
                  </Pressable>
                );
              }}
              showsVerticalScrollIndicator={false} style={styles.modalList}
              onScrollEndDrag={e => { if (pulledPastTop(e)) setActiveModal(null); }}
            />
          )}
        </ModalSheet>

        <ModalSheet
          visible={showDatePicker}
          onClose={() => setShowDatePicker(false)}
          overlayStyle={styles.modalOverlay}
          contentStyle={styles.datePickerContent}
          header={(
            <>
              <View style={styles.modalHandle} />
              <View style={styles.datePickerHeader}>
                <Pressable onPress={() => setShowDatePicker(false)}><Text style={styles.dateCancelText}>Cancel</Text></Pressable>
                <Text style={styles.datePickerTitle}>Select Date</Text>
                <Pressable onPress={confirmDate}><Text style={styles.dateConfirmText}>Done</Text></Pressable>
              </View>
            </>
          )}
        >
          <View style={styles.dateColumnsRow}>
            <ScrollView ref={monthScrollRef} style={styles.dateColumn} contentOffset={{ x: 0, y: wheelStart.month }} showsVerticalScrollIndicator={false}>
              {[0, 1, 2, 3, 4].flatMap(rep =>
                MONTHS.map((m, idx) => (
                  <Pressable key={`${rep}-${idx}`} style={[styles.dateCell, tempDate.getMonth() === idx && styles.dateCellActive]} onPress={() => setTempMonth(idx)}>
                    <Text style={[styles.dateCellText, tempDate.getMonth() === idx && styles.dateCellTextActive]}>{m}</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
            <ScrollView ref={dayScrollRef} style={styles.dateColumnNarrow} contentOffset={{ x: 0, y: wheelStart.day }} showsVerticalScrollIndicator={false}>
              {[0, 1, 2, 3, 4].flatMap(rep =>
                datePickerDays.map(d => (
                  <Pressable key={`${rep}-${d}`} style={[styles.dateCell, tempDate.getDate() === d && styles.dateCellActive]} onPress={() => setTempDay(d)}>
                    <Text style={[styles.dateCellText, tempDate.getDate() === d && styles.dateCellTextActive]}>{d}</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
            <ScrollView ref={yearScrollRef} style={styles.dateColumnNarrow} contentOffset={{ x: 0, y: wheelStart.year }} showsVerticalScrollIndicator={false}>
              {[0, 1, 2, 3, 4].flatMap(rep =>
                datePickerYears.map(y => (
                  <Pressable key={`${rep}-${y}`} style={[styles.dateCell, tempDate.getFullYear() === y && styles.dateCellActive]} onPress={() => setTempYear(y)}>
                    <Text style={[styles.dateCellText, tempDate.getFullYear() === y && styles.dateCellTextActive]}>{y}</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </ModalSheet>
      </GestureHandlerRootView>
    </Modal>
  );
}
