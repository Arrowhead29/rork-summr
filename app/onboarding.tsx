import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Animated, Dimensions, KeyboardAvoidingView, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { TrendingUp, DollarSign, Hash, Rocket } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { TrackingMode } from '@/types/bet';

const { width: SCREEN_W } = Dimensions.get('window');

export default function OnboardingScreen() {
  const { updateSettings } = useApp();
  const [step, setStep] = useState(0);
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('dollars');
  const [unitSize, setUnitSize] = useState('25');
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const animateTransition = (next: number) => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => {
      setStep(next);
      Animated.timing(fadeAnim, { toValue: 1, duration: 250, useNativeDriver: true }).start();
    });
  };

  const handleNext = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (step === 0) {
      animateTransition(1);
    } else if (step === 1) {
      if (trackingMode === 'units') {
        animateTransition(2);
      } else {
        animateTransition(3);
      }
    } else if (step === 2) {
      animateTransition(3);
    } else {
      const size = parseFloat(unitSize) || 25;
      updateSettings({
        trackingMode,
        unitSize: size,
        onboardingComplete: true,
      });
      router.replace('/');
    }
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
            <Text style={styles.heading}>How do you track?</Text>
            <Text style={styles.subheading}>Choose your preferred tracking mode</Text>
            <View style={styles.optionsRow}>
              <Pressable
                style={[styles.optionCard, trackingMode === 'dollars' && styles.optionCardActive]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTrackingMode('dollars'); }}
              >
                <DollarSign size={32} color={trackingMode === 'dollars' ? Colors.gradientOrange : Colors.textMuted} />
                <Text style={[styles.optionLabel, trackingMode === 'dollars' && styles.optionLabelActive]}>Dollars</Text>
              </Pressable>
              <Pressable
                style={[styles.optionCard, trackingMode === 'units' && styles.optionCardActive]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTrackingMode('units'); }}
              >
                <Hash size={32} color={trackingMode === 'units' ? Colors.gradientOrange : Colors.textMuted} />
                <Text style={[styles.optionLabel, trackingMode === 'units' && styles.optionLabelActive]}>Units</Text>
              </Pressable>
            </View>
          </View>
        );
      case 2:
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
      case 3:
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

  const buttonLabel = step === 0 ? 'Get Started' : step === 3 ? 'Add First Bet' : 'Continue';

  return (
    <View style={styles.container}>
      <View style={styles.dotsRow}>
        {[0, 1, 2, 3].map(i => (
          <View
            key={i}
            style={[styles.dot, step >= i && styles.dotActive, (trackingMode !== 'units' && i === 2) && styles.dotHidden]}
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
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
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
    backgroundColor: Colors.border,
  },
  dotActive: {
    backgroundColor: Colors.gradientOrange,
    width: 24,
  },
  dotHidden: {
    opacity: 0.3,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
  },
  stepContent: {
    alignItems: 'center',
    gap: 16,
  },
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  heading: {
    color: Colors.textPrimary,
    fontSize: 28,
    fontWeight: '800' as const,
    textAlign: 'center',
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
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  optionCardActive: {
    borderColor: Colors.gradientOrange,
    backgroundColor: Colors.cardLight,
  },
  optionLabel: {
    color: Colors.textMuted,
    fontSize: 16,
    fontWeight: '600' as const,
  },
  optionLabelActive: {
    color: Colors.textPrimary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: 16,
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
  bottomSection: {
    paddingTop: 20,
  },
  nextBtn: {
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
  },
  nextBtnText: {
    color: Colors.white,
    fontSize: 17,
    fontWeight: '700' as const,
  },
});
