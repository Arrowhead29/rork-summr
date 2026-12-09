import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/MonoText';
import { Shadows, DarkShadows, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { usePanes } from '@/components/premium/usePanes';

interface UndoToastProps {
  icon: React.ReactNode;
  /** "Marked Won · Chiefs Moneyline" */
  text: string;
  onUndo: () => void;
  testID?: string;
  undoTestID?: string;
}

/**
 * "Marked Won · Chiefs Moneyline   Undo", faded in over the bottom of the
 * screen after a swipe. The screen takes it down after a few seconds; key it
 * by when the swipe happened so each one fades in fresh. It sits under the
 * list it's about: the column, or on the open Duo the right pane.
 */
export default function UndoToast({ icon, text, onUndo, testID, undoTestID }: UndoToastProps) {
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const { rightX, rightW } = usePanes();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: true }).start();
  }, [fade]);

  return (
    <Animated.View style={[styles.wrap, { left: rightX, width: rightW, opacity: fade }]} pointerEvents="box-none">
      <View style={styles.toast} testID={testID}>
        {icon}
        <Text style={styles.text} numberOfLines={1}>{text}</Text>
        <Pressable onPress={onUndo} hitSlop={12} testID={undoTestID}>
          <Text style={styles.action}>Undo</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    wrap: {
      position: 'absolute',
      bottom: 16,
    },
    toast: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 14,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      ...(isDark ? DarkShadows.card : Shadows.card),
    },
    text: {
      flex: 1,
      color: C.textPrimary,
      fontSize: 14,
      fontWeight: '600',
    },
    action: {
      color: C.gradientTeal,
      fontSize: 14,
      fontWeight: '700',
    },
  });
}
