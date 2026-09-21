import * as ImagePicker from 'expo-image-picker';

/**
 * The on-device half of scanning a slip: pick a screenshot, read its text.
 * Apple Vision does the reading on iOS (ML Kit on Android), entirely on the
 * phone — the image never leaves it. Making sense of the text is
 * utils/slipParser.ts.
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

export function canScanSlips(): boolean {
  return textExtractor() !== null;
}

/**
 * Opens the photo library for a screenshot and reads the text off it, one
 * string per line. Resolves to null if the picker is backed out of. The
 * system photo picker needs no photo-library permission — it only ever hands
 * over the one image chosen.
 */
export async function readSlipFromLibrary(): Promise<string[] | null> {
  const extractor = textExtractor();
  if (!extractor) throw new Error('Text recognition is not available in this build.');

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    // Full quality: recompressing a screenshot blurs exactly the small print
    // the reader needs.
    quality: 1,
    exif: false,
  });
  if (result.canceled || !result.assets?.[0]?.uri) return null;

  return extractor.extractTextFromImage(result.assets[0].uri);
}
