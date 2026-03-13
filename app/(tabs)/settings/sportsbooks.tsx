import React, { useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Stack } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { SPORTSBOOKS } from '@/constants/sports';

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

  const toggleSportsbook = useCallback((book: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const current = settings.enabledSportsbooks ?? [];
    const updated = current.includes(book)
      ? current.filter(s => s !== book)
      : [...current, book];
    updateSettings({ enabledSportsbooks: updated });
  }, [settings.enabledSportsbooks, updateSettings]);

  const selectAll = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updateSettings({ enabledSportsbooks: [...BOOKS] });
  }, [updateSettings]);

  const clearAll = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updateSettings({ enabledSportsbooks: [] });
  }, [updateSettings]);

  const enabledSportsbooks = settings.enabledSportsbooks ?? [];

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Sportsbooks', headerShown: true }} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        <Text style={styles.description}>
          Select which sportsbooks appear in your drop-downs when adding or editing bets.
        </Text>

        <View style={styles.actionRow}>
          <Pressable style={styles.actionBtn} onPress={selectAll}>
            <Text style={styles.actionBtnText}>Select All</Text>
          </Pressable>
          <Pressable style={[styles.actionBtn, styles.actionBtnOutline]} onPress={clearAll}>
            <Text style={styles.actionBtnOutlineText}>Clear All</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          {BOOKS.map((book, index) => {
            const selected = enabledSportsbooks.includes(book);
            return (
              <React.Fragment key={book}>
                {index > 0 && <View style={styles.divider} />}
                <Pressable
                  style={styles.bookRow}
                  onPress={() => toggleSportsbook(book)}
                >
                  <Text style={styles.bookText}>{book}</Text>
                  <View style={[styles.checkbox, selected && styles.checkboxActive]}>
                    {selected && <Text style={styles.checkmark}>✓</Text>}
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
