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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import { Plus, X, ChevronDown, Check, Tag, Percent, DollarSign } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { Promo } from '@/types/bet';
import { LEAGUES, SPORTSBOOKS } from '@/constants/sports';


type PickerMode = 'sportsbook' | 'leagues' | null;

function formatCurrency(value: number): string {
  if (!value) return '$0';
  return '$' + value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function parseCurrencyInput(text: string): string {
  return text.replace(/[^0-9.]/g, '');
}

interface PromoSheetProps {
  visible: boolean;
  editingPromo: Promo | null;
  onClose: () => void;
}

function PromoSheet({ visible, editingPromo, onClose }: PromoSheetProps) {
  const { addPromo, updatePromo, settings } = useApp();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();

  const slideAnim = useRef(new Animated.Value(screenHeight)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const [sportsbook, setSportsbook] = useState('');
  const [selectedLeagues, setSelectedLeagues] = useState<string[]>([]);
  const [percentage, setPercentage] = useState('');
  const [maxBetRaw, setMaxBetRaw] = useState('');
  const [details, setDetails] = useState('');
  const [activeModal, setActiveModal] = useState<PickerMode>(null);

  const enabledSportsbooksList = useMemo(() => {
    const enabled = settings.enabledSportsbooks ?? [];
    return (SPORTSBOOKS.filter(s => enabled.includes(s)) as string[]).sort((a, b) => a.localeCompare(b));
  }, [settings.enabledSportsbooks]);

  const enabledLeaguesList = useMemo(() => {
    const enabled = settings.enabledLeagues ?? [];
    return [...LEAGUES.filter(l => enabled.includes(l)), 'Other'] as readonly string[];
  }, [settings.enabledLeagues]);

  const resetForm = useCallback(() => {
    if (editingPromo) {
      setSportsbook(editingPromo.sportsbook);
      setSelectedLeagues(editingPromo.leagues);
      setPercentage(String(editingPromo.percentage));
      setMaxBetRaw(String(editingPromo.maxBet));
      setDetails(editingPromo.details);
    } else {
      setSportsbook('');
      setSelectedLeagues([]);
      setPercentage('');
      setMaxBetRaw('');
      setDetails('');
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

  const handleClose = useCallback(() => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
      Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start(() => onClose());
  }, [slideAnim, backdropAnim, screenHeight, onClose]);

  const handleSave = useCallback(() => {
    if (!sportsbook) {
      Alert.alert('Required', 'Please select a sportsbook');
      return;
    }
    if (!percentage || parseFloat(percentage) <= 0) {
      Alert.alert('Required', 'Please enter a valid percentage');
      return;
    }
    if (!maxBetRaw || parseFloat(maxBetRaw) <= 0) {
      Alert.alert('Required', 'Please enter a valid max bet amount');
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const promoData = {
      sportsbook,
      leagues: selectedLeagues,
      percentage: parseFloat(percentage),
      maxBet: parseFloat(maxBetRaw),
      details: details.trim(),
    };

    if (editingPromo) {
      updatePromo(editingPromo.id, promoData);
    } else {
      addPromo(promoData);
    }

    handleClose();
  }, [sportsbook, selectedLeagues, percentage, maxBetRaw, details, editingPromo, addPromo, updatePromo, handleClose]);

  const handleLeagueSelect = useCallback((league: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedLeagues(prev =>
      prev.includes(league) ? prev.filter(l => l !== league) : [...prev, league]
    );
  }, []);

  const leaguesDisplay = selectedLeagues.length > 0 ? selectedLeagues.join(', ') : '';

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

      <KeyboardAvoidingView
        style={styles.keyboardAvoidingContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        pointerEvents="box-none"
      >
        <Animated.View style={[styles.sheetContainer, { transform: [{ translateY: slideAnim }], paddingBottom: insets.bottom }]}>
          <View style={styles.handleBar} />

          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{editingPromo ? 'Edit Promo' : 'Add Promo'}</Text>
            <Pressable onPress={handleClose} style={styles.closeBtn}>
              <X size={20} color={Colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

            <View style={styles.row}>
              <Pressable style={[styles.pickerBtn, styles.flex]} onPress={() => setActiveModal('sportsbook')}>
                <Text style={sportsbook ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>
                  {sportsbook || 'Sportsbook'}
                </Text>
                <ChevronDown size={18} color={Colors.textMuted} />
              </Pressable>
            </View>

            <Pressable style={[styles.pickerBtn, styles.fieldGap]} onPress={() => setActiveModal('leagues')}>
              <Text style={leaguesDisplay ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>
                {leaguesDisplay || 'League(s) — Optional'}
              </Text>
              <ChevronDown size={18} color={Colors.textMuted} />
            </Pressable>

            <View style={[styles.row, styles.fieldGap]}>
              <View style={[styles.inputWrapper, styles.flex]}>
                <View style={styles.inputPrefix}>
                  <Percent size={15} color={Colors.textMuted} />
                </View>
                <TextInput
                  style={[styles.input, styles.inputWithPrefix]}
                  value={percentage}
                  onChangeText={v => setPercentage(v.replace(/[^0-9.]/g, ''))}
                  placeholder="Percentage"
                  placeholderTextColor={Colors.placeholder}
                  keyboardType="numeric"
                />
              </View>
              <View style={[styles.inputWrapper, styles.flex]}>
                <View style={styles.inputPrefix}>
                  <DollarSign size={15} color={Colors.textMuted} />
                </View>
                <TextInput
                  style={[styles.input, styles.inputWithPrefix]}
                  value={maxBetRaw}
                  onChangeText={v => setMaxBetRaw(parseCurrencyInput(v))}
                  placeholder="Max Bet"
                  placeholderTextColor={Colors.placeholder}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <TextInput
              style={[styles.input, styles.fieldGap, styles.detailsInput]}
              value={details}
              onChangeText={setDetails}
              placeholder="Details (Optional)"
              placeholderTextColor={Colors.placeholder}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />

            <View style={styles.saveSection}>
              <Pressable onPress={handleSave}>
                <LinearGradient
                  colors={[Colors.gradientPink, Colors.gradientOrange, Colors.gradientYellow]}
                  locations={[0, 0.35, 1]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.saveBtn}
                >
                  <Text style={styles.saveBtnText}>{editingPromo ? 'Update Promo' : 'Save Promo'}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>

      <Modal
        visible={activeModal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveModal(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setActiveModal(null)}>
          <Pressable style={styles.modalContent} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <View style={styles.modalTitleRow}>
              <Text style={styles.modalTitle}>
                {activeModal === 'sportsbook' ? 'Sportsbook' : 'Leagues'}
              </Text>
              <Pressable onPress={() => setActiveModal(null)} style={styles.modalDoneBtn}>
                <Text style={styles.modalDoneText}>Done</Text>
              </Pressable>
            </View>
            <FlatList
              data={activeModal === 'sportsbook' ? enabledSportsbooksList : (enabledLeaguesList as unknown as string[])}
              keyExtractor={item => item}
              renderItem={({ item }) => {
                const isSelected = activeModal === 'sportsbook'
                  ? sportsbook === item
                  : selectedLeagues.includes(item);
                return (
                  <Pressable
                    style={[styles.modalOption, isSelected && styles.modalOptionSelected]}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      if (activeModal === 'sportsbook') {
                        setSportsbook(item);
                        setActiveModal(null);
                      } else {
                        handleLeagueSelect(item);
                      }
                    }}
                  >
                    <Text style={[styles.modalOptionText, isSelected && styles.modalOptionTextSelected]}>
                      {item}
                    </Text>
                    {activeModal === 'leagues' && isSelected && (
                      <Check size={18} color={Colors.gradientPink} />
                    )}
                  </Pressable>
                );
              }}
              showsVerticalScrollIndicator={false}
              style={styles.modalList}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </Modal>
  );
}

interface PromoCardProps {
  promo: Promo;
  onEdit: (promo: Promo) => void;
  onDelete: (id: string) => void;
}

function PromoCard({ promo, onEdit, onDelete }: PromoCardProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const [showActionSheet, setShowActionSheet] = useState(false);

  const handlePressIn = useCallback(() => {
    Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  const handleLongPress = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShowActionSheet(true);
  }, []);

  const handleEdit = useCallback(() => {
    setShowActionSheet(false);
    setTimeout(() => onEdit(promo), 100);
  }, [promo, onEdit]);

  const handleDelete = useCallback(() => {
    setShowActionSheet(false);
    setTimeout(() => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onDelete(promo.id);
    }, 100);
  }, [promo.id, onDelete]);

  const metaParts: string[] = [];
  if (promo.leagues.length > 0) metaParts.push(promo.leagues.join(', '));
  metaParts.push(`${promo.percentage}%`);
  if (promo.details) metaParts.push(promo.details);

  return (
    <>
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <Pressable
          style={styles.promoCard}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onLongPress={handleLongPress}
          delayLongPress={350}
        >
          <View style={styles.promoCardTop}>
            <Text style={styles.promoSportsbook} numberOfLines={1}>{promo.sportsbook}</Text>
            <Text style={styles.promoMaxBet}>{formatCurrency(promo.maxBet)}</Text>
          </View>
          <Text style={styles.promoMetaLine} numberOfLines={2}>{metaParts.join('  ·  ')}</Text>
        </Pressable>
      </Animated.View>

      <Modal visible={showActionSheet} transparent animationType="fade" onRequestClose={() => setShowActionSheet(false)}>
        <Pressable style={styles.actionSheetOverlay} onPress={() => setShowActionSheet(false)}>
          <Pressable style={styles.actionSheetContainer} onPress={() => {}}>
            <View style={styles.actionSheetCard}>
              <Text style={styles.actionSheetTitle}>{promo.sportsbook}</Text>
              <View style={styles.actionSheetDivider} />
              <Pressable
                style={styles.actionSheetOption}
                onPress={handleEdit}
              >
                <Text style={styles.actionSheetOptionText}>Edit</Text>
              </Pressable>
              <View style={styles.actionSheetDivider} />
              <Pressable
                style={styles.actionSheetOption}
                onPress={handleDelete}
              >
                <Text style={styles.actionSheetDestructiveText}>Delete</Text>
              </Pressable>
            </View>
            <Pressable style={styles.actionSheetCancelBtn} onPress={() => setShowActionSheet(false)}>
              <Text style={styles.actionSheetCancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export default function PromosScreen() {
  const { promos, deletePromo } = useApp();
  const [showSheet, setShowSheet] = useState(false);
  const [editingPromo, setEditingPromo] = useState<Promo | null>(null);

  const handleAddPromo = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setEditingPromo(null);
    setShowSheet(true);
  }, []);

  const handleEditPromo = useCallback((promo: Promo) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingPromo(promo);
    setShowSheet(true);
  }, []);

  const handleCloseSheet = useCallback(() => {
    setShowSheet(false);
    setEditingPromo(null);
  }, []);

  const sortedPromos = useMemo(() => {
    return [...promos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [promos]);

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Promos',
          headerShown: true,
          headerRight: () => (
            <Pressable style={styles.addButton} onPress={handleAddPromo} testID="add-promo-btn">
              <LinearGradient
                colors={[Colors.gradientPink, Colors.gradientOrange]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.addButtonGradient}
              >
                <Plus size={18} color={Colors.white} strokeWidth={2.5} />
                <Text style={styles.addButtonText}>Add Promo</Text>
              </LinearGradient>
            </Pressable>
          ),
        }}
      />
      <SafeAreaView style={styles.safeArea} edges={[]}>

        {sortedPromos.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrapper}>
              <LinearGradient
                colors={[Colors.gradientPink + '30', Colors.gradientOrange + '30']}
                style={styles.emptyIconBg}
              >
                <Tag size={36} color={Colors.gradientPink} />
              </LinearGradient>
            </View>
            <Text style={styles.emptyTitle}>No Promos Yet</Text>
            <Text style={styles.emptySubtitle}>Track available sportsbook promos{'\n'}and boosts in one place</Text>
            <Pressable style={styles.emptyAddBtn} onPress={handleAddPromo}>
              <Text style={styles.emptyAddBtnText}>Add Your First Promo</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={sortedPromos}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <PromoCard
                promo={item}
                onEdit={handleEditPromo}
                onDelete={deletePromo}
              />
            )}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )}
      </SafeAreaView>

      <PromoSheet
        visible={showSheet}
        editingPromo={editingPromo}
        onClose={handleCloseSheet}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  safeArea: {
    flex: 1,
  },
  addButton: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  addButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  addButtonText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  promoCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 0.5,
    borderColor: Colors.border,
  },
  promoCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  promoSportsbook: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700' as const,
    letterSpacing: -0.2,
  },
  promoMaxBet: {
    color: Colors.win,
    fontSize: 15,
    fontWeight: '700' as const,
  },
  promoMetaLine: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  actionSheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingBottom: 32,
  },
  actionSheetContainer: {
    gap: 10,
  },
  actionSheetCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: Colors.border,
  },
  actionSheetTitle: {
    color: Colors.textMuted,
    fontSize: 13,
    textAlign: 'center' as const,
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  actionSheetDivider: {
    height: 0.5,
    backgroundColor: Colors.border,
  },
  actionSheetOption: {
    paddingVertical: 18,
    alignItems: 'center' as const,
  },
  actionSheetOptionText: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '400' as const,
  },
  actionSheetDestructiveText: {
    color: Colors.loss,
    fontSize: 17,
    fontWeight: '400' as const,
  },
  actionSheetCancelBtn: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center' as const,
    borderWidth: 0.5,
    borderColor: Colors.border,
  },
  actionSheetCancelText: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '600' as const,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    gap: 12,
  },
  emptyIconWrapper: {
    marginBottom: 8,
  },
  emptyIconBg: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: 22,
    fontWeight: '700' as const,
  },
  emptySubtitle: {
    color: Colors.textMuted,
    fontSize: 15,
    textAlign: 'center' as const,
    lineHeight: 22,
  },
  emptyAddBtn: {
    marginTop: 8,
    backgroundColor: Colors.gradientPink + '20',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.gradientPink + '40',
  },
  emptyAddBtnText: {
    color: Colors.gradientPink,
    fontSize: 15,
    fontWeight: '600' as const,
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
    backgroundColor: Colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.textMuted,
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
    borderBottomColor: Colors.border,
  },
  sheetTitle: {
    color: Colors.textPrimary,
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
  pickerBtn: {
    backgroundColor: Colors.inputBg,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.inputBorder,
  },
  pickerValue: {
    color: Colors.inputText,
    fontSize: 15,
    flex: 1,
    marginRight: 8,
  },
  pickerPlaceholder: {
    color: Colors.placeholder,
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
  input: {
    backgroundColor: Colors.inputBg,
    color: Colors.inputText,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
  },
  inputWithPrefix: {
    paddingLeft: 38,
  },
  detailsInput: {
    minHeight: 90,
    paddingTop: 14,
  },
  saveSection: {
    marginTop: 24,
  },
  saveBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  saveBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700' as const,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.backgroundLight,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '70%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.textMuted,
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
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700' as const,
  },
  modalDoneBtn: {
    padding: 4,
  },
  modalDoneText: {
    color: Colors.gradientPink,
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
    borderBottomColor: Colors.border,
  },
  modalOptionSelected: {
    backgroundColor: Colors.gradientPink + '15',
  },
  modalOptionText: {
    color: Colors.textPrimary,
    fontSize: 15,
  },
  modalOptionTextSelected: {
    color: Colors.gradientPink,
    fontWeight: '600' as const,
  },
});
