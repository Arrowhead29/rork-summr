import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { springTo } from '@/constants/motion';
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  Platform,
  KeyboardAvoidingView,
  Modal,
  FlatList,
  Animated,
  useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/MonoText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sheetFrame, usePanes } from '@/components/premium/usePanes';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { X, ChevronDown, Check, DollarSign, Trash2, Copy } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Promo } from '@/types/bet';
import { buildLeagueOptions, buildSportsbookOptions } from '@/constants/sports';
import { ModalSheet, SheetGrab, SheetSlide, pulledPastTop, useSheetDrag } from '@/components/SheetDrag';
import RingKey, { useRingInk } from '@/components/premium/RingKey';
import { RingToggle } from '@/components/FreeStake';
import Key from '@/components/premium/Key';
import { WellButton, WellInput } from '@/components/premium/Well';
import type { ScrollViewInstance } from 'react-native';
import useKeyboardUp from '@/components/premium/useKeyboardUp';
import useRevealFocused from '@/components/premium/useRevealFocused';

/** The raised keys in the header, as on a bet's detail. */
const CAP = { width: 36, radius: 10 } as const;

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

function makeStyles(C: ColorScheme, _isDark: boolean) {
  return StyleSheet.create({
    gestureRoot: {
      flex: 1,
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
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
    // Raised keys, each with a full-size target round it.
    closeBtn: {
      position: 'absolute',
      right: 8,
      top: 1,
    },
    headerLeft: {
      position: 'absolute',
      left: 8,
      top: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    scrollContent: {
      padding: 20,
      paddingBottom: 18,
    },
    // Save stays in reach under the form, as it does on Add Bet.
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
    // The Free and Live keys, side by side as Free Bet and Part Free are on a bet.
    tagRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 8,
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
    // A dark key inside the sunset ring, as tall as the gradient button was.
    saveKey: {
      paddingVertical: 13,
    },
    saveBtnText: {
      color: '#F1F5F9',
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
  const ink = useRingInk();
  const { addPromo, updatePromo, settings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const insets = useSafeAreaInsets();
  // A phone's full width; on the open Duo, over the right pane.
  const frame = sheetFrame(usePanes());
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
      // Cents keep both places in the field too: 12.80, not 12.8.
      setMaxBetRaw(Number.isInteger(editingPromo.maxBet) ? String(editingPromo.maxBet) : editingPromo.maxBet.toFixed(2));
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

  // Saved without a sportsbook: it's marked on its field and named over the key, until one's picked.
  const [asked, setAsked] = useState(false);
  // Opened again, nothing's marked missing until Save is tried again.
  useEffect(() => {
    if (visible) setAsked(false);
  }, [visible]);
  const keyboardUp = useKeyboardUp();
  // What's being typed stays in sight, on a short screen too (the Duo folded).
  const formScrollRef = useRef<ScrollViewInstance>(null);
  const { scrollProps, reveal } = useRevealFocused(formScrollRef);
  const needBook = useCallback(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setAsked(true);
  }, []);

  const handleSave = useCallback(() => {
    if (!sportsbook) { needBook(); return; }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const promoData = buildPromoData();

    if (editingPromo) {
      updatePromo(editingPromo.id, promoData);
    } else {
      addPromo(promoData);
    }
    handleClose();
  }, [sportsbook, needBook, buildPromoData, editingPromo, addPromo, updatePromo, handleClose]);

  // Saves a second copy of whatever is currently in the form and leaves the
  // promo being edited untouched, so "same offer, different book" is two taps.
  const handleDuplicate = useCallback(() => {
    if (!sportsbook) { needBook(); return; }

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addPromo(buildPromoData());
    handleClose();
  }, [sportsbook, needBook, buildPromoData, addPromo, handleClose]);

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
            <View style={[styles.sheetContainer, { paddingBottom: insets.bottom, marginLeft: frame.left, width: frame.width }]} testID="promo-sheet">
              <SheetGrab gesture={sheetDrag}>
                <View style={styles.handleBar} />

                <View style={styles.sheetHeader}>
                  {editingPromo ? (
                    <View style={styles.headerLeft}>
                      {onDelete && (
                        <Key
                          {...CAP}
                          onPress={() => {
                            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                            // Confirm first — this sits right next to Duplicate, and
                            // the sheet closes before the delete fires, so a misplaced
                            // tap would destroy the promo with nothing to undo it.
                            Alert.alert(
                              'Delete this promo?',
                              'It can’t be brought back.',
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
                          accessibilityLabel="Delete promo"
                          testID="delete-promo"
                        >
                          <Trash2 size={18} color={Colors.loss} />
                        </Key>
                      )}
                      <Key {...CAP} onPress={handleDuplicate} accessibilityLabel="Duplicate promo" testID="duplicate-promo">
                        <Copy size={18} color={Colors.gradientTeal} />
                      </Key>
                    </View>
                  ) : null}
                  <Text style={styles.sheetTitle}>{editingPromo ? 'Edit Promo' : 'Add Promo'}</Text>
                  <Key onPress={handleClose} style={styles.closeBtn} accessibilityLabel="Close" testID="close-promo">
                    <X size={18} color={Colors.textMuted} />
                  </Key>
                </View>
              </SheetGrab>

              <ScrollView
                ref={formScrollRef}
                {...scrollProps}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onScrollEndDrag={e => { if (pulledPastTop(e)) handleClose(); }}
              >

                <View style={styles.row}>
                  <WellButton style={[styles.pickerBtn, styles.flex]} missing={asked && !sportsbook} onPress={() => setActiveModal('sportsbook')} accessibilityLabel="Sportsbook" testID="promo-sportsbook-picker">
                    <Text style={sportsbook ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>{sportsbook || 'Sportsbook'}</Text>
                    <ChevronDown size={18} color={Colors.textMuted} />
                  </WellButton>
                </View>

                <WellButton style={[styles.pickerBtn, styles.fieldGap]} onPress={() => setActiveModal('leagues')} accessibilityLabel="Leagues" testID="promo-league-picker">
                  <Text style={leaguesDisplay ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>{leaguesDisplay || 'League(s)'}</Text>
                  <ChevronDown size={18} color={Colors.textMuted} />
                </WellButton>

                {/* Free and Live, in the same keys as a bet's Free Bet and Part Free; each its own ring, as both can be on. */}
                <View style={[styles.tagRow, styles.fieldGap]}>
                  {([['Free', free, setFree, 'promo-free-toggle'], ['Live', live, setLive, 'promo-live-toggle']] as const).map(([label, on, set, testID]) => (
                    <RingToggle
                      key={label}
                      label={label}
                      on={on}
                      onToggle={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        set(v => !v);
                      }}
                      testID={testID}
                    />
                  ))}
                </View>

                <View style={[styles.row, styles.fieldGap]}>
                  <View style={[styles.inputWrapper, styles.flex]}>
                    <WellInput style={[styles.input, styles.inputWithSuffix]} label="Percentage" value={percentage} onChangeText={v => setPercentage(v.replace(/[^0-9.]/g, ''))} placeholder="Percentage" placeholderTextColor={Colors.placeholder} keyboardType="decimal-pad" testID="promo-percentage" />
                    <View style={styles.inputSuffix} pointerEvents="none"><Text style={styles.inputSuffixText}>%</Text></View>
                  </View>
                  <View style={[styles.inputWrapper, styles.flex]}>
                    <WellInput style={[styles.input, styles.inputWithPrefix]} label="Max Bet" value={maxBetRaw} onChangeText={v => setMaxBetRaw(parseCurrencyInput(v))} placeholder="Max Bet" placeholderTextColor={Colors.placeholder} keyboardType="decimal-pad" testID="promo-max-bet" />
                    <View style={styles.inputPrefix} pointerEvents="none"><DollarSign size={15} color={Colors.textMuted} /></View>
                  </View>
                </View>

                <WellInput wellStyle={styles.fieldGap} style={[styles.input, styles.detailsInput]} value={details} onChangeText={setDetails} placeholder="Details" placeholderTextColor={Colors.placeholder} multiline numberOfLines={3} textAlignVertical="top" onFocus={() => requestAnimationFrame(reveal)} onContentSizeChange={reveal} testID="promo-details" />
              </ScrollView>

              <View style={[styles.saveDock, keyboardUp && styles.dockAway]}>
                {asked && !sportsbook && (
                  <Text style={styles.stillNeeded} testID="promo-needed">Still needed: a sportsbook.</Text>
                )}
                <RingKey onPress={handleSave} contentStyle={styles.saveKey} testID="promo-save">
                  <Text style={[styles.saveBtnText, { color: ink.ink }]}>{editingPromo ? 'Save Changes' : 'Save Promo'}</Text>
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
