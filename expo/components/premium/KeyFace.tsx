import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { usePremium } from '@/components/premium/tokens';

/**
 * What a raised key is made of, laid first inside it: its colour, top to
 * bottom, and over that its face, lit along the top or shaded while it's
 * pushed in. The drop it casts goes on the key itself (T.raisedDrop).
 */
export default function KeyFace({ radius, down = false, colors }: { radius: number; down?: boolean; colors?: readonly [string, string, ...string[]] }) {
  const T = usePremium();
  return (
    <>
      <LinearGradient pointerEvents="none" colors={colors ?? T.key} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, boxShadow: down ? T.pressedLip : T.raisedLip }]} />
    </>
  );
}
