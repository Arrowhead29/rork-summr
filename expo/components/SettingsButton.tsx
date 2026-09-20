import React, { useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Settings } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/providers/ThemeProvider';

/**
 * The way into Settings now that it is no longer a tab. Rendered as headerRight
 * on every main tab, so it sits in the same spot wherever you are.
 */
export default function SettingsButton() {
  const Colors = useColors();

  const open = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/settings');
  }, []);

  return (
    <Pressable onPress={open} hitSlop={6} style={styles.btn} testID="open-settings">
      <Settings size={20} color={Colors.textSecondary} />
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
