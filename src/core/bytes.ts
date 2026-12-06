import { densityOf } from './profile.ts';
import { hashRange } from './rng.ts';

/** What a slice of bytes looks like up close. Shared by authors that map time or space to offsets. */
export interface Region {
  start: number;
  end: number;
  /** Changes whenever any byte in the slice changes. */
  hash: number;
  /** Most common byte. */
  mode: number;
  /** Bytes that differ from the most common one. Zero for a uniform fill. */
  odd: number;
  density: number;
}

const counts = new Uint32Array(256);

export function region(bytes: Uint8Array, start: number, end: number): Region {
  counts.fill(0);
  for (let i = start; i < end; i++) counts[bytes[i]]++;
  let mode = 0;
  for (let k = 1; k < 256; k++) if (counts[k] > counts[mode]) mode = k;
  const n = end - start;
  return {
    start,
    end,
    hash: hashRange(bytes, start, end),
    mode,
    odd: n - counts[mode],
    density: densityOf(counts, n),
  };
}

/** Split [0, size) into `parts` contiguous slices; slices may be empty when size < parts. */
export function slices(size: number, parts: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < parts; i++) out.push([Math.floor((i * size) / parts), Math.floor(((i + 1) * size) / parts)]);
  return out;
}

/** Bytes at the start of the file, padded with zeros to `length`. */
export function head(bytes: Uint8Array, length: number): Uint8Array {
  const out = new Uint8Array(length);
  out.set(bytes.subarray(0, length));
  return out;
}
