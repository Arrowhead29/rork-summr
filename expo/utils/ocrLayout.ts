/**
 * A run of text read off an image, and where it sits, in pixels from the
 * image's top-left corner — the same unit across and down, so a gap between
 * two runs can be measured against their height.
 */
export interface TextBox {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Whether two runs sit on the same line: each one's middle within the other's height. */
function sameRow(a: TextBox, b: TextBox): boolean {
  const midA = a.y + a.height / 2;
  const midB = b.y + b.height / 2;
  return (midA >= b.y && midA <= b.y + b.height) || (midB >= a.y && midB <= a.y + a.height);
}

/**
 * A figure a slip prints struck out, then again beside it: money, a price, a
 * plain number — or a pick'em arrow, which comes before its line.
 */
const FIGURE_RE = /^(?:[\u2191\u2193\u21E7\u21E9\u2B06\u2B07]|\$\s?[\d,]+(?:\.\d{1,2})?|[+\-\u2212]?\d+(?:\.\d+)?)$/;

/**
 * An icon read as a symbol — a boost's chevron as "^", a bullet, a tick. It
 * means nothing, and left in it would sit between a struck-out figure and the
 * boosted one. "@" and "&" say something, and so do pick'em's arrows.
 */
function isIcon(text: string): boolean {
  return !/[A-Za-z0-9@&\u2191\u2193\u21E7\u21E9\u2B06\u2B07]/.test(text);
}

function endsWithFigure(text: string): boolean {
  const words = text.trim().split(/\s+/);
  return FIGURE_RE.test(words[words.length - 1]);
}

/**
 * Puts what the OCR read into reading order: line by line down the image,
 * left to right along each line, one string per run of text.
 *
 * Vision promises no order of its own, and on a slip the order carries
 * meaning: a caption sits left of its figure, a struck-out price left of the
 * boosted one. Comparing middles rather than edges keeps a bold figure on the
 * same line as its smaller caption without running one line of a paragraph
 * into the next.
 *
 * A figure printed hard against another on the same row is the boosted or
 * lowered one beside the struck-out original, so the two come out as one
 * string — "$52.50 $71.25", "+110 +150" — and the slip reader can tell them
 * from figures that only happen to follow one another.
 */
export function readingOrder(boxes: readonly TextBox[]): string[] {
  const rows: TextBox[][] = [];
  [...boxes]
    .filter(b => b.text.trim().length > 0 && !isIcon(b.text))
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .forEach(box => {
      const row = rows[rows.length - 1];
      if (row && row.some(other => sameRow(other, box))) row.push(box);
      else rows.push([box]);
    });

  const out: string[] = [];
  rows.forEach(row => {
    let prev: { text: string; right: number; height: number } | null = null;
    [...row].sort((a, b) => a.x - b.x).forEach(box => {
      const text = box.text.trim();
      const gap = prev ? box.x - prev.right : Infinity;
      if (prev && FIGURE_RE.test(text) && endsWithFigure(prev.text) &&
          gap <= 2.5 * Math.max(prev.height, box.height)) {
        prev.text = `${prev.text} ${text}`;
        prev.right = box.x + box.width;
        prev.height = Math.max(prev.height, box.height);
        out[out.length - 1] = prev.text;
        return;
      }
      prev = { text, right: box.x + box.width, height: box.height };
      out.push(text);
    });
  });
  return out;
}

// ===========================================================================
// Pick'em arrows
// ===========================================================================

/** Where to look on the image, in pixels from its top-left corner. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ArrowWay = 'up' | 'down';

/**
 * Pick'em apps mark each pick More or Less with an arrow before its line —
 * "↑ 213.5" — and the reader doesn't always read the arrow. It passes it
 * over, or reads it as "1", "|" or "t", or as a symbol of its own. Each
 * line that has no readable arrow is a slot to look at the image for one
 * (arrowIn).
 */
export interface ArrowSlot {
  /** The piece with the line: "213.5". */
  line: number;
  /** A piece of its own, just left of the line, that is the arrow as read. */
  glyph: number | null;
  /** Which way the arrow points, when what was read says: "^" is up. */
  known: ArrowWay | null;
  /** Where the arrow is, or would be. */
  rect: Rect;
}

/** Arrows, and what the reader makes of them, pointing up… */
const UP_GLYPH_RE = /^[\u2191\u21E7\u2B06\u21A5\u21E1\u21D1\u2912\u23F6\u25B2\u25B3\u02C4\u2227\u2303^\u4E2AT]$/;
/** …and down. */
const DOWN_GLYPH_RE = /^[\u2193\u21E9\u2B07\u21A7\u21E3\u21D3\u2913\u23F7\u25BC\u25BD\u02C5\u2228\u2304]$/;
/** Over and Under, written short: not an arrow, and nothing missing. */
const SIDE_LETTER_RE = /^[OoUu]$/;

/**
 * A line on its own, perhaps with the arrow in front as something else:
 * "213.5", "| 213.5", "1 213.5", and a struck-out line with the new one,
 * "238.5 0.5". A symbol can sit hard against the line; a digit is read as
 * the arrow only with a space after it.
 */
const LINE_RE = /^(?:([^\d\s.$+\-]{1,2})\s*|(\d)\s+)?(\d+\.\d+(?:\s+\d+\.\d+)?)$/;

function wayOf(glyph: string): ArrowWay | null {
  if (UP_GLYPH_RE.test(glyph)) return 'up';
  if (DOWN_GLYPH_RE.test(glyph)) return 'down';
  return null;
}

/** Something short with no word in it: an arrow, read as whatever it looked like. */
function isGlyph(text: string): boolean {
  return text.length > 0 && text.length <= 2 && !/[A-Za-z]{2}|[$%]/.test(text) && !SIDE_LETTER_RE.test(text);
}

/** `box` grown by `by` of its height all round. */
function padded(box: Rect, by: number): Rect {
  const pad = box.height * by;
  return { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.width + 2 * pad, height: box.height + 2 * pad };
}

/**
 * The lines on a slip whose arrow wasn't read as one, and where on the image
 * to look for it. A line with a word or a figure just left of it — "O", a
 * struck-out line — has nothing missing.
 */
export function arrowSlots(pieces: readonly TextBox[]): ArrowSlot[] {
  const slots: ArrowSlot[] = [];
  pieces.forEach((piece, i) => {
    const m = LINE_RE.exec(piece.text.trim());
    if (!m) return;
    const h = piece.height;
    const prefix = m[1] ?? m[2];
    if (prefix !== undefined) {
      if (SIDE_LETTER_RE.test(prefix)) return;
      slots.push({
        line: i,
        glyph: null,
        known: wayOf(prefix),
        rect: { x: Math.max(0, piece.x - 0.1 * h), y: Math.max(0, piece.y - 0.15 * h), width: Math.min(1.2 * h, 0.45 * piece.width), height: 1.3 * h },
      });
      return;
    }

    let left = -1;
    pieces.forEach((other, j) => {
      if (j === i || !sameRow(piece, other)) return;
      const right = other.x + other.width;
      if (right > piece.x + 0.3 * h || right < piece.x - 2 * h) return;
      if (left < 0 || right > pieces[left].x + pieces[left].width) left = j;
    });
    if (left >= 0) {
      const text = pieces[left].text.trim();
      if (isGlyph(text)) {
        slots.push({ line: i, glyph: left, known: wayOf(text), rect: padded(pieces[left], 0.2) });
        return;
      }
      if (pieces[left].x + pieces[left].width > piece.x - 1.6 * h) return;
    }
    // Nothing just left of it: an arrow the reader passed over entirely, or none.
    slots.push({
      line: i,
      glyph: null,
      known: null,
      rect: { x: Math.max(0, piece.x - 1.6 * h), y: Math.max(0, piece.y - 0.15 * h), width: 1.5 * h, height: 1.3 * h },
    });
  });
  return slots;
}

/**
 * Which way the arrow in a small square greyscale crop points, or null when
 * there isn't one. An arrow's head is its wide end, so an arrow pointing up
 * carries more of its ink in its top half. Ink is whatever stands out from
 * the background, dark on light or light on dark; a mark against the crop's
 * right edge is the line's own first figure, and is left out.
 */
export function arrowIn(gray: readonly number[], size: number): ArrowWay | null {
  if (size < 8 || gray.length !== size * size) return null;
  const border: number[] = [];
  for (let k = 0; k < size; k++) {
    border.push(gray[k], gray[(size - 1) * size + k], gray[k * size], gray[k * size + size - 1]);
  }
  border.sort((a, b) => a - b);
  const background = border[Math.floor(border.length / 2)];
  const ink = gray.map(v => Math.abs(v - background) > 64);

  const inColumn = (x: number) => {
    let n = 0;
    for (let y = 0; y < size; y++) if (ink[y * size + x]) n++;
    return n;
  };
  const runs: { from: number; to: number; mass: number }[] = [];
  for (let x = 0; x < size; x++) {
    const n = inColumn(x);
    if (n === 0) continue;
    const last = runs[runs.length - 1];
    if (last && last.to === x - 1) {
      last.to = x;
      last.mass += n;
    } else runs.push({ from: x, to: x, mass: n });
  }
  const mark = runs.filter(r => r.to < size - 1).sort((a, b) => b.mass - a.mass)[0];
  if (!mark) return null;

  const perRow: number[] = [];
  for (let y = 0; y < size; y++) {
    let n = 0;
    for (let x = mark.from; x <= mark.to; x++) if (ink[y * size + x]) n++;
    perRow.push(n);
  }
  const top = perRow.findIndex(n => n > 0);
  const bottom = size - 1 - [...perRow].reverse().findIndex(n => n > 0);
  const tall = bottom - top + 1;
  const wide = mark.to - mark.from + 1;
  // Too small to be an arrow, or too flat: a speck, a dash, an underline.
  if (tall < size * 0.35 || wide > tall * 1.6) return null;

  let weight = 0;
  let total = 0;
  perRow.forEach((n, y) => {
    weight += n * y;
    total += n;
  });
  const lean = (weight / total - (top + bottom) / 2) / tall;
  if (lean < -0.06) return 'up';
  if (lean > 0.06) return 'down';
  return null;
}

/**
 * `pieces` with the arrow, where it's known which way it points, put back
 * in front of its line as "↑" or "↓". Whatever the arrow was
 * misread as goes, known or not: the line stands better on its own than
 * after a "|".
 */
export function settleArrows(pieces: readonly TextBox[], slots: readonly ArrowSlot[], ways: readonly (ArrowWay | null)[]): TextBox[] {
  const texts = pieces.map(p => p.text);
  const drop = new Set<number>();
  slots.forEach((slot, k) => {
    const m = LINE_RE.exec(pieces[slot.line].text.trim());
    if (!m) return;
    const way = ways[k] ?? slot.known;
    if (slot.glyph !== null) drop.add(slot.glyph);
    texts[slot.line] = way ? `${way === 'up' ? '\u2191' : '\u2193'} ${m[3]}` : m[3];
  });
  return pieces.flatMap((p, i) => (drop.has(i) ? [] : [{ ...p, text: texts[i] }]));
}
