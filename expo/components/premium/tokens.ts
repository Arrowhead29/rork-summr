import { useMemo } from 'react';
import { useIsDark } from '@/providers/ThemeProvider';

/** Orange into pink into teal, as in the sunset ring. */
export const SUNSET = ['#FF8200', '#EF426F', '#00B2A9'] as const;
export const SUNSET_STOPS = [0, 0.5, 1] as const;
/** The ring's slant: across and a little down, like the mockups' 120°. */
export const SUNSET_START = { x: 0, y: 0.2 } as const;
export const SUNSET_END = { x: 1, y: 0.8 } as const;

export interface PremiumTokens {
  isDark: boolean;
  /** A raised key's face, top to bottom. */
  key: readonly [string, string];
  /** Its edge: a lit top, a dark lip and a soft drop. */
  raised: string;
  /** The same key pushed in. */
  raisedPressed: string;
  /**
   * The same two, split: what falls outside the key (its drop), and what's
   * drawn on its face (the lit top, or the shade of being pushed in). Faces
   * are views of their own, laid over the key's colour, so the lit edge shows.
   */
  raisedDrop: string;
  raisedLip: string;
  pressedDrop: string;
  pressedLip: string;
  /** A field's focus: a teal rim inside it. */
  focusRim: string;
  /** A row standing up off a sheet (a saved leg). */
  rowFace: readonly [string, string];
  rowDrop: string;
  rowLip: string;
  /** A card's face, top to bottom, and its drop. */
  card: readonly [string, string];
  cardShadow: string;
  cardRim: string;
  /** Somewhere to type or pick: pressed into the surface. */
  well: string;
  wellBg: string;
  /** The pick that's on in a set of keys: pushed in further. */
  pressedIn: string;
  pressedInBg: string;
  /** A ringed key's face (dark in dark mode, light in light mode), its lit edge, pushed in, and its drop. */
  ringKey: readonly [string, string];
  ringKeyInset: string;
  ringKeyPressed: string;
  ringShadow: string;
  /** A tinted key (teal Save Leg, orange Cancel): a lit top over the tint. */
  tintEdge: string;
  /** What a ringed key's words read in, and its icons. */
  onKey: string;
  onKeySoft: string;
}

const DARK: PremiumTokens = {
  isDark: true,
  key: ['#232A46', '#191E35'],
  raised: 'inset 0px 1px 0px rgba(255,255,255,0.10), 0px 1px 0px rgba(0,0,0,0.6), 0px 4px 10px rgba(0,0,0,0.35)',
  raisedPressed: 'inset 0px 2px 4px rgba(0,0,0,0.6), 0px 1px 0px rgba(255,255,255,0.05)',
  raisedDrop: '0px 1px 0px rgba(0,0,0,0.6), 0px 4px 10px rgba(0,0,0,0.35)',
  raisedLip: 'inset 0px 1px 0px rgba(255,255,255,0.10)',
  pressedDrop: '0px 1px 0px rgba(255,255,255,0.05)',
  pressedLip: 'inset 0px 2px 4px rgba(0,0,0,0.6)',
  focusRim: 'rgba(0,178,169,0.6)',
  rowFace: ['#1C2240', '#161B2E'],
  rowDrop: '0px 1px 0px rgba(0,0,0,0.5), 0px 6px 14px rgba(0,0,0,0.3)',
  rowLip: 'inset 0px 1px 0px rgba(255,255,255,0.08)',
  card: ['#1C2240', '#161B2E'],
  cardShadow: '0px 14px 30px rgba(0,0,0,0.42)',
  cardRim: 'rgba(255,255,255,0.10)',
  well: 'inset 0px 2px 6px rgba(0,0,0,0.85), 0px 1px 0px rgba(255,255,255,0.06)',
  wellBg: '#0C1020',
  pressedIn: 'inset 0px 2px 5px rgba(0,0,0,0.8), inset 0px 0px 0px 0.5px rgba(0,0,0,0.5), 0px 1px 0px rgba(255,255,255,0.06)',
  pressedInBg: '#0A0E1A',
  ringKey: ['#232A46', '#191E35'],
  ringKeyInset: 'inset 0px 1px 0px rgba(255,255,255,0.12), inset 0px -1px 0px rgba(0,0,0,0.35)',
  ringKeyPressed: 'inset 0px 2px 5px rgba(0,0,0,0.6)',
  ringShadow: '0px 12px 26px rgba(0,0,0,0.45)',
  tintEdge: 'inset 0px 1px 0px rgba(255,255,255,0.10), 0px 1px 0px rgba(0,0,0,0.6), 0px 4px 10px rgba(0,0,0,0.3)',
  onKey: '#F1F5F9',
  onKeySoft: '#CBD5E1',
};

const LIGHT: PremiumTokens = {
  isDark: false,
  key: ['#FFFFFF', '#EEF2F7'],
  raised: 'inset 0px 1px 0px rgba(255,255,255,0.95), 0px 1px 0px rgba(15,23,42,0.08), 0px 3px 8px rgba(15,23,42,0.12)',
  raisedPressed: 'inset 0px 2px 4px rgba(15,23,42,0.16)',
  raisedDrop: '0px 1px 0px rgba(15,23,42,0.08), 0px 3px 8px rgba(15,23,42,0.12)',
  raisedLip: 'inset 0px 1px 0px rgba(255,255,255,0.95)',
  pressedDrop: '0px 1px 0px rgba(255,255,255,0.9)',
  pressedLip: 'inset 0px 2px 4px rgba(15,23,42,0.16)',
  focusRim: 'rgba(0,133,126,0.55)',
  rowFace: ['#FFFFFF', '#F7F9FC'],
  rowDrop: '0px 1px 0px rgba(15,23,42,0.06), 0px 4px 10px rgba(15,23,42,0.08)',
  rowLip: 'inset 0px 1px 0px rgba(255,255,255,0.95)',
  card: ['#FFFFFF', '#F7F9FC'],
  cardShadow: '0px 8px 20px rgba(15,23,42,0.10)',
  cardRim: 'rgba(255,255,255,0.9)',
  well: 'inset 0px 2px 4px rgba(15,23,42,0.14), 0px 1px 0px rgba(255,255,255,0.9)',
  wellBg: '#EDF1F6',
  pressedIn: 'inset 0px 2px 4px rgba(15,23,42,0.18), 0px 1px 0px rgba(255,255,255,0.9)',
  pressedInBg: '#E6EBF2',
  // A light key in the ring, as the raised keys are: white, lit along its top.
  ringKey: ['#FFFFFF', '#EEF2F7'],
  ringKeyInset: 'inset 0px 1px 0px rgba(255,255,255,0.95), inset 0px -1px 0px rgba(15,23,42,0.06)',
  ringKeyPressed: 'inset 0px 2px 4px rgba(15,23,42,0.18)',
  ringShadow: '0px 10px 22px rgba(15,23,42,0.22)',
  tintEdge: 'inset 0px 1px 0px rgba(255,255,255,0.7), 0px 1px 0px rgba(15,23,42,0.06), 0px 3px 8px rgba(15,23,42,0.10)',
  onKey: '#0F172A',
  onKeySoft: '#334155',
};

/** The premium look's surfaces, for the theme in use. */
export function usePremium(): PremiumTokens {
  const isDark = useIsDark();
  return useMemo(() => (isDark ? DARK : LIGHT), [isDark]);
}

export const PREMIUM_DARK = DARK;
export const PREMIUM_LIGHT = LIGHT;
