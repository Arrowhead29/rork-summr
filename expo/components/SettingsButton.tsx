import React, { useCallback, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Settings } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/providers/ThemeProvider';
import { motionReduced, springTo } from '@/constants/motion';

/**
 * The way into Settings now that it is no longer a tab. Rendered as headerRight
 * on every main tab, so it sits in the same spot wherever you are.
 */
export default function SettingsButton() {
  const Colors = useColors();
  // Pressed, the gear turns a little; let go, it springs back round with a wobble.
  const turn = useRef(new Animated.Value(0)).current;

  const open = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/settings');
  }, []);

  return (
    <Pressable
      onPress={open}
      onPressIn={() => Animated.timing(turn, { toValue: 1, duration: motionReduced() ? 0 : 180, easing: Easing.bezier(0.3, 0, 0.4, 1), useNativeDriver: true }).start()}
      onPressOut={() => springTo(turn, 0, 'goo').start()}
      hitSlop={6}
      style={styles.btn}
      accessibilityRole="button"
      accessibilityLabel="Settings"
      testID="open-settings"
    >
      <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-70deg'] }) }] }}>
        <Settings size={20} color={Colors.textSecondary} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // A fixed square with the icon centred, rather than padding around it. iOS 26
  // draws its own glass container around a header button and sizes it to this
  // frame, so the frame has to be symmetric or the icon sits off-centre inside
  // the glass.
  btn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
