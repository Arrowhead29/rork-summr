import type { BetDraft, Promo } from '@/types/bet';
import { formatFigure } from '@/utils/calculations';

/**
 * Whether a promo is saved for later. A promo marked used before Saved for
 * Later took that section's place is in it too, rather than lost: one swipe
 * left clears it.
 */
export function isSavedPromo(promo: Promo): boolean {
  return !!(promo.saved ?? promo.used);
}

/** A promo in a few words, for an Undo: "DraftKings 30%". */
export function promoLabel(promo: Promo): string {
  return promo.percentage > 0 ? `${promo.sportsbook} ${formatFigure(promo.percentage)}%` : promo.sportsbook;
}

/**
 * A bet started from a promo: its book and leagues, its boost as a note —
 * "30% Boost" — and a free bet if it's a free one.
 */
export function promoDraft(promo: Pick<Promo, 'sportsbook' | 'leagues' | 'percentage' | 'free'>): BetDraft {
  return {
    sportsbook: promo.sportsbook,
    leagues: [...promo.leagues],
    note: promo.percentage > 0 ? `${formatFigure(promo.percentage)}% Boost` : undefined,
    free: !!promo.free,
  };
}

/** Back where it was in the list, after a clear is undone. */
export function insertPromo(promos: readonly Promo[], promo: Promo, index: number): Promo[] {
  if (promos.some(p => p.id === promo.id)) return [...promos];
  const at = Math.min(Math.max(index, 0), promos.length);
  return [...promos.slice(0, at), promo, ...promos.slice(at)];
}
