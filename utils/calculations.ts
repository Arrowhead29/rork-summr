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

export function getProfitOverTime(bets: Bet[]): { date: string; cumProfit: number }[] {
  const sorted = bets
    .filter(b => b.status !== 'pending')
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (sorted.length === 0) return [];

  const dayMap = new Map<string, number>();
  let cumProfit = 0;
  sorted.forEach(b => {
    cumProfit += b.profit;
    const dateKey = b.date.split('T')[0];
    dayMap.set(dateKey, cumProfit);
  });

  return Array.from(dayMap.entries()).map(([date, profit]) => ({ date, cumProfit: profit }));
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
  return sign + '(amount: number): string {
  return '$' + Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
 + formatted;
}

export function formatCurrencyAbs(amount: number): string {
  return '$' + Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
 + formatted;
}

export function formatCurrencyAbs(amount: number): string {
  return '$' + Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
 + formatted;
}

export function formatCurrencyAbs(amount: number): string {
  return '$' + Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
