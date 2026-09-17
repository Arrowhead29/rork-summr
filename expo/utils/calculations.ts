import { Bet } from '@/types/bet';

export function calculateToWin(odds: string, stake: number): number {
  const numOdds = parseInt(odds, 10);
  if (isNaN(numOdds)) return 0;

  if (numOdds > 0) {
    return (stake * numOdds) / 100;
  } else {
    return (stake * 100) / Math.abs(numOdds);
  }
}

export function calculateProfit(bet: Partial<Bet>): number {
  const { amount = 0, status = 'pending', isFreeBet = false, toWin = 0 } = bet;

  switch (status) {
    case 'win':
      return toWin;
    case 'loss':
      return isFreeBet ? 0 : -amount;
    case 'push':
      return 0;
    case 'pending':
    default:
      return 0;
  }
}

export function calculateTotalProfit(bets: Bet[]): number {
  return bets.reduce((sum, bet) => sum + bet.profit, 0);
}

export function calculateROI(bets: Bet[]): number {
  const settledBets = bets.filter(b => b.status !== 'pending');
  const totalRealStake = settledBets
    .filter(b => !b.isFreeBet)
    .reduce((sum, b) => sum + b.amount, 0);

  if (totalRealStake === 0) return 0;

  const totalProfit = settledBets.reduce((sum, b) => sum + b.profit, 0);
  return (totalProfit / totalRealStake) * 100;
}

export function calculateWinRate(bets: Bet[]): number {
  const settled = bets.filter(b => b.status !== 'pending');
  if (settled.length === 0) return 0;
  const wins = settled.filter(b => b.status === 'win').length;
  return (wins / settled.length) * 100;
}

export function getProfitBySport(bets: Bet[]): { sport: string; profit: number }[] {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      map.set(b.sport, (map.get(b.sport) ?? 0) + b.profit);
    });
  return Array.from(map.entries())
    .map(([sport, profit]) => ({ sport, profit }))
    .sort((a, b) => b.profit - a.profit);
}

export function getProfitBySportsbook(bets: Bet[]): { sportsbook: string; profit: number }[] {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending' && b.sportsbook)
    .forEach(b => {
      map.set(b.sportsbook!, (map.get(b.sportsbook!) ?? 0) + b.profit);
    });
  return Array.from(map.entries())
    .map(([sportsbook, profit]) => ({ sportsbook, profit }))
    .sort((a, b) => b.profit - a.profit);
}

