import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Alert,
  Platform,
  KeyboardAvoidingView,
  Modal,
  FlatList,
  Animated,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { X, ChevronDown, Check, DollarSign, Trash2, Copy, Ticket } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { ColorScheme, Shadows, DarkShadows } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Promo } from '@/types/bet';
import { buildLeagueOptions, buildSportsbookOptions } from '@/constants/sports';
import { ModalSheet, SheetGrab, SheetSlide, pulledPastTop, useSheetDrag } from '@/components/SheetDrag';
import { promoDraft } from '@/utils/promos';
import SunsetRing, { RING } from '@/components/SunsetRing';

type PickerMode = 'sportsbook' | 'leagues' | null;

function parseCurrencyInput(text: string): string {
  return text.replace(/[^0-9.]/g, '');
}

export interface PromoSheetProps {
  visible: boolean;
  editingPromo: Promo | null;
  onClose: () => void;
  onDelete?: (id: string) => void;
}

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    gestureRoot: {
      flex: 1,
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(0,0,0,0.6)',
    },
    keyboardAvoidingContainer: {
      flex: 1,
      justifyContent: 'flex-end' as const,
      pointerEvents: 'box-none' as const,
    },
    sheetContainer: {
      maxHeight: '90%',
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
    headerLeft: {
      position: 'absolute',
      left: 20,
      top: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    headerIconBtn: {
      padding: 4,
    },
    headerLeftPlaceholder: {
      position: 'absolute',
      left: 20,
      top: 12,
      width: 28,
      height: 28,
    },
    scrollContent: {
      padding: 20,
      paddingBottom: 30,
    },
    row: {
      flexDirection: 'row',
      gap: 10,
    },
    flex: {
      flex: 1,
    },
    fieldGap: {
      marginTop: 12,
    },
    // The Free and Live toggles, as the Free Bet one on a bet.
    tagRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 8,
    },
    tagToggle: {
      backgroundColor: C.inputBg,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 10,
    },
    tagToggleActive: {
      backgroundColor: 'rgba(255, 217, 61, 0.1)',
    },
    tagText: {
      color: C.textMuted,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    tagTextActive: {
      color: C.gradientOrange,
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
    inputWrapper: {
      position: 'relative',
    },
    inputPrefix: {
      position: 'absolute',
      left: 14,
      top: 0,
      bottom: 0,
      justifyContent: 'center',
      zIndex: 1,
    },
    inputSuffix: {
      position: 'absolute',
      right: 14,
      top: 0,
      bottom: 0,
      justifyContent: 'center',
      zIndex: 1,
    },
    inputSuffixText: {
      color: C.textMuted,
      fontSize: 15,
      fontWeight: '500' as const,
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
    inputWithPrefix: {
      paddingLeft: 38,
    },
    inputWithSuffix: {
      paddingRight: 38,
    },
    detailsInput: {
      minHeight: 90,
      paddingTop: 14,
    },
    saveSection: {
      marginTop: 24,
    },
    // The sunset ring in place of its teal outline, the same width.
    betItRing: {
      marginBottom: 10,
    },
    betItBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderRadius: 14 - RING,
      paddingVertical: 13.5,
    },
    betItText: {
      color: C.gradientTeal,
      fontSize: 16,
      fontWeight: '700' as const,
    },
    saveBtn: {
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: 'center',
      ...(isDark ? DarkShadows.button : Shadows.button),
    },
    saveBtnText: {
      color: C.white,
      fontSize: 16,
      fontWeight: '700' as const,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: C.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      maxHeight: '70%',
    },
    modalHandle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: C.textMuted,
      alignSelf: 'center',
      marginTop: 10,
      marginBottom: 4,
    },
    modalTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderBottomWidth: 0.5,
      borderBottomColor: C.border,
    },
    modalTitle: {
      color: C.textPrimary,
      fontSize: 16,
      fontWeight: '700' as const,
    },
    modalDoneBtn: {
      padding: 4,
    },
    modalDoneText: {
      color: C.gradientTeal,
      fontSize: 15,
      fontWeight: '600' as const,
    },
    modalList: {
      paddingBottom: 20,
    },
    modalOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderBottomWidth: 0.5,
      borderBottomColor: C.border,
    },
    modalOptionSelected: {
      backgroundColor: C.gradientTeal + '15',
    },
    modalOptionText: {
      color: C.textPrimary,
      fontSize: 15,
    },
    modalOptionTextSelected: {
      color: C.gradientTeal,
      fontWeight: '600' as const,
    },
  });
}

