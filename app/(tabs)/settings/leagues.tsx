import React, { useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Stack } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { LEAGUES, LEAGUE_TO_SPORT, SPORT_EMOJIS } from '@/constants/sports';

const SPORT_ORDER = ['Football', 'Basketball', 'Baseball', 'Hockey', 'Soccer', 'Tennis', 'Golf', 'MMA'];

const LEAGUES_BY_SPORT: { sport: string; leagues: string[] }[] = SPORT_ORDER.map(sport => ({
  sport,
  leagues: LEAGUES.filter(l => l !== 'Other' && LEAGUE_TO_SPORT[l] === sport),
})).filter(g => g.leagues.length > 0);

export default function LeaguesScreen() {
  const { settings, updateSettings } = useApp();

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
    const all = LEAGUES.filter(l => l !== 'Other') as string[];
    updateSettings({ enabledLeagues: all });
  }, [updateSettings]);

  const clearAll = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updateSettings({ enabledLeagues: [] });
  }, [updateSettings]);

  const enabledLeagues = settings.enabledLeagues ?? [];

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Leagues', headerShown: true }} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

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

        {LEAGUES_BY_SPORT.map(({ sport, leagues }) => (
          <View key={sport} style={styles.section}>
            <View style={styles.sportHeader}>
              <Text style={styles.sportEmoji}>{SPORT_EMOJIS[sport] ?? '🎯'}</Text>
              <Text style={styles.sportTitle}>{sport}</Text>
            </View>
            <View style={styles.card}>
              {leagues.map((league, index) => {
                const selected = enabledLeagues.includes(league);
                return (
                  <React.Fragment key={league}>
                    {index > 0 && <View style={styles.divider} />}
                    <Pressable
                      style={styles.leagueRow}
                      onPress={() => toggleLeague(league)}
                    >
                      <Text style={styles.leagueText}>{league}</Text>
                      <View style={[styles.checkbox, selected && styles.checkboxActive]}>
                        {selected && <Text style={styles.checkmark}>✓</Text>}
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: 16,
  },
  description: {
    color: Colors.textMuted,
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
    backgroundColor: Colors.gradientPink,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  actionBtnText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  actionBtnOutline: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  actionBtnOutlineText: {
    color: Colors.textSecondary,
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
  sportEmoji: {
    fontSize: 16,
  },
  sportTitle: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '700' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.8,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    overflow: 'hidden',
  },
  leagueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  leagueText: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '500' as const,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: Colors.gradientPink,
    borderColor: Colors.gradientPink,
  },
  checkmark: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '700' as const,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginLeft: 16,
  },
  bottomSpacer: {
    height: 40,
  },
});
