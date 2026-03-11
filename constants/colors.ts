export const Colors = {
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

  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',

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
} as const;

export const Shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 8,
  },
  subtle: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 7,
    elevation: 4,
  },
  button: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 9,
    elevation: 6,
  },
} as const;

export default Colors;
