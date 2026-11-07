import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { betCodeText, code128 } from '@/utils/code128';

/** A scannable Code 128 barcode of the bet's Summr code, with the code under it. */
export default function BetCode({ id, height = 34, color, testID }: { id: string; height?: number; color: string; testID?: string }) {
  const text = betCodeText(id);
  const [room, setRoom] = useState(0);
  const width = Math.min(260, Math.round(room * 0.8));
  const bars = useMemo(() => {
    if (!width) return [];
    const widths = code128(text);
    const modules = widths.reduce((a, b) => a + b, 0);
    const m = width / modules;
    const out: { x: number; w: number }[] = [];
    let x = 0;
    widths.forEach((w, i) => {
      if (i % 2 === 0) out.push({ x: x * m, w: w * m });
      x += w;
    });
    return out;
  }, [text, width]);
  return (
    <View style={styles.wrap} testID={testID} accessibilityLabel={`Summr code ${text}`} onLayout={e => setRoom(e.nativeEvent.layout.width)}>
      {width > 0 && <Svg width={width} height={height}>
        {bars.map((b, i) => <Rect key={i} x={b.x} y={0} width={b.w} height={height} fill={color} />)}
      </Svg>}
      <Text style={[styles.text, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 3 },
  text: { fontSize: 10, fontWeight: '600', letterSpacing: 2 },
});
