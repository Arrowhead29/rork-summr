import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Where a screen's content goes across the window, for every size the app's
 * window can be: an iPhone; the iPhone Duo folded (the cover screen, a phone's
 * width) or open (the inner screen, about 950pt across with the fold down the
 * middle); a phone on its side; Split View.
 *
 * On a phone it's one column, 16pt in from each edge, as the app's always been.
 * Wider, the column stops growing at COLUMN_MAX and sits in the middle. Wide
 * enough for two columns of at least PANE_MIN, it's two panes, one either side
 * of the middle with FOLD_GAP between them, so on the open Duo nothing is laid
 * across the fold.
 *
 * It follows the window as it changes (folding, unfolding, turning, Split View),
 * so nothing here may be worked out once and kept.
 */

/** A phone's column and a little more: past this a screen's content stops growing. */
export const COLUMN_MAX = 560;
/** Between the two panes: the Duo's fold, about 40pt, and a little either side. */
export const FOLD_GAP = 48;
/** Panes narrower than this and the screen stays one column. */
export const PANE_MIN = 340;
/** In from the window's edge (past any notch). */
export const EDGE = 16;

export interface Panes {
  /** Two panes side by side, the fold between them. */
  two: boolean;
  /** How wide content is laid out: one pane, or the one column. */
  colW: number;
  /** The left edge of the left pane, or of the one column. */
  leftX: number;
  /** The left edge of the right pane (the same as leftX in one column). */
  rightX: number;
  /** The window's width. */
  width: number;
}

export function panesFor(width: number, insetLeft = 0, insetRight = 0): Panes {
  const half = width / 2;
  // Two panes sit evenly about the middle, so both keep clear of the edge on the deeper side.
  const paneW = Math.min(COLUMN_MAX, Math.floor(half - FOLD_GAP / 2 - Math.max(insetLeft, insetRight) - EDGE));
  if (paneW >= PANE_MIN) {
    return {
      two: true,
      colW: paneW,
      leftX: Math.round(half - FOLD_GAP / 2 - paneW),
      rightX: Math.round(half + FOLD_GAP / 2),
      width,
    };
  }
  const room = width - insetLeft - insetRight;
  const colW = Math.max(0, Math.min(COLUMN_MAX, Math.floor(room - EDGE * 2)));
  const leftX = Math.round(insetLeft + (room - colW) / 2);
  return { two: false, colW, leftX, rightX: leftX, width };
}

export function usePanes(): Panes {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return panesFor(width, insets.left, insets.right);
}

/**
 * Where a sheet comes up: over the right pane when there are two (so what it
 * was opened from stays in view on the left), otherwise over the column. It
 * keeps the 16pt either side the content has, so on a phone it's the full width.
 */
export function sheetFrame(p: Panes): { left: number; width: number } {
  const x = (p.two ? p.rightX : p.leftX) - EDGE;
  const left = Math.max(0, x);
  return { left, width: Math.min(p.width - left, p.colW + EDGE * 2 + (x - left)) };
}
