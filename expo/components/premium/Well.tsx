import React, { forwardRef, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, TextInputProps, View, ViewStyle } from 'react-native';
import { Text, TextInput } from '@/components/MonoText';
import { useColors } from '@/providers/ThemeProvider';
import Pressy, { PressyProps } from '@/components/premium/Pressy';
import { usePremium } from '@/components/premium/tokens';
import { fadeTo } from '@/constants/motion';

const RADIUS = 12;

/**
 * A well's walls: its shade, laid under what's in it, its teal rim while it's
 * in use, and a red one while it's waiting to be filled in (`missing`).
 */
function Walls({ radius, rim, missing = false }: { radius: number; rim?: Animated.Value; missing?: boolean }) {
  const T = usePremium();
  const C = useColors();
  return (
    <>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, boxShadow: T.well }]} />
      {missing && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1.5, borderColor: C.loss }]} />
      )}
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
  /**
   * What the field's for, kept in sight once something's typed in it: small,
   * above the value. (Empty, the placeholder says it.)
   */
  label?: string;
  /** Asked for and not filled in: a red rim, until it is. */
  missing?: boolean;
}

/**
 * A field pressed into the sheet. While you type in it, a teal rim lights
 * inside its edge.
 */
export const WellInput = forwardRef<TextInput, WellInputProps>(function WellInput(
  { wellStyle, radius = RADIUS, style, onFocus, onBlur, label, missing = false, ...rest },
  ref,
) {
  const T = usePremium();
  const C = useColors();
  const rim = useRef(new Animated.Value(0)).current;
  const named = !!label && !!rest.value;
  // The name starts where the typed text does (after a "$" laid in front of it, say).
  const flat = StyleSheet.flatten(style) as { paddingLeft?: number; paddingHorizontal?: number } | undefined;
  const labelLeft = flat?.paddingLeft ?? flat?.paddingHorizontal ?? 16;
  return (
    <View style={[{ borderRadius: radius, backgroundColor: T.wellBg }, wellStyle]}>
      <Walls radius={radius} rim={rim} missing={missing} />
      {named && (
        <Text pointerEvents="none" numberOfLines={1} style={[styles.label, { left: labelLeft, color: C.placeholder }]}>{label}</Text>
      )}
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        {...rest}
        style={[style, styles.bare, named && styles.named]}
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
  /** Asked for and not picked: a red rim, until it is. */
  missing?: boolean;
}

/** A picker pressed into the sheet (the date, the book, the league): it gives a little as it's pressed. */
export function WellButton({ radius = RADIUS, style, children, missing = false, ...rest }: WellButtonProps) {
  const T = usePremium();
  return (
    <Pressy {...rest} squash={[0.985, 0.95]} style={[{ borderRadius: radius, backgroundColor: T.wellBg }, style]}>
      <Walls radius={radius} missing={missing} />
      {children}
    </Pressy>
  );
}

const styles = StyleSheet.create({
  // The well is the field's background and edge, so the field itself has neither.
  bare: { backgroundColor: 'transparent', borderWidth: 0 },
  // The field's name, small in its top corner, and the value moved down to make it room:
  // the field stays the height it was (14 above and below a 15pt value).
  label: { position: 'absolute', left: 16, right: 12, top: 6, fontSize: 10, lineHeight: 13, fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase' },
  named: { paddingTop: 21, paddingBottom: 7 },
});
