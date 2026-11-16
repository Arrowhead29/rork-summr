import React, { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { Text, TextInput } from '@/components/MonoText';
import { Stack } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import TintKey, { TEAL_KEY } from '@/components/premium/TintKey';
import { SPORTSBOOKS, findBuiltInSportsbook } from '@/constants/sports';

const MAX_NAME_LENGTH = 24;

const BOOKS = (SPORTSBOOKS.filter(s => s !== 'Other') as string[]).sort((a, b) => a.localeCompare(b));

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
    flexKey: {
      flex: 1,
    },
    actionBtnOutline: {
      backgroundColor: C.cardLight,
    },
    actionBtnOutlineText: {
      color: C.textSecondary,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    card: {
      backgroundColor: C.card,
      borderRadius: 16,
      overflow: 'hidden',
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : Shadows.card),
    },
    bookRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      paddingHorizontal: 16,
    },
    bookText: {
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
    sectionLabel: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: '700' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.8,
      marginBottom: 8,
      marginLeft: 4,
    },
    section: {
      marginBottom: 20,
    },
    addRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    addInput: {
      flex: 1,
      backgroundColor: C.inputBg,
      color: C.inputText,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
      borderWidth: 1,
      borderColor: C.inputBorder,
    },
    addBtn: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: C.gradientTeal,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addBtnDisabled: {
      opacity: 0.35,
    },
    customHint: {
      color: C.textMuted,
      fontSize: 12,
      lineHeight: 17,
      paddingHorizontal: 16,
      paddingBottom: 12,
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

export default function SportsbooksScreen() {
  const { settings, updateSettings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const [draft, setDraft] = useState('');

  const toggleSportsbook = useCallback((book: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const current = settings.enabledSportsbooks ?? [];
    const updated = current.includes(book)
      ? current.filter(s => s !== book)
      : [...current, book];
    updateSettings({ enabledSportsbooks: updated });
  }, [settings.enabledSportsbooks, updateSettings]);

  const enabledSportsbooks = settings.enabledSportsbooks ?? [];
  const customSportsbooks = settings.customSportsbooks ?? [];

  // One list for everything: anything the user added is filed alphabetically
  // among the built-in books rather than sitting off in its own card.
  const rows = useMemo(() => {
    const custom = customSportsbooks
      .map(name => name.trim())
      .filter(name => name.length > 0)
      .map(name => ({ name, isCustom: true }));
    const builtIn = BOOKS.map(name => ({ name, isCustom: false }));
    return [...builtIn, ...custom].sort((a, b) => a.name.localeCompare(b.name));
  }, [customSportsbooks]);

  const selectAll = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updateSettings({ enabledSportsbooks: Array.from(new Set([...BOOKS, ...customSportsbooks])) });
  }, [customSportsbooks, updateSettings]);

  const clearAll = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updateSettings({ enabledSportsbooks: [] });
  }, [updateSettings]);

  const addCustom = useCallback(() => {
    const name = draft.trim();
    if (!name) return;

    // Typing the name of a book that already ships with the app switches that
    // one on rather than creating a near-duplicate entry beside it.
    const builtIn = findBuiltInSportsbook(name);
    if (builtIn) {
      if (!enabledSportsbooks.includes(builtIn)) {
        updateSettings({ enabledSportsbooks: [...enabledSportsbooks, builtIn] });
      }
      setDraft('');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Already built in', `${builtIn} is one of the built-in sportsbooks — it's switched on now.`);
      return;
    }

    if (customSportsbooks.some(c => c.toLowerCase() === name.toLowerCase())) {
      Alert.alert('Already added', `"${name}" is already in your list.`);
      return;
    }

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateSettings({
      customSportsbooks: [...customSportsbooks, name],
      enabledSportsbooks: Array.from(new Set([...enabledSportsbooks, name])),
    });
    setDraft('');
  }, [draft, enabledSportsbooks, customSportsbooks, updateSettings]);

  const removeCustom = useCallback((name: string) => {
    Alert.alert(
      'Remove this sportsbook?',
      `Remove "${name}" from your pickers? Bets already saved under it keep their sportsbook.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            updateSettings({
              customSportsbooks: customSportsbooks.filter(c => c !== name),
              enabledSportsbooks: enabledSportsbooks.filter(s => s !== name),
            });
          },
        },
      ]
    );
  }, [customSportsbooks, enabledSportsbooks, updateSettings]);

  const canAdd = draft.trim().length > 0;

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Sportsbooks', headerShown: true }} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        <Text style={styles.description}>
          Select which sportsbooks appear in your drop-downs when adding or editing bets.
        </Text>

        <View style={styles.actionRow}>
          <TintKey label="Select All" onPress={selectAll} style={styles.flexKey} testID="select-all" />
          <Pressable style={[styles.actionBtn, styles.actionBtnOutline]} onPress={clearAll}>
            <Text style={styles.actionBtnOutlineText}>Clear All</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Add Your Own</Text>
          <View style={styles.card}>
            <View style={styles.addRow}>
              <TextInput
                style={styles.addInput}
                value={draft}
                onChangeText={setDraft}
                placeholder="Add a sportsbook"
                placeholderTextColor={Colors.placeholder}
                maxLength={MAX_NAME_LENGTH}
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={addCustom}
                testID="custom-book-input"
              />
              <Pressable
                style={[styles.addBtn, !canAdd && styles.addBtnDisabled]}
                onPress={addCustom}
                disabled={!canAdd}
                accessibilityRole="button"
                accessibilityLabel="Add sportsbook"
                testID="custom-book-add"
              >
                <Plus size={20} color={TEAL_KEY.ink} strokeWidth={2.5} />
              </Pressable>
            </View>
            <Text style={styles.customHint}>
              Anything you add joins the list below and appears in the sportsbook pickers alongside
              the built-in ones.
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          {rows.map((entry, index) => {
            const selected = enabledSportsbooks.includes(entry.name);
            return (
              <React.Fragment key={entry.name}>
                {index > 0 && <View style={styles.divider} />}
                <Pressable
                  style={styles.bookRow}
                  onPress={() => toggleSportsbook(entry.name)}
                  testID={`book-row-${entry.name}`}
                >
                  <Text style={styles.bookText}>{entry.name}</Text>
                  <View style={styles.rowActions}>
                    {entry.isCustom && (
                      <Pressable
                        style={styles.removeBtn}
                        onPress={() => removeCustom(entry.name)}
                        hitSlop={8}
                        testID={`custom-book-remove-${entry.name}`}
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

        <View style={styles.bottomSpacer} />
      </ScrollView>
    </View>
  );
}
