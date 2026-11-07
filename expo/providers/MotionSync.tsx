import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useApp } from '@/providers/AppProvider';
import { DEFAULT_ANIMATION, motionReduced, motionStyle, setMotion, subscribeMotion } from '@/constants/motion';

/**
 * Keeps the springs in step with Settings > Animation and with the system's
 * Reduce Motion. Rendered once, near the root; draws nothing.
 */
export default function MotionSync() {
  const { settings } = useApp();
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(on => {
        if (alive) setReduce(!!on);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', on => setReduce(!!on));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    setMotion(settings.animationStyle ?? DEFAULT_ANIMATION, reduce);
  }, [settings.animationStyle, reduce]);

  return null;
}

/** The animation style in use, re-rendering when it changes. */
export function useMotionStyle() {
  return useSyncExternalStore(subscribeMotion, motionStyle, motionStyle);
}

/** Reduce Motion, re-rendering when it changes. */
export function useMotionReduced() {
  return useSyncExternalStore(subscribeMotion, motionReduced, motionReduced);
}
