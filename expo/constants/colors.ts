export type ColorScheme = {
  background: string;
  backgroundLight: string;
  card: string;
  cardLight: string;
  border: string;

  gradientTeal: string;
  gradientFuschia: string;
  gradientOrange: string;

  win: string;
  winBg: string;
  loss: string;
  lossBg: string;
  push: string;
  pushBg: string;
  pending: string;
  pendingBg: string;

  chipActiveBg: string;

  textPrimary: string;
  textSecondary: string;
  textMuted: string;

  tabBar: string;
  tabBarBorder: string;
  tabInactive: string;
  tabActive: string;

  inputBg: string;
  inputBorder: string;
  inputText: string;
  placeholder: string;

  white: string;
  black: string;
};

export const DarkColors: ColorScheme = {
  background: '#0A0E1A',
  backgroundLight: '#111627',
  card: '#161B2E',
  cardLight: '#1C2240',
  border: '#232847',

  gradientTeal: '#00B2A9',
  gradientFuschia: '#EF426F',
  gradientOrange: '#FF8200',

  win: '#00B2A9',
  winBg: 'rgba(0, 178, 169, 0.12)',
  loss: '#EF426F',
  lossBg: 'rgba(239, 66, 111, 0.12)',
  push: '#FF8200',
  pushBg: 'rgba(255, 130, 0, 0.12)',
  pending: '#64748B',
  pendingBg: 'rgba(100, 116, 139, 0.12)',

  chipActiveBg: 'rgba(0, 178, 169, 0.14)',

  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  // Light enough to read at label size on a card (4.9:1); the slate it was came to 3.6:1.
  textMuted: '#7A8AA3',

  tabBar: '#0D1121',
  tabBarBorder: '#1A1F35',
  tabInactive: '#475569',
  tabActive: '#00B2A9',

  inputBg: '#161B2E',
  inputBorder: '#232847',
  inputText: '#F1F5F9',
  placeholder: '#475569',

  white: '#FFFFFF',
  black: '#000000',
};

export const LightColors: ColorScheme = {
  background: '#F8F9FA',
  backgroundLight: '#FFFFFF',
  card: '#FFFFFF',
  cardLight: '#F1F5F9',
  border: '#E2E8F0',

  gradientTeal: '#00B2A9',
  gradientFuschia: '#EF426F',
  gradientOrange: '#FF8200',

  win: '#00948C',
  winBg: 'rgba(0, 148, 140, 0.20)',
  loss: '#D63860',
  lossBg: 'rgba(214, 56, 96, 0.20)',
  push: '#D96B00',
  pushBg: 'rgba(217, 107, 0, 0.20)',
  pending: '#64748B',
  pendingBg: 'rgba(100, 116, 139, 0.20)',

  chipActiveBg: 'rgba(0, 148, 140, 0.14)',

  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',

  tabBar: '#FFFFFF',
  tabBarBorder: '#E2E8F0',
  tabInactive: '#94A3B8',
  tabActive: '#00B2A9',

  inputBg: '#F1F5F9',
  inputBorder: '#CBD5E1',
  inputText: '#0F172A',
  placeholder: '#94A3B8',

  white: '#FFFFFF',
  black: '#000000',
};

export const Colors = DarkColors;

export const LIGHT_GRADIENT_COLORS: [string, string, string] = ['#F8F9FA', '#FFFFFF', '#F1F5F9'];

export const Shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.10,
    shadowRadius: 10,
    elevation: 4,
  },
  subtle: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 5,
    elevation: 2,
  },
  button: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.10,
    shadowRadius: 7,
    elevation: 3,
  },
} as const;

export const DarkGlow = {
  shadowColor: '#FFFFFF',
  shadowOffset: { width: 0, height: 30 },
  shadowOpacity: 0.2,
  shadowRadius: 30,
} as const;

export const DarkShadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 16,
  },
  subtle: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 10,
  },
  button: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.55,
    shadowRadius: 14,
    elevation: 12,
  },
} as const;

export const DARK_CARD_BORDER = {
  borderTopWidth: 0.5 as number,
  borderTopColor: 'rgba(255,255,255,0.10)' as string,
  borderBottomWidth: 0.5 as number,
  borderBottomColor: 'rgba(0,0,0,0.55)' as string,
  borderLeftWidth: 0.5 as number,
  borderLeftColor: 'rgba(255,255,255,0.06)' as string,
  borderRightWidth: 0.5 as number,
  borderRightColor: 'rgba(0,0,0,0.35)' as string,
};

export default Colors;
