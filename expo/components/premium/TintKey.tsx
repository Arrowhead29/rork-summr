import React, { useState } from 'react';
import { StyleProp, StyleSheet, TextStyle, View, ViewStyle } from 'react-native';
import { Text } from '@/components/MonoText';
import Pressy, { PressyProps } from '@/components/premium/Pressy';
import KeyFace from '@/components/premium/KeyFace';
import { usePremium } from '@/components/premium/tokens';
import { useIsDark } from '@/providers/ThemeProvider';

/** Flat teal, the app's second-rank action (the first wears the sunset ring): its face, pressed, and its words. */
// Dark words on it: white on this teal is too faint to read (2.7:1); this is 7:1.
export const TEAL_KEY = { face: '#00B2A9', pressed: '#009890', ink: '#04211F' } as const;

const TINTS = {
  teal: { text: TEAL_KEY.ink, dark: [TEAL_KEY.face, TEAL_KEY.face], light: [TEAL_KEY.face, TEAL_KEY.face] },
  orange: { text: '#FF6B00', dark: ['rgba(255,107,0,0.22)', 'rgba(255,107,0,0.09)'], light: ['rgba(255,107,0,0.18)', 'rgba(255,107,0,0.08)'] },
} as const;

interface TintKeyProps extends Omit<PressyProps, 'style' | 'children'> {
  label: string;
  tint?: keyof typeof TINTS;
  /** Drawn before the label, in the tint's colour. */
  icon?: (color: string) => React.ReactNode;
  height?: number;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

/**
 * A wide key in a colour. Teal is flat and solid: the second-rank action
 * wherever there's one (Save Leg, Add Leg, Back Up Now). Orange is a raised
 * key washed in it: Cancel. Either squashes a little as it's pressed, like
 * every wide key.
 */
export default function TintKey({ label, tint = 'teal', icon, height = 39, style, textStyle, onPressIn, onPressOut, ...rest }: TintKeyProps) {
  const T = usePremium();
  const isDark = useIsDark();
  const [down, setDown] = useState(false);
  const t = TINTS[tint];
  const flat = tint === 'teal';
  return (
    <Pressy
      {...rest}
      wide
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      onPressIn={e => {
        setDown(true);
        onPressIn?.(e);
      }}
      onPressOut={e => {
        setDown(false);
        onPressOut?.(e);
      }}
      style={[styles.key, { height }, flat ? { backgroundColor: down ? TEAL_KEY.pressed : TEAL_KEY.face, opacity: rest.disabled ? 0.5 : 1 } : { boxShadow: down ? T.pressedDrop : T.raisedDrop }, style]}
    >
      {!flat && <KeyFace radius={8} down={down} colors={isDark ? t.dark : t.light} />}
      <View style={styles.row}>
        {icon?.(t.text)}
        <Text style={[styles.text, { color: t.text }, textStyle]}>{label}</Text>
      </View>
    </Pressy>
  );
}

const styles = StyleSheet.create({
  key: { borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
});
