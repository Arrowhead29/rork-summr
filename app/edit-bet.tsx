import React, { useState, useCallback, useMemo } from 'react';
import { useHeaderHeight } from '@react-navigation/elements';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, Alert, Platform, KeyboardAvoidingView, Modal, FlatList } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { X, Plus, Trash2, ChevronDown, Calendar, Gift, Check, Pencil } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { BetResult, ParlayLeg } from '@/types/bet';
import { LEAGUES, SPORTSBOOKS, LEAGUE_TO_SPORT } from '@/constants/sports';
import { generateId, calculateOddsFromStakeAndToWin } from '@/utils/calculations';

interface BetLeg {
  id: string;
  team: string;
  betType: string;
  saved: boolean;
  status?: BetResult;
}

type PickerMode = 'sportsbook' | 'league' | null;
type ModalItem = { kind: 'header'; label: string } | { kind: 'item'; value: string };

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'] as const;
const LEAGUE_SPORT_ORDER = ['Football', 'Basketball', 'Baseball', 'Hockey', 'Soccer', 'Tennis', 'Golf', 'MMA', 'Softball'];

const RESULTS: { label: string; value: BetResult }[] = [
  { label: 'Open', value: 'pending' },
  { label: 'Win', value: 'win' },
  { label: 'Loss', value: 'loss' },
  { label: 'Push', value: 'push' },
];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function formatDateDisplay(date: Date): string {
  const m = MONTHS[date.getMonth()];
  const d = date.getDate();
  const y = date.getFullYear();
  return `${m} ${d}, ${y}`;
}

