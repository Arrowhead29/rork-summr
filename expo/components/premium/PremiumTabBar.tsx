import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/MonoText';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Plus } from 'lucide-react-native';
import { motionReduced, pressIn, pressOut, springConfig, springTo } from '@/constants/motion';
import RingKey, { useRingInk } from '@/components/premium/RingKey';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { COLUMN_MAX, RAIL_ADD, RAIL_BOTTOM, RAIL_GAP, RAIL_KEY, RAIL_PAD, railWidth } from '@/components/premium/usePanes';

/** The slot the + sits in: the route that's there only to hold its place. */
const ADD_ROUTE = 'history';
/** The pressed-in well sits this far inside its tab's slot. */
const WELL_INSET = 6;
/** Inside the rail's capsule, the well (a circle) sits this far inside its tab's square. */
const RAIL_WELL_SIDE = 4;

interface PremiumTabBarProps extends BottomTabBarProps {
  onAdd: () => void;
  /** Add Bet (or Add Promo) is up: the + has turned into an x. */
  addOpen: boolean;
}

/**
 * The well under the tab you're on, as its two ends (left and right along the
 * bottom, top and bottom down the side). Changing tab, the leading end runs
 * ahead to the new tab and the other catches up with a wobble, so it
 * stretches across and settles.
 */
function useWell(at: number, count: number, slot: number, inset: number, layoutKey: string) {
  const L = useRef(new Animated.Value(0)).current;
  const R = useRef(new Animated.Value(0)).current;
  const shown = useRef<number | null>(null);
  const keyWas = useRef(layoutKey);
  useEffect(() => {
    if (!slot || at < 0) return;
    const l = at * slot + inset;
    const r = (count - 1 - at) * slot + inset;
    const from = shown.current;
    shown.current = at;
    // Moved between the bottom and the side, it's simply where it is: nothing to run from.
    if (keyWas.current !== layoutKey || from === null || from === at || motionReduced()) {
      keyWas.current = layoutKey;
      L.setValue(l);
      R.setValue(r);
      return;
    }
    const forward = at > from;
    const lead = Animated.timing(forward ? R : L, {
      toValue: forward ? r : l,
      duration: 230,
      easing: Easing.bezier(0.25, 0.8, 0.35, 1),
      useNativeDriver: false,
    });
    const trail = Animated.spring(forward ? L : R, {
      toValue: forward ? l : r,
      ...springConfig('goo'),
      delay: 150,
      useNativeDriver: false,
    });
    const anim = Animated.parallel([lead, trail]);
    anim.start();
    return () => anim.stop();
  }, [at, count, slot, inset, layoutKey, L, R]);
  return { L, R };
}

/**
 * The tab bar. Along the bottom (an iPhone, the open Duo held upright) it's
 * the bar it's always been: the tab you're on in a pressed-in well, and the +
 * in the middle, a dark key in the sunset ring that turns into an x while what
 * it opened is up.
 *
 * Where the tabs go at the side (the Duo's cover screen, the open Duo held
 * sideways: see sideBarsFor) it's a slim rail in the column down the right
 * that iOS keeps for the time and battery, as Netflix does there: no wider than
 * those, low down within the thumb's reach, the tabs as icons in a capsule and
 * the + over them.
 */