export default function PromoSheet({ visible, editingPromo, onClose, onDelete }: PromoSheetProps) {
  const { addPromo, updatePromo, settings, requestAddBet } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const slideAnim = useRef(new Animated.Value(screenHeight)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const [sportsbook, setSportsbook] = useState('');
  const [selectedLeagues, setSelectedLeagues] = useState<string[]>([]);
  const [percentage, setPercentage] = useState('');
  const [maxBetRaw, setMaxBetRaw] = useState('');
  const [details, setDetails] = useState('');
  const [live, setLive] = useState(false);
  const [free, setFree] = useState(false);
  const [activeModal, setActiveModal] = useState<PickerMode>(null);

  const enabledSportsbooksList = useMemo(
    () => buildSportsbookOptions(settings.enabledSportsbooks ?? [], settings.customSportsbooks ?? []),
    [settings.enabledSportsbooks, settings.customSportsbooks]
  );

  const enabledLeaguesList = useMemo(
    () => buildLeagueOptions(settings.enabledLeagues ?? [], settings.customLeagues ?? []) as readonly string[],
    [settings.enabledLeagues, settings.customLeagues]
  );

  const resetForm = useCallback(() => {
    if (editingPromo) {
      setSportsbook(editingPromo.sportsbook);
      setSelectedLeagues(editingPromo.leagues);
      setPercentage(String(editingPromo.percentage));
      setMaxBetRaw(String(editingPromo.maxBet));
      setDetails(editingPromo.details);
      setLive(!!editingPromo.live);
      setFree(!!editingPromo.free);
    } else {
      setSportsbook('');
      setSelectedLeagues([]);
      setPercentage('');
      setMaxBetRaw('');
      setDetails('');
      setLive(false);
      setFree(false);
    }
  }, [editingPromo]);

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

  /** Slides the sheet away, closes it, then does `after`, if anything. */
  const closeThen = useCallback((after?: () => void) => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
      Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start(() => {
      onClose();
      after?.();
    });
  }, [slideAnim, backdropAnim, screenHeight, onClose]);

  const handleClose = useCallback(() => closeThen(), [closeThen]);

  // Pulled down, by its top or past the top of what's in it, it closes as the X closes it.
  const sheetDrag = useSheetDrag(slideAnim, handleClose, 'promo-sheet-drag');

  const buildPromoData = useCallback(() => ({
    sportsbook,
    leagues: selectedLeagues,
    percentage: percentage ? parseFloat(percentage) : 0,
    maxBet: maxBetRaw ? parseFloat(maxBetRaw) : 0,
    details: details.trim(),
    live,
    free,
  }), [sportsbook, selectedLeagues, percentage, maxBetRaw, details, live, free]);

  const handleSave = useCallback(() => {
    if (!sportsbook) { Alert.alert('Required', 'Please select a sportsbook'); return; }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const promoData = buildPromoData();

    if (editingPromo) {
      updatePromo(editingPromo.id, promoData);
    } else {
      addPromo(promoData);
    }
    handleClose();
  }, [sportsbook, buildPromoData, editingPromo, addPromo, updatePromo, handleClose]);

  // Saves a second copy of whatever is currently in the form and leaves the
  // promo being edited untouched, so "same offer, different book" is two taps.
  const handleDuplicate = useCallback(() => {
    if (!sportsbook) { Alert.alert('Required', 'Please select a sportsbook'); return; }

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addPromo(buildPromoData());
    handleClose();
  }, [sportsbook, buildPromoData, addPromo, handleClose]);

  // Bet It: Add Bet, filled in from the promo — saved first, as Update would,
  // with anything changed here. Add Bet opens once this sheet's gone.
  const handleBetIt = useCallback(() => {
    if (!editingPromo) return;
    if (!sportsbook) { Alert.alert('Required', 'Please select a sportsbook'); return; }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const promoData = buildPromoData();
    updatePromo(editingPromo.id, promoData);
    const draft = promoDraft(promoData);
    closeThen(() => { setTimeout(() => requestAddBet(draft), 150); });
  }, [editingPromo, sportsbook, buildPromoData, updatePromo, closeThen, requestAddBet]);

  const handleLeagueSelect = useCallback((league: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedLeagues(prev => prev.includes(league) ? prev.filter(l => l !== league) : [...prev, league]);
  }, []);

  const leaguesDisplay = selectedLeagues.length > 0 ? selectedLeagues.join(', ') : '';

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      {/* A Modal is outside the app's own gesture root, so it has one of its own. */}
      <GestureHandlerRootView style={styles.gestureRoot}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]} />
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

        <SheetSlide y={slideAnim} testID="promo-sheet-slide">
          <KeyboardAvoidingView style={styles.keyboardAvoidingContainer} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} pointerEvents="box-none">
            <View style={[styles.sheetContainer, { paddingBottom: insets.bottom }]} testID="promo-sheet">
              <SheetGrab gesture={sheetDrag}>
                <View style={styles.handleBar} />

                <View style={styles.sheetHeader}>
                  {editingPromo ? (
                    <View style={styles.headerLeft}>
                      {onDelete && (
                        <Pressable
                          onPress={() => {
                            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                            // Confirm first — this sits right next to Duplicate, and
                            // the sheet closes before the delete fires, so a misplaced
                            // tap would destroy the promo with nothing to undo it.
                            Alert.alert(
                              'Delete promo',
                              'Are you sure you want to delete this promo? This cannot be undone.',
                              [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                  text: 'Delete',
                                  style: 'destructive',
                                  onPress: () => {
                                    handleClose();
                                    setTimeout(() => onDelete(editingPromo.id), 300);
                                  },
                                },
                              ]
                            );
                          }}
                          style={styles.headerIconBtn}
                          hitSlop={4}
                          testID="delete-promo"
                        >
                          <Trash2 size={20} color={Colors.loss} />
                        </Pressable>
                      )}
                      <Pressable
                        onPress={handleDuplicate}
                        style={styles.headerIconBtn}
                        hitSlop={4}
                        testID="duplicate-promo"
                      >
                        <Copy size={20} color={Colors.gradientTeal} />
                      </Pressable>
                    </View>
                  ) : <View style={styles.headerLeftPlaceholder} />}
                  <Text style={styles.sheetTitle}>{editingPromo ? 'Edit Promo' : 'Add Promo'}</Text>
                  <Pressable onPress={handleClose} style={styles.closeBtn}>
                    <X size={20} color={Colors.textMuted} />
                  </Pressable>
                </View>
              </SheetGrab>

              <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                onScrollEndDrag={e => { if (pulledPastTop(e)) handleClose(); }}
              >

                <View style={styles.row}>
                  <Pressable style={[styles.pickerBtn, styles.flex]} onPress={() => setActiveModal('sportsbook')}>
                    <Text style={sportsbook ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>{sportsbook || 'Sportsbook'}</Text>
                    <ChevronDown size={18} color={Colors.textMuted} />
                  </Pressable>
                </View>

                <Pressable style={[styles.pickerBtn, styles.fieldGap]} onPress={() => setActiveModal('leagues')}>
                  <Text style={leaguesDisplay ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>{leaguesDisplay || 'League(s)'}</Text>
                  <ChevronDown size={18} color={Colors.textMuted} />
                </Pressable>

                <View style={[styles.tagRow, styles.fieldGap]}>
                  {([['Free', free, setFree, 'promo-free-toggle'], ['Live', live, setLive, 'promo-live-toggle']] as const).map(([label, on, set, testID]) => (
                    <Pressable
                      key={label}
                      style={[styles.tagToggle, on && styles.tagToggleActive]}
                      onPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        set(v => !v);
                      }}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: on }}
                      testID={testID}
                    >
                      <Text style={[styles.tagText, on && styles.tagTextActive]}>{label}</Text>
                    </Pressable>
                  ))}
                </View>

                <View style={[styles.row, styles.fieldGap]}>
                  <View style={[styles.inputWrapper, styles.flex]}>
                    <TextInput style={[styles.input, styles.inputWithSuffix]} value={percentage} onChangeText={v => setPercentage(v.replace(/[^0-9.]/g, ''))} placeholder="Percentage" placeholderTextColor={Colors.placeholder} keyboardType="numeric" />
                    <View style={styles.inputSuffix}><Text style={styles.inputSuffixText}>%</Text></View>
                  </View>
                  <View style={[styles.inputWrapper, styles.flex]}>
                    <View style={styles.inputPrefix}><DollarSign size={15} color={Colors.textMuted} /></View>
                    <TextInput style={[styles.input, styles.inputWithPrefix]} value={maxBetRaw} onChangeText={v => setMaxBetRaw(parseCurrencyInput(v))} placeholder="Max Bet" placeholderTextColor={Colors.placeholder} keyboardType="numeric" />
                  </View>
                </View>

                <TextInput style={[styles.input, styles.fieldGap, styles.detailsInput]} value={details} onChangeText={setDetails} placeholder="Details" placeholderTextColor={Colors.placeholder} multiline numberOfLines={3} textAlignVertical="top" />

                <View style={styles.saveSection}>
                  {editingPromo && (
                    <SunsetRing radius={14} fill={Colors.background} style={styles.betItRing} testID="promo-bet-it-ring">
                      <Pressable style={styles.betItBtn} onPress={handleBetIt} testID="promo-bet-it">
                        <Ticket size={18} color={Colors.gradientTeal} />
                        <Text style={styles.betItText}>Bet It</Text>
                      </Pressable>
                    </SunsetRing>
                  )}
                  <Pressable onPress={handleSave}>
                    <LinearGradient colors={[Colors.gradientTeal, Colors.gradientFuschia, Colors.gradientOrange]} locations={[0, 0.35, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.saveBtn}>
                      <Text style={styles.saveBtnText}>{editingPromo ? 'Update Promo' : 'Save Promo'}</Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </ScrollView>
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
                <Text style={styles.modalTitle}>{activeModal === 'sportsbook' ? 'Sportsbook' : 'Leagues'}</Text>
                <Pressable onPress={() => setActiveModal(null)} style={styles.modalDoneBtn}>
                  <Text style={styles.modalDoneText}>Done</Text>
                </Pressable>
              </View>
            </>
          )}
        >
          <FlatList
            data={activeModal === 'sportsbook' ? enabledSportsbooksList : (enabledLeaguesList as unknown as string[])}
            keyExtractor={item => item}
            renderItem={({ item }) => {
              const isSelected = activeModal === 'sportsbook' ? sportsbook === item : selectedLeagues.includes(item);
              return (
                <Pressable
                  style={[styles.modalOption, isSelected && styles.modalOptionSelected]}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    if (activeModal === 'sportsbook') { setSportsbook(item); setActiveModal(null); }
                    else handleLeagueSelect(item);
                  }}
                >
                  <Text style={[styles.modalOptionText, isSelected && styles.modalOptionTextSelected]}>{item}</Text>
                  {activeModal === 'leagues' && isSelected && <Check size={18} color={Colors.gradientTeal} />}
                </Pressable>
              );
            }}
            showsVerticalScrollIndicator={false}
            style={styles.modalList}
            onScrollEndDrag={e => { if (pulledPastTop(e)) setActiveModal(null); }}
          />
        </ModalSheet>
      </GestureHandlerRootView>
    </Modal>
  );
}
