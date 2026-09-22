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

/** An image shrunk to a few thousand pixels: red, green, blue, row by row from the top. */
export interface ImageSample {
  width: number;
  height: number;
  rgb: number[];
}

interface SlipOcrModule {
  /**
   * Reads every run of text off the image at `path` (a file path, not a
   * file:// URI). `languageCorrection` lets Vision nudge what it reads
   * towards dictionary words.
   */
  recognize(path: string, languageCorrection: boolean): Promise<TextPiece[]>;
  /**
   * The image at `path`, 48 pixels across. Missing from builds made before
   * it was added.
   */
  sample?(path: string): Promise<ImageSample>;
  /**
   * Greyscale crops of the image at `path`, `size` pixels square, 0–255 row
   * by row: one per rect, given as four numbers apiece (x, y, width, height
   * in pixels). An empty array for a rect off the image. Missing from builds
   * made before it was added.
   */
  crops?(path: string, rects: number[], size: number): Promise<number[][]>;
}

/**
 * The native side is ios/SlipOcrModule.swift. Null in any build without it
 * compiled in — Expo Go, the web, or an install from before it was added.
 */
export default requireOptionalNativeModule<SlipOcrModule>('SlipOcr');
