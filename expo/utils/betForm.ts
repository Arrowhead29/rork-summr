/**
 * What a bet can't be saved without: a league, the line, what's wagered and
 * what it would win. Add Bet and Edit Bet both check the same four, mark
 * whichever is missing on its field, and name them over the save key.
 */
export type MissingField = 'league' | 'line' | 'wager' | 'toWin';

const NAMES: Record<MissingField, string> = {
  league: 'a league',
  line: 'the line',
  wager: 'the wager',
  toWin: 'what it wins',
};

/** The fields still to be filled in, in the order they sit on the form. */
export function missingFields(form: { leagues: number; line: string; wager: string; toWin: string }): MissingField[] {
  const lacks: MissingField[] = [];
  if (form.leagues === 0) lacks.push('league');
  if (!form.line.trim()) lacks.push('line');
  if (!(parseFloat(form.wager) > 0)) lacks.push('wager');
  if (!(parseFloat(form.toWin) > 0)) lacks.push('toWin');
  return lacks;
}

/** "Still needed: a league, the wager." */
export function stillNeeded(lacks: MissingField[]): string {
  return `Still needed: ${lacks.map(l => NAMES[l]).join(', ')}.`;
}