export function getBetTypeDistribution(bets: Bet[]): { label: string; count: number }[] {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      map.set(b.betType, (map.get(b.betType) ?? 0) + 1);
    });
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export function getSportDistribution(bets: Bet[]): { label: string; count: number }[] {
  const map = new Map<string, number>();
  bets.forEach(b => {
    const sport = b.sport || 'Other';
    map.set(sport, (map.get(sport) ?? 0) + 1);
  });
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export function getSportsbookDistribution(bets: Bet[]): { label: string; count: number }[] {
  const map = new Map<string, number>();
  bets.forEach(b => {
    const sb = b.sportsbook || 'Other';
    map.set(sb, (map.get(sb) ?? 0) + 1);
  });
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export function getLeagueDistribution(bets: Bet[]): { label: string; count: number }[] {
  const map = new Map<string, number>();
  bets
    .forEach(b => {
      const league = b.league || b.sport || 'Other';
      map.set(league, (map.get(league) ?? 0) + 1);
    });
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * The app's canonical "which calendar day is this bet on" key, in the user's own
 * timezone. Bets are stored as ISO strings, so slicing the string instead would
 * give the UTC day — west of Greenwich an evening bet would file under tomorrow.
 */
export function toLocalDayKey(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) {
    const part = dateStr.split('T')[0];
    return part.includes(' ') ? part.split(' ')[0] : part;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Inverse of toLocalDayKey. Built from the parts rather than `new Date(key)`,
 * because that parses a bare YYYY-MM-DD as UTC midnight and renders as the
 * previous day anywhere with a negative offset.
 */
export function parseLocalDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function getProfitOverTime(bets: Bet[]): { date: string; cumProfit: number }[] {
  const sorted = bets
    .filter(b => b.status !== 'pending')
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (sorted.length === 0) return [];

  const dayMap = new Map<string, number>();
  let cumProfit = 0;
  sorted.forEach(b => {
    cumProfit += b.profit;
    dayMap.set(toLocalDayKey(b.date), cumProfit);
  });

  return Array.from(dayMap.entries()).map(([date, profit]) => ({ date, cumProfit: profit }));
}

export interface DistributionSlice {
  label: string;
  count: number;
  staked: number;
  profit: number;
}

/**
 * Per-category activity for the distribution donuts. Unlike getBreakdown this
 * counts pending bets too — the question is where the action goes, not how it
 * settled — so `staked` is money currently at risk and `profit` only reflects
 * the bets that have actually resolved.
 */
export function getDistribution(bets: Bet[], pick: (b: Bet) => string): DistributionSlice[] {
  const map = new Map<string, DistributionSlice>();
  bets.forEach(b => {
    const label = pick(b) || 'Other';
    let slice = map.get(label);
    if (!slice) {
      slice = { label, count: 0, staked: 0, profit: 0 };
      map.set(label, slice);
    }
    slice.count += 1;
    if (!b.isFreeBet) slice.staked += b.amount;
    if (b.status !== 'pending') slice.profit += b.profit;
  });
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export interface BreakdownStat {
  key: string;
  profit: number;
  wins: number;
  losses: number;
  pushes: number;
  settled: number;
  staked: number;
}

/**
 * Per-category totals for the breakdown charts: profit plus the record, count
 * and stake behind it, so a bar can explain itself when tapped. Staked excludes
 * free bets, matching how the rest of the app reports risk.
 */
export function getBreakdown(bets: Bet[], pick: (b: Bet) => string): BreakdownStat[] {
  const map = new Map<string, BreakdownStat>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      const key = pick(b) || 'Other';
      let stat = map.get(key);
      if (!stat) {
        stat = { key, profit: 0, wins: 0, losses: 0, pushes: 0, settled: 0, staked: 0 };
        map.set(key, stat);
      }
      stat.profit += b.profit;
      stat.settled += 1;
      if (!b.isFreeBet) stat.staked += b.amount;
      if (b.status === 'win') stat.wins += 1;
      else if (b.status === 'loss') stat.losses += 1;
      else stat.pushes += 1;
    });
  return Array.from(map.values()).sort((a, b) => b.profit - a.profit);
}

export function getProfitByLeague(bets: Bet[]): { league: string; profit: number }[] {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      const league = b.league || b.sport || 'Other';
      map.set(league, (map.get(league) ?? 0) + b.profit);
    });
  return Array.from(map.entries())
    .map(([league, profit]) => ({ league, profit }))
    .sort((a, b) => b.profit - a.profit);
}

export function getTodayProfit(bets: Bet[]): number {
  const todayStr = new Date().toDateString();
  return bets
    .filter(b => b.status !== 'pending' && new Date(b.date).toDateString() === todayStr)
    .reduce((sum, b) => sum + b.profit, 0);
}

export function getOpenWagers(bets: Bet[]): number {
  return bets
    .filter(b => b.status === 'pending' && !b.isFreeBet)
    .reduce((sum, b) => sum + b.amount, 0);
}

export function getPotentialPayout(bets: Bet[]): number {
  return bets
    .filter(b => b.status === 'pending')
    .reduce((sum, b) => sum + b.toWin, 0);
}

export function calculateOddsFromStakeAndToWin(stake: number, toWin: number): string {
  if (stake <= 0 || toWin <= 0) return '';
  if (toWin >= stake) {
    const odds = Math.round((toWin / stake) * 100);
    return '+' + odds;
  } else {
    const odds = Math.round((stake / toWin) * 100);
    return '-' + odds;
  }
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

export function formatCurrency(amount: number): string {
  if (amount === 0) {
    return '$0.00';
  }
  const sign = amount > 0 ? '+' : '-';
  const formatted = Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sign + '$' + formatted;
}

export function formatCurrencyAbs(amount: number): string {
  const abs = Math.abs(amount);
  const isWhole = abs % 1 === 0;
  const formatted = isWhole
    ? abs.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
    : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return '$' + formatted;
}

export function formatUnits(amount: number, unitSize: number): string {
  if (unitSize === 0) return '0u';
  const units = amount / unitSize;
  if (units === 0) return '0.00u';
  const sign = units > 0 ? '+' : '';
  return sign + units.toFixed(2) + 'u';
}

export function formatOdds(odds: string): string {
  const num = parseInt(odds, 10);
  if (isNaN(num)) return odds;
  return num > 0 ? '+' + num : '' + num;
}
