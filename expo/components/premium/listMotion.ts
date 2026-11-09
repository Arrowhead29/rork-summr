import React from 'react';
import { Animated } from 'react-native';

/**
 * What moves every slip in the Bets list at once when a mode changes: hiding
 * amounts, and Sort. It's all driven from here, on the native driver, so
 * turning a mode on or off redraws none of the slips; they only follow these
 * values.
 */
export interface ListMotion {
  /** Amounts: 0 showing, 1 hidden. */
  privacy: Animated.Value;
  /** Whether amounts are hidden, as last set (for a slip drawn mid-way). */
  privacyOn: { current: boolean };
  /** Sort: how much wider than its laid-out width each slip is drawn, easing to 0 after a change. */
  sortD: Animated.Value;
  /** 1 / a slip's laid-out width, for the line above. */
  sortInv: Animated.Value;
  /** Sort's keys: 0 away, 1 out. */
  upKeys: Animated.Value;
  downKeys: Animated.Value;
  /** Every slip's style while its width changes: left edge put, right edge moving. */
  slipStyle: { transform: ({ translateX: Animated.AnimatedNode } | { scaleX: Animated.AnimatedNode })[] };
  /** Sort's key column: riding the slip's right edge, and off past the list's edge while Sort is off. */
  columnStyle: { transform: { translateX: Animated.AnimatedNode }[] };
  /** Sort is on: a slip's swipes wait. */
  sorting: { current: boolean };
}

export const ListMotionContext = React.createContext<ListMotion | null>(null);

/** The room Sort's keys take beside a slip. */
export const SORT_ROOM = 44;

export function makeListMotion(privacyOn: boolean, sortOn: boolean): ListMotion {
  const privacy = new Animated.Value(privacyOn ? 1 : 0);
  const sortD = new Animated.Value(0);
  const sortInv = new Animated.Value(0);
  const upKeys = new Animated.Value(sortOn ? 1 : 0);
  const downKeys = new Animated.Value(sortOn ? 1 : 0);
  // Drawn `sortD` wider than laid out: stretched by that much over its width,
  // and moved half of it right, so the left edge stays where it is.
  const slipStyle = {
    transform: [
      { translateX: Animated.multiply(sortD, 0.5) },
      { scaleX: Animated.add(1, Animated.multiply(sortD, sortInv)) },
    ],
  };
  // Just right of the slip's edge, wherever that's drawn; while Sort's off, a
  // key's width further on, past the list's clipped edge, where nothing can tap it.
  const columnStyle = {
    transform: [
      { translateX: Animated.add(sortD, Animated.multiply(Animated.subtract(1, upKeys), SORT_ROOM)) },
    ],
  };
  return {
    privacy,
    privacyOn: { current: privacyOn },
    sortD,
    sortInv,
    upKeys,
    downKeys,
    slipStyle,
    columnStyle,
    sorting: { current: sortOn },
  };
}
