import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, Alert, Platform, KeyboardAvoidingView, Modal, FlatList } from 'react-native';
import { Stack, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { X, Plus, Trash2, ChevronDown, Calendar, Gift } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { ParlayLeg } from '@/types/bet';
import { SPORTS, BET_TYPES, SPORTSBOOKS } from '@/constants/sports';
import { generateId, calculateToWin } from '@/utils/calculations';
import PremiumModal from '@/components/PremiumModal';

interface BetLeg {
  id: string;
  team: string;
  betType: string;
}

export default function AddBetScreen() {
  const { addBet, canAddBet } = useApp();
  const [showPremium, setShowPremium] = useState(false);

  const [placedAt, setPlacedAt] = useState(new Date().toISOString().split('T')[0]);
  const [sportsbook, setSportsbook] = useState('');
  const [sport, setSport] = useState('');
  const [league, setLeague] = useState('');
  const [isFreeBet, setIsFreeBet] = useState(false);
  const [legs, setLegs] = useState<BetLeg[]>([{ id: generateId(), team: '', betType: '' }]);
  const [odds, setOdds] = useState('');
  const [stake, setStake] = useState('');
  const [note, setNote] = useState('');

  const [activeModal, setActiveModal] = useState<'sport' | 'sportsbook' | 'betType' | null>(null);
  const [activeLegId, setActiveLegId] = useState<string | null>(null);

  const toWin = odds && stake && parseFloat(stake) > 0
    ? calculateToWin(odds, parseFloat(stake))
    : 0;

  const handleSave = useCallback(() => {
    if (!sport) {
      Alert.alert('Required', 'Please select a sport');
      return;
    }
    const primaryLeg = legs[0];
    if (!primaryLeg?.betType) {
      Alert.alert('Required', 'Please select a bet type');
      return;
    }
    if (!odds) {
      Alert.alert('Required', 'Please enter odds');
      return;
    }
    if (!stake || parseFloat(stake) <= 0) {
      Alert.alert('Required', 'Please enter a valid stake');
      return;
    }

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
      sport,
      betType: primaryLeg.betType,
      odds,
      stakeAmount: parseFloat(stake),
      result: 'pending',
      team: primaryLeg.team || null,
      league: league || null,
      sportsbook: sportsbook || null,
      note: note || null,
      isFreeBet,
      isParlay,
      parlayLegs,
      placedAt: new Date(placedAt + 'T12:00:00').toISOString(),
    });

    router.back();
  }, [sport, legs, odds, stake, league, sportsbook, note, isFreeBet, placedAt, canAddBet, addBet]);

  const addLeg = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegs(prev => [...prev, { id: generateId(), team: '', betType: '' }]);
  }, []);

  const updateLeg = useCallback((id: string, field: keyof BetLeg, value: string) => {
    setLegs(prev => prev.map(l => l.id === id ? { ...l, [field]: value } : l));
  }, []);

  const removeLeg = useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegs(prev => prev.length > 1 ? prev.filter(l => l.id !== id) : prev);
  }, []);

  const openBetTypePicker = useCallback((legId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveLegId(legId);
    setActiveModal('betType');
  }, []);

  const openPicker = useCallback((type: 'sport' | 'sportsbook') => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveModal(type);
  }, []);

  const getModalOptions = (): readonly string[] => {
    switch (activeModal) {
      case 'sport': return SPORTS;
      case 'sportsbook': return SPORTSBOOKS;
      case 'betType': return BET_TYPES;
      default: return [];
    }
  };

  const getModalTitle = (): string => {
    switch (activeModal) {
      case 'sport': return 'Select Sport';
      case 'sportsbook': return 'Select Sportsbook';
      case 'betType': return 'Select Bet Type';
      default: return '';
    }
  };

  const handleModalSelect = (value: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    switch (activeModal) {
      case 'sport': setSport(value); break;
      case 'sportsbook': setSportsbook(value); break;
      case 'betType':
        if (activeLegId) {
          updateLeg(activeLegId, 'betType', value);
        }
        break;
    }
    setActiveModal(null);
    setActiveLegId(null);
  };

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Add Bet',
          headerShown: true,
          headerStyle: { backgroundColor: Colors.background },
          headerTintColor: Colors.textPrimary,
          headerShadowVisible: false,
          headerLeft: () => (
            <Pressable onPress={() => router.back()} style={styles.closeBtn}>
              <X size={22} color={Colors.textPrimary} />
            </Pressable>
          ),
        }}
      />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          <Text style={styles.sectionLabel}>Date</Text>
          <View style={styles.dateRow}>
            <Calendar size={18} color={Colors.textMuted} />
            <TextInput
              style={styles.dateInput}
              value={placedAt}
              onChangeText={setPlacedAt}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={Colors.placeholder}
              testID="date-input"
            />
          </View>

          <Text style={[styles.sectionLabel, styles.sectionGap]}>Sportsbook</Text>
          <Pressable style={styles.pickerBtn} onPress={() => openPicker('sportsbook')}>
            <Text style={sportsbook ? styles.pickerValue : styles.pickerPlaceholder}>
              {sportsbook || 'Select Sportsbook'}
            </Text>
            <ChevronDown size={18} color={Colors.textMuted} />
          </Pressable>

          <Text style={[styles.sectionLabel, styles.sectionGap]}>Sport</Text>
          <Pressable style={styles.pickerBtn} onPress={() => openPicker('sport')}>
            <Text style={sport ? styles.pickerValue : styles.pickerPlaceholder}>
              {sport || 'Select Sport'}
            </Text>
            <ChevronDown size={18} color={Colors.textMuted} />
          </Pressable>

          <Text style={[styles.sectionLabel, styles.sectionGap]}>League</Text>
          <TextInput
            style={styles.input}
            value={league}
            onChangeText={setLeague}
            placeholder="NFL, NBA, etc."
            placeholderTextColor={Colors.placeholder}
            testID="league-input"
          />

          <View style={styles.freeBetRow}>
            <Pressable
              style={[styles.freeBetToggle, isFreeBet && styles.freeBetToggleActive]}
              onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIsFreeBet(!isFreeBet); }}
              testID="free-bet-toggle"
            >
              <Gift size={16} color={isFreeBet ? Colors.gradientYellow : Colors.textMuted} />
              <Text style={[styles.freeBetText, isFreeBet && styles.freeBetTextActive]}>Free Bet</Text>
            </Pressable>
          </View>

          <Text style={[styles.sectionLabel, styles.sectionGap]}>Bet Details</Text>
          <View style={styles.legsContainer}>
            {legs.map((leg, i) => (
              <View key={leg.id} style={styles.legCard}>
                <View style={styles.legHeader}>
                  <Text style={styles.legTitle}>
                    {legs.length > 1 ? `Leg ${i + 1}` : 'Selection'}
                  </Text>
                  {legs.length > 1 && (
                    <Pressable onPress={() => removeLeg(leg.id)} hitSlop={8}>
                      <Trash2 size={16} color={Colors.loss} />
                    </Pressable>
                  )}
                </View>
                <TextInput
                  style={styles.legInput}
                  value={leg.team}
                  onChangeText={v => updateLeg(leg.id, 'team', v)}
                  placeholder="Player(s) / Team(s)"
                  placeholderTextColor={Colors.placeholder}
                  testID={`leg-team-${i}`}
                />
                <Pressable
                  style={styles.legPickerBtn}
                  onPress={() => openBetTypePicker(leg.id)}
                >
                  <Text style={leg.betType ? styles.pickerValue : styles.pickerPlaceholder}>
                    {leg.betType || 'Bet Type'}
                  </Text>
                  <ChevronDown size={16} color={Colors.textMuted} />
                </Pressable>
              </View>
            ))}
            <Pressable style={styles.addLegBtn} onPress={addLeg}>
              <Plus size={16} color={Colors.gradientOrange} />
              <Text style={styles.addLegText}>Add Leg</Text>
            </Pressable>
          </View>

          <Text style={[styles.sectionLabel, styles.sectionGap]}>Risk</Text>
          <View style={styles.row}>
            <View style={styles.halfInput}>
              <Text style={styles.inputLabel}>Odds</Text>
              <TextInput
                style={styles.input}
                value={odds}
                onChangeText={setOdds}
                placeholder="-110"
                placeholderTextColor={Colors.placeholder}
                keyboardType="numbers-and-punctuation"
                testID="odds-input"
              />
            </View>
            <View style={styles.halfInput}>
              <Text style={styles.inputLabel}>Stake ($)</Text>
              <TextInput
                style={styles.input}
                value={stake}
                onChangeText={setStake}
                placeholder="50.00"
                placeholderTextColor={Colors.placeholder}
                keyboardType="numeric"
                testID="stake-input"
              />
            </View>
          </View>

          <Text style={[styles.sectionLabel, styles.sectionGap]}>To Win</Text>
          <View style={styles.toWinBox}>
            <Text style={styles.toWinValue}>
              {toWin > 0 ? `$${toWin.toFixed(2)}` : '--'}
            </Text>
          </View>

          <Text style={[styles.sectionLabel, styles.sectionGap]}>Notes</Text>
          <TextInput
            style={[styles.input, styles.noteInput]}
            value={note}
            onChangeText={setNote}
            placeholder="Add any notes..."
            placeholderTextColor={Colors.placeholder}
            multiline
            testID="note-input"
          />

          <View style={styles.saveSection}>
            <Pressable onPress={handleSave} testID="save-bet">
              <LinearGradient
                colors={[Colors.gradientPink, Colors.gradientOrange]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.saveBtn}
              >
                <Text style={styles.saveBtnText}>Save Bet</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={activeModal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => { setActiveModal(null); setActiveLegId(null); }}
      >
        <Pressable style={styles.modalOverlay} onPress={() => { setActiveModal(null); setActiveLegId(null); }}>
          <Pressable style={styles.modalContent} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>{getModalTitle()}</Text>
            <FlatList
              data={getModalOptions() as unknown as string[]}
              keyExtractor={(item) => item}
              renderItem={({ item }) => {
                const isSelected =
                  (activeModal === 'sport' && sport === item) ||
                  (activeModal === 'sportsbook' && sportsbook === item) ||
                  (activeModal === 'betType' && activeLegId && legs.find(l => l.id === activeLegId)?.betType === item);
                return (
                  <Pressable
                    style={[styles.modalOption, isSelected && styles.modalOptionSelected]}
                    onPress={() => handleModalSelect(item)}
                  >
                    <Text style={[styles.modalOptionText, isSelected && styles.modalOptionTextSelected]}>
                      {item}
                    </Text>
                  </Pressable>
                );
              }}
              showsVerticalScrollIndicator={false}
              style={styles.modalList}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <PremiumModal visible={showPremium} onClose={() => setShowPremium(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  closeBtn: {
    padding: 4,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 50,
  },
  sectionLabel: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '700' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 1.2,
    marginBottom: 8,
    marginLeft: 2,
  },
  sectionGap: {
    marginTop: 18,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    gap: 10,
  },
  dateInput: {
    flex: 1,
    color: Colors.inputText,
    fontSize: 15,
    paddingVertical: 14,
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
  },
  pickerPlaceholder: {
    color: Colors.placeholder,
    fontSize: 15,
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
  inputLabel: {
    color: Colors.textSecondary,
    fontSize: 12,
    marginBottom: 6,
    marginLeft: 2,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  halfInput: {
    flex: 1,
  },
  freeBetRow: {
    marginTop: 16,
  },
  freeBetToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.cardLight,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  freeBetToggleActive: {
    borderColor: Colors.gradientYellow,
    backgroundColor: 'rgba(255, 217, 61, 0.1)',
  },
  freeBetText: {
    color: Colors.textMuted,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  freeBetTextActive: {
    color: Colors.gradientYellow,
  },
  legsContainer: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  legCard: {
    backgroundColor: Colors.cardLight,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  legHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  legTitle: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  legInput: {
    backgroundColor: Colors.inputBg,
    color: Colors.inputText,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
  },
  legPickerBtn: {
    backgroundColor: Colors.inputBg,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.inputBorder,
  },
  addLegBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gradientOrange + '40',
    borderStyle: 'dashed',
  },
  addLegText: {
    color: Colors.gradientOrange,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  toWinBox: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.inputBorder,
  },
  toWinValue: {
    color: Colors.win,
    fontSize: 22,
    fontWeight: '700' as const,
  },
  noteInput: {
    minHeight: 70,
    textAlignVertical: 'top' as const,
  },
  saveSection: {
    marginTop: 28,
  },
  saveBtn: {
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
  },
  saveBtnText: {
    color: Colors.white,
    fontSize: 17,
    fontWeight: '700' as const,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 40,
    maxHeight: '60%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.textMuted,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  modalTitle: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '700' as const,
    textAlign: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
  },
  modalList: {
    flexGrow: 0,
  },
  modalOption: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
  },
  modalOptionSelected: {
    backgroundColor: Colors.gradientOrange + '15',
  },
  modalOptionText: {
    color: Colors.textPrimary,
    fontSize: 16,
  },
  modalOptionTextSelected: {
    color: Colors.gradientOrange,
    fontWeight: '600' as const,
  },
});
