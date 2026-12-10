import React from 'react';
import { Keyboard, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { ChevronDown, Keyboard as KeyboardGlyph } from 'lucide-react-native';
import Key from '@/components/premium/Key';
import PopIn from '@/components/premium/PopIn';

/**
 * A key that puts the keyboard away, there only while it's up. A sheet's form
 * has the number pad in it, which has no key of its own to close it, and a
 * short screen (the Duo folded) leaves little sheet to tap or drag instead. It
 * pops in across the header from the close key, a keyboard over a chevron as
 * on iPhone's own.
 */
export default function KeyboardDownKey({ up, color, style, testID }: {
  /** Whether the keyboard's up (from useKeyboardUp). */
  up: boolean;
  color: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  if (!up) return null;
  return (
    <PopIn style={style}>
      <Key onPress={() => Keyboard.dismiss()} accessibilityLabel="Hide keyboard" testID={testID}>
        <View style={styles.glyph}>
          <KeyboardGlyph size={16} color={color} />
          <ChevronDown size={11} color={color} strokeWidth={2.6} style={styles.chevron} />
        </View>
      </Key>
    </PopIn>
  );
}

const styles = StyleSheet.create({
  glyph: { alignItems: 'center' },
  chevron: { marginTop: -3 },
});
