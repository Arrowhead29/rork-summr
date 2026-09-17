import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, Alert, Platform, KeyboardAvoidingView, Modal, FlatList, Animated, useWindowDimensions, PanResponder } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { X, Plus, Trash2, ChevronDown, Calendar, Check, Pencil, GripVertical } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ColorScheme, Shadows, DarkShadows } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { ParlayLeg } from '@/types/bet';
import { buildLeagueOptions, buildSportsbookOptions, sportForLeague } from '@/constants/sports';
import { generateId, calculateOddsFromStakeAndToWin } from '@/utils/calculations';
import PremiumModal from '@/components/PremiumModal';

// Vertical gap between saved leg rows, and the row height to assume until a row
// has actually reported its own via onLayout.
const LEG_GAP = 10;
const LEG_HEIGHT_FALLBACK = 62;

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
    savedLegDragging: {
      opacity: 0.45,
      borderColor: C.gradientTeal,
      borderStyle: 'dashed' as const,
    },
    savedLegDropTarget: {
      borderColor: C.gradientTeal,
      backgroundColor: C.gradientTeal + '12',
    },
    dropIndicator: {
      height: 2,
      backgroundColor: C.gradientTeal,
      borderRadius: 1,
      marginVertical: 4,
      marginHorizontal: 4,
    },
    grabHandle: {
      paddingRight: 10,
      paddingVertical: 4,
      justifyContent: 'center',
      alignItems: 'center',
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
    ghostLegCard: {
      position: 'absolute' as const,
      left: 20,
      right: 20,
      zIndex: 999,
      elevation: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.35,
      shadowRadius: 12,
      opacity: 0.92,
      backgroundColor: C.card,
      borderRadius: 10,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      paddingVertical: 12,
      paddingHorizontal: 14,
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
  const { addBet, canAddBet, settings } = useApp();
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
  const [legs, setLegs] = useState<BetLeg[]>([{ id: generateId(), team: '', betType: '', saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' }]);
  const [editingLegId, setEditingLegId] = useState<string | null>(null);
  const [stake, setStake] = useState('');
  const [toWinInput, setToWinInput] = useState('');
  const [note, setNote] = useState('');

  const [activeModal, setActiveModal] = useState<PickerMode>(null);
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const monthScrollRef = useRef<ScrollView>(null);
  const dayScrollRef = useRef<ScrollView>(null);
  const yearScrollRef = useRef<ScrollView>(null);
  const prevDayCountRef = useRef(0);
  const columnHeightRef = useRef<number>(252);
  const cellHeightRef = useRef<number>(42);
  const [dragFrom, setDragFrom] = useState(-1);
  const [dragTo, setDragTo] = useState(-1);
  const dragFromRef = useRef(-1);
  const dragToRef = useRef(-1);
  const [ghostLegTop, setGhostLegTop] = useState(0);
  const [draggingLegObj, setDraggingLegObj] = useState<BetLeg | null>(null);
  const ghostLegY = useRef(new Animated.Value(0)).current;
  const ghostTopRef = useRef(0);
  const legViewRefsMap = useRef<Map<string, View | null>>(new Map());
  const legEnterAnimsMap = useRef<Map<string, Animated.Value>>(new Map());
  // Pan responders have to outlive the re-renders a drag causes — see
  // getSavedLegPanResponder below.
  const legPRCacheRef = useRef<Map<string, ReturnType<typeof PanResponder.create>>>(new Map());
  // Measured from a rendered row so the drop index stays right at any font size.
  const legRowHeightRef = useRef(0);
  const dragStartScrollRef = useRef(0);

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
  const sheetTopRef = useRef(0);
  const addBetScrollRef = useRef<ScrollView>(null);
  const addBetScrollOffsetRef = useRef(0);
  const addBetContainerHeightRef = useRef(0);
  const addBetAutoScrollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const addBetAutoScrollDirRef = useRef<'up' | 'down' | null>(null);
  const addBetAutoScrollSpeedRef = useRef(5);

  const clearAddBetAutoScroll = useCallback(() => {
    addBetAutoScrollDirRef.current = null;
    if (addBetAutoScrollIntervalRef.current) {
      clearInterval(addBetAutoScrollIntervalRef.current);
      addBetAutoScrollIntervalRef.current = null;
    }
  }, []);

  const startAddBetAutoScroll = useCallback((direction: 'up' | 'down', speed: number) => {
    addBetAutoScrollDirRef.current = direction;
    addBetAutoScrollSpeedRef.current = speed;
    if (addBetAutoScrollIntervalRef.current) return;
    addBetAutoScrollIntervalRef.current = setInterval(() => {
      const dir = addBetAutoScrollDirRef.current;
      if (!dir) return;
      const spd = addBetAutoScrollSpeedRef.current;
      const current = addBetScrollOffsetRef.current;
      const next = dir === 'up' ? Math.max(0, current - spd) : current + spd;
      addBetScrollRef.current?.scrollTo({ y: next, animated: false });
      addBetScrollOffsetRef.current = next;
    }, 16);
  }, []);

  // Dragging updates state on every step, which re-renders the list. If a fresh
  // PanResponder were built on each of those renders, the row would be handed a
  // responder that was never granted the gesture, so gestureState.dy would reset
  // to zero and the drag would stop tracking the finger — which is why the grab
  // handles looked draggable but did nothing. Cache the responder per leg and
  // position (the same approach the bets list uses) and drop the cache when the
  // gesture ends, so the next drag picks up fresh indices.
  const getSavedLegPanResponder = useCallback((savedIdx: number, totalSaved: number, legId: string, legObj: BetLeg) => {
    const key = `${legId}:${savedIdx}:${totalSaved}`;
    const cached = legPRCacheRef.current.get(key);
    if (cached) return cached;

    const endDrag = () => {
      clearAddBetAutoScroll();
      dragFromRef.current = -1;
      dragToRef.current = -1;
      legPRCacheRef.current.clear();
      setDragFrom(-1);
      setDragTo(-1);
      setScrollEnabled(true);
      setDraggingLegObj(null);
    };

    const pr = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        dragFromRef.current = savedIdx;
        dragToRef.current = savedIdx;
        dragStartScrollRef.current = addBetScrollOffsetRef.current;
        setDragFrom(savedIdx);
        setDragTo(savedIdx);
        setScrollEnabled(false);
        ghostLegY.setValue(0);
        const legView = legViewRefsMap.current.get(legId);
        if (legView) {
          legView.measureInWindow((_x, y) => {
            const top = y - sheetTopRef.current;
            ghostTopRef.current = top;
            setGhostLegTop(top);
            setDraggingLegObj(legObj);
          });
        }
      },
      onPanResponderMove: (_, gestureState) => {
        ghostLegY.setValue(gestureState.dy);
        const legHeight = (legRowHeightRef.current || LEG_HEIGHT_FALLBACK) + LEG_GAP;
        // Auto-scrolling moves the rows under a finger that hasn't moved, so the
        // distance travelled is the gesture plus however far the list scrolled.
        const scrolled = addBetScrollOffsetRef.current - dragStartScrollRef.current;
        const delta = Math.round((gestureState.dy + scrolled) / legHeight);
        const newTo = Math.max(0, Math.min(totalSaved - 1, savedIdx + delta));
        if (newTo !== dragToRef.current) {
          dragToRef.current = newTo;
          setDragTo(newTo);
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        const ghostAbsY = ghostTopRef.current + gestureState.dy;
        const SCROLL_ZONE = 80;
        const containerH = addBetContainerHeightRef.current;
        if (ghostAbsY < SCROLL_ZONE && ghostAbsY > -legHeight) {
          const proximity = Math.max(0, 1 - ghostAbsY / SCROLL_ZONE);
          startAddBetAutoScroll('up', Math.max(3, Math.ceil(proximity * 14)));
        } else if (containerH > 0 && ghostAbsY + legHeight > containerH - SCROLL_ZONE) {
          const distFromBottom = containerH - SCROLL_ZONE - ghostAbsY;
          const proximity = Math.max(0, 1 - distFromBottom / SCROLL_ZONE);
          startAddBetAutoScroll('down', Math.max(3, Math.ceil(proximity * 14)));
        } else {
          clearAddBetAutoScroll();
        }
      },
      onPanResponderRelease: () => {
        const from = dragFromRef.current;
        const to = dragToRef.current;
        if (from >= 0 && to >= 0 && from !== to) {
          setLegs(prev => {
            const saved = prev.filter(l => l.saved);
            const unsaved = prev.filter(l => !l.saved);
            const newSaved = [...saved];
            const [removed] = newSaved.splice(from, 1);
            newSaved.splice(to, 0, removed);
            return [...newSaved, ...unsaved];
          });
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        endDrag();
      },
      onPanResponderTerminate: endDrag,
    });

    legPRCacheRef.current.set(key, pr);
    return pr;
  }, [ghostLegY, clearAddBetAutoScroll, startAddBetAutoScroll]);

  useEffect(() => () => { clearAddBetAutoScroll(); }, [clearAddBetAutoScroll]);

  const resetForm = useCallback(() => {
    const seeded = initialDate ? new Date(initialDate) : null;
    setPlacedDate(seeded && !isNaN(seeded.getTime()) ? seeded : new Date());
    setSportsbook('');
    setSports([]);
    setLeagues([]);
    setIsFreeBet(false);
    legEnterAnimsMap.current.clear();
    legPRCacheRef.current.clear();
    setLegs([{ id: generateId(), team: '', betType: '', saved: false, wasEverSaved: false, savedTeam: '', savedBetType: '' }]);
    setEditingLegId(null);
    setStake('');
    setToWinInput('');
    setNote('');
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
      isFreeBet,
      isParlay,
      parlayLegs,
      date: placedDate.toISOString(),
    });
    handleClose();
  }, [sports, legs, calculatedOdds, stake, toWinInput, leagues, sportsbook, note, isFreeBet, placedDate, canAddBet, addBet, handleClose]);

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
          onLayout={() => { sheetRef.current?.measureInWindow((_x, y) => { sheetTopRef.current = y; }); }}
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
            scrollEnabled={scrollEnabled}
            onScroll={e => { addBetScrollOffsetRef.current = e.nativeEvent.contentOffset.y; }}
            scrollEventThrottle={16}
            onLayout={e => { addBetContainerHeightRef.current = e.nativeEvent.layout.height; }}
          >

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
                        <TextInput style={styles.input} value={leg.team} onChangeText={v => updateLeg(leg.id, 'team', v)} placeholder="Player(s) / Team(s)" placeholderTextColor={Colors.placeholder} testID={`leg-team-${i}`} />
                        <TextInput style={styles.input} value={leg.betType} onChangeText={v => updateLeg(leg.id, 'betType', v)} placeholder="Line" placeholderTextColor={Colors.placeholder} testID={`leg-bettype-${i}`} />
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
                  const panResponder = getSavedLegPanResponder(savedIdx, savedLegs.length, leg.id, leg);
                  const isDragging = dragFrom === savedIdx && dragFrom >= 0;
                  const isDropTarget = dragTo === savedIdx && dragFrom >= 0 && dragFrom !== dragTo;
                  return (
                    <Animated.View
                      key={leg.id}
                      style={[{ marginBottom: 10 }, enterStyle]}
                      ref={(v: View | null) => { legViewRefsMap.current.set(leg.id, v); }}
                      collapsable={false}
                    >
                      {isDropTarget && savedIdx < dragFrom && <View style={styles.dropIndicator} />}
                      <View
                        style={[styles.savedLegRow, isDragging && styles.savedLegDragging, isDropTarget && styles.savedLegDropTarget]}
                        onLayout={e => { if (dragFromRef.current < 0) legRowHeightRef.current = e.nativeEvent.layout.height; }}
                      >
                        <View {...panResponder.panHandlers} style={styles.grabHandle}>
                          <GripVertical size={18} color={isDragging ? Colors.gradientTeal : Colors.textMuted} />
                        </View>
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
                      {isDropTarget && savedIdx > dragFrom && <View style={styles.dropIndicator} />}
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
                onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIsFreeBet(!isFreeBet); }}
                testID="free-bet-toggle"
              >
                <Text style={[styles.freeBetText, isFreeBet && styles.freeBetTextActive]}>Free Bet</Text>
              </Pressable>
            </View>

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

          {draggingLegObj && (
            <Animated.View
              pointerEvents="none"
              style={[styles.ghostLegCard, { top: ghostLegTop, transform: [{ translateY: ghostLegY }] }]}
            >
              <View style={styles.grabHandle}>
                <GripVertical size={18} color={Colors.gradientTeal} />
              </View>
              <View style={styles.savedLegInfo}>
                <Text style={styles.savedLegTeam} numberOfLines={1}>{draggingLegObj.team || 'No Team'}</Text>
                <Text style={styles.savedLegType} numberOfLines={1}>{draggingLegObj.betType || 'No Bet Type'}</Text>
              </View>
            </Animated.View>
          )}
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
