import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, Alert, Platform, KeyboardAvoidingView } from 'react-native';
import { Stack, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { X, Plus, Trash2, ChevronDown } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { BetResult, ParlayLeg } from '@/types/bet';
import { SPORTS, BET_TYPES, SPORTSBOOKS } from '@/constants/sports';
import { generateId } from '@/utils/calculations';
import PremiumModal from '@/components/PremiumModal';

type PickerField = 'sport' | 'betType' | 'sportsbook' | 'result' | null;

const RESULTS: { label: string; value: BetResult }[] = [
  { label: 'Pending', value: 'pending' },
  { label: 'Win', value: 'win' },
  { label: 'Loss', value: 'loss' },
  { label: 'Push', value: 'push' },
];

export default function AddBetScreen() {
  const { addBet, canAddBet } = useApp();
  const [showPremium, setShowPremium] = useState(false);

  const [sport, setSport] = useState('');
  const [betType, setBetType] = useState('');
  const [odds, setOdds] = useState('');
  const [stake, setStake] = useState('');
  const [result, setResult] = useState<BetResult>('pending');
  const [team, setTeam] = useState('');
  const [league, setLeague] = useState('');
  const [sportsbook, setSportsbook] = useState('');
  const [note, setNote] = useState('');
  const [isFreeBet, setIsFreeBet] = useState(false);
  const [isParlay, setIsParlay] = useState(false);
  const [parlayLegs, setParlayLegs] = useState<ParlayLeg[]>([]);
  const [activePicker, setActivePicker] = useState<PickerField>(null);

  const handleSave = useCallback(() => {
    if (!sport) {
      Alert.alert('Required', 'Please select a sport');
      return;
    }
    if (!betType) {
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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setShowPremium(true);
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    addBet({
      sport,
      betType,
      odds,
      stakeAmount: parseFloat(stake),
      result,
      team: team || null,
      league: league || null,
      sportsbook: sportsbook || null,
      note: note || null,
      isFreeBet,
      isParlay,
      parlayLegs: isParlay && parlayLegs.length > 0 ? parlayLegs : null,
      placedAt: new Date().toISOString(),
    });

    router.back();
  }, [sport, betType, odds, stake, result, team, league, sportsbook, note, isFreeBet, isParlay, parlayLegs, canAddBet, addBet]);

  const addParlayLeg = useCallback(() => {
    setParlayLegs(prev => [...prev, { id: generateId(), team: '', betType: '', status: 'pending' }]);
  }, []);

  const updateParlayLeg = useCallback((id: string, field: keyof ParlayLeg, value: string) => {
    setParlayLegs(prev => prev.map(l => l.id === id ? { ...l, [field]: value } : l));
  }, []);

  const removeParlayLeg = useCallback((id: string) => {
    setParlayLegs(prev => prev.filter(l => l.id !== id));
  }, []);

  const togglePicker = useCallback((field: PickerField) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActivePicker(prev => prev === field ? null : field);
  }, []);

  const getPickerOptions = (): string[] => {
    switch (activePicker) {
      case 'sport': return [...SPORTS];
      case 'betType': return [...BET_TYPES];
      case 'sportsbook': return [...SPORTSBOOKS];
      case 'result': return RESULTS.map(r => r.label);
      default: return [];
    }
  };

  const handlePickerSelect = (value: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    switch (activePicker) {
      case 'sport': setSport(value); break;
      case 'betType': setBetType(value); break;
      case 'sportsbook': setSportsbook(value); break;
      case 'result': {
        const found = RESULTS.find(r => r.label === value);
        if (found) setResult(found.value);
        break;
      }
    }
    setActivePicker(null);
  };

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Add Bet',
          headerStyle: { backgroundColor: Colors.background },
          headerTintColor: Colors.textPrimary,
          headerShadowVisible: false,
          headerLeft: () => (
            <Pressable onPress={() => router.back()} style={styles.closeBtn}>
              <X size={22} color={Colors.textPrimary} />
            </Pressable>
          ),
          presentation: 'modal',
        }}
      />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          <Text style={styles.sectionLabel}>Required</Text>

          <Pressable style={styles.pickerBtn} onPress={() => togglePicker('sport')}>
            <Text style={sport ? styles.pickerValue : styles.pickerPlaceholder}>
              {sport || 'Select Sport'}
            </Text>
            <ChevronDown size={18} color={Colors.textMuted} />
          </Pressable>

          <Pressable style={styles.pickerBtn} onPress={() => togglePicker('betType')}>
            <Text style={betType ? styles.pickerValue : styles.pickerPlaceholder}>
              {betType || 'Select Bet Type'}
            </Text>
            <ChevronDown size={18} color={Colors.textMuted} />
          </Pressable>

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
                placeholder="50"
                placeholderTextColor={Colors.placeholder}
                keyboardType="numeric"
                testID="stake-input"
              />
            </View>
          </View>

          <View style={styles.resultRow}>
            <Text style={styles.inputLabel}>Result</Text>
            <View style={styles.resultChips}>
              {RESULTS.map(r => (
                <Pressable
                  key={r.value}
                  style={[
                    styles.resultChip,
                    result === r.value && {
                      backgroundColor: {
                        pending: Colors.pendingBg,
                        win: Colors.winBg,
                        loss: Colors.lossBg,
                        push: Colors.pushBg,
                      }[r.value],
                      borderColor: {
                        pending: Colors.pending,
                        win: Colors.win,
                        loss: Colors.loss,
                        push: Colors.push,
                      }[r.value],
                    },
                  ]}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setResult(r.value); }}
                >
                  <Text
                    style={[
                      styles.resultChipText,
                      result === r.value && {
                        color: {
                          pending: Colors.pending,
                          win: Colors.win,
                          loss: Colors.loss,
                          push: Colors.push,
                        }[r.value],
                      },
                    ]}
                  >
                    {r.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Text style={[styles.sectionLabel, styles.sectionGap]}>Optional</Text>

          <TextInput
            style={styles.input}
            value={team}
            onChangeText={setTeam}
            placeholder="Team"
            placeholderTextColor={Colors.placeholder}
          />

          <TextInput
            style={styles.input}
            value={league}
            onChangeText={setLeague}
            placeholder="League"
            placeholderTextColor={Colors.placeholder}
          />

          <Pressable style={styles.pickerBtn} onPress={() => togglePicker('sportsbook')}>
            <Text style={sportsbook ? styles.pickerValue : styles.pickerPlaceholder}>
              {sportsbook || 'Sportsbook (optional)'}
            </Text>
            <ChevronDown size={18} color={Colors.textMuted} />
          </Pressable>

          <TextInput
            style={[styles.input, styles.noteInput]}
            value={note}
            onChangeText={setNote}
            placeholder="Notes..."
            placeholderTextColor={Colors.placeholder}
            multiline
          />

          <View style={styles.togglesRow}>
            <Pressable
              style={[styles.toggleChip, isFreeBet && styles.toggleChipActive]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIsFreeBet(!isFreeBet); }}
            >
              <Text style={[styles.toggleChipText, isFreeBet && styles.toggleChipTextActive]}>
                🎁 Free Bet
              </Text>
            </Pressable>
            <Pressable
              style={[styles.toggleChip, isParlay && styles.toggleChipActive]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIsParlay(!isParlay); }}
            >
              <Text style={[styles.toggleChipText, isParlay && styles.toggleChipTextActive]}>
                🔗 Parlay
              </Text>
            </Pressable>
          </View>

          {isParlay && (
            <View style={styles.parlaySection}>
              <Text style={styles.parlayTitle}>Parlay Legs</Text>
              {parlayLegs.map((leg, i) => (
                <View key={leg.id} style={styles.parlayLeg}>
                  <View style={styles.parlayLegHeader}>
                    <Text style={styles.parlayLegNum}>Leg {i + 1}</Text>
                    <Pressable onPress={() => removeParlayLeg(leg.id)}>
                      <Trash2 size={16} color={Colors.loss} />
                    </Pressable>
                  </View>
                  <TextInput
                    style={styles.parlayInput}
                    value={leg.team}
                    onChangeText={v => updateParlayLeg(leg.id, 'team', v)}
                    placeholder="Team"
                    placeholderTextColor={Colors.placeholder}
                  />
                  <TextInput
                    style={styles.parlayInput}
                    value={leg.betType}
                    onChangeText={v => updateParlayLeg(leg.id, 'betType', v)}
                    placeholder="Bet Type"
                    placeholderTextColor={Colors.placeholder}
                  />
                </View>
              ))}
              <Pressable style={styles.addLegBtn} onPress={addParlayLeg}>
                <Plus size={16} color={Colors.gradientOrange} />
                <Text style={styles.addLegText}>Add Leg</Text>
              </Pressable>
            </View>
          )}

          {activePicker && (
            <View style={styles.pickerDropdown}>
              <ScrollView style={styles.pickerScrollInner} nestedScrollEnabled>
                {getPickerOptions().map(opt => (
                  <Pressable key={opt} style={styles.pickerOption} onPress={() => handlePickerSelect(opt)}>
                    <Text style={styles.pickerOptionText}>{opt}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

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
    padding: 16,
    paddingBottom: 40,
  },
  sectionLabel: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 1,
    marginBottom: 10,
    marginLeft: 4,
  },
  sectionGap: {
    marginTop: 20,
  },
  pickerBtn: {
    backgroundColor: Colors.inputBg,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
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
  row: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  halfInput: {
    flex: 1,
  },
  inputLabel: {
    color: Colors.textSecondary,
    fontSize: 12,
    marginBottom: 6,
    marginLeft: 4,
  },
  input: {
    backgroundColor: Colors.inputBg,
    color: Colors.inputText,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
  },
  noteInput: {
    minHeight: 60,
    textAlignVertical: 'top' as const,
  },
  resultRow: {
    marginBottom: 10,
  },
  resultChips: {
    flexDirection: 'row',
    gap: 6,
  },
  resultChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: Colors.cardLight,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  resultChipText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '700' as const,
  },
  togglesRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
    marginBottom: 10,
  },
  toggleChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.cardLight,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  toggleChipActive: {
    borderColor: Colors.gradientOrange,
    backgroundColor: Colors.gradientOrange + '20',
  },
  toggleChipText: {
    color: Colors.textMuted,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  toggleChipTextActive: {
    color: Colors.gradientOrange,
  },
  parlaySection: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    gap: 10,
  },
  parlayTitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  parlayLeg: {
    backgroundColor: Colors.cardLight,
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  parlayLegHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  parlayLegNum: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600' as const,
  },
  parlayInput: {
    backgroundColor: Colors.inputBg,
    color: Colors.inputText,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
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
  pickerDropdown: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
    maxHeight: 200,
    overflow: 'hidden',
  },
  pickerScrollInner: {
    maxHeight: 200,
  },
  pickerOption: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
  },
  pickerOptionText: {
    color: Colors.textPrimary,
    fontSize: 15,
  },
  saveSection: {
    marginTop: 20,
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
});
