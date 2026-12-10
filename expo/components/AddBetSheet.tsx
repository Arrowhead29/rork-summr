import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { exitTo, fadeTo, motionReduced, springTo } from '@/constants/motion';
import { View, StyleSheet, ScrollView, Pressable, Alert, Platform, KeyboardAvoidingView, Modal, FlatList, Animated, Easing, useWindowDimensions, Image } from 'react-native';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { Text } from '@/components/MonoText';
import { LinearGradient } from 'expo-linear-gradient';
import { X, Plus, Trash2, ChevronDown, Calendar, Check, Pencil, ArrowUp, ArrowDown, Import, CopyPlus } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sheetFrame, usePanes } from '@/components/premium/usePanes';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ColorScheme, Shadows, DarkShadows } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { BetDraft, ParlayLeg } from '@/types/bet';
import { buildLeagueOptions, buildSportsbookOptions, sportForLeague } from '@/constants/sports';
import { generateId, calculateOddsFromStakeAndToWin, formatOdds } from '@/utils/calculations';
import { joinNotes, knownNotes, notesToSave, sameNote, splitNotes } from '@/utils/notes';
import SuggestionRow from '@/components/SuggestionRow';
import NoteTags from '@/components/NoteTags';
import { FreePartRow, FreeStakePicker, StakeKind, freePart } from '@/components/FreeStake';
import { ModalSheet, SheetGrab, SheetSlide, pulledPastTop, useSheetDrag } from '@/components/SheetDrag';
import {
  teamSuggestions,
  betTypeSuggestions,
  sportsbookSuggestions,
  leagueSuggestions,
  filterSuggestions,
  filterEnabled,
} from '@/utils/suggestions';
import { parseSlip, alignLegsToHistory, inferLeagues, ParsedSlip } from '@/utils/slipParser';
import { canScanSlips, pickSlipImages, readSlip, SlipText } from '@/utils/slipScanner';
import { chooseBook, loadLooks, lookOf, saveLook, SlipLook } from '@/utils/slipLooks';
import SaveKey, { SaveKeyHandle } from '@/components/premium/SaveKey';
import RingKey, { useRingInk } from '@/components/premium/RingKey';
import Key from '@/components/premium/Key';
import TintKey from '@/components/premium/TintKey';
import Pressy from '@/components/premium/Pressy';
import Rise from '@/components/premium/Rise';
import Spinner from '@/components/premium/Spinner';
import SmoothHeight from '@/components/premium/SmoothHeight';
import { Well, WellButton, WellInput } from '@/components/premium/Well';
import { MissingField, missingFields, stillNeeded } from '@/utils/betForm';
import useKeyboardUp from '@/components/premium/useKeyboardUp';
import useRevealFocused from '@/components/premium/useRevealFocused';
import KeyboardDownKey from '@/components/premium/KeyboardDownKey';
import { EnterSpring, RowShell } from '@/components/premium/RowMotion';
import { Box, flipOffsets, GlideView, useGlides } from '@/components/premium/glide';
import { usePremium } from '@/components/premium/tokens';

