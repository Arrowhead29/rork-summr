import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert } from 'react-native';
import { Stack } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import {
  LEAGUES,
  LEAGUE_TO_SPORT,
  BUILT_IN_SPORTS,
  CustomLeague,
  allSportOptions,
  builtInLeaguesForSport,
  customSportsOf,
  findBuiltInLeague,
  findBuiltInSport,
} from '@/constants/sports';

const MAX_NAME_LENGTH = 24;

type AddMode = 'league' | 'sport';

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    scrollContent: {
      padding: 16,
    },
    description: {
      color: C.textMuted,
      fontSize: 13,
      lineHeight: 18,
      marginBottom: 16,
      marginLeft: 4,
    },
    actionRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 20,
    },
    actionBtn: {
      flex: 1,
      backgroundColor: C.gradientTeal,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: 'center',
    },
    actionBtnText: {
      color: C.white,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    actionBtnOutline: {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderColor: C.border,
    },
    actionBtnOutlineText: {
      color: C.textSecondary,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    section: {
      marginBottom: 20,
    },
    sportHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 8,
      marginLeft: 4,
    },
    sportTitle: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.8,
    },
    card: {
      backgroundColor: C.card,
      borderRadius: 16,
      overflow: 'hidden',
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : Shadows.card),
    },
    leagueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      paddingHorizontal: 16,
    },
    leagueText: {
      color: C.textPrimary,
      fontSize: 15,
      fontWeight: '500' as const,
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 7,
      borderWidth: 1.5,
      borderColor: C.border,
      backgroundColor: C.cardLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxActive: {
      backgroundColor: C.gradientTeal,
      borderColor: C.gradientTeal,
    },
    checkmark: {
      color: C.white,
      fontSize: 13,
      fontWeight: '700' as const,
    },
    divider: {
      height: 1,
      backgroundColor: C.border,
      marginLeft: 16,
    },
    // --- add form ---
    modeRow: {
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: 16,
      paddingTop: 14,
    },
    modeChip: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: C.cardLight,
      alignItems: 'center',
    },
    modeChipActive: {
      backgroundColor: C.chipActiveBg,
      borderWidth: 1.5,
      borderColor: C.gradientTeal,
    },
    modeChipText: {
      color: C.textMuted,
      fontSize: 13,
      fontWeight: '600' as const,
    },
    modeChipTextActive: {
      color: C.textPrimary,
    },
    formBody: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 14,
      gap: 10,
    },
    fieldLabel: {
      color: C.textMuted,
      fontSize: 11,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.6,
    },
    input: {
      backgroundColor: C.inputBg,
      color: C.inputText,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
      borderWidth: 1,
      borderColor: C.inputBorder,
    },
    sportChips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    sportChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 9,
      backgroundColor: C.cardLight,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    sportChipActive: {
      backgroundColor: C.chipActiveBg,
      borderColor: C.gradientTeal,
    },
    sportChipText: {
      color: C.textSecondary,
      fontSize: 12,
      fontWeight: '600' as const,
    },
    sportChipTextActive: {
      color: C.textPrimary,
    },
    submitBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: C.gradientTeal,
      borderRadius: 10,
      paddingVertical: 11,
      marginTop: 2,
    },
    submitBtnDisabled: {
      opacity: 0.35,
    },
    submitText: {
      color: C.white,
      fontSize: 14,
      fontWeight: '700' as const,
    },
    hint: {
      color: C.textMuted,
      fontSize: 12,
      lineHeight: 17,
    },
    rowActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    removeBtn: {
      padding: 4,
    },
    bottomSpacer: {
      height: 40,
    },
  });
}

