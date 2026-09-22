import { requireOptionalNativeModule } from 'expo';

/**
 * A run of text Vision read off an image, and where it sits, in pixels from
 * the image's top-left corner.
 */
export interface TextPiece {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SlipOcrModule {
  /**
   * Reads every run of text off the image at `path` (a file path, not a
   * file:// URI). `languageCorrection` lets Vision nudge what it reads
   * towards dictionary words.
   */
  recognize(path: string, languageCorrection: boolean): Promise<TextPiece[]>;
}

/**
 * The native side is ios/SlipOcrModule.swift. Null in any build without it
 * compiled in — Expo Go, the web, or an install from before it was added.
 */
export default requireOptionalNativeModule<SlipOcrModule>('SlipOcr');