export default function PremiumTabBar({ state, descriptors, emitter, navigateToTab, insets, onAdd, addOpen }: PremiumTabBarProps) {
  const C = useColors();
  const isDark = useIsDark();
  const index = state.index;
  const side = descriptors[state.routes[index].key]?.options.tabBarPosition === 'right';
  const [measured, setW] = useState(0);

  // Down the side the + is a key of its own, so the well runs over the tabs alone.
  const tabs = state.routes.filter(r => r.name !== ADD_ROUTE);
  const count = side ? tabs.length : state.routes.length;
  const at = side ? tabs.findIndex(r => r.key === state.routes[index].key) : index;
  const length = side ? RAIL_KEY * count : measured;
  const slot = length / Math.max(1, count);
  const { L, R } = useWell(at, count, slot, side ? RAIL_WELL_SIDE : WELL_INSET, side ? 'side' : 'bottom');

  const inactive = isDark ? '#75849A' : C.tabInactive;
  const edgeColor = isDark ? 'rgba(255,255,255,0.08)' : C.tabBarBorder;
  const well = length > 0 && at >= 0 && (
    <Animated.View
      pointerEvents="none"
      style={[
        side ? styles.railWell : styles.well,
        {
          ...(side ? { top: L, bottom: R } : { left: L, right: R }),
          backgroundColor: isDark ? 'rgba(4,7,15,0.55)' : 'rgba(15,23,42,0.06)',
          boxShadow: isDark
            ? 'inset 0px 2px 5px rgba(0,0,0,0.6), inset 0px 0px 0px 0.5px rgba(0,0,0,0.45), 0px 1px 0px rgba(255,255,255,0.05)'
            : 'inset 0px 2px 4px rgba(15,23,42,0.12), 0px 1px 0px rgba(255,255,255,0.9)',
        },
      ]}
    >
      {isDark && <View style={side ? styles.railDot : styles.dot} />}
    </Animated.View>
  );

  const keyFor = (route: (typeof state.routes)[number]) => {
    const { options } = descriptors[route.key];
    const focused = state.routes[index].key === route.key;
    const color = focused ? C.tabActive : inactive;
    const label = typeof options.title === 'string' ? options.title : route.name;
    return (
      <TabKey
        key={route.key}
        label={label}
        focused={focused}
        color={color}
        icon={options.tabBarIcon?.({ focused, color, size: side ? 22 : 24 })}
        testID={`tab-${route.name}`}
        side={side}
        onPress={() => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }}
        onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
      />
    );
  };

  if (side) {
    const railW = railWidth(insets.right);
    // Lined up under the time and battery: they sit a little left of the column's middle.
    const spare = railW - RAIL_PAD * 2 - RAIL_KEY;
    return (
      <View
        testID="tab-rail"
        style={[
          styles.rail,
          {
            width: railW,
            paddingBottom: RAIL_BOTTOM,
            paddingLeft: Math.floor(spare / 3),
            paddingRight: Math.ceil((spare * 2) / 3),
            backgroundColor: C.background,
          },
        ]}
      >
        <AddKey onPress={onAdd} open={addOpen} side />
        <View
          style={[
            styles.railPill,
            {
              backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : C.card,
              borderColor: edgeColor,
              boxShadow: isDark ? '0px 6px 16px rgba(0,0,0,0.45)' : '0px 4px 12px rgba(15,23,42,0.12)',
            },
          ]}
          testID="tab-rail-pill"
        >
          <View style={{ height: length }}>
            {well}
            {tabs.map(keyFor)}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View
      testID="tab-bar"
      style={[
        styles.bar,
        {
          height: 49 + insets.bottom,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          backgroundColor: C.tabBar,
          borderTopColor: edgeColor,
        },
      ]}
    >
      {/* The keys keep to a phone's spread: on a wide screen they sit together in
          the middle rather than strung out across it. */}
      <View style={styles.keys} onLayout={e => setW(Math.round(e.nativeEvent.layout.width))}>
        {well}
        {state.routes.map(route =>
          route.name === ADD_ROUTE
            ? <AddKey key={route.key} onPress={onAdd} open={addOpen} side={false} />
            : keyFor(route),
        )}
      </View>
    </View>
  );
}

interface TabKeyProps {
  label: string;
  focused: boolean;
  color: string;
  icon: React.ReactNode;
  testID: string;
  side: boolean;
  onPress: () => void;
  onLongPress: () => void;
}

/**
 * A tab: its icon squashes as you press it and gives a little pop when you
 * arrive. Down the side it's the icon alone, as the column's no wider than the
 * battery: its name is still read out by VoiceOver.
 */
