import React from 'react';
import { InputAccessoryView, Keyboard, StyleSheet, View } from 'react-native';
import { ChevronDown, Keyboard as KeyboardGlyph } from 'lucide-react-native';
import Key from '@/components/premium/Key';
import { useColors } from '@/providers/ThemeProvider';

/**
 * A key riding on the top edge of the keyboard, at its right, that puts the
 * keyboard away: a keyboard over a chevron, as on iPhone's own. An app can't
 * add keys inside iOS's keyboard, and the number pad has no key of its own to
 * close it, so every field brings this up with its keyboard (see MonoText's
 * TextInput). It goes up and down with the keyboard, and only the key stands
 * on it: there's no bar.
 *
 * Each field needs its own, with its own nativeID: the phone joins one of
 * these to the one field whose inputAccessoryViewID matches.
 */
export default function KeyboardAccessory({ nativeID }: { nativeID: string }) {
  return (
    <InputAccessoryView nativeID={nativeID} backgroundColor="transparent">
      <View style={styles.row} pointerEvents="box-none">
        <HideKey />
      </View>
    </InputAccessoryView>
  );
}

function HideKey() {
  const Colors = useColors();
  return (
    <Key onPress={() => Keyboard.dismiss()} accessibilityLabel="Hide keyboard" testID="hide-keyboard">
      <View style={styles.glyph}>
        <KeyboardGlyph size={16} color={Colors.textMuted} />
        <ChevronDown size={11} color={Colors.textMuted} strokeWidth={2.6} style={styles.chevron} />
      </View>
    </Key>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  glyph: { alignItems: 'center' },
  chevron: { marginTop: -3 },
});
