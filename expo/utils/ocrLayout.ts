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
