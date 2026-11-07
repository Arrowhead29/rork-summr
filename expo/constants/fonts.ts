import type { TextStyle } from 'react-native';

/**
 * The receipt face slips are printed in: IBM Plex Mono (SIL Open Font
 * License, assets/fonts/OFL.txt). Each weight is a face of its own, loaded
 * under its own name when the app starts (app/_layout).
 */
export const RECEIPT_FONTS = {
  'PlexMono-Medium': require('@/assets/fonts/IBMPlexMono-Medium.ttf'),
  'PlexMono-SemiBold': require('@/assets/fonts/IBMPlexMono-SemiBold.ttf'),
  'PlexMono-Bold': require('@/assets/fonts/IBMPlexMono-Bold.ttf'),
};

const FACE = { 500: 'PlexMono-Medium', 600: 'PlexMono-SemiBold', 700: 'PlexMono-Bold' } as const;

/**
 * Text on a slip, in the receipt face at this weight. Laid last in a style, so
 * it wins: the face carries the weight, so the weight itself goes back to
 * normal (a browser would otherwise thicken it a second time).
 */
export function receipt(weight: 500 | 600 | 700 = 500): TextStyle {
  return { fontFamily: FACE[weight], fontWeight: 'normal' };
}
