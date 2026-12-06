/// <reference lib="webworker" />
/** Draws the pictures for the example gallery off the main thread, one file at a time. */

import { image } from '../authors/fileart/image/index.ts';
import { profileFile } from '../core/profile.ts';
import type { Artwork, Localized } from '../core/types.ts';
import { SAMPLES } from '../samples.ts';

export interface Thumb {
  id: string;
  size: number;
  format: Localized;
  style: string;
  artwork: Artwork;
}

/** Ask for these sample ids, each drawn in the paired image style. */
export type ThumbRequest = Array<{ id: string; style: string }>;

declare const self: DedicatedWorkerGlobalScope;

self.onmessage = ({ data }: MessageEvent<ThumbRequest>) => {
  for (const { id, style } of data) {
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) continue;
    const bytes = sample.bytes();
    const profile = profileFile(bytes);
    // A style this version no longer has falls back to the first one rather than failing.
    const known = image.styles.some((s) => s.id === style) ? style : image.styles[0].id;
    const artwork = image.read({ bytes, profile, style: known });
    const thumb: Thumb = { id, size: bytes.length, format: profile.format.name, style: known, artwork };
    self.postMessage(thumb, artwork.kind === 'raster' ? [artwork.pixels.buffer] : []);
  }
};
