import * as ImagePicker from 'expo-image-picker';
import SlipOcr, { TextPiece } from '@/modules/slip-ocr';
import { arrowIn, arrowSlots, readingOrder, settleArrows } from '@/utils/ocrLayout';
import { colorProfile } from '@/utils/slipLooks';

/**
 * The on-device half of scanning a slip: pick a screenshot, read its text.
 * Apple Vision does the reading, entirely on the phone — the image never
 * leaves it. Making sense of the text is utils/slipParser.ts.
 *
 * The reading is done by the app's own native module (modules/slip-ocr),
 * which hands back where each piece of text sits and reads names letter by
 * letter. expo-text-extractor stays as a fallback for a build without it.
 */

type TextExtractor = typeof import('expo-text-extractor');

let cached: TextExtractor | null | undefined;

/**
 * Loaded on first use rather than imported, and allowed to fail. The text
 * reader is a native module of its own, so a build without it compiled in —
 * Expo Go, or any build from before it was added — throws the moment it is
 * required. Caught here, that just hides the Scan button instead of taking the
 * Add Bet sheet down with it.
 */
function textExtractor(): TextExtractor | null {
  if (cached === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('expo-text-extractor') as TextExtractor;
      cached = mod.isSupported ? mod : null;
    } catch {
      cached = null;
    }
  }
  return cached;
}

/**
 * Vision's language correction nudges what it reads towards dictionary words,
 * which is how "Skattebo" came back as "Skatebo". A slip is mostly names and
 * figures, and a screenshot is sharp enough to read letter by letter, so it
 * stays off.
 */
const LANGUAGE_CORRECTION = false;

export function canScanSlips(): boolean {
  return SlipOcr !== null || textExtractor() !== null;
}

/**
 * What was read off a slip: one string per run of text. `rowsKnown` when they
 * were put in reading order from where each sat, with figures printed side by
 * side joined up (utils/ocrLayout.ts) — the fallback reader can't say where
 * anything was, so its lines come in whatever order it read them.
 *
 * `colors` is how much of the screenshot is each colour (colorProfile in
 * utils/slipLooks.ts), for knowing its book by. Null from the fallback
 * reader, which can't sample the image.
 */
export interface SlipText {
  /** The screenshot it was read off, to show while the bet is checked. */
  uri: string;
  lines: string[];
  rowsKnown: boolean;
  colors: number[] | null;
}

/** The screenshot's colours, if the app's reader can sample it. Never fails the scan. */
async function sampleColors(path: string): Promise<number[] | null> {
  if (typeof SlipOcr?.sample !== 'function') return null;
  try {
    return colorProfile(await SlipOcr.sample(path));
  } catch {
    return null;
  }
}

/** How big the crops an arrow is looked for in are: plenty for a glyph. */
const ARROW_CROP = 24;

/**
 * Pick'em arrows Vision didn't read, read off the image instead (arrowSlots
 * in utils/ocrLayout.ts). Without the crops — a build from before they were
 * added — the lines are just left without them.
 */
async function withArrows(path: string, pieces: TextPiece[]): Promise<TextPiece[]> {
  const slots = arrowSlots(pieces);
  if (slots.length === 0) return pieces;
  const unknown = slots.filter(s => s.known === null);
  let crops: number[][] = [];
  if (unknown.length > 0 && typeof SlipOcr?.crops === 'function') {
    try {
      crops = await SlipOcr.crops(path, unknown.flatMap(s => [s.rect.x, s.rect.y, s.rect.width, s.rect.height]), ARROW_CROP);
    } catch {
      crops = [];
    }
  }
  let k = 0;
  const ways = slots.map(s => s.known ?? arrowIn(crops[k++] ?? [], ARROW_CROP));
  return settleArrows(pieces, slots, ways);
}

/** Reads the text off the screenshot at `uri`, as picked (pickSlipImages). */
export async function readSlip(uri: string): Promise<SlipText> {
  if (SlipOcr) {
    const path = uri.replace('file://', '');
    const pieces = await withArrows(path, await SlipOcr.recognize(path, LANGUAGE_CORRECTION));
    return { uri, lines: readingOrder(pieces), rowsKnown: true, colors: await sampleColors(path) };
  }
  const extractor = textExtractor();
  if (!extractor) throw new Error('Text recognition is not available in this build.');
  return { uri, lines: await extractor.extractTextFromImage(uri), rowsKnown: false, colors: null };
}

/**
 * Opens the photo library for screenshots of slips: one, or several at once,
 * in the order they're picked. Resolves to where each is, or null if the
 * picker is backed out of. The system photo picker needs no photo-library
 * permission — it only ever hands over the images chosen.
 */
export async function pickSlipImages(): Promise<string[] | null> {
  if (!canScanSlips()) throw new Error('Text recognition is not available in this build.');

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    // As many as the system allows, numbered in the order they're picked.
    selectionLimit: 0,
    orderedSelection: true,
    // Full quality: recompressing a screenshot blurs exactly the small print
    // the reader needs.
    quality: 1,
    exif: false,
  });
  if (result.canceled) return null;
  const uris = (result.assets ?? []).map(a => a.uri).filter((u): u is string => !!u);
  return uris.length > 0 ? uris : null;
}
