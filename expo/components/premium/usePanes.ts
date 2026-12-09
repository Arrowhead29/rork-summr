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
/**
 * The right pane, beside the tab rail, may come out narrower: down to this (an
 * older, smaller iPhone's column), so the open Duo keeps its two panes whatever
 * room the rail and the screen's edge take.
 */
export const RIGHT_PANE_MIN = 300;
/** In from the window's edge (past any notch). */
export const EDGE = 16;
/**
 * The tabs at the side: a slim rail down the right-hand edge. On the iPhone Duo
 * held sideways iOS keeps a column there for the time and battery (it's the
 * window's right-hand safe area), and the rail goes in that column, below them,
 * as Netflix's does, taking no room from the screen. Where there's no such
 * column, it's this wide.
 */
export const RAIL_W = 64;
/** A tab in the rail: a square, its icon alone. */
export const RAIL_KEY = 42;
/** Round the tabs, inside the rail's capsule. */
export const RAIL_PAD = 3;
/** The + over the capsule. */
export const RAIL_ADD = 46;
/** Between the + and the capsule. */
export const RAIL_GAP = 12;
/** Under the capsule, to the window's bottom edge. */
export const RAIL_BOTTOM = 18;
/** Where, up from the window's bottom edge, the middle of the rail's + is. */
export const RAIL_ADD_MIDDLE = RAIL_BOTTOM + RAIL_PAD * 2 + RAIL_KEY * 4 + RAIL_GAP + RAIL_ADD / 2;

/** How wide the rail is: the column iOS keeps down the right-hand side, or RAIL_W. */
export function railWidth(insetRight: number): number {
  return Math.max(RAIL_W, Math.round(insetRight));
}

/**
 * Whether the tabs run down the side rather than along the bottom. Apple's
 * guidance for the iPhone Duo puts tab bars and toolbars at the side on the
 * cover screen, which is short, and on the open Duo held sideways, where a bar
 * along the bottom would cross the fold; only the open Duo held upright keeps
 * them along the bottom. So: any window wider than it's tall (the open Duo, a
 * phone on its side), and the cover screen, a phone's width but much squatter
 * than a phone. An ordinary iPhone held upright keeps the bar at the bottom.
 */
export function sideBarsFor(width: number, height: number): boolean {
  if (width > height) return true;
  return width < 600 && height / width < 1.6;
}

export function useSideBars(): boolean {
  const { width, height } = useWindowDimensions();
  return sideBarsFor(width, height);
}

export interface Panes {
  /** Two panes side by side, the fold between them. */
  two: boolean;
  /** How wide the left pane is, or the one column. */
  leftW: number;
  /**
   * How wide the right pane is, or the one column. With the tabs down the
   * right-hand side it's the narrower one: the left pane is the wide one, as
   * in Notes and Mail.
   */
  rightW: number;
  /** The left edge of the left pane, or of the one column. */
  leftX: number;
  /** The left edge of the right pane (the same as leftX in one column). */
  rightX: number;
  /** The window's width. */
  width: number;
  /** How much of the window's right-hand side the tab rail takes (0 with the tabs at the bottom). */
  rail: number;
}

/**
 * `rail` is how much of the right-hand side the tab rail takes, notch and all;
 * the content stops short of it. The panes still sit either side of the middle
 * of the window, where the fold is, so the right one comes out narrower.
 */
export function panesFor(width: number, insetLeft = 0, insetRight = 0, rail = 0): Panes {
  const half = width / 2;
  const leftEdge = insetLeft + EDGE;
  const rightEdge = width - Math.max(insetRight, rail) - EDGE;
  const leftW = Math.min(COLUMN_MAX, Math.floor(half - FOLD_GAP / 2 - leftEdge));
  const rightX = Math.round(half + FOLD_GAP / 2);
  const rightW = Math.min(COLUMN_MAX, Math.floor(rightEdge - rightX));
  if (leftW >= PANE_MIN && rightW >= RIGHT_PANE_MIN) {
    return { two: true, leftW, rightW, leftX: Math.round(half - FOLD_GAP / 2 - leftW), rightX, width, rail };
  }
  const room = rightEdge - leftEdge;
  const colW = Math.max(0, Math.min(COLUMN_MAX, Math.floor(room)));
  const leftX = Math.round(leftEdge + (room - colW) / 2);
  return { two: false, leftW: colW, rightW: colW, leftX, rightX: leftX, width, rail };
}

export function usePanes(): Panes {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const rail = sideBarsFor(width, height) ? railWidth(insets.right) : 0;
  return panesFor(width, insets.left, insets.right, rail);
}

/** A pane's box, reaching EDGE past the content either side, for whatever's laid in it. */
export function paneBox(p: Panes, side: 'left' | 'right'): { left: number; width: number } {
  return side === 'left' || !p.two
    ? { left: p.leftX - EDGE, width: p.leftW + EDGE * 2 }
    : { left: p.rightX - EDGE, width: p.rightW + EDGE * 2 };
}

/**
 * Where a sheet comes up: over the right pane when there are two (so what it
 * was opened from stays in view on the left), otherwise over the column. It
 * keeps the 16pt either side the content has, so on a phone it's the full
 * width, and it stops at the tab rail.
 */
export function sheetFrame(p: Panes): { left: number; width: number } {
  const box = paneBox(p, 'right');
  const left = Math.max(0, box.left);
  return { left, width: Math.min(p.width - p.rail - left, box.width + (box.left - left)) };
}
