import React, { useCallback, useEffect, useRef, useState, useId } from 'react';
import { Animated, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, Image as SvgImage, Line, Path, Pattern } from 'react-native-svg';
import { ColorScheme } from '@/constants/colors';
import { BetResult } from '@/types/bet';
import { fadeTo, motionReduced } from '@/constants/motion';

/** How wide a ticket's edge line is. */
const EDGE = 0.5;

/**
 * A ticket's edge line: faint white on dark; on light, a grey a step darker
 * than the cards' border, so a white slip still has an edge on the near-white page.
 */
export function ticketEdge(C: ColorScheme, isDark: boolean): string {
  return isDark ? 'rgba(255,255,255,0.08)' : '#CDD6E2';
}

/** The perforation's colour: the bet's result, faintly, or the ticket's edge while it's open. */
export function tearDash(C: ColorScheme, isDark: boolean, status: BetResult): string {
  switch (status) {
    case 'win': return C.win + '4D';
    case 'loss': return C.loss + '4D';
    case 'push': return C.push + '4D';
    default: return isDark ? '#2C3358' : C.border;
  }
}

/**
 * A ticket's outline: corners rounded to `r`, and a half circle of radius `n`
 * cut into either side, centred at height `cy`. Drawn `e` in from the box, so
 * a line twice that wide along it stays inside.
 */
export function ticketPath(w: number, h: number, r: number, n: number, cy: number, e = 0): string {
  const L = e, T = e, R = w - e, B = h - e, c = r - e;
  return [
    `M ${L + c} ${T}`,
    `H ${R - c}`,
    `A ${c} ${c} 0 0 1 ${R} ${T + c}`,
    `V ${cy - n}`,
    `A ${n} ${n} 0 0 0 ${R} ${cy + n}`,
    `V ${B - c}`,
    `A ${c} ${c} 0 0 1 ${R - c} ${B}`,
    `H ${L + c}`,
    `A ${c} ${c} 0 0 1 ${L} ${B - c}`,
    `V ${cy + n}`,
    `A ${n} ${n} 0 0 0 ${L} ${cy - n}`,
    `V ${T + c}`,
    `A ${c} ${c} 0 0 1 ${L + c} ${T}`,
    'Z',
  ].join(' ');
}

interface TicketProps {
  /** The part above the perforation. */
  stub: React.ReactNode;
  /** The part below it. */
  children: React.ReactNode;
  /** The ticket's colour. See-through is fine: so are the notches. */
  fill: string;
  /** Its edge line, which goes round the notches. */
  edge: string;
  /** The perforation's dashes. */
  dash: string;
  radius?: number;
  /** The notches' radius: the perforation is twice this tall. */
  notch?: number;
  /** Room between the stub and the perforation. */
  above?: number;
  /** Room between the perforation and what's below it. */
  below?: number;
  /** How far in from either side the dashes start. */
  inset?: number;
  style?: StyleProp<ViewStyle>;
  stubStyle?: StyleProp<ViewStyle>;
  bodyStyle?: StyleProp<ViewStyle>;
  /** On the ticket; its parts get `-stub`, `-tear`, `-body` and `-shape`. */
  testID?: string;
  /** How strongly the paper's grain shows. */
  grain?: number;
}

interface Paint {
  fill: string;
  edge: string;
  dash: string;
}

/**
 * A ticket: a stub, a perforation and what's under it, on a card with a half
 * circle cut out of either edge at the perforation. The card is drawn rather
 * than coloured in, so the notches are holes: whatever is behind the ticket
 * shows through them — the screen, or the colour a swipe uncovers.
 *
 * Drawing it needs its size and where the stub ends, so the first frame,
 * before either is known, has a plain rounded card in its place.
 */
const GRAIN = require('@/assets/images/grain.png');

export default function Ticket({
  stub, children, fill, edge, dash, radius = 16, notch = 8, above = 4, below = 4, inset = 14,
  style, stubStyle, bodyStyle, testID, grain = 0.4,
}: TicketProps) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [stubHeight, setStubHeight] = useState(0);
  const onBox = useCallback((e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setBox(b => (b && b.w === w && b.h === h ? b : { w, h }));
  }, []);
  const onStub = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setStubHeight(s => (s === h ? s : h));
  }, []);
  const part = (name: string) => (testID ? `${testID}-${name}` : undefined);
  // The paper's grain, tiled inside the slip's own outline so the notches stay clear.
  const grainId = `grain${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const cy = stubHeight + above + notch;

  // A new result: the slip's colour, edge and perforation ease over to the
  // new ones, the old paint fading out under the new.
  const [was, setWas] = useState<Paint | null>(null);
  const mix = useRef(new Animated.Value(1)).current;
  const last = useRef<Paint>({ fill, edge, dash });
  useEffect(() => {
    const before = last.current;
    last.current = { fill, edge, dash };
    if (before.fill === fill && before.edge === edge && before.dash === dash) return;
    if (motionReduced() || !box) return;
    setWas(before);
    mix.setValue(0);
    const a = fadeTo(mix, 1, 360);
    a.start(({ finished }) => {
      if (finished) setWas(null);
    });
    return () => a.stop();
    // Only a change of paint eases; the size is only read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fill, edge, dash]);

  // Drawn to the size it was last measured at and stretched to whatever size
  // it is now, so a slip changing width is never a frame behind its own edge.
  const shape = (p: Paint, id?: string) => box && (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox={`0 0 ${box.w} ${box.h}`}
      preserveAspectRatio="none"
      testID={id}
    >
      <Defs>
        <Pattern id={grainId} patternUnits="userSpaceOnUse" x={0} y={0} width={256} height={256}>
          <SvgImage href={GRAIN} x={0} y={0} width={256} height={256} />
        </Pattern>
      </Defs>
      <Path d={ticketPath(box.w, box.h, radius, notch, cy, EDGE / 2)} fill={p.fill} stroke={p.edge} strokeWidth={EDGE} />
      <Path d={ticketPath(box.w, box.h, radius, notch, cy, EDGE / 2)} fill={`url(#${grainId})`} opacity={grain} />
      <Line x1={inset} y1={cy} x2={box.w - inset} y2={cy} stroke={p.dash} strokeWidth={1.5} strokeDasharray="4 3" />
    </Svg>
  );

  return (
    <View style={style} onLayout={onBox} testID={testID}>
      {box ? (
        <>
          {was && (
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: mix.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
              {shape(was, part('was'))}
            </Animated.View>
          )}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: mix }]}>
            {shape({ fill, edge, dash }, part('shape'))}
          </Animated.View>
        </>
      ) : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fill, borderRadius: radius }]} />
      )}
      <View style={stubStyle} onLayout={onStub} testID={part('stub')}>{stub}</View>
      <View style={{ height: above + notch * 2 + below }} testID={part('tear')} />
      <View style={bodyStyle} testID={part('body')}>{children}</View>
    </View>
  );
}
