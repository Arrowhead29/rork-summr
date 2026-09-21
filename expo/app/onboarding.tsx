import React, { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Animated, Dimensions, KeyboardAvoidingView, Platform, ScrollView, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { DollarSign, Hash } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { ColorScheme, Shadows, DarkShadows } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { TrackingMode, DEFAULT_SETTINGS } from '@/types/bet';
import { LEAGUES, SPORTSBOOKS, BUILT_IN_SPORTS, builtInLeaguesForSport } from '@/constants/sports';

const LEAGUES_BY_SPORT: { sport: string; leagues: string[] }[] = BUILT_IN_SPORTS
  .map(sport => ({ sport, leagues: builtInLeaguesForSport(sport) }))
  .filter(g => g.leagues.length > 0);

// What this screen is able to switch on and off. Anything the user has enabled
// that isn't in here — a league or sportsbook they added themselves — is carried
// through untouched on save rather than being dropped.
const BUILT_IN_LEAGUE_SET = new Set(LEAGUES.filter(l => l !== 'Other') as string[]);
const BUILT_IN_BOOK_SET = new Set(SPORTSBOOKS.filter(s => s !== 'Other') as string[]);

const { width: SCREEN_W } = Dimensions.get('window');

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
      paddingHorizontal: 24,
      paddingTop: 80,
      paddingBottom: 50,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 40,
    },
    backBtnSlot: {
      width: 60,
      height: 28,
      justifyContent: 'center',
    },
    dotsRow: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 8,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: C.border,
    },
    dotActive: {
      backgroundColor: C.gradientTeal,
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
    },
    logoImage: {
      width: 150,
      height: 150,
      marginBottom: 12,
    },
    heading: {
      color: C.textPrimary,
      fontSize: 28,
      fontWeight: '800' as const,
      textAlign: 'center',
    },
    subheading: {
      color: C.textSecondary,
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
      backgroundColor: C.inputBg,
      borderRadius: 18,
      padding: 24,
      alignItems: 'center',
      gap: 12,
    },
    optionCardActive: {
      backgroundColor: C.chipActiveBg,
    },
    optionLabel: {
      color: C.textMuted,
      fontSize: 16,
      fontWeight: '600' as const,
    },
    optionLabelActive: {
      color: C.gradientTeal,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: C.card,
      borderRadius: 16,
      paddingHorizontal: 20,
      paddingVertical: 4,
      marginTop: 8,
      width: SCREEN_W - 48,
    },
    dollarPrefix: {
      color: C.textMuted,
      fontSize: 28,
      fontWeight: '600' as const,
    },
    unitInput: {
      color: C.textPrimary,
      fontSize: 28,
      fontWeight: '700' as const,
      padding: 12,
      minWidth: 50,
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
      color: C.textMuted,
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
      backgroundColor: C.inputBg,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    leagueChipActive: {
      backgroundColor: C.chipActiveBg,
    },
    leagueChipText: {
      color: C.textMuted,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    leagueChipTextActive: {
      color: C.gradientTeal,
    },
    bottomSection: {
      paddingTop: 20,
      gap: 4,
    },
    backBtn: {
      paddingVertical: 4,
    },
    backBtnText: {
      color: C.textMuted,
      fontSize: 16,
      fontWeight: '600' as const,
    },
    exitSlot: {
      alignItems: 'flex-end',
    },
    exitBtnText: {
      color: C.gradientTeal,
      fontSize: 16,
      fontWeight: '700' as const,
    },
    nextBtn: {
      paddingVertical: 18,
      borderRadius: 16,
      alignItems: 'center',
      ...(isDark ? DarkShadows.button : Shadows.button),
    },
    nextBtnText: {
      color: C.white,
      fontSize: 17,
      fontWeight: '700' as const,
    },
  });
}

