import React, { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import type { ListRenderItemInfo } from 'react-native';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Animated,
  Image,
  Pressable,
  GestureResponderEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import { Tag, ChevronDown } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { Promo } from '@/types/bet';
import PromoSheet from '@/components/PromoSheet';

function formatCurrency(value: number): string {
  if (!value) return '$0';
  return '$' + value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** How far a finger may travel between touch and release and still be a tap. */
const TAP_SLOP = 12;

interface PromoCardProps {
  promo: Promo;
  onPress: (promo: Promo) => void;
  isNew?: boolean;
  staggerDelay?: number;
}

function PromoCard({ promo, onPress, isNew = false, staggerDelay = 0 }: PromoCardProps) {
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const entranceOpacity = useRef(new Animated.Value(0)).current;
  const entranceTranslateY = useRef(new Animated.Value(isNew ? 30 : 14)).current;
  const entranceScale = useRef(new Animated.Value(isNew ? 0.9 : 1)).current;

  useEffect(() => {
    if (isNew) {
      Animated.sequence([
        Animated.delay(staggerDelay),
        Animated.parallel([
          Animated.timing(entranceOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
          Animated.spring(entranceTranslateY, { toValue: 0, tension: 65, friction: 10, useNativeDriver: true }),
          Animated.spring(entranceScale, { toValue: 1, tension: 65, friction: 10, useNativeDriver: true }),
        ]),
      ]).start();
    } else {
      Animated.sequence([
        Animated.delay(staggerDelay),
        Animated.parallel([
          Animated.timing(entranceOpacity, { toValue: 1, duration: 280, useNativeDriver: true }),
          Animated.timing(entranceTranslateY, { toValue: 0, duration: 280, useNativeDriver: true }),
        ]),
      ]).start();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Where the finger landed, so a release can tell a tap from a short drag.
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const handlePressIn = useCallback((e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    pressOriginRef.current = Number.isFinite(pageX) && Number.isFinite(pageY) ? { x: pageX, y: pageY } : null;
    Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  /** A release more than TAP_SLOP from the touch was a scroll, not a tap. */
  const handlePress = useCallback((e: GestureResponderEvent) => {
    const origin = pressOriginRef.current;
    pressOriginRef.current = null;
    const { pageX, pageY } = e.nativeEvent;
    if (origin && Number.isFinite(pageX) && Number.isFinite(pageY)) {
      if (Math.hypot(pageX - origin.x, pageY - origin.y) > TAP_SLOP) return;
    }
    onPress(promo);
  }, [onPress, promo]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 300, friction: 20 }).start();
  }, [scaleAnim]);

  const metaParts: string[] = [];
  if (promo.leagues.length > 0) metaParts.push(promo.leagues.join(', '));
  if (promo.percentage > 0) metaParts.push(`${promo.percentage}%`);
  if (promo.details) metaParts.push(promo.details);

  return (
    <Animated.View style={{
      opacity: entranceOpacity,
      transform: [
        { translateY: entranceTranslateY },
        { scale: isNew ? entranceScale : scaleAnim },
      ],
    }}>
      <Pressable
        style={styles.promoCard}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        onLongPress={() => onPress(promo)}
        delayLongPress={350}
      >
        <View style={styles.promoCardTop}>
          <Text style={styles.promoSportsbook} numberOfLines={1}>{promo.sportsbook}</Text>
          {promo.maxBet > 0 && <Text style={styles.promoMaxBet}>{formatCurrency(promo.maxBet)}</Text>}
        </View>
        {metaParts.length > 0 && (
          <Text style={styles.promoMetaLine} numberOfLines={2}>{metaParts.join('  ·  ')}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

function makeStyles(C: ColorScheme, isDark: boolean) {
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
      ...(isDark ? { ...DarkShadows.subtle, ...DARK_CARD_BORDER } : { borderWidth: 0.5, borderColor: C.border, ...Shadows.subtle }),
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
    emptyWrapper: {
      flex: 1,
    },
    emptyOverlay: {
      position: 'absolute' as const,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    emptyMainContent: {
      flex: 1,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
      paddingHorizontal: 40,
      gap: 12,
      paddingTop: 60,
    },
    emptyIconWrapper: {
      marginBottom: 8,
    },
    emptyIconBg: {
      width: 80,
      height: 80,
      borderRadius: 40,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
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
    emptyHintContainer: {
      position: 'absolute' as const,
      bottom: 50,
      left: 0,
      right: 0,
      alignItems: 'center' as const,
      gap: 4,
    },
    emptyHintText: {
      color: C.textMuted,
      fontSize: 14,
      fontWeight: '500' as const,
      textAlign: 'center' as const,
    },
  });
}

export default function PromosScreen() {
  const { promos, deletePromo } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const [showSheet, setShowSheet] = useState(false);
  const [editingPromo, setEditingPromo] = useState<Promo | null>(null);
  const [newPromoId, setNewPromoId] = useState<string | null>(null);
  const prevPromoIdsRef = useRef<Set<string>>(new Set());
  const isFirstPromoRenderRef = useRef(true);

  const bounceAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounceAnim, { toValue: 1, duration: 550, useNativeDriver: true }),
        Animated.timing(bounceAnim, { toValue: 0, duration: 550, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bounceAnim]);

  const arrowTranslateY = bounceAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 8] });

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

  useEffect(() => {
    if (isFirstPromoRenderRef.current) {
      isFirstPromoRenderRef.current = false;
      prevPromoIdsRef.current = new Set(promos.map(p => p.id));
      return;
    }
    const prevIds = prevPromoIdsRef.current;
    let foundNew: string | null = null;
    for (const promo of promos) {
      if (!prevIds.has(promo.id)) {
        foundNew = promo.id;
        break;
      }
    }
    if (foundNew) {
      setNewPromoId(foundNew);
      const timer = setTimeout(() => setNewPromoId(null), 2000);
      prevPromoIdsRef.current = new Set(promos.map(p => p.id));
      return () => clearTimeout(timer);
    }
    prevPromoIdsRef.current = new Set(promos.map(p => p.id));
  }, [promos]);

  const sortedPromos = useMemo(() => {
    return [...promos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [promos]);

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTitle: () => <Image source={require('@/assets/images/wordmark.png')} style={{ height: 23, width: 120 }} resizeMode="contain" />, headerTitleAlign: 'left',
        }}
      />
      <SafeAreaView style={styles.safeArea} edges={[]}>

        {sortedPromos.length === 0 ? (
          <View style={styles.emptyWrapper}>
            <View style={styles.emptyOverlay} pointerEvents="none">
              <View style={styles.emptyMainContent}>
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
              </View>
              <View style={styles.emptyHintContainer}>
                <Text style={styles.emptyHintText}>Tap + to add a promo</Text>
                <Animated.View style={{ transform: [{ translateY: arrowTranslateY }] }}>
                  <ChevronDown size={20} color={Colors.gradientTeal} />
                </Animated.View>
              </View>
            </View>
          </View>
        ) : (
          <FlatList
            data={sortedPromos}
            keyExtractor={item => item.id}
            renderItem={({ item, index }: ListRenderItemInfo<Promo>) => (
              <PromoCard
                promo={item}
                onPress={handleEditPromo}
                isNew={newPromoId === item.id}
                staggerDelay={newPromoId === item.id ? 0 : Math.min(index * 50, 350)}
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
