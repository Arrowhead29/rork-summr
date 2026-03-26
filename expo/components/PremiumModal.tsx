import React, { useRef, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown, X, Zap, BarChart3, Infinity as InfinityIcon } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';

interface PremiumModalProps {
  visible: boolean;
  onClose: () => void;
}

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.75)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
    },
    content: {
      backgroundColor: C.card,
      borderRadius: 24,
      padding: 28,
      width: '100%',
      maxWidth: 380,
      alignItems: 'center',
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : Shadows.card),
    },
    closeBtn: {
      position: 'absolute',
      top: 16,
      right: 16,
      padding: 4,
    },
    iconWrap: {
      width: 64,
      height: 64,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
    },
    title: {
      color: C.textPrimary,
      fontSize: 24,
      fontWeight: '700' as const,
      marginBottom: 6,
    },
    subtitle: {
      color: C.textSecondary,
      fontSize: 14,
      marginBottom: 24,
      textAlign: 'center',
    },
    features: {
      width: '100%',
      gap: 12,
      marginBottom: 28,
    },
    featureRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    featureText: {
      color: C.textPrimary,
      fontSize: 15,
    },
    primaryBtn: {
      width: '100%',
      paddingVertical: 16,
      paddingHorizontal: 32,
      borderRadius: 14,
      alignItems: 'center',
      marginBottom: 10,
    },
    primaryBtnText: {
      color: C.white,
      fontSize: 16,
      fontWeight: '700' as const,
    },
    secondaryBtn: {
      width: '100%',
      paddingVertical: 14,
      paddingHorizontal: 32,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      marginBottom: 12,
    },
    secondaryBtnText: {
      color: C.textPrimary,
      fontSize: 15,
      fontWeight: '600' as const,
    },
    restoreText: {
      color: C.textMuted,
      fontSize: 13,
      marginTop: 4,
    },
  });
}

export default function PremiumModal({ visible, onClose }: PremiumModalProps) {
  const { updateSettings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
        Animated.timing(fadeAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
      ]).start();
    } else {
      scaleAnim.setValue(0.9);
      fadeAnim.setValue(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handlePurchase = (type: 'monthly' | 'lifetime') => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (type === 'lifetime') {
      updateSettings({ hasLifetimeUnlock: true });
    } else {
      updateSettings({ subscriptionActive: true });
    }
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
        <Animated.View style={[styles.content, { transform: [{ scale: scaleAnim }] }]}>
          <Pressable style={styles.closeBtn} onPress={onClose} testID="premium-close">
            <X size={20} color={Colors.textMuted} />
          </Pressable>

          <LinearGradient
            colors={[Colors.gradientTeal, Colors.gradientFuschia, Colors.gradientOrange]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.iconWrap}
          >
            <Crown size={32} color={Colors.white} />
          </LinearGradient>

          <Text style={styles.title}>Upgrade to Pro</Text>
          <Text style={styles.subtitle}>You have reached the 50 bet free limit</Text>

          <View style={styles.features}>
            {[
              { icon: InfinityIcon, text: 'Unlimited bet tracking' },
              { icon: BarChart3, text: 'Advanced analytics' },
              { icon: Zap, text: 'Priority features' },
            ].map(({ icon: Icon, text }) => (
              <View key={text} style={styles.featureRow}>
                <Icon size={18} color={Colors.gradientTeal} />
                <Text style={styles.featureText}>{text}</Text>
              </View>
            ))}
          </View>

          <Pressable onPress={() => handlePurchase('monthly')} testID="purchase-monthly">
            <LinearGradient
              colors={[Colors.gradientTeal, Colors.gradientFuschia]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Monthly — $4.99/mo</Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            style={styles.secondaryBtn}
            onPress={() => handlePurchase('lifetime')}
            testID="purchase-lifetime"
          >
            <Text style={styles.secondaryBtnText}>Lifetime — $29.99</Text>
          </Pressable>

          <Text style={styles.restoreText}>Restore Purchases</Text>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
