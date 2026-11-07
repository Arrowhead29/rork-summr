import React, { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { exitTo, motionReduced, springTo } from '@/constants/motion';

/**
 * Something that folds away and comes back: closing, it shrinks and its room
 * closes up quickly; opening, it springs back to its full height. Its content
 * is dropped once it's shut.
 */
export default function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [h, setH] = useState(0);
  const [mounted, setMounted] = useState(open);
  // At rest and open, nothing clips it, so its shadow shows.
  const [atRest, setAtRest] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    if (motionReduced()) {
      v.setValue(open ? 1 : 0);
      setAtRest(open);
      if (!open) setMounted(false);
      return;
    }
    setAtRest(false);
    const a = open ? springTo(v, 1, 'spring', { useNativeDriver: false }) : exitTo(v, 0, 240, false);
    a.start(({ finished }) => {
      if (!finished) return;
      if (open) setAtRest(true);
      else setMounted(false);
    });
    return () => a.stop();
  }, [open, v]);
  if (!mounted) return null;
  return (
    <Animated.View
      style={atRest ? undefined : {
        overflow: 'hidden',
        height: h ? v.interpolate({ inputRange: [0, 1], outputRange: [0, h], extrapolateLeft: 'clamp' }) : undefined,
        opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
      }}
    >
      <Animated.View
        onLayout={e => {
          const next = Math.round(e.nativeEvent.layout.height);
          if (next > 0 && next !== h) setH(next);
        }}
        style={{ transformOrigin: 'top', transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}
