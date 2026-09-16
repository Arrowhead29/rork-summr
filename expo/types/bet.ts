export type BetResult = 'pending' | 'win' | 'loss' | 'push';

export type TrackingMode = 'dollars' | 'units';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface ParlayLeg {
  id: string;
  team: string;
  betType: string;
  status: BetResult;
}

export interface Bet {
  id: string;
  sport: string;
  league: string | null;
  team: string | null;
  player: string | null;
  betType: string;
  odds: string;
  amount: number;
  toWin: number;
  profit: number;
  status: BetResult;
  sportsbook: string | null;
  isParlay: boolean;
  parlayLegs: ParlayLeg[] | null;
  note: string | null;
  isFreeBet: boolean;
  date: string;
  createdAt: string;
  updatedAt: string;
}

export type DefaultTab = 'dashboard' | 'bets';

export interface AppSettings {
  trackingMode: TrackingMode;
  unitSize: number;
  themePreference: ThemePreference;
  hasLifetimeUnlock: boolean;
  subscriptionActive: boolean;
  onboardingComplete: boolean;
  enabledLeagues: string[];
  enabledSportsbooks: string[];
  defaultTab: DefaultTab;
  privacyMode: boolean;
}

export interface Promo {
  id: string;
  sportsbook: string;
  leagues: string[];
  percentage: number;
  maxBet: number;
  details: string;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  trackingMode: 'dollars',
  unitSize: 25,
  themePreference: 'system',
  hasLifetimeUnlock: false,
  subscriptionActive: false,
  onboardingComplete: false,
  enabledLeagues: ['NFL', 'NCAAF', 'NBA', 'NCAAM', 'MLB', 'WBC', 'NHL'],
  enabledSportsbooks: ['bet365', 'BetMGM', 'Caesars', 'DraftKings', 'DraftKings P6', 'Fanatics', 'FanDuel', 'PrizePicks', 'theScore Bet'],
  defaultTab: 'dashboard',
  privacyMode: false,
};