export default function OnboardingScreen() {
  const { bypass } = useLocalSearchParams<{ bypass?: string }>();
  // Opened from Settings rather than on first launch, so there is somewhere to
  // go back to and the flow doesn't have to be seen through to the end.
  const isReplay = !!bypass;
  const { updateSettings, settings, isLoading } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);

  useEffect(() => {
    if (!isLoading && settings.onboardingComplete && !bypass) {
      router.replace('/');
    }
  }, [isLoading, settings.onboardingComplete, bypass]);

  const [step, setStep] = useState(0);
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('dollars');
  const [unitSize, setUnitSize] = useState('25');
  const [enabledLeagues, setEnabledLeagues] = useState<string[]>([...DEFAULT_SETTINGS.enabledLeagues]);
  const [enabledSportsbooks, setEnabledSportsbooks] = useState<string[]>([...DEFAULT_SETTINGS.enabledSportsbooks]);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Settings load asynchronously, so the useState defaults above are only ever
  // the first-run values. Once the stored settings arrive, seed the screen from
  // them — otherwise replaying onboarding from Settings would show defaults and
  // then write those defaults back over the user's real choices. Seeded once so
  // a later settings write can't stomp selections made mid-flow.
  const seededRef = useRef(false);
  useEffect(() => {
    if (isLoading || seededRef.current) return;
    seededRef.current = true;
    setTrackingMode(settings.trackingMode ?? DEFAULT_SETTINGS.trackingMode);
    setUnitSize(String(settings.unitSize ?? DEFAULT_SETTINGS.unitSize));
    setEnabledLeagues([...(settings.enabledLeagues ?? DEFAULT_SETTINGS.enabledLeagues)]);
    setEnabledSportsbooks([...(settings.enabledSportsbooks ?? DEFAULT_SETTINGS.enabledSportsbooks)]);
  }, [isLoading, settings]);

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

  /**
   * Writes what's on screen, keeping the leagues and sportsbooks this screen
   * never shows — the ones added by hand — rather than dropping them.
   */
  const commitSettings = useCallback(() => {
    const size = parseFloat(unitSize) || 25;
    const ownLeagues = (settings.enabledLeagues ?? []).filter(l => !BUILT_IN_LEAGUE_SET.has(l));
    const ownBooks = (settings.enabledSportsbooks ?? []).filter(s => !BUILT_IN_BOOK_SET.has(s));
    updateSettings({
      trackingMode,
      unitSize: size,
      enabledLeagues: Array.from(new Set([...enabledLeagues, ...ownLeagues])),
      enabledSportsbooks: Array.from(new Set([...enabledSportsbooks, ...ownBooks])),
      onboardingComplete: true,
    });
  }, [unitSize, settings, trackingMode, enabledLeagues, enabledSportsbooks, updateSettings]);

  /** Back to wherever this was opened from, or the dashboard if that's gone. */
  const leave = useCallback(() => {
    if (isReplay && router.canGoBack()) router.back();
    else router.replace('/');
  }, [isReplay]);

  /**
   * Leaves at whatever step you're on. Only offered on a replay: the screen is
   * seeded from the stored settings, so bailing out early writes back what was
   * already there plus anything changed on the way — never less.
   */
  const handleExit = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    commitSettings();
    leave();
  }, [commitSettings, leave]);

  const handleBack = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (step === 5 && trackingMode !== 'units') {
      animateTransition(3);
    } else {
      animateTransition(step - 1);
    }
  };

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
      commitSettings();
      leave();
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
            <Image
              source={require('@/assets/images/logo.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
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
                          style={[styles.leagueChip, selected && styles.leagueChipActive]}
                          onPress={() => toggleLeague(league)}
                        >
                          <Text style={[styles.leagueChipText, selected && styles.leagueChipTextActive]}>{league}</Text>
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
              {(SPORTSBOOKS.filter(s => s !== 'Other') as string[]).sort((a, b) => a.localeCompare(b)).map(book => {
                const selected = enabledSportsbooks.includes(book);
                return (
                  <Pressable
                    key={book}
                    style={[styles.leagueChip, selected && styles.leagueChipActive]}
                    onPress={() => toggleSportsbook(book)}
                  >
                    <Text style={[styles.leagueChipText, selected && styles.leagueChipTextActive]}>{book}</Text>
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
                style={[styles.optionCard, trackingMode === 'dollars' && styles.optionCardActive]}
                onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTrackingMode('dollars'); }}
              >
                <DollarSign size={32} color={trackingMode === 'dollars' ? Colors.gradientTeal : Colors.textMuted} />
                <Text style={[styles.optionLabel, trackingMode === 'dollars' && styles.optionLabelActive]}>Dollars</Text>
              </Pressable>
              <Pressable
                style={[styles.optionCard, trackingMode === 'units' && styles.optionCardActive]}
                onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTrackingMode('units'); }}
              >
                <Hash size={32} color={trackingMode === 'units' ? Colors.gradientTeal : Colors.textMuted} />
                <Text style={[styles.optionLabel, trackingMode === 'units' && styles.optionLabelActive]}>Units</Text>
              </Pressable>
            </View>
          </View>
        );
      case 4:
        return (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.stepContent}>
            <Text style={styles.heading}>Set Unit Size</Text>
            <Text style={styles.subheading}>How much is one unit worth?</Text>
            <View style={styles.inputRow}>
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
            </View>
          </KeyboardAvoidingView>
        );
      case 5:
        return (
          <View style={styles.stepContent}>
            <Image
              source={require('@/assets/images/logo.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
            <Text style={styles.heading}>You&apos;re Ready</Text>
            <Text style={styles.subheading}>Start tracking your bets and discover your edge</Text>
          </View>
        );
      default:
        return null;
    }
  };

  const visibleDots = getVisibleDots();
  const buttonLabel = step === 0
    ? (isReplay ? 'Start' : 'Get Started')
    : step === 5
      ? (isReplay ? 'Done' : 'Add First Bet')
      : 'Continue';

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.backBtnSlot}>
          {step > 0 && (
            <Pressable onPress={handleBack} style={styles.backBtn} testID="onboarding-back">
              <Text style={styles.backBtnText}>Back</Text>
            </Pressable>
          )}
        </View>
        <View style={styles.dotsRow}>
          {visibleDots.map(i => (
            <View
              key={i}
              style={[styles.dot, step >= i && styles.dotActive]}
            />
          ))}
        </View>
        <View style={[styles.backBtnSlot, styles.exitSlot]}>
          {isReplay && (
            <Pressable onPress={handleExit} style={styles.backBtn} hitSlop={10} testID="onboarding-exit">
              <Text style={styles.exitBtnText}>Done</Text>
            </Pressable>
          )}
        </View>
      </View>

      <Animated.View style={[styles.center, { opacity: fadeAnim }]}>
        {renderStep()}
      </Animated.View>

      <View style={styles.bottomSection}>
        <Pressable onPress={handleNext} testID="onboarding-next">
          <LinearGradient
            colors={[Colors.gradientTeal, Colors.gradientFuschia, Colors.gradientOrange]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.nextBtn}
          >
            <Text style={styles.nextBtnText}>{buttonLabel}</Text>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}
