import type { CustomLeague } from '@/constants/sports';
import type { AnimationStyle } from '@/constants/motion';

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
  /**
   * How much of `amount` came from a free or bonus bet. 0 for an ordinary
   * wager, equal to `amount` for a fully free one, and anything between for a
   * stake that mixed cash with a promo. Only the cash part is ever at risk.
   */
  freeBetAmount: number;
  date: string;
  createdAt: string;
  updatedAt: string;
}

/** Listed in tab-bar order, which is the order the picker shows them in. */
export type DefaultTab = 'dashboard' | 'bets' | 'promos' | 'stats';

export interface AppSettings {
  trackingMode: TrackingMode;
  unitSize: number;
  themePreference: ThemePreference;
  onboardingComplete: boolean;
  enabledLeagues: string[];
  /** Leagues the user typed in themselves, each filed under a sport. */
  customLeagues: CustomLeague[];
  enabledSportsbooks: string[];
  /** Sportsbooks the user typed in themselves; always offered in the pickers. */
  customSportsbooks: string[];
  defaultTab: DefaultTab;
  privacyMode: boolean;
  /** How things move: Settings > Animation. */
  animationStyle: AnimationStyle;
  /** On Bets, each day lists its open bets over its settled ones: Settings > Open Bets First. */
  openBetsFirst: boolean;
}

/** A bet to start from: what Add Bet opens with already filled in. */
export interface BetDraft {
  /** Placed on this day (ISO). */
  date?: string;
  sportsbook?: string;
  leagues?: string[];
  /** Its notes to start with: "30% Boost". */
  note?: string;
  /** The whole stake a free bet. */
  free?: boolean;
  /** Opened to read a slip: the picker for its screenshot comes straight up (the Scan Slip quick action). */
  scan?: boolean;
}

export interface Promo {
  id: string;
  /**
   * Saved for later: off the board and down in its own section, until it's
   * swiped back. Optional, so promos saved before this existed read as on the
   * board.
   */
  saved?: boolean;
  /**
   * What Saved for Later replaced: once set for a promo whose bet was placed.
   * Still read, so one marked used turns up saved for later rather than lost
   * (see isSavedPromo); cleared the first time the promo's saved or unsaved.
   */
  used?: boolean;
  /** For a live bet: a LIVE tag on its card. */
  live?: boolean;
  /** A free bet: a FREE tag on its card. */
  free?: boolean;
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
  onboardingComplete: false,
  enabledLeagues: ['NFL', 'NCAAF', 'NBA', 'NCAAM', 'MLB', 'WBC', 'NHL'],
  customLeagues: [],
  customSportsbooks: [],
  enabledSportsbooks: ['bet365', 'BetMGM', 'Caesars', 'DraftKings', 'DraftKings P6', 'Fanatics', 'FanDuel', 'PrizePicks', 'theScore Bet'],
  defaultTab: 'dashboard',
  privacyMode: false,
  animationStyle: 'jelly',
  openBetsFirst: false,
};
