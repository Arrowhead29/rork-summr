import React, { createContext, useContext, useId } from 'react';
import { Animated, Platform, StyleSheet, Text as RNText, TextInput as RNTextInput, TextStyle } from 'react-native';
import type { TextInputInstance, TextInstance } from 'react-native';
import { monoFace } from '@/constants/fonts';
import KeyboardAccessory from '@/components/premium/KeyboardAccessory';

/**
 * Text and TextInput in the app's type, IBM Plex Mono (constants/fonts): use
 * these in place of React Native's. Each picks the face for the weight its
 * style asks for.
 */

/** Inside a Text, a Text that doesn't say otherwise keeps the face round it. */
const InText = createContext(false);

/**
 * The face for this style, laid last so it wins: the face carries the weight,
 * so the weight goes back to normal (a browser would otherwise thicken it a
 * second time). A style that names a Plex face already keeps it.
 */
function faceFor(style: unknown, nested: boolean): TextStyle | null {
  const flat = (StyleSheet.flatten(style as TextStyle) ?? {}) as TextStyle;
  const family = flat.fontFamily;
  if (family && family.startsWith('PlexMono')) return null;
  if (nested && flat.fontWeight == null && !family) return null;
  return { fontFamily: monoFace(flat.fontWeight), fontWeight: 'normal' };
}

/**
 * How far the phone's Larger Text setting may grow the app's type. The slips,
 * keys and charts are drawn to fixed sizes, so past this they'd clip; up to it
 * everything still fits. A Text can ask for its own limit.
 */
export const MAX_TEXT_SCALE = 1.2;

type MonoTextProps = React.ComponentPropsWithRef<typeof RNText>;
type MonoTextInputProps = React.ComponentPropsWithRef<typeof RNTextInput>;

export function Text(props: MonoTextProps) {
  const nested = useContext(InText);
  const face = faceFor(props.style, nested);
  const text = <RNText maxFontSizeMultiplier={MAX_TEXT_SCALE} {...props} style={face ? [props.style, face] : props.style} />;
  return nested ? text : <InText.Provider value>{text}</InText.Provider>;
}

/**
 * On iPhone every field's keyboard comes up with a key on its top edge that
 * puts it away (KeyboardAccessory), unless the field brings its own.
 */
export function TextInput(props: MonoTextInputProps) {
  const face = faceFor(props.style, false);
  const id = useId();
  const accessory = Platform.OS === 'ios' && props.inputAccessoryViewID == null ? `keyboard-${id}` : undefined;
  const input = (
    <RNTextInput
      maxFontSizeMultiplier={MAX_TEXT_SCALE}
      inputAccessoryViewID={accessory}
      {...props}
      style={face ? [props.style, face] : props.style}
    />
  );
  if (!accessory) return input;
  return (
    <>
      {input}
      <KeyboardAccessory nativeID={accessory} />
    </>
  );
}

export const AnimatedText = Animated.createAnimatedComponent(Text);

// So `useRef<TextInput>` and the like name what React Native hands a ref.
// eslint-disable-next-line @typescript-eslint/no-redeclare
export type Text = TextInstance;
// eslint-disable-next-line @typescript-eslint/no-redeclare
export type TextInput = TextInputInstance;
