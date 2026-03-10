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
import { Plus, X, ChevronDown, Check, Tag, Pencil, Trash2, Percent, DollarSign } from 'lucide-react-native';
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

  const handlePressIn = useCallback(() => {
    Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  const handleDelete = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert('Delete Promo', 'Remove this promo?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => onDelete(promo.id) },
    ]);
  }, [promo.id, onDelete]);

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <Pressable
        style={styles.promoCard}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => onEdit(promo)}
      >
        <View style={styles.promoCardTop}>
          <View style={styles.promoCardLeft}>
            <Text style={styles.promoSportsbook}>{promo.sportsbook}</Text>
            {promo.leagues.length > 0 && (
              <View style={styles.leagueChips}>
                {promo.leagues.map(league => (
                  <View key={league} style={styles.leagueChip}>
                    <Text style={styles.leagueChipText}>{league}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={styles.promoBoostBadge}>
            <LinearGradient
              colors={[Colors.gradientPink, Colors.gradientOrange]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.boostGradient}
            >
              <Text style={styles.boostPercentage}>{promo.percentage}%</Text>
              <Text style={styles.boostLabel}>Boost</Text>
            </LinearGradient>
          </View>
        </View>

        <View style={styles.promoCardDivider} />

        <View style={styles.promoCardBottom}>
          <View style={styles.promoMetaRow}>
            <View style={styles.promoMetaItem}>
              <Text style={styles.promoMetaLabel}>Max Bet</Text>
              <Text style={styles.promoMetaValue}>{formatCurrency(promo.maxBet)}</Text>
            </View>
            {promo.details ? (
              <View style={[styles.promoMetaItem, styles.promoDetailsItem]}>
                <Text style={styles.promoDetailsText} numberOfLines={2}>{promo.details}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.promoActions}>
            <Pressable
              style={styles.promoActionBtn}
              onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onEdit(promo); }}
              hitSlop={8}
            >
              <Pencil size={16} color={Colors.gradientYellow} />
            </Pressable>
            <Pressable
              style={styles.promoActionBtn}
              onPress={handleDelete}
              hitSlop={8}
            >
              <Trash2 size={16} color={Colors.loss} />
            </Pressable>
          </View>
        </View>
      </Pressable>
    </Animated.View>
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
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Tag size={20} color={Colors.gradientPink} />
            <Text style={styles.headerTitle}>Promos</Text>
          </View>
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
        </View>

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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: Colors.textPrimary,
    fontSize: 22,
    fontWeight: '700' as const,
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
    borderRadius: 16,
    padding: 16,
    borderWidth: 0.5,
    borderColor: Colors.border,
  },
  promoCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  promoCardLeft: {
    flex: 1,
    gap: 8,
  },
  promoSportsbook: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
  },
  leagueChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  leagueChip: {
    backgroundColor: Colors.cardLight,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 0.5,
    borderColor: Colors.border,
  },
  leagueChipText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '500' as const,
  },
  promoBoostBadge: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  boostGradient: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 12,
    minWidth: 70,
  },
  boostPercentage: {
    color: Colors.white,
    fontSize: 22,
    fontWeight: '800' as const,
    letterSpacing: -0.5,
  },
  boostLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
    fontWeight: '600' as const,
    letterSpacing: 0.5,
    textTransform: 'uppercase' as const,
  },
  promoCardDivider: {
    height: 0.5,
    backgroundColor: Colors.border,
    marginVertical: 12,
  },
  promoCardBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  promoMetaRow: {
    flex: 1,
    gap: 4,
  },
  promoMetaItem: {
    gap: 1,
  },
  promoDetailsItem: {
    marginTop: 4,
  },
  promoMetaLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '500' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  promoMetaValue: {
    color: Colors.win,
    fontSize: 17,
    fontWeight: '700' as const,
  },
  promoDetailsText: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  promoActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  promoActionBtn: {
    padding: 4,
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
