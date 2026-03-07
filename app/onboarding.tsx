import React, { useState, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Animated, Dimensions, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { TrendingUp, DollarSign, Hash, Rocket } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { TrackingMode, DEFAULT_SETTINGS } from '@/types/bet';
import { LEAGUES, LEAGUE_TO_SPORT, SPORTSBOOKS } from '@/constants/sports';
import AppBackground from '@/components/AppBackground';
import GlassCard from '@/components/GlassCard';

const SPORT_ORDER = ['Football', 'Basketball', 'Baseball', 'Hockey', 'Soccer', 'Tennis', 'Golf', 'MMA'];

const LEAGUES_BY_SPORT: { sport: string; leagues: string[] }[] = SPORT_ORDER.map(sport => ({
  sport,
  leagues: LEAGUES.filter(l => l !== 'Other' && LEAGUE_TO_SPORT[l] === sport),
})).filter(g => g.leagues.length > 0);

const { width: SCREEN_W } = Dimensions.get('window');

export default function OnboardingScreen() {
  const { updateSettings } = useApp();
  const [step, setStep] = useState(0);
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('dollars');
  const [unitSize, setUnitSize] = useState('25');
  const [enabledLeagues, setEnabledLeagues] = useState<string[]>([...DEFAULT_SETTINGS.enabledLeagues]);
  const [enabledSportsbooks, setEnabledSportsbooks] = useState<string[]>([...DEFAULT_SETTINGS.enabledSportsbooks]);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const animateTransition = (next: number) => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => {
      setStep(next);
      Animated.timing(fadeAnim, { toValue: 1, duration: 250, useNativeDriver: true }).start();
    });
  };

  const toggleLeague = useCallback((league: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEnabledLeagues(prev =>
      prev.includes(league) ? prev.filter(l => l !== league) : [...prev, league]
    );
  }, []);

  const toggleSportsbook = useCallback((book: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEnabledSportsbooks(prev =>
      prev.includes(book) ? prev.filter(s => s !== book) : [...prev, book]
    );
  }, []);

  const handleNext = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (step === 0) {
      animateTransition(1);
    } else if (step === 1) {
      animateTransition(2);
    } else if (step === 2) {
      animateTransition(3);
    } else if (step === 3) {
      if (trackingMode === 'units') {
        animateTransition(4);
      } else {
        animateTransition(5);
      }
    } else if (step === 4) {
      animateTransition(5);
    } else {
      const size = parseFloat(unitSize) || 25;
      updateSettings({
        trackingMode,
        unitSize: size,
        enabledLeagues,
        enabledSportsbooks,
        onboardingComplete: true,
      });
      router.replace('/');
    }
  };

  const getVisibleDots = () => {
    if (trackingMode === 'units') {
      return [0, 1, 2, 3, 4, 5];
    }
    return [0, 1, 2, 3, 5];
  };

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <View style={styles.stepContent}>
            <LinearGradient
              colors={[Colors.gradientPink, Colors.gradientOrange, Colors.gradientYellow]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconCircle}
            >
              <TrendingUp size={48} color={Colors.white} />
            </LinearGradient>
            <Text style={styles.heading}>Welcome to Summr</Text>
            <Text style={styles.subheading}>Track your bets. Analyze your edge. Win more.</Text>
          </View>
        );
      case 1:
        return (
          <View style={styles.stepContent}>
            <Text style={styles.heading}>Your Leagues</Text>
            <Text style={styles.subheading}>Select the leagues you bet on</Text>
            <ScrollView
              style={styles.leagueScrollContainer}
              contentContainerStyle={styles.leagueScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {LEAGUES_BY_SPORT.map(({ sport, leagues }) => (
                <View key={sport} style={styles.sportSection}>
                  <Text style={styles.sportHeader}>{sport}</Text>
                  <View style={styles.leagueGrid}>
                    {leagues.map(league => {
                      const selected = enabledLeagues.includes(league);
                      return (
                        <Pressable
                          key={league}
                          onPress={() => toggleLeague(league)}
                        >
                          <GlassCard
                            style={styles.leagueChip}
                            tintColor={selected ? 'rgba(255, 138, 80, 0.22)' : undefined}
                          >
                            <Text style={[styles.leagueChipText, selected && styles.leagueChipTextActive]}>{league}</Text>
                          </GlassCard>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        );
      case 2:
        return (
          <View style={styles.stepContent}>
            <Text style={styles.heading}>Your Sportsbooks</Text>
            <Text style={styles.subheading}>Select the sportsbooks you use</Text>
            <View style={styles.sportsbookGrid}>
              {(SPORTSBOOKS.filter(s => s !== 'Other') as string[]).map(book => {
                const selected = enabledSportsbooks.includes(book);
                return (
                  <Pressable
                    key={book}
                    onPress={() => toggleSportsbook(book)}
                  >
                    <GlassCard
                      style={styles.leagueChip}
                      tintColor={selected ? 'rgba(255, 138, 80, 0.22)' : undefined}
                    >
                      <Text style={[styles.leagueChipText, selected && styles.leagueChipTextActive]}>{book}</Text>
                    </GlassCard>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      case 3:
        return (
          <View style={styles.stepContent}>
            <Text style={styles.heading}>How do you track?</Text>
            <Text style={styles.subheading}>Choose your preferred tracking mode</Text>
            <View style={styles.optionsRow}>
              <Pressable
                onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTrackingMode('dollars'); }}
              >
                <GlassCard
                  style={styles.optionCard}
                  tintColor={trackingMode === 'dollars' ? 'rgba(255, 138, 80, 0.22)' : undefined}
                >
                  <DollarSign size={32} color={trackingMode === 'dollars' ? Colors.gradientOrange : Colors.textMuted} />
                  <Text style={[styles.optionLabel, trackingMode === 'dollars' && styles.optionLabelActive]}>Dollars</Text>
                </GlassCard>
              </Pressable>
              <Pressable
                onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTrackingMode('units'); }}
              >
                <GlassCard
                  style={styles.optionCard}
                  tintColor={trackingMode === 'units' ? 'rgba(255, 138, 80, 0.22)' : undefined}
                >
                  <Hash size={32} color={trackingMode === 'units' ? Colors.gradientOrange : Colors.textMuted} />
                  <Text style={[styles.optionLabel, trackingMode === 'units' && styles.optionLabelActive]}>Units</Text>
                </GlassCard>
              </Pressable>
            </View>
          </View>
        );
      case 4:
        return (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.stepContent}>
            <Text style={styles.heading}>Set Unit Size</Text>
            <Text style={styles.subheading}>How much is one unit worth?</Text>
            <GlassCard style={styles.inputCard}>
              <Text style={styles.dollarPrefix}>$</Text>
              <TextInput
                style={styles.unitInput}
                value={unitSize}
                onChangeText={setUnitSize}
                keyboardType="numeric"
                placeholder="25"
                placeholderTextColor={Colors.placeholder}
                testID="unit-size-input"
              />
            </GlassCard>
          </KeyboardAvoidingView>
        );
      case 5:
        return (
          <View style={styles.stepContent}>
            <LinearGradient
              colors={[Colors.gradientPink, Colors.gradientOrange, Colors.gradientYellow]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconCircle}
            >
              <Rocket size={48} color={Colors.white} />
            </LinearGradient>
            <Text style={styles.heading}>You&apos;re Ready</Text>
            <Text style={styles.subheading}>Start tracking your bets and discover your edge</Text>
          </View>
        );
      default:
        return null;
    }
  };

  const visibleDots = getVisibleDots();
  const buttonLabel = step === 0 ? 'Get Started' : step === 5 ? 'Add First Bet' : 'Continue';

  return (
    <AppBackground>
      <View style={styles.container}>
        <View style={styles.dotsRow}>
          {visibleDots.map(i => (
            <View
              key={i}
              style={[styles.dot, step >= i && styles.dotActive]}
            />
          ))}
        </View>

        <Animated.View style={[styles.center, { opacity: fadeAnim }]}>
          {renderStep()}
        </Animated.View>

        <View style={styles.bottomSection}>
          <Pressable onPress={handleNext} testID="onboarding-next">
            <LinearGradient
              colors={[Colors.gradientPink, Colors.gradientOrange]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.nextBtn}
            >
              <Text style={styles.nextBtnText}>{buttonLabel}</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 80,
    paddingBottom: 50,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 40,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  dotActive: {
    backgroundColor: Colors.gradientOrange,
    width: 24,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
  },
  stepContent: {
    alignItems: 'center',
    gap: 16,
    flex: 1,
    justifyContent: 'center',
  },
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: Colors.gradientOrange,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 8,
  },
  heading: {
    color: Colors.textPrimary,
    fontSize: 28,
    fontWeight: '800' as const,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  subheading: {
    color: Colors.textSecondary,
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 280,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 12,
  },
  optionCard: {
    width: (SCREEN_W - 80) / 2,
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  optionLabel: {
    color: Colors.textMuted,
    fontSize: 16,
    fontWeight: '600' as const,
  },
  optionLabelActive: {
    color: Colors.textPrimary,
  },
  inputCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 4,
    marginTop: 8,
  },
  dollarPrefix: {
    color: Colors.textMuted,
    fontSize: 28,
    fontWeight: '600' as const,
  },
  unitInput: {
    color: Colors.textPrimary,
    fontSize: 28,
    fontWeight: '700' as const,
    padding: 12,
    minWidth: 100,
    textAlign: 'center',
  },
  leagueScrollContainer: {
    maxHeight: 360,
    width: '100%',
    marginTop: 8,
  },
  leagueScrollContent: {
    paddingBottom: 16,
    gap: 4,
  },
  sportSection: {
    width: '100%',
    marginBottom: 8,
  },
  sportsbookGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
    marginTop: 8,
    paddingHorizontal: 8,
  },
  sportHeader: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 2,
  },
  leagueGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  leagueChip: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  leagueChipText: {
    color: Colors.textMuted,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  leagueChipTextActive: {
    color: Colors.textPrimary,
  },
  bottomSection: {
    paddingTop: 20,
  },
  nextBtn: {
    paddingVertical: 18,
    borderRadius: 18,
    alignItems: 'center',
    shadowColor: Colors.gradientOrange,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
  nextBtnText: {
    color: Colors.white,
    fontSize: 17,
    fontWeight: '700' as const,
  },
});