function TabKey({ label, focused, color, icon, testID, side, onPress, onLongPress }: TabKeyProps) {
  const press = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const was = useRef(focused);
  useEffect(() => {
    if (focused && !was.current && !motionReduced()) {
      pop.setValue(0);
      Animated.timing(pop, { toValue: 1, duration: 420, delay: 60, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
    }
    was.current = focused;
  }, [focused, pop]);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => pressIn(press).start()}
      onPressOut={() => pressOut(press).start()}
      style={side ? styles.railTab : styles.tab}
    >
      <Animated.View
        style={{
          transform: [
            { scale: pop.interpolate({ inputRange: [0, 0.3, 0.65, 1], outputRange: [1, 0.82, 1.14, 1] }) },
            { scaleX: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) },
            { scaleY: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.74] }) },
          ],
        }}
      >
        {icon}
      </Animated.View>
      {/* A fixed size, as iOS's own tab bars keep theirs whatever the Larger Text setting: there's no room to grow. */}
      {!side && <Text style={[styles.label, { color }]} numberOfLines={1} maxFontSizeMultiplier={1}>{label}</Text>}
    </Pressable>
  );
}

/** The +: a dark key in the sunset ring. A ring bursts off it as it's pressed. */
function AddKey({ onPress, open, side }: { onPress: () => void; open: boolean; side: boolean }) {
  const ink = useRingInk();
  const spin = useRef(new Animated.Value(open ? 1 : 0)).current;
  const burst = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    springTo(spin, open ? 1 : 0, 'spring').start();
  }, [open, spin]);
  const size = side ? RAIL_ADD : 56;
  const key = (
    <View style={side ? [styles.railAddWrap, { marginBottom: RAIL_GAP }] : styles.addWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.burst,
          {
            borderRadius: size / 2 + 3,
            opacity: burst.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
            transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.75] }) }],
          },
        ]}
      />
      <RingKey
        radius={size / 2}
        style={{ width: size, height: size }}
        squash={[0.9, 0.84]}
        sheenDelay={800}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Close' : 'Add bet'}
        testID="add-fab-tab"
        onPress={() => {
          if (!open && !motionReduced()) {
            burst.setValue(0);
            Animated.timing(burst, { toValue: 1, duration: 460, easing: Easing.bezier(0.2, 0.7, 0.3, 1), useNativeDriver: true }).start();
          }
          onPress();
        }}
      >
        <Animated.View
          style={{
            transform: [
              { rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) },
              { scale: spin.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
            ],
          }}
        >
          <Plus size={side ? 22 : 26} color={ink.ink} strokeWidth={3} />
        </Animated.View>
      </RingKey>
    </View>
  );
  // Along the bottom it stands up out of the bar, in the middle slot; down the side it's over the tabs.
  return side ? key : <View style={styles.tab}>{key}</View>;
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'center',
    borderTopWidth: 0.5,
  },
  keys: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    width: '100%',
    maxWidth: COLUMN_MAX,
  },
  well: {
    position: 'absolute',
    top: 2,
    height: 51,
    borderRadius: 15,
  },
  dot: {
    position: 'absolute',
    left: '50%',
    bottom: 2,
    marginLeft: -2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#8AFBF1',
    boxShadow: '0px 0px 6px rgba(0,229,214,0.9), 0px 0px 2px #8AFBF1',
  },
  tab: {
    flex: 1,
    height: 49,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
  },
  addWrap: {
    position: 'absolute',
    top: -22,
    width: 56,
    height: 56,
  },
  burst: {
    position: 'absolute',
    left: -3,
    top: -3,
    right: -3,
    bottom: -3,
    borderWidth: 2,
    borderColor: 'rgba(255,130,0,0.8)',
  },
  // Down the side: the column under the time and battery, the keys at its foot.
  rail: {
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  railPill: {
    padding: RAIL_PAD,
    borderRadius: (RAIL_KEY + RAIL_PAD * 2) / 2,
    borderWidth: 0.5,
  },
  railWell: {
    position: 'absolute',
    left: RAIL_WELL_SIDE,
    right: RAIL_WELL_SIDE,
    borderRadius: (RAIL_KEY - RAIL_WELL_SIDE * 2) / 2,
  },
  railDot: {
    position: 'absolute',
    left: '50%',
    bottom: 3,
    marginLeft: -1.5,
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#8AFBF1',
    boxShadow: '0px 0px 5px rgba(0,229,214,0.9)',
  },
  railTab: {
    width: RAIL_KEY,
    height: RAIL_KEY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railAddWrap: {
    width: RAIL_ADD,
    height: RAIL_ADD,
  },
});
