import { Bet, BetResult } from '@/types/bet';
import { calculateToWin, calculateProfit, generateId } from '@/utils/calculations';

interface CSVParseResult {
  bets: Omit<Bet, 'id' | 'profit' | 'createdAt' | 'updatedAt'>[];
  errors: string[];
  totalRows: number;
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

const HEADER_MAP: Record<string, string> = {
  sport: 'sport',
  league: 'league',
  team: 'team',
  bettype: 'betType',
  bet_type: 'betType',
  type: 'betType',
  odds: 'odds',
  stake: 'stakeAmount',
  stakeamount: 'stakeAmount',
  stake_amount: 'stakeAmount',
  wager: 'stakeAmount',
  amount: 'stakeAmount',
  result: 'result',
  outcome: 'result',
  status: 'result',
  sportsbook: 'sportsbook',
  book: 'sportsbook',
  freebet: 'isFreeBet',
  free_bet: 'isFreeBet',
  isfreebet: 'isFreeBet',
  parlay: 'isParlay',
  isparlay: 'isParlay',
  note: 'note',
  notes: 'note',
  date: 'placedAt',
  placedat: 'placedAt',
  placed_at: 'placedAt',
  dateplace: 'placedAt',
};

function mapHeaders(headers: string[]): Record<number, string> {
  const mapping: Record<number, string> = {};
  headers.forEach((h, i) => {
    const normalized = normalizeHeader(h);
    const mapped = HEADER_MAP[normalized];
    if (mapped) {
      mapping[i] = mapped;
    }
  });
  return mapping;
}

function parseResult(value: string): BetResult {
  const lower = value.toLowerCase().trim();
  if (lower === 'w' || lower === 'win' || lower === 'won') return 'win';
  if (lower === 'l' || lower === 'loss' || lower === 'lost' || lower === 'lose') return 'loss';
  if (lower === 'p' || lower === 'push' || lower === 'draw' || lower === 'tie') return 'push';
  return 'pending';
}

function sanitizeNumeric(value: string): string {
  return value.replace(/[$,\s]/g, '');
}

function parseBool(value: string): boolean {
  const lower = value.toLowerCase().trim();
  return lower === 'true' || lower === 'yes' || lower === '1' || lower === 'y';
}

function parseDate(value: string): string {
  if (!value) return new Date().toISOString();
  try {
    const d = new Date(value);
    if (!isNaN(d.getTime())) return d.toISOString();
  } catch {
    // fall through
  }
  return new Date().toISOString();
}

export function parseCSV(csvText: string): CSVParseResult {
  const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
  const errors: string[] = [];

  if (lines.length < 2) {
    return { bets: [], errors: ['CSV must have a header row and at least one data row'], totalRows: 0 };
  }

  const headers = parseCSVLine(lines[0]);
  const headerMap = mapHeaders(headers);

  const mappedFields = Object.values(headerMap);
  if (!mappedFields.includes('sport')) {
    errors.push('Missing required column: sport');
  }
  if (!mappedFields.includes('stakeAmount')) {
    errors.push('Missing required column: stake/amount');
  }
  if (!mappedFields.includes('odds')) {
    errors.push('Missing required column: odds');
  }

  if (errors.length > 0) {
    return { bets: [], errors, totalRows: lines.length - 1 };
  }

  const bets: Omit<Bet, 'id' | 'profit' | 'createdAt' | 'updatedAt'>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    const row: Record<string, string> = {};

    Object.entries(headerMap).forEach(([colIndex, field]) => {
      row[field] = values[parseInt(colIndex)] ?? '';
    });

    if (!row.sport || !row.stakeAmount || !row.odds) {
      errors.push(`Row ${i}: missing required fields (sport, stake, or odds)`);
      continue;
    }

    const stakeAmount = parseFloat(sanitizeNumeric(row.stakeAmount));
    if (isNaN(stakeAmount) || stakeAmount <= 0) {
      errors.push(`Row ${i}: invalid stake amount "${row.stakeAmount}"`);
      continue;
    }

    const result = row.result ? parseResult(row.result) : 'pending';

    const toWin = calculateToWin(row.odds, stakeAmount);
    bets.push({
      sport: row.sport,
      betType: row.betType || 'Other',
      odds: row.odds,
      stakeAmount,
      toWin,
      result,
      team: row.team || null,
      league: row.league || null,
      sportsbook: row.sportsbook || null,
      note: row.note || null,
      isFreeBet: row.isFreeBet ? parseBool(row.isFreeBet) : false,
      isParlay: row.isParlay ? parseBool(row.isParlay) : false,
      parlayLegs: null,
      placedAt: parseDate(row.placedAt),
    });
  }

  return { bets, errors, totalRows: lines.length - 1 };
}

export function convertParsedBetsToFull(
  parsedBets: Omit<Bet, 'id' | 'profit' | 'createdAt' | 'updatedAt'>[]
): Bet[] {
  const now = new Date().toISOString();
  return parsedBets.map(betData => {
    const profit = calculateProfit(betData);
    return {
      ...betData,
      id: generateId(),
      profit,
      createdAt: now,
      updatedAt: now,
    };
  });
}

export function generateSampleCSV(): string {
  return `sport,betType,odds,stake,result,team,league,sportsbook,note,isFreeBet,date
Football,Spread,-110,50,win,Chiefs,NFL,DraftKings,,false,2024-01-15
Basketball,Moneyline,+150,25,loss,Lakers,NBA,FanDuel,,false,2024-01-16
Soccer,Over/Under,-120,100,pending,,EPL,BetMGM,Over 2.5 goals,false,2024-01-17`;
}
