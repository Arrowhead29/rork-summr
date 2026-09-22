import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, Alert, Platform, KeyboardAvoidingView, Modal, FlatList, Animated, useWindowDimensions, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { X, Plus, Trash2, ChevronDown, ChevronUp, Calendar, Check, Pencil, ArrowUp, ArrowDown, ScanText } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ColorScheme, Shadows, DarkShadows } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { ParlayLeg } from '@/types/bet';
import { buildLeagueOptions, buildSportsbookOptions, sportForLeague } from '@/constants/sports';
import { generateId, calculateOddsFromStakeAndToWin } from '@/utils/calculations';
import PremiumModal from '@/components/PremiumModal';
import SuggestionRow from '@/components/SuggestionRow';
import {
  teamSuggestions,
  betTypeSuggestions,
  sportsbookSuggestions,
  leagueSuggestions,
  filterSuggestions,
  filterEnabled,
} from '@/utils/suggestions';
import { parseSlip, alignLegsToHistory, inferLeagues, ParsedSlip } from '@/utils/slipParser';
import { canScanSlips, readSlipFromLibrary } from '@/utils/slipScanner';
import { chooseBook, loadLooks, lookOf, saveLook, SlipLook } from '@/utils/slipLooks';

/** A figure as it would be typed: "15", "59.60". */
function moneyInput(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

/** What a scan put into the form, for the card that reports on it. */
interface ScanReport {
  /** Nothing usable came off the image, so the form was left alone. */
  empty: boolean;
  found: string[];
  notes: string[];
  /** The text as the reader handed it over. */
  lines: string[];
  /** Whether the app's own reader, which knows where each line sat, did the reading. */
  rowsKnown: boolean;
}

interface AddBetSheetProps {
  visible: boolean;
  onClose: () => void;
  /** ISO date to pre-fill, e.g. from long-pressing a day in the calendar. */
  initialDate?: string | null;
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
    backdrop: {
      ...StyleSheet.absoluteFillObject,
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
      right: 20,
      top: 12,
      padding: 4,
    },
    scrollContent: {
      padding: 20,
      paddingBottom: 30,
    },
    fieldGap: {
      marginTop: 12,
    },
    dateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.inputBg,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 14,
      borderWidth: 1,
      borderColor: C.inputBorder,
      gap: 10,
    },
    dateText: {
      flex: 1,
      color: C.inputText,
      fontSize: 15,
    },
    pickerBtn: {
      backgroundColor: C.inputBg,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: C.inputBorder,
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
    freeAmountRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 10,
    },
    freeAmountInput: {
      width: 120,
    },
    freeAmountHint: {
      flex: 1,
      color: C.textMuted,
      fontSize: 12,
    },
    freeBetRow: {
      alignItems: 'center',
    },
    freeBetToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: C.inputBg,
      alignSelf: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    freeBetToggleActive: {
      backgroundColor: 'rgba(255, 217, 61, 0.1)',
    },
    freeBetText: {
      color: C.textMuted,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    freeBetTextActive: {
      color: C.gradientOrange,
    },
    legEditActions: {
      flexDirection: 'column' as const,
      gap: 8,
      marginTop: 2,
    },
    cancelLegBtn: {
      backgroundColor: '#FF6B0020',
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: 'center',
      paddingHorizontal: 16,
    },
    cancelLegText: {
      color: '#FF6B00',
      fontSize: 14,
      fontWeight: '600' as const,
    },
    saveLegBtn: {
      backgroundColor: C.gradientTeal + '20',
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: 'center',
      marginTop: 2,
    },
    saveLegBtnFull: {
      marginTop: 0,
    },
    saveLegText: {
      color: C.gradientTeal,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    savedLegRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.card,
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    legArrowCol: {
      gap: 2,
      paddingRight: 10,
      justifyContent: 'center',
    },
    legArrowBtn: {
      width: 24,
      height: 20,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: C.cardLight,
    },
    legArrowBtnDisabled: {
      opacity: 0.35,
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
      gap: 12,
    },
    legActionBtn: {
      padding: 4,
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
    addLegBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: C.gradientTeal + '20',
      borderRadius: 8,
      paddingVertical: 10,
      marginTop: 2,
    },
    addLegText: {
      color: C.gradientTeal,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    scanBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: C.gradientTeal + '20',
      borderRadius: 12,
      paddingVertical: 12,
      marginBottom: 12,
    },
    scanBtnText: {
      color: C.gradientTeal,
      fontSize: 15,
      fontWeight: '700' as const,
    },
    scanCard: {
      backgroundColor: C.cardLight,
      borderRadius: 12,
      padding: 12,
      marginBottom: 12,
      gap: 6,
    },
    scanCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    scanCardTitle: {
      flex: 1,
      color: C.textPrimary,
      fontSize: 14,
      fontWeight: '700' as const,
    },
    scanCardBody: {
      color: C.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    scanCardNote: {
      color: C.gradientOrange,
      fontSize: 12,
      lineHeight: 17,
    },
    scanTextToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      alignSelf: 'flex-start',
      paddingVertical: 2,
    },
    scanTextToggleText: {
      color: C.gradientTeal,
      fontSize: 12,
      fontWeight: '600' as const,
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
      backgroundColor: C.inputBg,
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderWidth: 1,
      borderColor: C.inputBorder,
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
      height: 260,
      paddingHorizontal: 10,
      paddingTop: 8,
    },
    dateColumn: {
      flex: 2,
    },
    dateColumnNarrow: {
      flex: 1,
    },
    dateCell: {
      paddingVertical: 10,
      paddingHorizontal: 4,
      borderRadius: 8,
      marginVertical: 1,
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

export default function AddBetSheet({ visible, onClose, initialDate = null }: AddBetSheetProps) {
  const { addBet, bets, canAddBet, settings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const [showPremium, setShowPremium] = useState(false);

  const slideAnim = useRef(new Animated.Value(screenHeight)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const [placedDate, setPlacedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());

  const [sportsbook, setSportsbook] = useState('');
  const [sports, setSports] = useState<string[]>([]);
  const [leagues, setLeagues] = useState<string[]>([]);
  const [isFreeBet, setIsFreeBet] = useState(false);
  // The bonus slice of the stake, as typed. Empty means "all of it".
  const [freeAmount, setFreeAmount] = useState('');
  const [legs, setLegs] = useState<BetLeg[]>([{ id: generateId(), team: '', betType: '', saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' }]);
  const [editingLegId, setEditingLegId] = useState<string | null>(null);
  const [stake, setStake] = useState('');
  const [toWinInput, setToWinInput] = useState('');
  const [note, setNote] = useState('');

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

  const [activeModal, setActiveModal] = useState<PickerMode>(null);
  const monthScrollRef = useRef<ScrollView>(null);
  const dayScrollRef = useRef<ScrollView>(null);
  const yearScrollRef = useRef<ScrollView>(null);
  const prevDayCountRef = useRef(0);
  const columnHeightRef = useRef<number>(252);
  const cellHeightRef = useRef<number>(42);
  const legEnterAnimsMap = useRef<Map<string, Animated.Value>>(new Map());

  const getLegEnterAnim = useCallback((id: string, isNew: boolean): Animated.Value => {
    if (!legEnterAnimsMap.current.has(id)) {
      const anim = new Animated.Value(isNew ? 0 : 1);
      legEnterAnimsMap.current.set(id, anim);
      if (isNew) {
        Animated.spring(anim, {
          toValue: 1,
          useNativeDriver: true,
          tension: 70,
          friction: 10,
        }).start();
      }
    }
    return legEnterAnimsMap.current.get(id)!;
  }, []);
  const sheetRef = useRef<View | null>(null);
  const addBetScrollRef = useRef<ScrollView>(null);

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

  const resetForm = useCallback(() => {
    const seeded = initialDate ? new Date(initialDate) : null;
    setPlacedDate(seeded && !isNaN(seeded.getTime()) ? seeded : new Date());
    setSportsbook('');
    setSports([]);
    setLeagues([]);
    setIsFreeBet(false);
    setFreeAmount('');
    legEnterAnimsMap.current.clear();
    setLegs([{ id: generateId(), team: '', betType: '', saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' }]);
    setEditingLegId(null);
    setStake('');
    setToWinInput('');
    setNote('');
    setFocusedField(null);
    setScanReport(null);
    setShowScanText(false);
    scannedLook.current = null;
  }, [initialDate]);

  useEffect(() => {
    if (visible) {
      resetForm();
      Animated.parallel([
        Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 65, friction: 11 }),
        Animated.timing(backdropAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
        Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, screenHeight, slideAnim, backdropAnim, resetForm]);

  const handleClose = useCallback(() => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
      Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start(() => { onClose(); });
  }, [slideAnim, backdropAnim, screenHeight, onClose]);


  /**
   * The bonus slice of the stake, clamped to it. An empty box means the whole
   * stake is free, which is what toggling Free Bet on sets up by default.
   */
  const stakeNum = parseFloat(stake) || 0;
  const freeBetAmount = useMemo(() => {
    if (!isFreeBet) return 0;
    const typed = freeAmount.trim();
    if (typed === '') return stakeNum;
    const n = parseFloat(typed);
    if (isNaN(n) || n <= 0) return 0;
    return Math.min(n, stakeNum);
  }, [isFreeBet, freeAmount, stakeNum]);

  const freeAmountHint = useMemo(() => {
    if (stakeNum <= 0) return 'Enter your risk first';
    if (freeBetAmount >= stakeNum) return 'Whole stake is free';
    return `$${(stakeNum - freeBetAmount).toFixed(2)} of your own at risk`;
  }, [stakeNum, freeBetAmount]);

  const calculatedOdds = useMemo(() => {
    const s = parseFloat(stake);
    const tw = parseFloat(toWinInput);
    if (s > 0 && tw > 0) return calculateOddsFromStakeAndToWin(s, tw);
    return '';
  }, [stake, toWinInput]);

  const handleSave = useCallback(() => {
    if (sports.length === 0) { Alert.alert('Required', 'Please select at least one league'); return; }
    const primaryLeg = legs[0];
    if (!primaryLeg?.betType) { Alert.alert('Required', 'Please enter a bet type'); return; }
    if (!calculatedOdds) { Alert.alert('Required', 'Please enter stake and to win amounts'); return; }
    if (!stake || parseFloat(stake) <= 0) { Alert.alert('Required', 'Please enter a valid stake'); return; }
    if (!canAddBet) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setShowPremium(true);
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const isParlay = legs.length > 1;
    const parlayLegs: ParlayLeg[] | null = isParlay
      ? legs.map(l => ({ id: l.id, team: l.team, betType: l.betType, status: 'pending' as const }))
      : null;
    addBet({
      sport: sports.join(', '),
      betType: primaryLeg.betType,
      odds: calculatedOdds,
      amount: parseFloat(stake),
      toWin: parseFloat(toWinInput),
      status: 'pending',
      team: primaryLeg.team || null,
      player: null,
      league: leagues.length > 0 ? leagues.join(', ') : null,
      sportsbook: sportsbook || null,
      note: note || null,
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
    handleClose();
  }, [sports, legs, calculatedOdds, stake, toWinInput, leagues, sportsbook, note, isFreeBet, freeBetAmount, stakeNum, placedDate, canAddBet, addBet, handleClose]);

  const addLeg = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newId = generateId();
    const enterAnim = new Animated.Value(0);
    legEnterAnimsMap.current.set(newId, enterAnim);
    setLegs(prev => [...prev, { id: newId, team: '', betType: '', saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' }]);
    setEditingLegId(newId);
    Animated.spring(enterAnim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 70,
      friction: 10,
    }).start();
  }, []);

  const saveLeg = useCallback((id: string) => {
    const leg = legs.find(l => l.id === id);
    if (!leg?.team && !leg?.betType) { Alert.alert('Required', 'Please enter player/team or bet type'); return; }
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

  const updateLeg = useCallback((id: string, field: keyof BetLeg, value: string) => {
    setLegs(prev => prev.map(l => l.id === id ? { ...l, [field]: value } : l));
  }, []);

  const cancelLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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

  const removeLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegs(prev => { const f = prev.filter(l => l.id !== id); return f.length > 0 ? f : prev; });
    if (editingLegId === id) setEditingLegId(null);
  }, [editingLegId]);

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
   * text (utils/slipLooks.ts).
   */
  const applySlip = useCallback((slip: ParsedSlip, look: SlipLook | null, byLook: boolean) => {
    // Every slip carries a figure or a price. Names alone — a scoreboard, a
    // schedule — aren't a bet, and filling legs from them would only need undoing.
    const usable = slip.stake !== null || slip.toWin !== null || slip.odds !== null;
    if (!usable) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setScanReport({ empty: true, found: [], notes: [], lines: slip.read, rowsKnown: slip.rowsKnown });
      scannedLook.current = null;
      return;
    }
    scannedLook.current = look ? { look, byLook: byLook ? slip.sportsbook : null } : null;

    const found: string[] = [];
    const notes: string[] = [];

    const picks = alignLegsToHistory(slip.legs, teamPool, betTypePool);
    if (picks.length > 0) {
      legEnterAnimsMap.current.clear();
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
      found.push(picks.length === 1 ? '1 pick' : `${picks.length} picks`);
      if (picks.some(p => !p.betType)) notes.push('A pick is missing its line — tap the pencil to add it.');
    } else {
      notes.push("Couldn't make out the picks — add them below.");
    }

    if (slip.sportsbook) {
      setSportsbook(slip.sportsbook);
      found.push(slip.sportsbook);
      if (byLook) notes.push(`Recognized as ${slip.sportsbook} from slips you've saved there before.`);
    }

    // Leagues only fill an empty picker: one already chosen was chosen on purpose.
    // A player prop names a player, so the game's two teams — spelled the
    // user's way — are asked too.
    if (leagues.length === 0) {
      const gameTeams = alignLegsToHistory(
        slip.gameTeams.map(t => ({ team: t, betType: '' })), teamPool, betTypePool,
      ).map(t => t.team);
      const inferred = inferLeagues(picks, bets, enabledLeaguesList, slip.leagues, gameTeams);
      if (inferred.length > 0) {
        setLeagues(inferred);
        setSports(Array.from(new Set(
          inferred.map(l => sportForLeague(l, settings.customLeagues ?? [])).filter(Boolean)
        )));
        found.push(inferred.join(', '));
      }
    }

    if (slip.stake !== null) {
      setStake(moneyInput(slip.stake));
      found.push('risk');
    }
    if (slip.toWin !== null) {
      setToWinInput(moneyInput(slip.toWin));
      found.push('to win');
      if (slip.toWinSource === 'odds') notes.push('No payout on the slip, so To Win was worked out from the odds.');
    }
    if (slip.isFreeBet) {
      setIsFreeBet(true);
      setFreeAmount('');
      found.push('free bet');
    }
    if (slip.placedAt) {
      setPlacedDate(slip.placedAt);
      found.push('date placed');
    }
    if (slip.multipleBets) notes.push("There's more than one bet in that screenshot — this is the first.");

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setScanReport({ empty: false, found, notes, lines: slip.read, rowsKnown: slip.rowsKnown });
  }, [teamPool, betTypePool, leagues, bets, enabledLeaguesList, settings.customLeagues]);

  const handleScan = useCallback(async () => {
    if (scanning) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setScanning(true);
    try {
      const read = await readSlipFromLibrary();
      if (!read) return; // backed out of the picker
      setShowScanText(false);
      const slip = parseSlip(read.lines, {
        sportsbooks: enabledSportsbooksList,
        leagues: enabledLeaguesList,
        rowsKnown: read.rowsKnown,
      });
      // The book, from the slip's text or else from its look.
      const look = lookOf(slip, read.colors, teamPool.map(t => t.value));
      const book = chooseBook(slip.sportsbook, look, await loadLooks(), enabledSportsbooksList);
      applySlip({ ...slip, sportsbook: book.book }, look, book.byLook);
    } catch {
      Alert.alert(
        "Couldn't read that image",
        'Try a screenshot of the slip itself — cropped to the bet if there is a lot else on screen.'
      );
    } finally {
      setScanning(false);
    }
  }, [scanning, applySlip, enabledSportsbooksList, enabledLeaguesList, teamPool]);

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

  const openDatePicker = useCallback(() => {
    const date = new Date(placedDate);
    setTempDate(date);
    setShowDatePicker(true);
    const CELL_H = cellHeightRef.current;
    const CENTER = columnHeightRef.current / 2 - CELL_H / 2;
    const count = getDaysInMonth(date.getFullYear(), date.getMonth());
    prevDayCountRef.current = count;
    setTimeout(() => {
      monthScrollRef.current?.scrollTo({ y: Math.max(0, (24 + date.getMonth()) * CELL_H - CENTER), animated: false });
      dayScrollRef.current?.scrollTo({ y: Math.max(0, (2 * count + date.getDate() - 1) * CELL_H - CENTER), animated: false });
      const yIdx = datePickerYears.indexOf(date.getFullYear());
      if (yIdx >= 0) yearScrollRef.current?.scrollTo({ y: Math.max(0, (2 * datePickerYears.length + yIdx) * CELL_H - CENTER), animated: false });
    }, 50);
  }, [placedDate, datePickerYears]);
  const confirmDate = useCallback(() => { setPlacedDate(new Date(tempDate)); setShowDatePicker(false); }, [tempDate]);
  const setTempMonth = useCallback((m: number) => {
    const next = new Date(tempDate); next.setMonth(m);
    const maxDay = getDaysInMonth(next.getFullYear(), m);
    if (next.getDate() > maxDay) next.setDate(maxDay);
    setTempDate(next);
    const CELL_H = cellHeightRef.current;
    const CENTER = columnHeightRef.current / 2 - CELL_H / 2;
    setTimeout(() => {
      monthScrollRef.current?.scrollTo({ y: Math.max(0, (24 + m) * CELL_H - CENTER), animated: true });
    }, 10);
  }, [tempDate]);
  const setTempDay = useCallback((d: number) => {
    const next = new Date(tempDate); next.setDate(d); setTempDate(next);
    const CELL_H = cellHeightRef.current;
    const CENTER = columnHeightRef.current / 2 - CELL_H / 2;
    const count = getDaysInMonth(next.getFullYear(), next.getMonth());
    setTimeout(() => {
      dayScrollRef.current?.scrollTo({ y: Math.max(0, (2 * count + d - 1) * CELL_H - CENTER), animated: true });
    }, 10);
  }, [tempDate]);
  const setTempYear = useCallback((y: number) => {
    const next = new Date(tempDate); next.setFullYear(y);
    const maxDay = getDaysInMonth(y, next.getMonth());
    if (next.getDate() > maxDay) next.setDate(maxDay);
    setTempDate(next);
    const CELL_H = cellHeightRef.current;
    const CENTER = columnHeightRef.current / 2 - CELL_H / 2;
    const yIdx = datePickerYears.indexOf(y);
    if (yIdx >= 0) {
      setTimeout(() => {
        yearScrollRef.current?.scrollTo({ y: Math.max(0, (2 * datePickerYears.length + yIdx) * CELL_H - CENTER), animated: true });
      }, 10);
    }
  }, [tempDate, datePickerYears]);

  useEffect(() => {
    if (!showDatePicker) return;
    const count = datePickerDays.length;
    if (prevDayCountRef.current !== count) {
      prevDayCountRef.current = count;
      const CELL_H = cellHeightRef.current;
      const CENTER = columnHeightRef.current / 2 - CELL_H / 2;
      const day = tempDate.getDate();
      setTimeout(() => {
        dayScrollRef.current?.scrollTo({ y: Math.max(0, (2 * count + day - 1) * CELL_H - CENTER), animated: false });
      }, 30);
    }
  }, [datePickerDays, showDatePicker, tempDate]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose} statusBarTranslucent>
      <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
        <Pressable style={styles.backdropPress} onPress={handleClose} />
      </Animated.View>

      <KeyboardAvoidingView style={styles.keyboardAvoidingContainer} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} pointerEvents="box-none">
        <Animated.View
          ref={(v: View | null) => { sheetRef.current = v; }}
          style={[styles.sheetContainer, { transform: [{ translateY: slideAnim }], paddingBottom: insets.bottom }]}
        >
          <View style={styles.handleBar} />

          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Add Bet</Text>
            <Pressable onPress={handleClose} style={styles.closeBtn} testID="close-add-bet">
              <X size={20} color={Colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView
            ref={addBetScrollRef}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >

            {scanAvailable && (
              <Pressable style={styles.scanBtn} onPress={() => void handleScan()} disabled={scanning} testID="scan-slip-btn">
                {scanning
                  ? <ActivityIndicator size="small" color={Colors.gradientTeal} />
                  : <ScanText size={17} color={Colors.gradientTeal} />}
                <Text style={styles.scanBtnText}>{scanning ? 'Reading slip…' : 'Scan a bet slip'}</Text>
              </Pressable>
            )}

            {scanReport && (
              <View style={styles.scanCard} testID="scan-report">
                <View style={styles.scanCardHeader}>
                  <Text style={styles.scanCardTitle}>
                    {scanReport.empty ? 'No bet found in that image' : 'Filled in from your slip'}
                  </Text>
                  <Pressable onPress={() => setScanReport(null)} hitSlop={10} testID="scan-report-close">
                    <X size={15} color={Colors.textMuted} />
                  </Pressable>
                </View>
                {!scanReport.empty && (
                  <Text style={styles.scanCardBody}>
                    Read {scanReport.found.join(', ')}. Check it all before saving.
                  </Text>
                )}
                {scanReport.notes.map(n => (
                  <Text key={n} style={styles.scanCardNote}>{n}</Text>
                ))}
                {scanReport.lines.length > 0 && (
                  <Pressable style={styles.scanTextToggle} onPress={() => setShowScanText(v => !v)} hitSlop={6}>
                    <Text style={styles.scanTextToggleText}>{showScanText ? 'Hide' : 'Show'} what was read</Text>
                    {showScanText
                      ? <ChevronUp size={13} color={Colors.gradientTeal} />
                      : <ChevronDown size={13} color={Colors.gradientTeal} />}
                  </Pressable>
                )}
                {showScanText && (
                  // Selectable, so a slip that reads badly can be copied out
                  // and the parser taught its layout.
                  <Text selectable style={styles.scanRawText}>{scanReport.lines.join('\n')}</Text>
                )}
                {showScanText && (
                  <Text style={styles.scanCardNote}>
                    {scanReport.rowsKnown ? 'Read in rows by the app\u2019s reader.' : 'Read by the fallback reader, without rows.'}
                  </Text>
                )}
              </View>
            )}

            <Pressable style={styles.dateRow} onPress={openDatePicker} testID="date-picker-btn">
              <Calendar size={18} color={Colors.textMuted} />
              <Text style={styles.dateText}>{formatDateDisplay(placedDate)}</Text>
              <ChevronDown size={16} color={Colors.textMuted} />
            </Pressable>

            <View style={[styles.row, styles.fieldGap]}>
              <Pressable style={[styles.pickerBtn, styles.halfInput]} onPress={() => openPicker('sportsbook')}>
                <Text style={sportsbook ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>{sportsbook || 'Sportsbook'}</Text>
                <ChevronDown size={18} color={Colors.textMuted} />
              </Pressable>
              <Pressable style={[styles.pickerBtn, styles.halfInput]} onPress={() => openPicker('league')}>
                <Text style={leaguesDisplay ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>{leaguesDisplay || 'League(s)'}</Text>
                <ChevronDown size={18} color={Colors.textMuted} />
              </Pressable>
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
                  const enterAnim = getLegEnterAnim(leg.id, false);
                  const enterStyle = {
                    opacity: enterAnim,
                    transform: [{ translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
                  };
                  if (isEditing) {
                    return (
                      <Animated.View key={leg.id} style={[{ gap: 10 }, enterStyle]}>
                        <TextInput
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
                        <TextInput
                          style={styles.input}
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
                          <Pressable style={[styles.saveLegBtn, styles.saveLegBtnFull]} onPress={() => saveLeg(leg.id)}>
                            <Text style={styles.saveLegText}>Save Leg</Text>
                          </Pressable>
                          {(leg.wasEverSaved || legs.length > 1) && (
                            <Pressable style={styles.cancelLegBtn} onPress={() => cancelLeg(leg.id)}>
                              <Text style={styles.cancelLegText}>Cancel</Text>
                            </Pressable>
                          )}
                        </View>
                      </Animated.View>
                    );
                  }
                  const savedIdx = savedLegs.findIndex(l => l.id === leg.id);
                  const isFirstLeg = savedIdx === 0;
                  const isLastLeg = savedIdx === savedLegs.length - 1;
                  const showReorder = savedLegs.length > 1;
                  return (
                    <Animated.View
                      key={leg.id}
                      style={[{ marginBottom: 10 }, enterStyle]}
                      collapsable={false}
                    >
                      <View style={styles.savedLegRow}>
                        {showReorder && (
                          <View style={styles.legArrowCol}>
                            <Pressable
                              onPress={() => moveLeg(savedIdx, -1)}
                              disabled={isFirstLeg}
                              hitSlop={6}
                              style={[styles.legArrowBtn, isFirstLeg && styles.legArrowBtnDisabled]}
                              testID={`leg-up-${leg.id}`}
                            >
                              <ArrowUp size={14} color={isFirstLeg ? Colors.textMuted : Colors.gradientTeal} strokeWidth={2.5} />
                            </Pressable>
                            <Pressable
                              onPress={() => moveLeg(savedIdx, 1)}
                              disabled={isLastLeg}
                              hitSlop={6}
                              style={[styles.legArrowBtn, isLastLeg && styles.legArrowBtnDisabled]}
                              testID={`leg-down-${leg.id}`}
                            >
                              <ArrowDown size={14} color={isLastLeg ? Colors.textMuted : Colors.gradientTeal} strokeWidth={2.5} />
                            </Pressable>
                          </View>
                        )}
                        <View style={styles.savedLegInfo}>
                          <Text style={styles.savedLegTeam} numberOfLines={1}>{leg.team || 'No Team'}</Text>
                          <Text style={styles.savedLegType} numberOfLines={1}>{leg.betType || 'No Bet Type'}</Text>
                        </View>
                        <View style={styles.savedLegActions}>
                          <Pressable onPress={() => startEditLeg(leg.id)} hitSlop={8} style={styles.legActionBtn}>
                            <Pencil size={15} color={Colors.gradientOrange} />
                          </Pressable>
                          <Pressable onPress={() => removeLeg(leg.id)} hitSlop={8} style={styles.legActionBtn}>
                            <Trash2 size={15} color={Colors.loss} />
                          </Pressable>
                        </View>
                      </View>
                    </Animated.View>
                  );
                });
              })()}
              {legs.every(l => l.saved) && (
                <Pressable style={styles.addLegBtn} onPress={addLeg}>
                  <Plus size={16} color={Colors.gradientTeal} />
                  <Text style={styles.addLegText}>Add Leg</Text>
                </Pressable>
              )}
            </View>

            <View style={[styles.freeBetRow, styles.fieldGap]}>
              <Pressable
                style={[styles.freeBetToggle, isFreeBet && styles.freeBetToggleActive]}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  const next = !isFreeBet;
                  setIsFreeBet(next);
                  // Blank means the whole stake, so "this one's on the house" is
                  // one tap and a mixed stake is one edit.
                  setFreeAmount('');
                }}
                testID="free-bet-toggle"
              >
                <Text style={[styles.freeBetText, isFreeBet && styles.freeBetTextActive]}>Free Bet</Text>
              </Pressable>
            </View>

            {isFreeBet && (
              <View style={[styles.freeAmountRow, styles.fieldGap]}>
                <TextInput
                  style={[styles.input, styles.freeAmountInput]}
                  value={freeAmount}
                  onChangeText={setFreeAmount}
                  placeholder="Bonus ($)"
                  placeholderTextColor={Colors.placeholder}
                  keyboardType="numeric"
                  testID="free-amount-input"
                />
                <Text style={styles.freeAmountHint}>{freeAmountHint}</Text>
              </View>
            )}

            <View style={[styles.row, styles.fieldGap]}>
              <View style={styles.halfInput}>
                <TextInput style={styles.input} value={stake} onChangeText={setStake} placeholder="Risk ($)" placeholderTextColor={Colors.placeholder} keyboardType="numeric" testID="stake-input" />
              </View>
              <View style={styles.halfInput}>
                <TextInput style={styles.input} value={toWinInput} onChangeText={setToWinInput} placeholder="To Win ($)" placeholderTextColor={Colors.placeholder} keyboardType="numeric" testID="towin-input" />
              </View>
            </View>

            <View style={[styles.oddsDisplay, styles.fieldGap]}>
              <Text style={styles.oddsPlaceholder}>Odds</Text>
              <Text style={styles.oddsValue}>{calculatedOdds}</Text>
            </View>

            <TextInput style={[styles.input, styles.fieldGap]} value={note} onChangeText={setNote} placeholder="Notes (Optional)" placeholderTextColor={Colors.placeholder} testID="note-input" />

            <View style={styles.saveSection}>
              <Pressable onPress={handleSave} testID="save-bet">
                <LinearGradient colors={[Colors.gradientTeal, Colors.gradientFuschia, Colors.gradientOrange]} locations={[0, 0.35, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.saveBtn}>
                  <Text style={styles.saveBtnText}>Save Bet</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </ScrollView>

        </Animated.View>
      </KeyboardAvoidingView>

      <Modal visible={activeModal !== null} transparent animationType="slide" onRequestClose={() => setActiveModal(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setActiveModal(null)}>
          <Pressable style={styles.modalContent} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <View style={styles.modalTitleRow}>
              <Text style={styles.modalTitle}>{getModalTitle()}</Text>
              {isMultiSelect && (
                <Pressable onPress={() => setActiveModal(null)} style={styles.modalDoneBtn}>
                  <Text style={styles.modalDoneText}>Done</Text>
                </Pressable>
              )}
            </View>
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
            />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={showDatePicker} transparent animationType="slide" onRequestClose={() => setShowDatePicker(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowDatePicker(false)}>
          <Pressable style={styles.datePickerContent} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <View style={styles.datePickerHeader}>
              <Pressable onPress={() => setShowDatePicker(false)}><Text style={styles.dateCancelText}>Cancel</Text></Pressable>
              <Text style={styles.datePickerTitle}>Select Date</Text>
              <Pressable onPress={confirmDate}><Text style={styles.dateConfirmText}>Done</Text></Pressable>
            </View>
            <View style={styles.dateColumnsRow} onLayout={(e) => { columnHeightRef.current = e.nativeEvent.layout.height; }}>
              <ScrollView ref={monthScrollRef} style={styles.dateColumn} showsVerticalScrollIndicator={false}>
                {[0, 1, 2, 3, 4].flatMap(rep =>
                  MONTHS.map((m, idx) => (
                    <Pressable key={`${rep}-${idx}`} style={[styles.dateCell, tempDate.getMonth() === idx && styles.dateCellActive]} onPress={() => setTempMonth(idx)} onLayout={rep === 0 && idx === 0 ? (e) => { cellHeightRef.current = e.nativeEvent.layout.height; } : undefined}>
                      <Text style={[styles.dateCellText, tempDate.getMonth() === idx && styles.dateCellTextActive]}>{m}</Text>
                    </Pressable>
                  ))
                )}
              </ScrollView>
              <ScrollView ref={dayScrollRef} style={styles.dateColumnNarrow} showsVerticalScrollIndicator={false}>
                {[0, 1, 2, 3, 4].flatMap(rep =>
                  datePickerDays.map(d => (
                    <Pressable key={`${rep}-${d}`} style={[styles.dateCell, tempDate.getDate() === d && styles.dateCellActive]} onPress={() => setTempDay(d)}>
                      <Text style={[styles.dateCellText, tempDate.getDate() === d && styles.dateCellTextActive]}>{d}</Text>
                    </Pressable>
                  ))
                )}
              </ScrollView>
              <ScrollView ref={yearScrollRef} style={styles.dateColumnNarrow} showsVerticalScrollIndicator={false}>
                {[0, 1, 2, 3, 4].flatMap(rep =>
                  datePickerYears.map(y => (
                    <Pressable key={`${rep}-${y}`} style={[styles.dateCell, tempDate.getFullYear() === y && styles.dateCellActive]} onPress={() => setTempYear(y)}>
                      <Text style={[styles.dateCellText, tempDate.getFullYear() === y && styles.dateCellTextActive]}>{y}</Text>
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <PremiumModal visible={showPremium} onClose={() => setShowPremium(false)} />
    </Modal>
  );
}
