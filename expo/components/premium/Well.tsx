import React, { forwardRef, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, TextInputProps, View, ViewStyle } from 'react-native';
import { TextInput } from '@/components/MonoText';
import Pressy, { PressyProps } from '@/components/premium/Pressy';
import { usePremium } from '@/components/premium/tokens';
import { fadeTo } from '@/constants/motion';

const RADIUS = 12;

/** A well's walls: its shade, laid under what's in it, and its teal rim while it's in use. */
function Walls({ radius, rim }: { radius: number; rim?: Animated.Value }) {
  const T = usePremium();
  return (
    <>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, boxShadow: T.well }]} />
      {rim && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: T.focusRim, opacity: rim }]}
        />
      )}
    </>
  );
}

/** Something pressed into the sheet: a field's room, or a row that only shows a value (Odds). */
export function Well({ radius = RADIUS, style, children, testID }: { radius?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode; testID?: string }) {
  const T = usePremium();
  return (
    <View style={[{ borderRadius: radius, backgroundColor: T.wellBg }, style]} testID={testID}>
      <Walls radius={radius} />
      {children}
    </View>
  );
}

interface WellInputProps extends TextInputProps {
  /** The well round the field: its size and place. The field's own style is for the text and padding. */
  wellStyle?: StyleProp<ViewStyle>;
  radius?: number;
}

/**
 * A field pressed into the sheet. While you type in it, a teal rim lights
 * inside its edge.
 */
export const WellInput = forwardRef<TextInput, WellInputProps>(function WellInput(
  { wellStyle, radius = RADIUS, style, onFocus, onBlur, ...rest },
  ref,
) {
  const T = usePremium();
  const rim = useRef(new Animated.Value(0)).current;
  return (
    <View style={[{ borderRadius: radius, backgroundColor: T.wellBg }, wellStyle]}>
      <Walls radius={radius} rim={rim} />
      <TextInput
        ref={ref}
        {...rest}
        style={[style, styles.bare]}
        onFocus={e => {
          fadeTo(rim, 1, 180).start();
          onFocus?.(e);
        }}
        onBlur={e => {
          fadeTo(rim, 0, 220).start();
          onBlur?.(e);
        }}
      />
    </View>
  );
});

interface WellButtonProps extends Omit<PressyProps, 'style'> {
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** A picker pressed into the sheet (the date, the book, the league): it gives a little as it's pressed. */
export function WellButton({ radius = RADIUS, style, children, ...rest }: WellButtonProps) {
  const T = usePremium();
  return (
    <Pressy {...rest} squash={[0.985, 0.95]} style={[{ borderRadius: radius, backgroundColor: T.wellBg }, style]}>
      <Walls radius={radius} />
      {children}
    </Pressy>
  );
}

const styles = StyleSheet.create({
  // The well is the field's background and edge, so the field itself has neither.
  bare: { backgroundColor: 'transparent', borderWidth: 0 },
});
