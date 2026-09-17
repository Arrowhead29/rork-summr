import React, { useCallback, useMemo, useRef, useState } from 'react';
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
 *
 * The gesture is pinned to the JS thread with runOnJS — see the note on the
 * Pan chain below. Everything this component touches during a swipe (a classic
 * Animated.Value, plain refs, setState) only exists on the JS thread, so the
 * callbacks must not be workletized onto the UI thread.
 */
export default React.memo(function SwipeableRow({
  children,
  onDelete,
  deleteLabel = 'Delete',
  insetBottom = 0,
}: SwipeableRowProps) {
  const Colors = useColors();
  const translateX = useRef(new Animated.Value(0)).current;
  const bgOpacity = useRef(new Animated.Value(0)).current;
  const restingOffsetRef = useRef(0);
  const isRevealingRef = useRef(false);
  const [bgActive, setBgActive] = useState(false);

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
        // Gesture Handler workletizes callbacks and runs them on the UI thread
        // whenever a worklets runtime is present — react-native-worklets is a
        // dependency here, so that is the default on device. These callbacks are
        // not worklets: they call clamp(), mutate refs, drive a classic
        // Animated.Value and call setState, none of which exist on the UI
        // thread, so on a real build the swipe did nothing at all. The web
        // preview has no worklets runtime, everything ran on one thread, and it
        // worked — which is why this only showed up on the device.
        .runOnJS(true)
        .activeOffsetX([-12, 12])
        .failOffsetY([-12, 12])
        .onUpdate((e) => {
          translateX.setValue(clamp(restingOffsetRef.current + e.translationX));
          // Keep the delete layer fully hidden until an actual leftward swipe
          // starts — translucent card backgrounds would otherwise bleed it through.
          if (!isRevealingRef.current && e.translationX < -4) {
            isRevealingRef.current = true;
            setBgActive(true);
            Animated.timing(bgOpacity, {
              toValue: 1,
              duration: 90,
              useNativeDriver: true,
            }).start();
          }
        })
        .onFinalize((e) => {
          // onFinalize runs even when the gesture is cancelled/fails (e.g. a
          // press steals the touch), so the card can never stay stuck offset.
          const projected = restingOffsetRef.current + e.translationX;
          const shouldOpen = projected < -DELETE_WIDTH / 2 || e.velocityX < -600;
          restingOffsetRef.current = shouldOpen ? -DELETE_WIDTH : 0;
          isRevealingRef.current = false;
          const settle = Animated.spring(translateX, {
            toValue: restingOffsetRef.current,
            tension: 320,
            friction: 26,
            useNativeDriver: true,
          });
          if (shouldOpen) {
            settle.start();
          } else {
            setBgActive(false);
            Animated.parallel([
              settle,
              Animated.timing(bgOpacity, {
                toValue: 0,
                duration: 150,
                useNativeDriver: true,
              }),
            ]).start();
          }
        }),
    [clamp, translateX, bgOpacity]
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
      <View
        style={[
          styles.deleteBg,
          insetBottom > 0 && { bottom: insetBottom },
          { opacity: bgOpacity },
        ]}
        pointerEvents={bgActive ? 'auto' : 'none'}
      >
        <Pressable style={styles.deleteBtn} onPress={handleDelete} hitSlop={4}>
          <Trash2 size={20} color={Colors.white} />
          <Text style={styles.deleteText}>{deleteLabel}</Text>
        </Pressable>
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={{
            transform: [{ translateX }],
            // Opaque underlay matching the screen background so the hidden
            // delete button can never bleed through translucent card tints.
            backgroundColor: Colors.background,
            borderRadius: 16,
          }}
        >
          {children}
        </Animated.View>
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
      // Without an explicit bottom the reveal layer has no height of its own and
      // collapses to the delete button's content, leaving it visibly shorter
      // than the row. Callers whose child carries a bottom margin override this
      // via insetBottom so the layer still matches the card's painted height.
      bottom: 0,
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
