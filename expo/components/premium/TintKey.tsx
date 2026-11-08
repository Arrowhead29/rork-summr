import React, { useState } from 'react';
import { StyleProp, StyleSheet, TextStyle, View, ViewStyle } from 'react-native';
import { Text } from '@/components/MonoText';
import Pressy, { PressyProps } from '@/components/premium/Pressy';
import KeyFace from '@/components/premium/KeyFace';
import { usePremium } from '@/components/premium/tokens';
import { useIsDark } from '@/providers/ThemeProvider';

const TINTS = {
  teal: { text: '#00B2A9', dark: ['rgba(0,178,169,0.24)', 'rgba(0,178,169,0.10)'], light: ['rgba(0,178,169,0.20)', 'rgba(0,178,169,0.09)'] },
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
 * A raised key washed in a colour: Save Leg and Add Leg in teal, Cancel in
 * orange. It squashes a little as it's pressed, like every wide key.
 */
export default function TintKey({ label, tint = 'teal', icon, height = 39, style, textStyle, onPressIn, onPressOut, ...rest }: TintKeyProps) {
  const T = usePremium();
  const isDark = useIsDark();
  const [down, setDown] = useState(false);
  const t = TINTS[tint];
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
      style={[styles.key, { height, boxShadow: down ? T.pressedDrop : T.raisedDrop }, style]}
    >
      <KeyFace radius={8} down={down} colors={isDark ? t.dark : t.light} />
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
