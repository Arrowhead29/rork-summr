import { Bet, BetResult, ParlayLeg } from '@/types/bet';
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
  player: 'player',
  bettype: 'betType',
  bet_type: 'betType',
  type: 'betType',
  odds: 'odds',
  stake: 'amount',
  stakeamount: 'amount',
  stake_amount: 'amount',
  wager: 'amount',
  amount: 'amount',
  result: 'status',
  outcome: 'status',
  status: 'status',
  sportsbook: 'sportsbook',
  book: 'sportsbook',
  freebet: 'isFreeBet',
  freebetamount: 'freeBetAmount',
  free_bet_amount: 'freeBetAmount',
  bonusamount: 'freeBetAmount',
  free_bet: 'isFreeBet',
  isfreebet: 'isFreeBet',
  parlay: 'isParlay',
  isparlay: 'isParlay',
  parlaylegs: 'parlayLegs',
  legs: 'parlayLegs',
  note: 'note',
  notes: 'note',
  date: 'date',
  placedat: 'date',
  placed_at: 'date',
  dateplace: 'date',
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

/**
 * Parlay legs live in one cell as `Team~BetType~status`, legs separated by
 * ` | `. Readable and editable in a spreadsheet, and lossless both ways — an
 * imported bet comes out in the same shape as one entered in the app.
 */
function parseLegs(value: string): ParlayLeg[] {
  if (!value.trim()) return [];
  return value
    .split('|')
    .map(chunk => chunk.trim())
    .filter(chunk => chunk.length > 0)
    .map(chunk => {
      const [team = '', betType = '', status = ''] = chunk.split('~').map(p => p.trim());
      return {
        id: generateId(),
        team,
        betType,
        status: parseResult(status),
      };
    });
}

// `value` is whatever the row held for that column, which is undefined when the
// CSV has no date header at all — so this tolerates that rather than assuming.
function parseDate(value: string | undefined): string {
  const raw = (value ?? '').trim();
  if (!raw) return new Date().toISOString();
  try {
    // A bare YYYY-MM-DD is parsed as UTC midnight per the spec, which lands on
    // the previous calendar day anywhere west of Greenwich — so an imported bet
    // would show up a day early everywhere in the app. Build those from the
    // parts instead, at local noon so a DST shift can't tip them over a
    // midnight boundary either. Anything carrying a time is a real instant and
    // parses normally.
    const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (dayOnly) {
      const [, y, m, d] = dayOnly;
      return new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0, 0).toISOString();
    }
    const slashed = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
    if (slashed) {
      const [, m, d, y] = slashed;
      return new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0, 0).toISOString();
    }
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) return parsed.toISOString();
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
  if (!mappedFields.includes('amount')) {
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

    if (!row.sport || !row.amount || !row.odds) {
      errors.push(`Row ${i}: missing required fields (sport, stake, or odds)`);
      continue;
    }

    const amount = parseFloat(sanitizeNumeric(row.amount));
    if (isNaN(amount) || amount <= 0) {
      errors.push(`Row ${i}: invalid stake amount "${row.amount}"`);
      continue;
    }

    const legs = parseLegs(row.parlayLegs ?? '');
    const status = row.status ? parseResult(row.status) : 'pending';
    const toWin = calculateToWin(row.odds, amount);

    bets.push({
      sport: row.sport,
      betType: row.betType || 'Other',
      odds: row.odds,
      amount,
      toWin,
      status,
      team: row.team || null,
      player: row.player || null,
      league: row.league || null,
      sportsbook: row.sportsbook || null,
      note: row.note || null,
      isFreeBet: row.isFreeBet ? parseBool(row.isFreeBet) : false,
      freeBetAmount: row.freeBetAmount
        ? Math.max(0, Math.min(parseFloat(sanitizeNumeric(row.freeBetAmount)) || 0, amount))
        : (row.isFreeBet && parseBool(row.isFreeBet) ? amount : 0),
      // Derived from the legs, never from a column, so the invariant holds no
      // matter where the row came from.
      isParlay: legs.length > 1,
      parlayLegs: legs.length > 1 ? legs : null,
      date: parseDate(row.date),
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

/** Wraps a field in quotes only when it needs them, doubling any inner quote. */
function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Bets as CSV, using the same column names the importer recognises so a file
 * exported here can be edited in a spreadsheet and imported straight back.
 * The date is written as a local YYYY-MM-DD, which is what parseDate expects.
 */
export function betsToCSV(bets: Bet[]): string {
  const header = 'date,sport,league,team,player,betType,odds,amount,status,sportsbook,isParlay,parlayLegs,isFreeBet,freeBetAmount,note';
  const rows = bets.map(b => {
    const d = new Date(b.date);
    const day = isNaN(d.getTime())
      ? ''
      : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // Legs get their own column in the format parseLegs reads back, so a bet
    // survives a round trip intact instead of being flattened into the note.
    const legs = b.parlayLegs?.length
      ? b.parlayLegs.map(l => `${l.team}~${l.betType}~${l.status}`).join(' | ')
      : '';
    return [
      day, b.sport, b.league, b.team, b.player, b.betType, b.odds,
      b.amount, b.status, b.sportsbook, b.isParlay, legs, b.isFreeBet, b.freeBetAmount ?? 0, b.note,
    ].map(csvCell).join(',');
  });
  return [header, ...rows].join('\n');
}

export function generateSampleCSV(): string {
  return `date,sport,league,team,betType,odds,amount,status,sportsbook,parlayLegs,isFreeBet,freeBetAmount,note
2024-01-15,Football,NFL,Chiefs,Spread,-110,50,win,DraftKings,,false,0,
2024-01-16,Basketball,NBA,Lakers,Moneyline,+150,25,loss,FanDuel,,true,25,
2024-01-17,Football,NFL,,Parlay,+260,20,win,FanDuel,Chiefs~-3.5~win | Bills~ML~win,false,0,
2024-01-18,Soccer,EPL,,Over/Under,-120,100,pending,BetMGM,,false,0,Over 2.5 goals`;
}
