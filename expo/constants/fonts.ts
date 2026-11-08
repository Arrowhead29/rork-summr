import type { TextStyle } from 'react-native';

/**
 * The app's type: IBM Plex Mono throughout (SIL Open Font License,
 * assets/fonts/OFL.txt). Each weight is a face of its own, loaded under its
 * own name when the app starts (app/_layout). Text and TextInput from
 * components/MonoText pick the face for the weight a style asks for.
 */
export const MONO_FONTS = {
  'PlexMono-Regular': require('@/assets/fonts/IBMPlexMono-Regular.ttf'),
  'PlexMono-Medium': require('@/assets/fonts/IBMPlexMono-Medium.ttf'),
  'PlexMono-SemiBold': require('@/assets/fonts/IBMPlexMono-SemiBold.ttf'),
  'PlexMono-Bold': require('@/assets/fonts/IBMPlexMono-Bold.ttf'),
};

/** The face for a weight: up to 400 regular, 500 medium, 600 semibold, heavier bold. */
export function monoFace(weight?: TextStyle['fontWeight']): string {
  switch (String(weight ?? '400')) {
    case '500':
      return 'PlexMono-Medium';
    case '600':
      return 'PlexMono-SemiBold';
    case '700':
    case '800':
    case '900':
    case 'bold':
      return 'PlexMono-Bold';
    default:
      return 'PlexMono-Regular';
  }
}

/**
 * Text on a slip, in the receipt face at this weight. Laid last in a style, so
 * it wins: the face carries the weight, so the weight itself goes back to
 * normal (a browser would otherwise thicken it a second time).
 */
export function receipt(weight: 500 | 600 | 700 = 500): TextStyle {
  return { fontFamily: monoFace(String(weight) as TextStyle['fontWeight']), fontWeight: 'normal' };
}

/** The native headers' titles and back labels, in the same type. */
export const HEADER_TYPE = {
  headerTitleStyle: { fontFamily: 'PlexMono-SemiBold' },
  headerLargeTitleStyle: { fontFamily: 'PlexMono-Bold' },
  headerBackTitleStyle: { fontFamily: 'PlexMono-Regular' },
} as const;
