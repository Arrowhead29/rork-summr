import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/MonoText';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Plus } from 'lucide-react-native';
import { motionReduced, pressIn, pressOut, springConfig, springTo } from '@/constants/motion';
import RingKey, { useRingInk } from '@/components/premium/RingKey';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { COLUMN_MAX, RAIL_W } from '@/components/premium/usePanes';

/** The slot the + sits in: the route that's there only to hold its place. */
const ADD_ROUTE = 'history';
/** The pressed-in well sits this far inside its tab's slot. */
const WELL_INSET = 6;
/** A tab's height in the rail, when the tabs are down the side. */
const SLOT_H = 64;

interface PremiumTabBarProps extends BottomTabBarProps {
  onAdd: () => void;
  /** Add Bet (or Add Promo) is up: the + has turned into an x. */
  addOpen: boolean;
}

/**
 * The tab bar: the tab you're on sits in a pressed-in well. Changing tab, the
 * well's edge runs ahead to the new tab and the other edge catches up with a
 * wobble, so it stretches across and settles. The + in the middle is a dark key
 * in the sunset ring, and turns into an x while what it opened is up.
 *
 * Where the tabs are at the side (the Duo's cover screen, the open Duo held
 * sideways: see sideBarsFor) it's a rail down the right-hand edge, the keys
 * stacked in the middle of it within the thumb's reach, and the well runs up
 * and down instead.
 */
export default function PremiumTabBar({ state, descriptors, emitter, navigateToTab, insets, onAdd, addOpen }: PremiumTabBarProps) {
  const C = useColors();
  const isDark = useIsDark();
  const index = state.index;
  const side = descriptors[state.routes[index].key]?.options.tabBarPosition === 'right';
  const [measured, setW] = useState(0);
  const n = state.routes.length;
  // Along the bottom the keys share the bar's width; down the side each has a fixed height.
  const w = side ? SLOT_H * n : measured;
  const slot = w / Math.max(1, n);
  // The well's two ends: its left and right along the bottom, its top and bottom down the side.
  const L = useRef(new Animated.Value(0)).current;
  const R = useRef(new Animated.Value(0)).current;
  const shown = useRef<number | null>(null);
  const sideWas = useRef(side);

  useEffect(() => {
    if (!w) return;
    const l = index * slot + WELL_INSET;
    const r = (n - 1 - index) * slot + WELL_INSET;
    const from = shown.current;
    shown.current = index;
    // Turned between bottom and side, it's simply where it is: nothing to run from.
    if (sideWas.current !== side) {
      sideWas.current = side;
      L.setValue(l);
      R.setValue(r);
      return;
    }
    if (from === null || from === index || motionReduced()) {
      L.setValue(l);
      R.setValue(r);
      return;
    }
    const right = index > from;
    const lead = Animated.timing(right ? R : L, {
      toValue: right ? r : l,
      duration: 230,
      easing: Easing.bezier(0.25, 0.8, 0.35, 1),
      useNativeDriver: false,
    });
    const trail = Animated.spring(right ? L : R, {
      toValue: right ? l : r,
      ...springConfig('goo'),
      delay: 150,
      useNativeDriver: false,
    });
    const anim = Animated.parallel([lead, trail]);
    anim.start();
    return () => anim.stop();
  }, [index, w, slot, n, side, L, R]);

  const inactive = isDark ? '#75849A' : C.tabInactive;
  const edgeColor = isDark ? 'rgba(255,255,255,0.08)' : C.tabBarBorder;
  return (
    <View
      testID={side ? 'tab-rail' : 'tab-bar'}
      style={[
        side ? styles.rail : styles.bar,
        side
          ? {
              width: RAIL_W + insets.right,
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
              paddingRight: insets.right,
              backgroundColor: C.tabBar,
              borderLeftColor: edgeColor,
            }
          : {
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
      <View
        style={side ? [styles.railKeys, { height: w }] : styles.keys}
        onLayout={side ? undefined : e => setW(Math.round(e.nativeEvent.layout.width))}
      >
        {w > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              side ? styles.railWell : styles.well,
              {
                ...(side ? { top: L, bottom: R } : { left: L, right: R }),
                backgroundColor: isDark ? 'rgba(4,7,15,0.55)' : 'rgba(15,23,42,0.05)',
                boxShadow: isDark
                  ? 'inset 0px 2px 5px rgba(0,0,0,0.6), inset 0px 0px 0px 0.5px rgba(0,0,0,0.45), 0px 1px 0px rgba(255,255,255,0.05)'
                  : 'inset 0px 2px 4px rgba(15,23,42,0.12), 0px 1px 0px rgba(255,255,255,0.9)',
              },
            ]}
          >
            {isDark && <View style={styles.dot} />}
          </Animated.View>
        )}
        {state.routes.map((route, i) => {
          if (route.name === ADD_ROUTE) {
            return <AddKey key={route.key} onPress={onAdd} open={addOpen} side={side} />;
          }
          const { options } = descriptors[route.key];
          const focused = index === i;
          const color = focused ? C.tabActive : inactive;
          const label = typeof options.title === 'string' ? options.title : route.name;
          return (
            <TabKey
              key={route.key}
              label={label}
              focused={focused}
              color={color}
              icon={options.tabBarIcon?.({ focused, color, size: 24 })}
              side={side}
              testID={`tab-${route.name}`}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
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

/** A tab: its icon squashes as you press it and gives a little pop when you arrive. */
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
      <Text style={[styles.label, { color }]} numberOfLines={1} maxFontSizeMultiplier={1}>{label}</Text>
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
  return (
    <View style={side ? styles.railTab : styles.tab}>
      {/* Along the bottom it stands up out of the bar; down the side it sits in its slot. */}
      <View style={side ? styles.railAddWrap : styles.addWrap}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.burst,
            {
              opacity: burst.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
              transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.75] }) }],
            },
          ]}
        />
        <RingKey
          radius={28}
          style={styles.addKey}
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
            <Plus size={26} color={ink.ink} strokeWidth={3} />
          </Animated.View>
        </RingKey>
      </View>
    </View>
  );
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
  rail: {
    justifyContent: 'center',
    borderLeftWidth: 0.5,
  },
  railKeys: {
    width: '100%',
  },
  railWell: {
    position: 'absolute',
    left: 7,
    right: 7,
    borderRadius: 15,
  },
  railTab: {
    height: SLOT_H,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  railAddWrap: {
    width: 56,
    height: 56,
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
  addKey: {
    width: 56,
    height: 56,
  },
  burst: {
    position: 'absolute',
    left: -3,
    top: -3,
    right: -3,
    bottom: -3,
    borderRadius: 31,
    borderWidth: 2,
    borderColor: 'rgba(255,130,0,0.8)',
  },
});
