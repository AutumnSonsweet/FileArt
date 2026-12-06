/** Messages between the page and the analysis worker. */

import type { AuthorInfo } from '../authors/catalog.ts';
import type { Artwork, FormatInfo, Medium, Score, Texture, TextPiece } from '../core/types.ts';

/** What the page shows about a loaded file. */
export interface FileSummary {
  size: number;
  format: FormatInfo;
  sha256: string;
  distinct: number;
  density: number;
  sections: Array<{ start: number; end: number; texture: Texture }>;
  entries: number | null;
  lines: number | null;
  /**
   * Set when the dropped file was an article, picture or WAV FileArt made; the summary then
   * describes the file read back from it. `dropped` is the size of the dropped work, and
   * `author` and `style` name its theme (empty when a picture or WAV did not record one).
   */
  restored: { medium: Medium; author: string; style: string; dropped: number; bytes: Uint8Array } | null;
  /** Every author and style this version has. */
  catalog: readonly AuthorInfo[];
}

export interface MusicResult {
  medium: 'music';
  score: Score;
  seconds: number;
  wav: ArrayBuffer;
  midi: Uint8Array;
  /** Recorded instruments that could not be fetched; the synthesizer played their parts. */
  missing: string[];
}

export interface ImageResult {
  medium: 'image';
  artwork: Artwork;
}

export interface TextResult {
  medium: 'text';
  /** The opening of the piece; long pieces are cut to TEXT_PREVIEW paragraphs. */
  piece: TextPiece;
  /** Size of the whole piece. */
  paragraphs: number;
  chars: number;
  /** The whole piece as UTF-8 plain text. */
  plain: Blob;
}

export type Work = MusicResult | ImageResult | TextResult;

export interface RenderRequest {
  medium: Medium;
  author: string;
  style: string;
}

export type ToWorker =
  /**
   * With `restore`, the file must be a work to read back; anything else fails with NOT_A_WORK.
   * With `plain`, the file is taken as it is and never read as a work.
   */
  | { id: number; type: 'load'; file: Blob; restore?: boolean; plain?: boolean }
  | ({ id: number; type: 'render' } & RenderRequest);

export type FromWorker =
  | { id: number; type: 'loaded'; summary: FileSummary }
  | { id: number; type: 'progress'; value: number }
  | { id: number; type: 'done'; work: Work }
  | { id: number; type: 'error'; message: string };

/** Largest file the page reads. */
export const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Largest file written out as an article. An article spells out every bit, at many times the
 * file's size, so past this the text tab says the file is too long to write out.
 */
export const MAX_TEXT_BYTES = 1024 * 1024;

/**
 * Error message when a file given to restore holds no file, followed by ":" and the extension
 * its format usually has ("jpg", "txt", or "" when unknown), so the page can say why.
 */
export const NOT_A_WORK = 'not-a-work';

/** Error message when a file is over MAX_TEXT_BYTES. */
export const TOO_LONG = 'too-long';

/**
 * Largest work that is read back into a file: an article, picture or recording made from a file
 * of up to MAX_BYTES, which may itself be several times larger.
 */
export const MAX_RESTORE_BYTES = 96 * 1024 * 1024;

/** Error message for a file over MAX_BYTES that is not an article. */
export const TOO_LARGE = 'too-large';

/** Paragraphs of a text work sent to the page for display. */
export const TEXT_PREVIEW = 12;
