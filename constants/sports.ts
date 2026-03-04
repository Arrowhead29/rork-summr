export const SPORTS = [
  'Football',
  'Basketball',
  'Baseball',
  'Hockey',
  'Soccer',
  'Tennis',
  'Golf',
  'MMA',
  'Boxing',
  'Cricket',
  'Rugby',
  'Other',
] as const;

export const BET_TYPES = [
  'Moneyline',
  'Spread',
  'Over/Under',
  'Prop',
  'Futures',
  'Parlay',
  'Teaser',
  'Live Bet',
  'Other',
] as const;

export const SPORTSBOOKS = [
  'DraftKings',
  'FanDuel',
  'BetMGM',
  'Caesars',
  'PointsBet',
  'BetRivers',
  'Barstool',
  'Bet365',
  'Bovada',
  'Other',
] as const;

export const SPORT_EMOJIS: Record<string, string> = {
  Football: '🏈',
  Basketball: '🏀',
  Baseball: '⚾',
  Hockey: '🏒',
  Soccer: '⚽',
  Tennis: '🎾',
  Golf: '⛳',
  MMA: '🥊',
  Boxing: '🥊',
  Cricket: '🏏',
  Rugby: '🏉',
  Other: '🎯',
};