/** A figure as it would be typed: "15", "59.60". */
function moneyInput(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

/** Whether a slip has a bet on it: every slip carries a figure or a price. */
function slipHasBet(slip: ParsedSlip): boolean {
  return slip.stake !== null || slip.toWin !== null || slip.odds !== null;
}

/** What's compared to tell a bet on a slip is one already added. */
interface LoggedBet {
  amount: number;
  toWin: number;
  team: string | null;
  parlayLegs: { team: string }[] | null;
  date: string;
}

/**
 * The bet already added that a slip looks to be: the same risk, the same to
 * win and the same picks. Two screenshots of one bet — its receipt, and its
 * entry in My Bets — are easy to import twice.
 */
function alreadyLogged(
  bets: readonly LoggedBet[],
  stake: number | null,
  toWin: number | null,
  picks: readonly { team: string }[],
): LoggedBet | null {
  if (stake === null || toWin === null || picks.length === 0) return null;
  const key = (teams: readonly (string | null)[]) =>
    teams.map(t => (t ?? '').trim().toLowerCase()).sort().join('|');
  const wanted = key(picks.map(p => p.team));
  return bets.find(b =>
    Math.abs(b.amount - stake) < 0.005 &&
    Math.abs(b.toWin - toWin) < 0.015 &&
    key(b.parlayLegs && b.parlayLegs.length > 0 ? b.parlayLegs.map(l => l.team) : [b.team]) === wanted
  ) ?? null;
}

/**
 * Several slips imported at once. Each is put into the form in turn, to be
 * checked and saved — or skipped — before the next. `empty` counts the
 * images that had no bet in them, which were left out.
 */
interface SlipBatch {
  items: SlipText[];
  at: number;
  empty: number;
}

/**
 * What an import left to say, under the button: anything to check, and the
 * text as it was read, out of the way until asked for.
 */
interface ScanReport {
  notes: string[];
  /** The text as the reader handed it over. */
  lines: string[];
  /** Whether the app's own reader, which knows where each line sat, did the reading. */
  rowsKnown: boolean;
}

interface AddBetSheetProps {
  visible: boolean;
  onClose: () => void;
  /**
   * What to start from: a day long-pressed in the calendar, or a promo's book,
   * leagues, boost and free bet.
   */
  draft?: BetDraft | null;
}

interface BetLeg {
  id: string;
  team: string;
  betType: string;
  saved: boolean;
  wasEverSaved: boolean;
  savedTeam: string;
  savedBetType: string;
}

type PickerMode = 'sportsbook' | 'league' | null;

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'] as const;

/** The room between one leg and the next. */
const LEG_GAP = 10;
/** The form's rows land one after another as the sheet comes up. */
const ROW_RISE = { delay: 150, step: 38, distance: 24 } as const;

/** A row of shortcut chips coming in: it fades up into place. */
function ChipsIn({ children }: { children: React.ReactNode }) {
  const v = useRef(new Animated.Value(motionReduced() ? 1 : 0)).current;
  useEffect(() => {
    if (motionReduced()) return;
    const a = Animated.timing(v, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v]);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}
/** A leg's little arrow keys cast only a hairline. */
const LEG_ARROW_DROP = '0px 1px 0px rgba(0,0,0,0.6)';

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

/** "Sep 21" */
function shortDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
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
    // A raised key, with a full-size target round it.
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
    // Everything you type or pick sits pressed into the sheet (premium/Well).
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
    // The legs, in a box that springs to fit them, with room round it for their shadows.
    legsBox: {
      marginHorizontal: -12,
      marginTop: 12,
      paddingHorizontal: 12,
    },
    legFields: {
      gap: 10,
    },
    savedLegFace: {
      borderRadius: 10,
    },
    // Under the last leg's own room.
    stakeKinds: {
      marginTop: 2,
    },
    legSlot: {
      marginBottom: LEG_GAP,
    },
    // A saved leg stands up off the sheet.
    savedLegRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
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
    legInput: {
      backgroundColor: C.inputBg,
      color: C.inputText,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      borderWidth: 1,
      borderColor: C.inputBorder,
    },
    // Import: a dark key in the sunset ring, like the +.
    scanRing: {
      marginBottom: 12,
    },
    scanFace: {
      gap: 8,
      paddingVertical: 12,
    },
    scanBtnText: {
      color: '#F1F5F9',
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700' as const,
    },
    batchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: C.gradientTeal + '14',
      borderRadius: 12,
      paddingVertical: 8,
      paddingHorizontal: 10,
      marginBottom: 12,
    },
    batchThumb: {
      width: 30,
      height: 52,
      borderRadius: 5,
      backgroundColor: C.cardLight,
    },
    batchInfo: {
      flex: 1,
      gap: 2,
    },
    batchTitle: {
      color: C.textPrimary,
      fontSize: 15,
      fontWeight: '700' as const,
    },
    batchSub: {
      color: C.textMuted,
      fontSize: 12,
    },
    batchSkip: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 8,
      backgroundColor: C.cardLight,
    },
    batchSkipText: {
      color: C.textSecondary,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    slipViewer: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.92)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16,
    },
    slipViewerImage: {
      width: '100%',
      height: '90%',
    },
    scanNotes: {
      marginTop: -4,
      marginBottom: 12,
      gap: 4,
    },
    scanNoteText: {
      color: C.textMuted,
      fontSize: 12,
      lineHeight: 16,
    },
    scanTextToggle: {
      alignSelf: 'flex-end',
      paddingVertical: 2,
    },
    scanTextToggleText: {
      color: C.textMuted,
      fontSize: 12,
      textDecorationLine: 'underline',
    },
    scanRawText: {
      color: C.textMuted,
      fontSize: 11,
      lineHeight: 16,
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      backgroundColor: C.inputBg,
      borderRadius: 8,
      padding: 8,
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
    saveSection: {
      marginTop: 24,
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
      paddingHorizontal: 4,
      borderRadius: 8,
      marginHorizontal: 2,
      alignItems: 'center' as const,
      alignSelf: 'stretch' as const,
    },
    dateCellActive: {
      backgroundColor: C.gradientTeal + '20',
    },
    dateCellText: {
      color: C.textSecondary,
      fontSize: 15,
      textAlign: 'center' as const,
    },
    dateCellTextActive: {
      color: C.gradientTeal,
      fontWeight: '700' as const,
    },
  });
}

