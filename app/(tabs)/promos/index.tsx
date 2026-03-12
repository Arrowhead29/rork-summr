import React, { useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import { Tag, ArrowDown } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Promo } from '@/types/bet';
import PromoSheet from '@/components/PromoSheet';

function formatCurrency(value: number): string {
  if (!value) return '$0';
  return '$' + value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

interface PromoCardProps {
  promo: Promo;
  onPress: (promo: Promo) => void;
}

function PromoCard({ promo, onPress }: PromoCardProps) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(() => {
    Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  const metaParts: string[] = [];
  if (promo.leagues.length > 0) metaParts.push(promo.leagues.join(', '));
  metaParts.push(`${promo.percentage}%`);
  if (promo.details) metaParts.push(promo.details);

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <Pressable
        style={styles.promoCard}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => onPress(promo)}
        onLongPress={() => onPress(promo)}
        delayLongPress={350}
      >
        <View style={styles.promoCardTop}>
          <Text style={styles.promoSportsbook} numberOfLines={1}>{promo.sportsbook}</Text>
          <Text style={styles.promoMaxBet}>{formatCurrency(promo.maxBet)}</Text>
        </View>
        <Text style={styles.promoMetaLine} numberOfLines={2}>{metaParts.join('  ·  ')}</Text>
      </Pressable>
    </Animated.View>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    safeArea: {
      flex: 1,
    },
    listContent: {
      padding: 16,
      gap: 12,
    },
    promoCard: {
      backgroundColor: C.card,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderWidth: 0.5,
      borderColor: C.border,
      ...Shadows.subtle,
    },
    promoCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: 6,
    },
    promoSportsbook: {
      flex: 1,
      color: C.textPrimary,
      fontSize: 16,
      fontWeight: '700' as const,
      letterSpacing: -0.2,
    },
    promoMaxBet: {
      color: C.win,
      fontSize: 15,
      fontWeight: '700' as const,
    },
    promoMetaLine: {
      color: C.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    emptyState: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 40,
      gap: 12,
    },
    emptyIconWrapper: {
      marginBottom: 8,
    },
    emptyIconBg: {
      width: 80,
      height: 80,
      borderRadius: 40,
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyTitle: {
      color: C.textPrimary,
      fontSize: 22,
      fontWeight: '700' as const,
    },
    emptySubtitle: {
      color: C.textMuted,
      fontSize: 15,
      textAlign: 'center' as const,
      lineHeight: 22,
    },
    emptyHintRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 8,
      marginTop: 4,
      backgroundColor: C.card,
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: C.border,
    },
    emptyHintText: {
      color: C.textMuted,
      fontSize: 13,
      fontWeight: '500' as const,
    },
    emptyHintAccent: {
      color: C.gradientTeal,
      fontWeight: '700' as const,
    },
  });
}

export default function PromosScreen() {
  const { promos, deletePromo } = useApp();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [showSheet, setShowSheet] = useState(false);
  const [editingPromo, setEditingPromo] = useState<Promo | null>(null);

  const handleEditPromo = useCallback((promo: Promo) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingPromo(promo);
    setShowSheet(true);
  }, []);

  const handleDeletePromo = useCallback((id: string) => {
    deletePromo(id);
    setShowSheet(false);
    setEditingPromo(null);
  }, [deletePromo]);

  const handleCloseSheet = useCallback(() => {
    setShowSheet(false);
    setEditingPromo(null);
  }, []);

  const sortedPromos = useMemo(() => {
    return [...promos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [promos]);

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Promos',
          headerShown: true,
        }}
      />
      <SafeAreaView style={styles.safeArea} edges={[]}>

        {sortedPromos.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrapper}>
              <LinearGradient
                colors={[Colors.gradientTeal + '30', Colors.gradientFuschia + '30']}
                style={styles.emptyIconBg}
              >
                <Tag size={36} color={Colors.gradientTeal} />
              </LinearGradient>
            </View>
            <Text style={styles.emptyTitle}>No Promos Yet</Text>
            <Text style={styles.emptySubtitle}>Track available sportsbook promos{'\n'}and boosts in one place</Text>
            <View style={styles.emptyHintRow}>
              <ArrowDown size={14} color={Colors.gradientTeal} />
              <Text style={styles.emptyHintText}>
                Tap <Text style={styles.emptyHintAccent}>+</Text> in the tab bar to add a promo
              </Text>
            </View>
          </View>
        ) : (
          <FlatList
            data={sortedPromos}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <PromoCard
                promo={item}
                onPress={handleEditPromo}
              />
            )}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )}
      </SafeAreaView>

      <PromoSheet
        visible={showSheet}
        editingPromo={editingPromo}
        onClose={handleCloseSheet}
        onDelete={handleDeletePromo}
      />
    </View>
  );
}