export default function EditBetScreen() {
  const headerHeight = useHeaderHeight();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bets, updateBet, settings } = useApp();

  const bet = useMemo(() => bets.find(b => b.id === id), [bets, id]);

  const initialLeagues = useMemo(() => {
    if (!bet) return [];
    return bet.league ? bet.league.split(', ').filter(Boolean) : [];
  }, [bet]);

  const initialSports = useMemo(() => {
    if (!bet) return [];
    if (initialLeagues.length > 0) {
      return Array.from(new Set(initialLeagues.map(l => LEAGUE_TO_SPORT[l]).filter(Boolean)));
    }
    return bet.sport ? [bet.sport] : [];
  }, [bet, initialLeagues]);

  const initialLegs = useMemo((): BetLeg[] => {
    if (!bet) return [{ id: generateId(), team: '', betType: '', saved: false }];
    if (bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0) {
      return bet.parlayLegs.map(l => ({ id: l.id, team: l.team, betType: l.betType, saved: true, status: l.status }));
    }
    return [{ id: generateId(), team: bet.team ?? '', betType: bet.betType, saved: true }];
  }, [bet]);

  const initialToWin = useMemo(() => {
    if (!bet) return '';
    return bet.toWin > 0 ? String(bet.toWin) : '';
  }, [bet]);

  const [placedDate, setPlacedDate] = useState(() => bet ? new Date(bet.date) : new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDate, setTempDate] = useState(() => bet ? new Date(bet.date) : new Date());
  const [sportsbook, setSportsbook] = useState(bet?.sportsbook ?? '');
  const [sports, setSports] = useState<string[]>(initialSports);
  const [leagues, setLeagues] = useState<string[]>(initialLeagues);
  const [isFreeBet, setIsFreeBet] = useState(bet?.isFreeBet ?? false);
  const [legs, setLegs] = useState<BetLeg[]>(initialLegs);
  const [editingLegId, setEditingLegId] = useState<string | null>(null);
  const [stake, setStake] = useState(bet ? String(bet.amount) : '');
  const [toWinInput, setToWinInput] = useState(initialToWin);
  const [note, setNote] = useState(bet?.note ?? '');
  const [result, setResult] = useState<BetResult>(bet?.status ?? 'pending');
  const [activeModal, setActiveModal] = useState<PickerMode>(null);

  const calculatedOdds = useMemo(() => {
    const s = parseFloat(stake);
    const tw = parseFloat(toWinInput);
    if (s > 0 && tw > 0) {
      return calculateOddsFromStakeAndToWin(s, tw);
    }
    return '';
  }, [stake, toWinInput]);

  const handleSave = useCallback(() => {
    if (!bet) return;
    if (sports.length === 0) {
      Alert.alert('Required', 'Please select at least one sport');
      return;
    }
    const primaryLeg = legs[0];
    if (!primaryLeg?.betType) {
      Alert.alert('Required', 'Please enter a bet type');
      return;
    }
    if (!calculatedOdds) {
      Alert.alert('Required', 'Please enter stake and to win amounts');
      return;
    }
    if (!stake || parseFloat(stake) <= 0) {
      Alert.alert('Required', 'Please enter a valid stake');
      return;
    }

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
      status: result,
      team: primaryLeg.team || null,
      league: leagues.length > 0 ? leagues.join(', ') : null,
      sportsbook: sportsbook || null,
      note: note || null,
      isFreeBet,
      isParlay,
      parlayLegs,
      date: placedDate.toISOString(),
    });

    router.back();
  }, [bet, sports, legs, calculatedOdds, stake, toWinInput, leagues, sportsbook, note, isFreeBet, result, placedDate, updateBet]);

  const addLeg = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newId = generateId();
    setLegs(prev => [...prev, { id: newId, team: '', betType: '', saved: false }]);
    setEditingLegId(newId);
  }, []);

  const saveLeg = useCallback((legId: string) => {
    const leg = legs.find(l => l.id === legId);
    if (!leg?.team && !leg?.betType) {
      Alert.alert('Required', 'Please enter player/team or bet type');
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegs(prev => prev.map(l => l.id === legId ? { ...l, saved: true } : l));
    setEditingLegId(null);
  }, [legs]);

  const startEditLeg = useCallback((legId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingLegId(legId);
    setLegs(prev => prev.map(l => l.id === legId ? { ...l, saved: false } : l));
  }, []);

  const updateLeg = useCallback((legId: string, field: keyof BetLeg, value: string) => {
    setLegs(prev => prev.map(l => l.id === legId ? { ...l, [field]: value } : l));
  }, []);

  const removeLeg = useCallback((legId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLegs(prev => {
      const filtered = prev.filter(l => l.id !== legId);
      return filtered.length > 0 ? filtered : prev;
    });
    if (editingLegId === legId) setEditingLegId(null);
  }, [editingLegId]);

  const openPicker = useCallback((type: PickerMode) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveModal(type);
  }, []);

  const enabledSportsbooksList = useMemo((): string[] => {
    const enabled = settings.enabledSportsbooks ?? [];
    const filtered = (SPORTSBOOKS.filter(s => enabled.includes(s)) as string[]).sort((a, b) => a.localeCompare(b));
    if (!filtered.includes('Other')) filtered.push('Other');
    return filtered;
  }, [settings.enabledSportsbooks]);

  const enabledLeaguesFlat = useMemo((): ModalItem[] => {
    const enabled = settings.enabledLeagues ?? [];
    const items: ModalItem[] = [];
    LEAGUE_SPORT_ORDER.forEach(sport => {
      const sportLeagues = LEAGUES.filter(l => l !== 'Other' && enabled.includes(l) && LEAGUE_TO_SPORT[l] === sport);
      if (sportLeagues.length > 0) {
        items.push({ kind: 'header', label: sport });
        sportLeagues.forEach(l => items.push({ kind: 'item', value: l }));
      }
    });
    items.push({ kind: 'item', value: 'Other' });
    return items;
  }, [settings.enabledLeagues]);

  const getModalTitle = (): string => {
    switch (activeModal) {
      case 'sportsbook': return 'Select Sportsbook';
      case 'league': return 'Select Leagues';
      default: return '';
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
          const derivedSports = Array.from(new Set(updatedLeagues.map(l => LEAGUE_TO_SPORT[l]).filter(Boolean)));
          setSports(derivedSports);
        } else {
          const updatedLeagues = [...leagues, value];
          setLeagues(updatedLeagues);
          const derivedSports = Array.from(new Set(updatedLeagues.map(l => LEAGUE_TO_SPORT[l]).filter(Boolean)));
          setSports(derivedSports);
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
    for (let y = current; y >= current - 5; y--) {
      years.push(y);
    }
    return years;
  }, []);

  const datePickerDays = useMemo(() => {
    const count = getDaysInMonth(tempDate.getFullYear(), tempDate.getMonth());
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [tempDate]);

  const openDatePicker = useCallback(() => {
    setTempDate(new Date(placedDate));
    setShowDatePicker(true);
  }, [placedDate]);

  const confirmDate = useCallback(() => {
    setPlacedDate(new Date(tempDate));
    setShowDatePicker(false);
  }, [tempDate]);

  const setTempMonth = useCallback((m: number) => {
    const next = new Date(tempDate);
    next.setMonth(m);
    const maxDay = getDaysInMonth(next.getFullYear(), m);
    if (next.getDate() > maxDay) next.setDate(maxDay);
    setTempDate(next);
  }, [tempDate]);

  const setTempDay = useCallback((d: number) => {
    const next = new Date(tempDate);
    next.setDate(d);
    setTempDate(next);
  }, [tempDate]);

  const setTempYear = useCallback((y: number) => {
    const next = new Date(tempDate);
    next.setFullYear(y);
    const maxDay = getDaysInMonth(y, next.getMonth());
    if (next.getDate() > maxDay) next.setDate(maxDay);
    setTempDate(next);
  }, [tempDate]);

  if (!bet) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ title: 'Edit Bet', headerShown: true }} />
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Bet not found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Edit Bet',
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
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          <Pressable style={styles.dateRow} onPress={openDatePicker} testID="date-picker-btn">
            <Calendar size={18} color={Colors.textMuted} />
            <Text style={styles.dateText}>{formatDateDisplay(placedDate)}</Text>
            <ChevronDown size={16} color={Colors.textMuted} />
          </Pressable>

          <Pressable style={[styles.pickerBtn, styles.fieldGap]} onPress={() => openPicker('sportsbook')}>
            <Text style={sportsbook ? styles.pickerValue : styles.pickerPlaceholder}>
              {sportsbook || 'Sportsbook'}
            </Text>
            <ChevronDown size={18} color={Colors.textMuted} />
          </Pressable>

          <Pressable style={[styles.pickerBtn, styles.fieldGap]} onPress={() => openPicker('league')}>
            <Text style={leaguesDisplay ? styles.pickerValue : styles.pickerPlaceholder} numberOfLines={1}>
              {leaguesDisplay || 'League'}
            </Text>
            <ChevronDown size={18} color={Colors.textMuted} />
          </Pressable>

          <View style={[styles.legsContainer, styles.fieldGap]}>
            {legs.map((leg, i) => {
              const isEditingLeg = !leg.saved || editingLegId === leg.id;
              if (isEditingLeg) {
                return (
                  <View key={leg.id} style={styles.legCard}>
                    <TextInput
                      style={styles.legInput}
                      value={leg.team}
                      onChangeText={v => updateLeg(leg.id, 'team', v)}
                      placeholder="Player(s) / Team(s)"
                      placeholderTextColor={Colors.placeholder}
                      testID={`leg-team-${i}`}
                    />
                    <TextInput
                      style={styles.legInput}
                      value={leg.betType}
                      onChangeText={v => updateLeg(leg.id, 'betType', v)}
                      placeholder="Bet Type"
                      placeholderTextColor={Colors.placeholder}
                      testID={`leg-bettype-${i}`}
                    />
                    <Pressable style={styles.saveLegBtn} onPress={() => saveLeg(leg.id)}>
                      <Text style={styles.saveLegText}>Save Leg</Text>
                    </Pressable>
                  </View>
                );
              }
              return (
                <View key={leg.id} style={styles.savedLegRow}>
                  <View style={styles.savedLegInfo}>
                    <Text style={styles.savedLegTeam} numberOfLines={1}>{leg.team || 'No Team'}</Text>
                    <Text style={styles.savedLegType} numberOfLines={1}>{leg.betType || 'No Bet Type'}</Text>
                  </View>
                  <View style={styles.savedLegActions}>
                    <Pressable onPress={() => startEditLeg(leg.id)} hitSlop={8} style={styles.legActionBtn}>
                      <Pencil size={15} color={Colors.gradientYellow} />
                    </Pressable>
                    <Pressable onPress={() => removeLeg(leg.id)} hitSlop={8} style={styles.legActionBtn}>
                      <Trash2 size={15} color={Colors.loss} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
            {legs.every(l => l.saved) && (
              <Pressable style={styles.addLegBtn} onPress={addLeg}>
                <Plus size={16} color={Colors.gradientPink} />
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
              <Gift size={16} color={isFreeBet ? Colors.gradientYellow : Colors.textMuted} />
              <Text style={[styles.freeBetText, isFreeBet && styles.freeBetTextActive]}>Free Bet</Text>
            </Pressable>
          </View>

          <View style={[styles.row, styles.fieldGap]}>
            <View style={styles.halfInput}>
              <TextInput
                style={styles.input}
                value={stake}
                onChangeText={setStake}
                placeholder="Risk ($)"
                placeholderTextColor={Colors.placeholder}
                keyboardType="numeric"
                testID="stake-input"
              />
            </View>
            <View style={styles.halfInput}>
              <TextInput
                style={styles.input}
                value={toWinInput}
                onChangeText={setToWinInput}
                placeholder="To Win ($)"
                placeholderTextColor={Colors.placeholder}
                keyboardType="numeric"
                testID="towin-input"
              />
            </View>
          </View>

          <View style={[styles.oddsDisplay, styles.fieldGap]}>
            <Text style={styles.oddsPlaceholder}>Odds</Text>
            <Text style={styles.oddsText}>{calculatedOdds || '—'}</Text>
          </View>

          <TextInput
            style={[styles.input, styles.noteInput, styles.fieldGap]}
            value={note}
            onChangeText={setNote}
            placeholder="Notes (Optional)"
            placeholderTextColor={Colors.placeholder}
            multiline
            testID="note-input"
          />

          <View style={[styles.resultSection, styles.fieldGap]}>
            <Text style={styles.resultLabel}>Result</Text>
            <View style={styles.resultChips}>
              {RESULTS.map(r => {
                const colorMap: Record<BetResult, string> = {
                  pending: Colors.pending,
                  win: Colors.win,
                  loss: Colors.loss,
                  push: Colors.push,
                };
                const bgMap: Record<BetResult, string> = {
                  pending: Colors.pendingBg,
                  win: Colors.winBg,
                  loss: Colors.lossBg,
                  push: Colors.pushBg,
                };
                const isSelected = result === r.value;
                return (
                  <Pressable
                    key={r.value}
                    style={[
                      styles.resultChip,
                      isSelected && { borderColor: colorMap[r.value], backgroundColor: bgMap[r.value] },
                    ]}
                    onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setResult(r.value); }}
                  >
                    <Text style={[styles.resultChipText, isSelected && { color: colorMap[r.value] }]}>
                      {r.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.saveSection}>
            <Pressable onPress={handleSave} testID="save-edit">
              <LinearGradient
                colors={[Colors.gradientPink, Colors.gradientOrange, Colors.gradientYellow]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.saveBtn}
              >
                <Text style={styles.saveBtnText}>Save Changes</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </ScrollView>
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
              <Text style={styles.modalTitle}>{getModalTitle()}</Text>
              {activeModal === 'league' && (
                <Pressable onPress={() => setActiveModal(null)} style={styles.modalDoneBtn}>
                  <Text style={styles.modalDoneText}>Done</Text>
                </Pressable>
              )}
            </View>
            {activeModal === 'sportsbook' && (
              <FlatList
                data={enabledSportsbooksList}
                keyExtractor={(item) => item}
                renderItem={({ item }) => {
                  const selected = sportsbook === item;
                  return (
                    <Pressable
                      style={[styles.modalOption, selected && styles.modalOptionSelected]}
                      onPress={() => handleModalSelect(item)}
                    >
                      <Text style={[styles.modalOptionText, selected && styles.modalOptionTextSelected]}>
                        {item}
                      </Text>
                    </Pressable>
                  );
                }}
                showsVerticalScrollIndicator={false}
                style={styles.modalList}
              />
            )}
            {activeModal === 'league' && (
              <FlatList
                data={enabledLeaguesFlat}
                keyExtractor={(item, index) => `${item.kind}-${index}`}
                renderItem={({ item }) => {
                  if (item.kind === 'header') {
                    return <Text style={styles.modalSectionHeader}>{item.label}</Text>;
                  }
                  const selected = leagues.includes(item.value);
                  return (
                    <Pressable
                      style={[styles.modalOption, selected && styles.modalOptionSelected]}
                      onPress={() => handleModalSelect(item.value)}
                    >
                      <Text style={[styles.modalOptionText, selected && styles.modalOptionTextSelected]}>
                        {item.value}
                      </Text>
                      {selected && <Check size={18} color={Colors.gradientPink} />}
                    </Pressable>
                  );
                }}
                showsVerticalScrollIndicator={false}
                style={styles.modalList}
              />
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={showDatePicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDatePicker(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowDatePicker(false)}>
          <Pressable style={styles.datePickerContent} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <View style={styles.datePickerHeader}>
              <Pressable onPress={() => setShowDatePicker(false)}>
                <Text style={styles.dateCancelText}>Cancel</Text>
              </Pressable>
              <Text style={styles.datePickerTitle}>Select Date</Text>
              <Pressable onPress={confirmDate}>
                <Text style={styles.dateConfirmText}>Done</Text>
              </Pressable>
            </View>

            <View style={styles.dateColumnsRow}>
              <ScrollView style={styles.dateColumn} showsVerticalScrollIndicator={false}>
                {MONTHS.map((m, idx) => (
                  <Pressable
                    key={m}
                    style={[styles.dateCell, tempDate.getMonth() === idx && styles.dateCellActive]}
                    onPress={() => setTempMonth(idx)}
                  >
                    <Text style={[styles.dateCellText, tempDate.getMonth() === idx && styles.dateCellTextActive]}>
                      {m}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <ScrollView style={styles.dateColumnNarrow} showsVerticalScrollIndicator={false}>
                {datePickerDays.map(d => (
                  <Pressable
                    key={d}
                    style={[styles.dateCell, tempDate.getDate() === d && styles.dateCellActive]}
                    onPress={() => setTempDay(d)}
                  >
                    <Text style={[styles.dateCellText, tempDate.getDate() === d && styles.dateCellTextActive]}>
                      {d}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <ScrollView style={styles.dateColumnNarrow} showsVerticalScrollIndicator={false}>
                {datePickerYears.map(y => (
                  <Pressable
                    key={y}
                    style={[styles.dateCell, tempDate.getFullYear() === y && styles.dateCellActive]}
                    onPress={() => setTempYear(y)}
                  >
                    <Text style={[styles.dateCellText, tempDate.getFullYear() === y && styles.dateCellTextActive]}>
                      {y}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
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
    paddingBottom: 40,
  },
  fieldGap: {
    marginTop: 12,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    gap: 10,
  },
  dateText: {
    flex: 1,
    color: Colors.inputText,
    fontSize: 15,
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
    backgroundColor: Colors.cardLight,
    alignSelf: 'center',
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
  saveLegBtn: {
    backgroundColor: Colors.gradientPink + '20',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 2,
  },
  saveLegText: {
    color: Colors.gradientPink,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  savedLegRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardLight,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  savedLegInfo: {
    flex: 1,
    marginRight: 10,
  },
  savedLegTeam: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600' as const,
  },
  savedLegType: {
    color: Colors.textMuted,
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
    backgroundColor: Colors.inputBg,
    color: Colors.inputText,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
    borderColor: Colors.gradientPink + '40',
    borderStyle: 'dashed',
  },
  addLegText: {
    color: Colors.gradientPink,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  oddsDisplay: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
  },
  oddsPlaceholder: {
    color: Colors.placeholder,
    fontSize: 15,
  },
  oddsText: {
    color: Colors.inputText,
    fontSize: 15,
  },
  noteInput: {
    textAlignVertical: 'top' as const,
  },
  resultSection: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
  },
  resultLabel: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600' as const,
    marginBottom: 10,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.6,
  },
  resultChips: {
    flexDirection: 'row',
    gap: 6,
  },
  resultChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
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
  modalTitleRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
    position: 'relative',
  },
  modalTitle: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '700' as const,
    textAlign: 'center',
  },
  modalSectionHeader: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 6,
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '700' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.8,
    backgroundColor: Colors.background,
  },
  modalDoneBtn: {
    position: 'absolute',
    right: 20,
    top: 10,
    paddingVertical: 4,
  },
  modalDoneText: {
    color: Colors.gradientPink,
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
    borderBottomColor: Colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalOptionSelected: {
    backgroundColor: Colors.gradientPink + '15',
  },
  modalOptionText: {
    color: Colors.textPrimary,
    fontSize: 16,
  },
  modalOptionTextSelected: {
    color: Colors.gradientPink,
    fontWeight: '600' as const,
  },
  datePickerContent: {
    backgroundColor: Colors.card,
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
    borderBottomColor: Colors.border,
  },
  datePickerTitle: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '700' as const,
  },
  dateCancelText: {
    color: Colors.textMuted,
    fontSize: 16,
  },
  dateConfirmText: {
    color: Colors.gradientPink,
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
    paddingHorizontal: 14,
    borderRadius: 8,
    marginVertical: 1,
    marginHorizontal: 2,
  },
  dateCellActive: {
    backgroundColor: Colors.gradientPink + '20',
  },
  dateCellText: {
    color: Colors.textSecondary,
    fontSize: 15,
    textAlign: 'center',
  },
  dateCellTextActive: {
    color: Colors.gradientPink,
    fontWeight: '700' as const,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 16,
  },
});