export default function AddBetSheet({ visible, onClose, draft = null }: AddBetSheetProps) {
  const { addBet, bets, settings } = useApp();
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

  const [placedDate, setPlacedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());

  const [sportsbook, setSportsbook] = useState('');
  const [sports, setSports] = useState<string[]>([]);
  const [leagues, setLeagues] = useState<string[]>([]);
  // Cash, a free bet, or part free — and for part free, the free part as typed.
  const [stakeKind, setStakeKind] = useState<StakeKind>('cash');
  const [freeAmount, setFreeAmount] = useState('');
  const [legs, setLegs] = useState<BetLeg[]>([{ id: generateId(), team: '', betType: '', saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' }]);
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

  // Scanning a slip. Whether this build can read text at all never changes
  // while it runs, so it's worked out once.
  const scanAvailable = useMemo(() => canScanSlips(), []);
  const [scanning, setScanning] = useState(false);
  const [scanReport, setScanReport] = useState<ScanReport | null>(null);
  const [showScanText, setShowScanText] = useState(false);
  // The look of the slip the form was filled from, and the book that look was
  // taken for if it chose one. Saving keeps the look under the bet's book.
  const scannedLook = useRef<{ look: SlipLook; byLook: string | null } | null>(null);
  // The notes the last import added, so another import can swap them for its own.
  const scanNotes = useRef<string[]>([]);
  const [batch, setBatch] = useState<SlipBatch | null>(null);
  // How far reading several screenshots has got.
  const [readProgress, setReadProgress] = useState<{ done: number; total: number } | null>(null);
  // Bets saved from the batch so far, which the next slip could be another
  // screenshot of before they reach the bet list.
  const batchSaved = useRef<LoggedBet[]>([]);
  // A slip's screenshot, shown full size to check the bet against.
  const [viewingSlip, setViewingSlip] = useState<string | null>(null);

  const [activeModal, setActiveModal] = useState<PickerMode>(null);
  const monthScrollRef = useRef<ScrollViewInstance>(null);
  const dayScrollRef = useRef<ScrollViewInstance>(null);
  const yearScrollRef = useRef<ScrollViewInstance>(null);
  const prevDayCountRef = useRef(0);
  // Where each wheel starts when the picker opens: on the date already set.
  const [wheelStart, setWheelStart] = useState({ month: 0, day: 0, year: 0 });
  // The legs, as they move. Once one's been saved, added or changed, whatever
  // shows up springs in; before that (the sheet's first draw) it's just there.
  const [legsLive, setLegsLive] = useState(false);
  // The leg shaking its head (nothing to save, or the last one), each time anew.
  const [nope, setNope] = useState<{ id: string; n: number } | null>(null);
  // The leg slipping away to the side before it's taken out.
  const [leavingLeg, setLeavingLeg] = useState<string | null>(null);
  // Where each leg sits, so a move can glide them past each other.
  const legBoxes = useRef<Record<string, Box | undefined>>({});
  const { glideOf: legGlideOf, lifted: legsLifted, start: glideLegs } = useGlides('goo');
  const premium = usePremium();
  const ink = useRingInk();
  const shakeLeg = useCallback((id: string) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setNope(n => ({ id, n: (n?.n ?? 0) + 1 }));
  }, []);
  const sheetRef = useRef<ViewInstance | null>(null);
  const saveKeyRef = useRef<SaveKeyHandle>(null);
  const addBetScrollRef = useRef<ScrollViewInstance>(null);

  /**
   * Moves one saved leg a single slot. Unsaved legs always sit at the end, so
   * only the saved block is reordered and the rest is reattached after it.
   */
  const moveLeg = useCallback((savedIdx: number, direction: -1 | 1) => {
    const saved = legs.filter(l => l.saved);
    const unsaved = legs.filter(l => !l.saved);
    const toIdx = savedIdx + direction;
    if (toIdx < 0 || toIdx >= saved.length) return;
    const newSaved = [...saved];
    const [moved] = newSaved.splice(savedIdx, 1);
    newSaved.splice(toIdx, 0, moved);
    const next = [...newSaved, ...unsaved];
    // It lifts, glides past its neighbour and settles; drawn where it was first, in the same update.
    glideLegs(flipOffsets(legs.map(l => l.id), next.map(l => l.id), legBoxes.current), moved.id);
    setLegsLive(true);
    setLegs(next);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [legs, glideLegs]);

  // The custom leagues, for the draft's sports: read when the form's cleared,
  // not a reason to clear it — settings saved while the sheet's open mustn't
  // wipe what's been typed.
  const customLeaguesRef = useRef(settings.customLeagues);
  customLeaguesRef.current = settings.customLeagues;

  /** Every field back to empty — or to the draft — ready for a bet: typed, or the next slip. */
  // Save Bet tried with something missing: each missing field is marked until the form's cleared.
  const [asked, setAsked] = useState(false);
  const clearForm = useCallback(() => {
    const seeded = draft?.date ? new Date(draft.date) : null;
    setPlacedDate(seeded && !isNaN(seeded.getTime()) ? seeded : new Date());
    setSportsbook(draft?.sportsbook ?? '');
    const draftLeagues = draft?.leagues ?? [];
    setLeagues(draftLeagues);
    setSports(Array.from(new Set(draftLeagues.map(l => sportForLeague(l, customLeaguesRef.current ?? [])).filter(Boolean))));
    setStakeKind(draft?.free ? 'free' : 'cash');
    setFreeAmount('');
    setLegsLive(false);
    setNope(null);
    setLeavingLeg(null);
    legBoxes.current = {};
    setLegs([{ id: generateId(), team: '', betType: '', saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' }]);
    setEditingLegId(null);
    setStake('');
    setToWinInput('');
    setNote(draft?.note ?? '');
    setNoteDraft('');
    setFocusedField(null);
    setScanReport(null);
    setShowScanText(false);
    scannedLook.current = null;
    scanNotes.current = [];
    setAsked(false);
  }, [draft]);

  const resetForm = useCallback(() => {
    clearForm();
    setBatch(null);
    setReadProgress(null);
    setViewingSlip(null);
    batchSaved.current = [];
  }, [clearForm]);

  useEffect(() => {
    if (visible) {
      resetForm();
      Animated.parallel([
        springTo(slideAnim, 0, 'sheet'),
        Animated.timing(backdropAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
        Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, screenHeight, slideAnim, backdropAnim, resetForm]);

  // Leaving, the sheet drops away quickly and the screen behind lights back up.
  const handleClose = useCallback(() => {
    Animated.parallel([
      exitTo(slideAnim, screenHeight, 260),
      fadeTo(backdropAnim, 0, 240),
    ]).start(() => { onClose(); });
  }, [slideAnim, backdropAnim, screenHeight, onClose]);


  // The free part of the stake: all of it for a free bet, what's typed for part free.
  const stakeNum = parseFloat(stake) || 0;
  const freeBetAmount = useMemo(() => freePart(stakeKind, stakeNum, freeAmount), [stakeKind, stakeNum, freeAmount]);

  const calculatedOdds = useMemo(() => {
    const s = parseFloat(stake);
    const tw = parseFloat(toWinInput);
    if (s > 0 && tw > 0) return calculateOddsFromStakeAndToWin(s, tw);
    return '';
  }, [stake, toWinInput]);

  // What a bet can't be saved without, and which of it is still missing. Once
  // Save Bet has been tried, each missing one is marked on its field until
  // it's filled in.
  const lacking = useMemo(() => missingFields({
    leagues: sports.length,
    line: legs[0]?.betType ?? '',
    wager: stake,
    toWin: toWinInput,
  }), [sports.length, legs, stake, toWinInput]);
  const marked = (field: MissingField) => asked && lacking.includes(field);
  const keyboardUp = useKeyboardUp();
  // What's being typed stays in sight, on a short screen too (the Duo folded).
  const { scrollProps: revealProps } = useRevealFocused(addBetScrollRef);

  const addLeg = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newId = generateId();
    setLegsLive(true);
    setLegs(prev => [...prev, { id: newId, team: '', betType: '', saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' }]);
    setEditingLegId(newId);
  }, []);

  // Duplicate: a copy of the leg comes in under it, open to change what's
  // different (another line on the same player, say). Cancel throws it away.
  const duplicateLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newId = generateId();
    setLegsLive(true);
    setLegs(prev => {
      const at = prev.findIndex(l => l.id === id);
      if (at < 0) return prev;
      const copy: BetLeg = { id: newId, team: prev[at].team, betType: prev[at].betType, saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' };
      return [...prev.slice(0, at + 1), copy, ...prev.slice(at + 1)];
    });
    setEditingLegId(newId);
  }, []);

  const saveLeg = useCallback((id: string) => {
    const leg = legs.find(l => l.id === id);
    // Nothing to save: the leg shakes its head.
    if (!leg?.team.trim() && !leg?.betType.trim()) { shakeLeg(id); return; }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegsLive(true);
    setLegs(prev => prev.map(l => l.id === id ? { ...l, saved: true, wasEverSaved: true, savedTeam: l.team, savedBetType: l.betType } : l));
    setEditingLegId(null);
    setFocusedField(null);
  }, [legs, shakeLeg]);

  const startEditLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegsLive(true);
    setEditingLegId(id);
    setLegs(prev => prev.map(l => l.id === id ? { ...l, saved: false } : l));
  }, []);

  const updateLeg = useCallback((id: string, field: keyof BetLeg, value: string) => {
    setLegs(prev => prev.map(l => l.id === id ? { ...l, [field]: value } : l));
  }, []);

  const cancelLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegsLive(true);
    setLegs(prev => {
      const leg = prev.find(l => l.id === id);
      if (!leg) return prev;
      if (leg.wasEverSaved) {
        return prev.map(l => l.id === id ? { ...l, team: l.savedTeam, betType: l.savedBetType, saved: true } : l);
      } else {
        const filtered = prev.filter(l => l.id !== id);
        return filtered.length > 0 ? filtered : prev;
      }
    });
    setEditingLegId(null);
  }, []);

  // Remove: the row slips away to the side, then the list closes up behind it. The last leg stays, shaking its head.
  const dropLeg = useCallback((id: string) => {
    const rest = legs.filter(l => l.id !== id);
    setLeavingLeg(null);
    if (rest.length === 0) return;
    // Those under it close up, from where they were.
    const gone = legBoxes.current[id];
    const offsets: Record<string, number> = {};
    if (gone) {
      rest.forEach(l => {
        const b = legBoxes.current[l.id];
        if (b && b.y > gone.y) offsets[l.id] = gone.h + LEG_GAP;
      });
    }
    glideLegs(offsets);
    delete legBoxes.current[id];
    setLegs(rest);
    if (editingLegId === id) setEditingLegId(null);
  }, [legs, editingLegId, glideLegs]);

  const removeLeg = useCallback((id: string) => {
    if (legs.length < 2) { shakeLeg(id); return; }
    if (leavingLeg) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegsLive(true);
    if (motionReduced()) { dropLeg(id); return; }
    setLeavingLeg(id);
  }, [legs.length, leavingLeg, shakeLeg, dropLeg]);

  const openPicker = useCallback((type: PickerMode) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveModal(type);
  }, []);

  const enabledLeaguesList = useMemo(
    () => buildLeagueOptions(settings.enabledLeagues ?? [], settings.customLeagues ?? []) as readonly string[],
    [settings.enabledLeagues, settings.customLeagues]
  );

  const enabledSportsbooksList = useMemo(
    () => buildSportsbookOptions(settings.enabledSportsbooks ?? [], settings.customSportsbooks ?? []),
    [settings.enabledSportsbooks, settings.customSportsbooks]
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

  /**
   * Puts what came off a slip into the form. Only what was found is written —
   * anything already typed that the slip didn't cover is left as it was — and
   * picks go in as saved legs, spelled the way the user spells them.
   * `byLook` when the sportsbook came from the slip's look rather than its
   * text (utils/slipLooks.ts). `fresh` when the form was just cleared for it
   * — the next of several — so nothing in it was chosen on purpose.
   */
  const applySlip = useCallback((slip: ParsedSlip, look: SlipLook | null, byLook: boolean, fresh = false) => {
    // Names alone — a scoreboard, a schedule — aren't a bet, and filling legs
    // from them would only need undoing.
    if (!slipHasBet(slip)) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setScanReport({ notes: [], lines: slip.read, rowsKnown: slip.rowsKnown });
      scannedLook.current = null;
      Alert.alert(
        'No bet found',
        "Couldn't find a bet in that image. Try a screenshot of the slip itself, cropped to the bet if there's a lot else on screen."
      );
      return;
    }
    scannedLook.current = look ? { look, byLook: byLook ? slip.sportsbook : null } : null;

    const notes: string[] = [];

    const picks = alignLegsToHistory(slip.legs, teamPool, betTypePool);
    if (picks.length > 0) {
      // The slip's legs spring in.
      legBoxes.current = {};
      setLegsLive(true);
      setLegs(picks.map(p => ({
        id: generateId(),
        team: p.team,
        betType: p.betType,
        saved: true,
        wasEverSaved: true,
        savedTeam: p.team,
        savedBetType: p.betType,
      })));
      setEditingLegId(null);
      setFocusedField(null);
      if (picks.some(p => !p.betType)) notes.push('A pick is missing its line — tap the pencil to add it.');
    } else {
      notes.push("Couldn't make out the picks — add them below.");
    }

    const logged = alreadyLogged([...bets, ...batchSaved.current], slip.stake, slip.toWin, picks);
    if (logged) notes.push(`This looks like a bet you've already added (${shortDate(logged.date)}).`);

    if (slip.sportsbook) {
      setSportsbook(slip.sportsbook);
      if (byLook) notes.push(`Recognized as ${slip.sportsbook} from slips you've saved there before.`);
    }

    // Each of the slip's badges is a note of its own. Notes the user added
    // stay, ahead of them; what an earlier import added is swapped out.
    const badges = slip.badges;
    const earlier = scanNotes.current;
    setNote(prev => joinNotes([
      ...splitNotes(prev).filter(n => !earlier.some(e => sameNote(e, n))),
      ...badges,
    ]) ?? '');
    scanNotes.current = badges;

    // Leagues only fill an empty picker: one already chosen was chosen on purpose.
    // A player prop names a player, so the game's two teams — spelled the
    // user's way — are asked too.
    if (fresh || leagues.length === 0) {
      const gameTeams = alignLegsToHistory(
        slip.gameTeams.map(t => ({ team: t, betType: '' })), teamPool, betTypePool,
      ).map(t => t.team);
      const inferred = inferLeagues(picks, bets, enabledLeaguesList, slip.leagues, gameTeams);
      if (inferred.length > 0) {
        setLeagues(inferred);
        setSports(Array.from(new Set(
          inferred.map(l => sportForLeague(l, settings.customLeagues ?? [])).filter(Boolean)
        )));
      }
    }

    if (slip.stake !== null) setStake(moneyInput(slip.stake));
    if (slip.toWin !== null) {
      setToWinInput(moneyInput(slip.toWin));
      if (slip.toWinSource === 'odds') notes.push('No payout on the slip, so To Win was worked out from the odds.');
    }
    if (slip.isFreeBet) {
      setStakeKind('free');
      setFreeAmount('');
    }
    if (slip.placedAt) setPlacedDate(slip.placedAt);
    if (slip.multipleBets) notes.push("There's more than one bet in that screenshot — this is the first.");

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setScanReport({ notes, lines: slip.read, rowsKnown: slip.rowsKnown });
  }, [teamPool, betTypePool, leagues, bets, enabledLeaguesList, settings.customLeagues]);

  const parseRead = useCallback((read: SlipText) => parseSlip(read.lines, {
    sportsbooks: enabledSportsbooksList,
    leagues: enabledLeaguesList,
    rowsKnown: read.rowsKnown,
  }), [enabledSportsbooksList, enabledLeaguesList]);

  /**
   * Puts a slip that was read into the form, with its book from its text or
   * else its look. `fresh` clears the form for it first.
   */
  const fillFromSlip = useCallback(async (read: SlipText, fresh: boolean) => {
    const slip = parseRead(read);
    const look = lookOf(slip, read.colors, teamPool.map(t => t.value));
    const book = chooseBook(slip.sportsbook, look, await loadLooks(), enabledSportsbooksList);
    if (fresh) clearForm();
    applySlip({ ...slip, sportsbook: book.book }, look, book.byLook, fresh);
  }, [parseRead, teamPool, enabledSportsbooksList, clearForm, applySlip]);

  /** Moves a batch on to its `at`th slip. */
  const goToSlip = useCallback(async (at: number) => {
    if (!batch) return;
    setBatch({ ...batch, at });
    addBetScrollRef.current?.scrollTo({ y: 0, animated: true });
    await fillFromSlip(batch.items[at], true);
  }, [batch, fillFromSlip]);

  const skipSlip = useCallback(() => {
    if (!batch) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (batch.at + 1 < batch.items.length) {
      void goToSlip(batch.at + 1);
    } else {
      setBatch(null);
      handleClose();
    }
  }, [batch, goToSlip, handleClose]);

  /** Closing partway through a batch leaves slips unadded, so it asks first. */
  const requestClose = useCallback(() => {
    if (!batch) {
      handleClose();
      return;
    }
    const left = batch.items.length - batch.at;
    Alert.alert(
      'Stop importing?',
      left === 1 ? "This slip hasn't been added yet." : `${left} slips haven't been added yet.`,
      [
        { text: 'Keep Going', style: 'cancel' },
        { text: 'Stop', style: 'destructive', onPress: () => { setBatch(null); handleClose(); } },
      ],
    );
  }, [batch, handleClose]);

  // Pulled down, by its top or past the top of what's in it, it closes as the
  // X closes it — asking first partway through importing several slips.
  const closeByPull = useCallback(() => {
    if (batch) {
      requestClose();
      return false;
    }
    handleClose();
    return true;
  }, [batch, requestClose, handleClose]);
  const sheetDrag = useSheetDrag(slideAnim, closeByPull, 'add-bet-drag');

  const handleScan = useCallback(async () => {
    if (scanning) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setScanning(true);
    try {
      const uris = await pickSlipImages();
      if (!uris) return; // backed out of the picker
      setShowScanText(false);
      if (uris.length === 1) {
        await fillFromSlip(await readSlip(uris[0]), false);
        return;
      }

      // Several: read them all, and go through the ones with a bet in them.
      const reads: SlipText[] = [];
      for (let k = 0; k < uris.length; k++) {
        setReadProgress({ done: k, total: uris.length });
        try {
          const read = await readSlip(uris[k]);
          if (slipHasBet(parseRead(read))) reads.push(read);
        } catch {
          // Counted with the images that had no bet in them.
        }
      }
      if (reads.length === 0) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        Alert.alert('No bets found', "Couldn't find a bet in any of those images. Try screenshots of the slips themselves.");
        return;
      }
      batchSaved.current = [];
      setBatch({ items: reads, at: 0, empty: uris.length - reads.length });
      await fillFromSlip(reads[0], true);
    } catch {
      Alert.alert(
        "Couldn't read that image",
        'Try a screenshot of the slip itself — cropped to the bet if there is a lot else on screen.'
      );
    } finally {
      setReadProgress(null);
      setScanning(false);
    }
  }, [scanning, fillFromSlip, parseRead]);

  // Opened from the Scan Slip quick action: once the sheet's up, straight to the
  // screenshots. Marked done only as the picker opens, so the sheet drawing
  // again in the meantime (its bets coming in) can't lose the request.
  const scannedFor = useRef<BetDraft | null>(null);
  const scanRef = useRef(handleScan);
  scanRef.current = handleScan;
  useEffect(() => {
    if (!visible || !draft?.scan || !scanAvailable || scannedFor.current === draft) return;
    const t = setTimeout(() => {
      scannedFor.current = draft;
      void scanRef.current();
    }, motionReduced() ? 0 : 380);
    return () => clearTimeout(t);
  }, [visible, draft, scanAvailable]);

  const handleSave = useCallback(() => {
    // Anything still needed is marked on its field and named over the key, rather than stopping at an alert.
    if (lacking.length > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setAsked(true);
      if (lacking.includes('league')) addBetScrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    const primaryLeg = legs[0];
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const isParlay = legs.length > 1;
    const parlayLegs: ParlayLeg[] | null = isParlay
      ? legs.map(l => ({ id: l.id, team: l.team, betType: l.betType, status: 'pending' as const }))
      : null;
    const amount = parseFloat(stake);
    const toWin = parseFloat(toWinInput);
    addBet({
      sport: sports.join(', '),
      betType: primaryLeg.betType,
      odds: calculatedOdds,
      amount,
      toWin,
      status: 'pending',
      team: primaryLeg.team || null,
      player: null,
      league: leagues.length > 0 ? leagues.join(', ') : null,
      sportsbook: sportsbook || null,
      note: notesToSave(note, noteDraft),
      isFreeBet: freeBetAmount >= stakeNum && stakeNum > 0,
      freeBetAmount,
      isParlay,
      parlayLegs,
      date: placedDate.toISOString(),
    });
    // Learned from: the next slip that looks like this one gets this book.
    const scanned = scannedLook.current;
    if (scanned && sportsbook) {
      const misread = scanned.byLook !== sportsbook ? scanned.byLook : null;
      saveLook(sportsbook, scanned.look, misread).catch(() => {});
    }
    // Several slips: on to the next, or done after the last.
    if (batch) {
      batchSaved.current.push({ amount, toWin, team: primaryLeg.team || null, parlayLegs, date: placedDate.toISOString() });
      if (batch.at + 1 < batch.items.length) {
        void goToSlip(batch.at + 1);
        return;
      }
      setBatch(null);
    }
    // The key pulls into a spinner, turns into a check, then the sheet goes.
    if (saveKeyRef.current) saveKeyRef.current.saved(handleClose);
    else handleClose();
  }, [lacking, sports, legs, calculatedOdds, stake, toWinInput, leagues, sportsbook, note, noteDraft, freeBetAmount, stakeNum, placedDate, addBet, handleClose, batch, goToSlip]);

  const getModalOptions = (): readonly string[] => {
    switch (activeModal) {
      case 'sportsbook': return enabledSportsbooksList;
      case 'league': return enabledLeaguesList;
      default: return [];
    }
  };

  const getModalTitle = (): string => {
    switch (activeModal) {
      case 'sportsbook': return 'Select Sportsbook';
      case 'league': return 'Select League(s)';
      default: return '';
    }
  };

  const isMultiSelect = activeModal === 'league';

  const isItemSelected = (item: string): boolean => {
    switch (activeModal) {
      case 'sportsbook': return sportsbook === item;
      case 'league': return leagues.includes(item);
      default: return false;
    }
  };

  const handleModalSelect = (value: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    switch (activeModal) {
      case 'league': {
        const alreadySelected = leagues.includes(value);
        if (alreadySelected) {
          const updatedLeagues = leagues.filter(l => l !== value);
          setLeagues(updatedLeagues);
          setSports(Array.from(new Set(updatedLeagues.map(l => sportForLeague(l, settings.customLeagues ?? [])).filter(Boolean))));
        } else {
          const updatedLeagues = [...leagues, value];
          setLeagues(updatedLeagues);
          setSports(Array.from(new Set(updatedLeagues.map(l => sportForLeague(l, settings.customLeagues ?? [])).filter(Boolean))));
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
    <Modal visible={visible} transparent animationType="none" onRequestClose={requestClose} statusBarTranslucent>
      {/* A Modal is outside the app's own gesture root, so it has one of its own. */}
      <GestureHandlerRootView style={styles.gestureRoot}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={styles.backdropPress} onPress={requestClose} />
        </Animated.View>

        <SheetSlide y={slideAnim} testID="add-bet-slide">
          <KeyboardAvoidingView style={styles.keyboardAvoidingContainer} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} pointerEvents="box-none">
            <View
              ref={(v: ViewInstance | null) => { sheetRef.current = v; }}
              style={[styles.sheetContainer, { paddingBottom: insets.bottom, marginLeft: frame.left, width: frame.width }]}
              testID="add-bet-sheet"
            >
              <SheetGrab gesture={sheetDrag}>
                <View style={styles.handleBar} />

                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>Add Bet</Text>
                  <KeyboardDownKey up={keyboardUp} color={Colors.textMuted} style={styles.keyboardBtn} testID="hide-keyboard" />
                  <Key onPress={requestClose} style={styles.closeBtn} accessibilityLabel="Close" testID="close-add-bet">
                    <X size={18} color={Colors.textMuted} />
                  </Key>
                </View>
              </SheetGrab>

              <ScrollView
                ref={addBetScrollRef}
                {...revealProps}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onScrollEndDrag={e => { if (pulledPastTop(e)) closeByPull(); }}
              >
                {/* The form lands row by row as the sheet comes up. */}
                {batch ? (
                  // Going through several slips: which one this is, and its screenshot.
                  <View style={styles.batchBar} testID="batch-bar">
                    <Pressable onPress={() => setViewingSlip(batch.items[batch.at].uri)} hitSlop={6} testID="batch-thumb">
                      <Image source={{ uri: batch.items[batch.at].uri }} style={styles.batchThumb} />
                    </Pressable>
                    <View style={styles.batchInfo}>
                      <Text style={styles.batchTitle}>Slip {batch.at + 1} of {batch.items.length}</Text>
                      {batch.empty > 0 && (
                        <Text style={styles.batchSub}>
                          {batch.empty === 1 ? '1 image had no bet in it' : `${batch.empty} images had no bet in them`}
                        </Text>
                      )}
                    </View>
                    <Pressable onPress={skipSlip} hitSlop={10} style={styles.batchSkip} testID="batch-skip">
                      <Text style={styles.batchSkipText}>Skip</Text>
                    </Pressable>
                  </View>
                ) : scanAvailable && (
                  <Rise index={0} {...ROW_RISE}>
                    <RingKey
                      ring={1.5}
                      radius={13.5}
                      drop={premium.raisedDrop}
                      style={styles.scanRing}
                      contentStyle={styles.scanFace}
                      onPress={() => void handleScan()}
                      disabled={scanning}
                      sheenDelay={0}
                      accessibilityRole="button"
                      accessibilityLabel="Import Bet Slip(s)"
                      ringTestID="scan-slip-ring"
                      testID="scan-slip-btn"
                    >
                      {scanning
                        ? <Spinner size={17} color={ink.soft} />
                        : <Import size={17} color={ink.soft} />}
                      <Text style={[styles.scanBtnText, { color: ink.ink }]}>
                        {!scanning ? 'Import Bet Slip(s)' : readProgress ? `Reading ${readProgress.done + 1} of ${readProgress.total}…` : 'Reading slip…'}
                      </Text>
                    </RingKey>
                  </Rise>
                )}

                {scanReport && (
                  <View style={styles.scanNotes} testID="scan-report">
                    {scanReport.notes.map(n => (
                      <Text key={n} style={styles.scanNoteText}>{n}</Text>
                    ))}
                    {scanReport.lines.length > 0 && (
                      <Pressable style={styles.scanTextToggle} onPress={() => setShowScanText(v => !v)} hitSlop={8} testID="scan-text-toggle">
                        <Text style={styles.scanTextToggleText}>{showScanText ? 'Hide what was read' : 'What was read'}</Text>
                      </Pressable>
                    )}
                    {showScanText && (
                      // Selectable, so a slip that reads badly can be copied out
                      // and the parser taught its layout.
                      <Text selectable style={styles.scanRawText}>{scanReport.lines.join('\n')}</Text>
                    )}
                    {showScanText && (
                      <Text style={styles.scanNoteText}>
                        {scanReport.rowsKnown ? 'Read in rows by the app’s reader.' : 'Read by the fallback reader, without rows.'}
                      </Text>
                    )}
                  </View>
                )}

                <Rise index={1} {...ROW_RISE}>
                  <WellButton style={styles.dateRow} onPress={openDatePicker} accessibilityLabel="Date placed" testID="date-picker-btn">
                    <Calendar size={18} color={Colors.textMuted} />
                    <Text style={styles.dateText}>{formatDateDisplay(placedDate)}</Text>
                    <ChevronDown size={16} color={Colors.textMuted} />
                  </WellButton>
                </Rise>

                <Rise index={2} {...ROW_RISE}>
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
                  {/* The league's shortcuts wait for the book, then take its row's place. */}
                  {!!sportsbook && leagues.length === 0 && leagueShortcuts.length > 0 && (
                    <ChipsIn>
                      <SuggestionRow values={leagueShortcuts} onPick={pickLeagueShortcut} testIDPrefix="league-shortcut" />
                    </ChipsIn>
                  )}
                </Rise>

                <Rise index={3} {...ROW_RISE}>
                  {/* The legs: one being written is its fields and Save Leg; a saved one
                      is a row you can edit, duplicate, remove or, with two or more, move. The box
                      springs to fit them, so the form below glides instead of jumping. */}
                  <SmoothHeight style={styles.legsBox} testID="legs-box">
                    {(() => {
                      const savedLegs = legs.filter(l => l.saved);
                      return legs.map((leg, i) => {
                        const isEditing = !leg.saved || editingLegId === leg.id;
                        const savedIdx = savedLegs.findIndex(l => l.id === leg.id);
                        const isFirstLeg = savedIdx === 0;
                        const isLastLeg = savedIdx === savedLegs.length - 1;
                        const showReorder = savedLegs.length > 1;
                        return (
                          <GlideView
                            key={leg.id}
                            glide={legGlideOf(leg.id)}
                            lifted={!!legsLifted[leg.id]}
                            style={styles.legSlot}
                            onLayout={e => { legBoxes.current[leg.id] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; }}
                          >
                            <RowShell
                              nope={nope?.id === leg.id ? nope.n : 0}
                              leaving={leavingLeg === leg.id}
                              onGone={() => dropLeg(leg.id)}
                            >
                              <EnterSpring key={isEditing ? 'fields' : 'row'} play={legsLive}>
                                {isEditing ? (
                                  <View style={styles.legFields}>
                                    <WellInput
                                      style={styles.input}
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
                                      missing={i === 0 && marked('line')}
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
                                ) : (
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
                                          end of the row the arrows read as over and under. */}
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
                                )}
                              </EnterSpring>
                            </RowShell>
                          </GlideView>
                        );
                      });
                    })()}
                    {legs.every(l => l.saved) && (
                      <EnterSpring play={legsLive} style={styles.legSlot}>
                        <TintKey
                          label="Add Leg"
                          onPress={addLeg}
                          icon={c => <Plus size={16} color={c} strokeWidth={2.4} />}
                          testID="add-leg"
                        />
                      </EnterSpring>
                    )}
                  </SmoothHeight>
                </Rise>

                <Rise index={4} {...ROW_RISE} style={styles.stakeKinds}>
                  <FreeStakePicker kind={stakeKind} onChange={setStakeKind} />
                </Rise>

                <Rise index={5} {...ROW_RISE}>
                  <View style={[styles.row, styles.fieldGap]}>
                    {/* Each keeps its name over the number once there's one in it. */}
                    <WellInput wellStyle={styles.halfInput} style={styles.input} label="Wager ($)" missing={marked('wager')} value={stake} onChangeText={setStake} placeholder="Wager ($)" placeholderTextColor={Colors.placeholder} keyboardType="numeric" testID="stake-input" />
                    <WellInput wellStyle={styles.halfInput} style={styles.input} label="To Win ($)" missing={marked('toWin')} value={toWinInput} onChangeText={setToWinInput} placeholder="To Win ($)" placeholderTextColor={Colors.placeholder} keyboardType="numeric" testID="towin-input" />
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
                </Rise>

                <Rise index={6} {...ROW_RISE}>
                  <Well style={[styles.oddsDisplay, styles.fieldGap]}>
                    <Text style={styles.oddsPlaceholder}>Odds</Text>
                    <Text style={styles.oddsValue}>{formatOdds(calculatedOdds)}</Text>
                  </Well>
                </Rise>

                <Rise index={7} {...ROW_RISE} style={styles.fieldGap}>
                  <NoteTags
                    value={note}
                    onChange={setNote}
                    draft={noteDraft}
                    onChangeDraft={setNoteDraft}
                    known={noteChoices}
                    inputStyle={styles.input}
                    placeholderTextColor={Colors.placeholder}
                    scrollRef={addBetScrollRef}
                    well
                  />
                </Rise>

              </ScrollView>

              {/* Save Bet stays in reach under the form, however long it gets or small the phone. */}
              <View style={[styles.saveDock, keyboardUp && styles.dockAway]}>
                {asked && lacking.length > 0 && (
                  <Text style={styles.stillNeeded} testID="add-bet-needed">{stillNeeded(lacking)}</Text>
                )}
                <Rise index={8} {...ROW_RISE}>
                  <SaveKey ref={saveKeyRef} onPress={handleSave} testID="save-bet" label={batch && batch.at + 1 < batch.items.length ? 'Save & Next' : 'Save Bet'} />
                </Rise>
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
                {isMultiSelect && (
                  <Pressable onPress={() => setActiveModal(null)} style={styles.modalDoneBtn}>
                    <Text style={styles.modalDoneText}>Done</Text>
                  </Pressable>
                )}
              </View>
            </>
          )}
        >
          <FlatList
            data={getModalOptions() as unknown as string[]}
            keyExtractor={(item) => item}
            renderItem={({ item }) => {
              const selected = isItemSelected(item);
              return (
                <Pressable style={[styles.modalOption, selected && styles.modalOptionSelected]} onPress={() => handleModalSelect(item)}>
                  <Text style={[styles.modalOptionText, selected && styles.modalOptionTextSelected]}>{item}</Text>
                  {isMultiSelect && selected && <Check size={18} color={Colors.gradientTeal} />}
                </Pressable>
              );
            }}
            showsVerticalScrollIndicator={false}
            style={styles.modalList}
            onScrollEndDrag={e => { if (pulledPastTop(e)) setActiveModal(null); }}
          />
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

        <Modal visible={viewingSlip !== null} transparent animationType="fade" onRequestClose={() => setViewingSlip(null)}>
          <Pressable style={styles.slipViewer} onPress={() => setViewingSlip(null)} testID="slip-viewer">
            {viewingSlip && <Image source={{ uri: viewingSlip }} style={styles.slipViewerImage} resizeMode="contain" />}
          </Pressable>
        </Modal>

      </GestureHandlerRootView>
    </Modal>
  );
}
