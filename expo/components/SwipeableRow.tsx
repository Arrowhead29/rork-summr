import React, { useCallback, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Trash2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/providers/ThemeProvider';

const DELETE_WIDTH = 88;

interface SwipeableRowProps {
  children: React.ReactNode;
  /** Called after the row slides out. */
  onDelete: () => void;
  deleteLabel?: string;
  /** Extra bottom inset so the reveal background matches cards with bottom margins. */
  insetBottom?: number;
}

/**
 * Swipe-left-to-reveal delete row. Uses gesture-handler's Pan (no Reanimated
 * dependency) so it runs reliably in Expo Go, with a red delete button behind.
 */
export default React.memo(function SwipeableRow({
  children,
  onDelete,
  deleteLabel = 'Delete',
  insetBottom = 0,
}: SwipeableRowProps) {
  const Colors = useColors();
  const translateX = useRef(new Animated.Value(0)).current;
  const restingOffsetRef = useRef(0);

  const clamp = useCallback((x: number) => {
    // Allow a damped overshoot past the delete button, never right.
    const limit = -DELETE_WIDTH;
    if (x >= limit) return Math.min(0, x);
    const over = limit - x;
    return limit - Math.min(over * 0.3, 28);
  }, []);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-12, 12])
        .failOffsetY([-12, 12])
        .onUpdate((e) => {
          translateX.setValue(clamp(restingOffsetRef.current + e.translationX));
        })
        .onEnd((e) => {
          const projected = restingOffsetRef.current + e.translationX;
          const shouldOpen = projected < -DELETE_WIDTH / 2 || e.velocityX < -600;
          restingOffsetRef.current = shouldOpen ? -DELETE_WIDTH : 0;
          Animated.spring(translateX, {
            toValue: restingOffsetRef.current,
            tension: 320,
            friction: 26,
            useNativeDriver: true,
          }).start();
        }),
    [clamp, translateX]
  );

  const handleDelete = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Animated.timing(translateX, {
      toValue: -420,
      duration: 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onDelete();
    });
  }, [onDelete, translateX]);

  const styles = useMemo(() => makeStyles(Colors), [Colors]);

  return (
    <View style={styles.rowWrap}>
      <View style={[styles.deleteBg, insetBottom > 0 && { bottom: insetBottom }]}>
        <Pressable style={styles.deleteBtn} onPress={handleDelete} hitSlop={4}>
          <Trash2 size={20} color={Colors.white} />
          <Text style={styles.deleteText}>{deleteLabel}</Text>
        </Pressable>
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View style={{ transform: [{ translateX }] }}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
});

function makeStyles(C: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    rowWrap: {
      position: 'relative' as const,
    },
    deleteBg: {
      position: 'absolute' as const,
      top: 0,
      right: 0,
      left: 0,
      flexDirection: 'row' as const,
      justifyContent: 'flex-end' as const,
    },
    deleteBtn: {
      width: DELETE_WIDTH + 8,
      alignSelf: 'stretch' as const,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: 4,
      backgroundColor: C.loss,
      borderRadius: 16,
    },
    deleteText: {
      color: C.white,
      fontSize: 12,
      fontWeight: '700' as const,
    },
  });
}