export default function LeaguesScreen() {
  const { settings, updateSettings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);

  const [mode, setMode] = useState<AddMode>('sport');
  const [leagueName, setLeagueName] = useState('');
  const [selectedSport, setSelectedSport] = useState<string | null>(null);
  const [sportName, setSportName] = useState('');
  const [firstLeague, setFirstLeague] = useState('');

  const enabledLeagues = settings.enabledLeagues ?? [];
  const customLeagues: CustomLeague[] = settings.customLeagues ?? [];

  const sportOptions = useMemo(() => allSportOptions(customLeagues), [customLeagues]);
  const customSports = useMemo(() => customSportsOf(customLeagues), [customLeagues]);

  // One list for everything: each sport gets a section, sorted alphabetically
  // whether it ships with the app or the user made it, and a custom league
  // simply joins the section for the sport it was filed under.
  const sections = useMemo(() => {
    const map = new Map<string, { sport: string; leagues: { name: string; isCustom: boolean }[] }>();
    BUILT_IN_SPORTS.forEach(sport => {
      map.set(sport, {
        sport,
        leagues: builtInLeaguesForSport(sport).map(name => ({ name, isCustom: false })),
      });
    });
    [...customLeagues]
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach(c => {
        let section = map.get(c.sport);
        if (!section) {
          section = { sport: c.sport, leagues: [] };
          map.set(c.sport, section);
        }
        section.leagues.push({ name: c.name, isCustom: true });
      });
    return Array.from(map.values())
      .filter(sec => sec.leagues.length > 0)
      .sort((a, b) => a.sport.localeCompare(b.sport));
  }, [customLeagues]);

  const toggleLeague = useCallback((league: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const current = settings.enabledLeagues ?? [];
    const updated = current.includes(league)
      ? current.filter(l => l !== league)
      : [...current, league];
    updateSettings({ enabledLeagues: updated });
  }, [settings.enabledLeagues, updateSettings]);

  const selectAll = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const all = [
      ...(LEAGUES.filter(l => l !== 'Other') as string[]),
      ...customLeagues.map(c => c.name),
    ];
    updateSettings({ enabledLeagues: Array.from(new Set(all)) });
  }, [customLeagues, updateSettings]);

  const clearAll = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updateSettings({ enabledLeagues: [] });
  }, [updateSettings]);

  /** Shared checks for any league name about to be created. */
  const rejectLeagueName = useCallback((name: string): boolean => {
    const builtIn = findBuiltInLeague(name);
    if (builtIn) {
      if (!enabledLeagues.includes(builtIn)) {
        updateSettings({ enabledLeagues: [...enabledLeagues, builtIn] });
      }
      Alert.alert(
        'Already built in',
        `${builtIn} ships with the app under ${LEAGUE_TO_SPORT[builtIn] ?? 'its own sport'} — it's switched on now.`
      );
      return true;
    }
    if (customLeagues.some(c => c.name.toLowerCase() === name.toLowerCase())) {
      Alert.alert('Already added', `"${name}" is already one of your leagues.`);
      return true;
    }
    return false;
  }, [enabledLeagues, customLeagues, updateSettings]);

  const addLeague = useCallback(() => {
    const name = leagueName.trim();
    if (!name || !selectedSport) return;
    if (rejectLeagueName(name)) { setLeagueName(''); return; }

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateSettings({
      customLeagues: [...customLeagues, { name, sport: selectedSport }],
      enabledLeagues: Array.from(new Set([...enabledLeagues, name])),
    });
    setLeagueName('');
  }, [leagueName, selectedSport, rejectLeagueName, customLeagues, enabledLeagues, updateSettings]);

  const addSport = useCallback(() => {
    const rawSport = sportName.trim();
    const rawLeague = firstLeague.trim();
    if (!rawSport || !rawLeague) return;
    if (rejectLeagueName(rawLeague)) { setFirstLeague(''); return; }

    // Match a built-in sport's canonical casing so "football" doesn't create a
    // second Football sitting beside the real one.
    const sport = findBuiltInSport(rawSport)
      ?? customSports.find(s => s.toLowerCase() === rawSport.toLowerCase())
      ?? rawSport;

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateSettings({
      customLeagues: [...customLeagues, { name: rawLeague, sport }],
      enabledLeagues: Array.from(new Set([...enabledLeagues, rawLeague])),
    });
    setSportName('');
    setFirstLeague('');
    setSelectedSport(sport);
  }, [sportName, firstLeague, rejectLeagueName, customSports, customLeagues, enabledLeagues, updateSettings]);

  const removeLeague = useCallback((entry: CustomLeague) => {
    const remaining = customLeagues.filter(c => c.name !== entry.name);
    const sportSurvives = remaining.some(c => c.sport === entry.sport);
    const isCustomSport = customSports.includes(entry.sport);
    const warning = !sportSurvives && isCustomSport
      ? `\n\n"${entry.sport}" has no other leagues, so that sport goes away too.`
      : '';

    Alert.alert(
      'Remove league',
      `Remove "${entry.name}" from your pickers? Bets already saved under it keep their league.${warning}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            updateSettings({
              customLeagues: remaining,
              enabledLeagues: enabledLeagues.filter(l => l !== entry.name),
            });
            if (!sportSurvives && selectedSport === entry.sport) setSelectedSport(null);
          },
        },
      ]
    );
  }, [customLeagues, customSports, enabledLeagues, selectedSport, updateSettings]);

  const canAddLeague = leagueName.trim().length > 0 && !!selectedSport;
  const canAddSport = sportName.trim().length > 0 && firstLeague.trim().length > 0;

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Leagues', headerShown: true }} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >

        <Text style={styles.description}>
          Select which leagues appear in your drop-downs when adding or editing bets.
        </Text>

        <View style={styles.actionRow}>
          <Pressable style={styles.actionBtn} onPress={selectAll}>
            <Text style={styles.actionBtnText}>Select All</Text>
          </Pressable>
          <Pressable style={[styles.actionBtn, styles.actionBtnOutline]} onPress={clearAll}>
            <Text style={styles.actionBtnOutlineText}>Clear All</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <View style={styles.sportHeader}>
            <Text style={styles.sportTitle}>Your Own</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.modeRow}>
              {(['sport', 'league'] as AddMode[]).map(m => (
                <Pressable
                  key={m}
                  style={[styles.modeChip, mode === m && styles.modeChipActive]}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setMode(m);
                  }}
                  testID={`custom-mode-${m}`}
                >
                  <Text style={[styles.modeChipText, mode === m && styles.modeChipTextActive]}>
                    {m === 'league' ? 'Add League' : 'Add Sport'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {mode === 'league' ? (
              <View style={styles.formBody}>
                <Text style={styles.fieldLabel}>League name</Text>
                <TextInput
                  style={styles.input}
                  value={leagueName}
                  onChangeText={setLeagueName}
                  placeholder="e.g. Arena Football"
                  placeholderTextColor={Colors.placeholder}
                  maxLength={MAX_NAME_LENGTH}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="done"
                  testID="custom-league-name"
                />
                <Text style={styles.fieldLabel}>Sport it belongs to</Text>
                <View style={styles.sportChips}>
                  {sportOptions.map(sport => (
                    <Pressable
                      key={sport}
                      style={[styles.sportChip, selectedSport === sport && styles.sportChipActive]}
                      onPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSelectedSport(sport);
                      }}
                      testID={`custom-sport-pick-${sport}`}
                    >
                      <Text style={[styles.sportChipText, selectedSport === sport && styles.sportChipTextActive]}>
                        {sport}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  style={[styles.submitBtn, !canAddLeague && styles.submitBtnDisabled]}
                  onPress={addLeague}
                  disabled={!canAddLeague}
                  testID="custom-league-add"
                >
                  <Text style={styles.submitText}>Save</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.formBody}>
                <Text style={styles.fieldLabel}>Sport name</Text>
                <TextInput
                  style={styles.input}
                  value={sportName}
                  onChangeText={setSportName}
                  placeholder="e.g. Cornhole"
                  placeholderTextColor={Colors.placeholder}
                  maxLength={MAX_NAME_LENGTH}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="next"
                  testID="custom-sport-name"
                />
                <Text style={styles.fieldLabel}>Its first league</Text>
                <TextInput
                  style={styles.input}
                  value={firstLeague}
                  onChangeText={setFirstLeague}
                  placeholder="e.g. ACL Pro"
                  placeholderTextColor={Colors.placeholder}
                  maxLength={MAX_NAME_LENGTH}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={addSport}
                  testID="custom-sport-first-league"
                />
                <Text style={styles.hint}>
                  A sport only exists while it holds at least one league, so it starts with one.
                  You can add more to it afterwards.
                </Text>
                <Pressable
                  style={[styles.submitBtn, !canAddSport && styles.submitBtnDisabled]}
                  onPress={addSport}
                  disabled={!canAddSport}
                  testID="custom-sport-add"
                >
                  <Text style={styles.submitText}>Save</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>

        {sections.map(section => (
          <View key={section.sport} style={styles.section}>
            <View style={styles.sportHeader}>
              <Text style={styles.sportTitle}>{section.sport}</Text>
            </View>
            <View style={styles.card}>
              {section.leagues.map((entry, index) => {
                const selected = enabledLeagues.includes(entry.name);
                return (
                  <React.Fragment key={entry.name}>
                    {index > 0 && <View style={styles.divider} />}
                    <Pressable
                      style={styles.leagueRow}
                      onPress={() => toggleLeague(entry.name)}
                      testID={`league-row-${entry.name}`}
                    >
                      <Text style={styles.leagueText}>{entry.name}</Text>
                      <View style={styles.rowActions}>
                        {entry.isCustom && (
                          <Pressable
                            style={styles.removeBtn}
                            onPress={() => removeLeague({ name: entry.name, sport: section.sport })}
                            hitSlop={8}
                            testID={`custom-league-remove-${entry.name}`}
                          >
                            <Trash2 size={18} color={Colors.loss} />
                          </Pressable>
                        )}
                        <View style={[styles.checkbox, selected && styles.checkboxActive]}>
                          {selected && <Text style={styles.checkmark}>✓</Text>}
                        </View>
                      </View>
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </View>
          </View>
        ))}

        <View style={styles.bottomSpacer} />
      </ScrollView>
    </View>
  );
}
