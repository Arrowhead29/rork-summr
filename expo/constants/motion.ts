import { Animated, Easing } from 'react-native';

/**
 * How things move: Settings > Animation. Each style is a set of damped springs,
 * tuned by how much they overshoot and how long a swing takes.
 * - spring: most things (presses springing back, cards landing, sheets' parts).
 * - goo: whatever slides between options or grows, so it stretches and wobbles.
 * - sheet: what carries a whole sheet or screen in.
 */
export type AnimationStyle = 'gentle' | 'bouncy' | 'jelly';
export const ANIMATION_STYLES: AnimationStyle[] = ['gentle', 'bouncy', 'jelly'];
export const ANIMATION_LABELS: Record<AnimationStyle, string> = { gentle: 'Gentle', bouncy: 'Bouncy', jelly: 'Jelly' };
export const DEFAULT_ANIMATION: AnimationStyle = 'jelly';

export type SpringKind = 'spring' | 'goo' | 'sheet';
export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

// stiffness = (2π / period)², damping = 2 · ζ · (2π / period), mass 1.
// spring: period 0.42s; goo and sheet: 0.5s. ζ per style below.
const SPRING_K = 223.8;
const GOO_K = 157.9;
export const SPRINGS: Record<AnimationStyle, Record<SpringKind, SpringConfig>> = {
  gentle: {
    spring: { stiffness: SPRING_K, damping: 23.9, mass: 1 }, // ζ 0.8
    goo: { stiffness: GOO_K, damping: 17.09, mass: 1 }, // ζ 0.68
    sheet: { stiffness: GOO_K, damping: 21.2, mass: 1 }, // ζ 0.845
  },
  bouncy: {
    spring: { stiffness: SPRING_K, damping: 17.35, mass: 1 }, // ζ 0.58
    goo: { stiffness: GOO_K, damping: 12.57, mass: 1 }, // ζ 0.5
    sheet: { stiffness: GOO_K, damping: 18.1, mass: 1 }, // ζ 0.72
  },
  jelly: {
    spring: { stiffness: SPRING_K, damping: 12.57, mass: 1 }, // ζ 0.42
    goo: { stiffness: GOO_K, damping: 9.05, mass: 1 }, // ζ 0.36
    sheet: { stiffness: GOO_K, damping: 15.1, mass: 1 }, // ζ 0.6
  },
};

// The style in use. Kept here rather than passed down, so any animation can
// start with the right springs; MotionSync keeps it in step with Settings and
// with the system's Reduce Motion.
/** Endless loops (sheens, pings) stay off in tests, where nothing would ever let them finish. */
export const LOOPS_OFF = typeof process !== 'undefined' && !!process.env?.JEST_WORKER_ID;

let current: AnimationStyle = DEFAULT_ANIMATION;
let reduced = false;
const listeners = new Set<() => void>();

export function setMotion(style: AnimationStyle, reduceMotion: boolean) {
  const next = SPRINGS[style] ? style : DEFAULT_ANIMATION;
  if (next === current && reduceMotion === reduced) return;
  current = next;
  reduced = reduceMotion;
  listeners.forEach(l => l());
}

export function subscribeMotion(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function motionStyle(): AnimationStyle {
  return current;
}

/** Reduce Motion is on: things change in place instead of moving. */
export function motionReduced(): boolean {
  return reduced;
}

/** The springs for this kind of move, in the style in use. */
export function springConfig(kind: SpringKind = 'spring', style: AnimationStyle = current): SpringConfig {
  return SPRINGS[style][kind];
}

/**
 * The same spring, swinging faster: for the edge that leads when something
 * stretches as it slides (it gets there first and the other edge follows).
 */
export function leadingConfig(kind: SpringKind = 'goo', style: AnimationStyle = current): SpringConfig {
  const c = SPRINGS[style][kind];
  return { stiffness: c.stiffness / 0.49, damping: c.damping / 0.7, mass: 1 };
}

/**
 * Where a shape goes whose two edges spring separately (the leading one on
 * leadingConfig): between them, but never narrower than `min`. On a long
 * slide the trailing edge can swing past where the other's stopped; the shape
 * then holds `min` across, centred between them, so it wobbles into place
 * rather than pinching to nothing (or turning inside out).
 *
 * `left` and `right` are the edges as distances from the same side. The
 * result's nodes run on either driver.
 */
export function spanOf(left: Animated.Value, right: Animated.Value, min: number) {
  const across = Animated.subtract(right, left);
  // |across − min|, as a line through (−1, 1), (0, 0) and (1, 1), carried on both ways.
  const off = Animated.subtract(across, min).interpolate({ inputRange: [-1, 0, 1], outputRange: [1, 0, 1] });
  // The larger of `across` and `min`: (across + min + |across − min|) / 2.
  const width = Animated.multiply(Animated.add(Animated.add(across, min), off), 0.5);
  const centre = Animated.multiply(Animated.add(left, right), 0.5);
  return { centre, width, left: Animated.subtract(centre, Animated.multiply(width, 0.5)) };
}

type SpringOptions = Omit<Animated.SpringAnimationConfig, 'toValue' | 'stiffness' | 'damping' | 'mass' | 'tension' | 'friction' | 'speed' | 'bounciness'>;

/**
 * Spring a value to where it's going, in the style in use. With Reduce Motion
 * it goes straight there.
 */
export function springTo(
  value: Animated.Value,
  toValue: number,
  kind: SpringKind = 'spring',
  options: SpringOptions = { useNativeDriver: true },
): Animated.CompositeAnimation {
  if (reduced) {
    return Animated.timing(value, { toValue, duration: 0, useNativeDriver: options.useNativeDriver, delay: 0 });
  }
  return Animated.spring(value, { toValue, ...SPRINGS[current][kind], ...options });
}

/** The quick squash as something is pressed. */
export function pressIn(value: Animated.Value, useNativeDriver = true): Animated.CompositeAnimation {
  return Animated.timing(value, {
    toValue: 1,
    duration: reduced ? 0 : 110,
    easing: Easing.bezier(0.3, 0, 0.4, 1),
    useNativeDriver,
  });
}

/** Letting go: it springs back with the style's overshoot. */
export function pressOut(value: Animated.Value, useNativeDriver = true): Animated.CompositeAnimation {
  return springTo(value, 0, 'spring', { useNativeDriver });
}

/** A plain ease for fades and colour changes, which shouldn't bounce. */
export function fadeTo(value: Animated.Value, toValue: number, duration = 220, useNativeDriver = true): Animated.CompositeAnimation {
  return Animated.timing(value, {
    toValue,
    duration: reduced ? 0 : duration,
    easing: Easing.out(Easing.cubic),
    useNativeDriver,
  });
}

/** Leaving: a short ease-in, so the way out is quick and the way in springs. */
export function exitTo(value: Animated.Value, toValue: number, duration = 240, useNativeDriver = true): Animated.CompositeAnimation {
  return Animated.timing(value, {
    toValue,
    duration: reduced ? 0 : duration,
    easing: Easing.bezier(0.4, 0, 1, 1),
    useNativeDriver,
  });
}
