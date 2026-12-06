/**
 * After binvis by Aldo Cortesi (https://corte.si/posts/visualisation/binvis/): the file laid
 * along a Hilbert curve and coloured by byte class, as with binvis's defaults (`-c class -m
 * hilbert -t unrolled -s 256`). The Python scurve code behind it carries no license, so this is a
 * reimplementation of the idea with the same layout and colours, not a port.
 *
 * The picture is 256 by 1024: four 256 by 256 Hilbert curves stacked top to bottom, each starting
 * at its top left corner and ending at its bottom left, so the four join into one path. Pixel i
 * shows the byte at floor(i * size / 262144), so a large file is sampled and a small one is
 * stretched, as in binvis. Colours: 0x00 black, 0xFF white, printable ASCII (Python's
 * string.printable) blue, anything else red.
 *
 * Changes: shown at twice the size with square pixels, and an empty file gives a plain grey
 * picture where binvis stops with an error.
 */

import type { Artwork } from '../../core/types.ts';

const SIDE = 256;
const QUADS = 4;
const POINTS = SIDE * SIDE;

const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];
const BLUE = [55, 126, 184];
const RED = [228, 26, 28];

/** The colour of each byte value. */
const CLASS: number[][] = Array.from({ length: 256 }, (_, c) =>
  c === 0 ? BLACK : c === 255 ? WHITE : (c >= 0x20 && c <= 0x7e) || (c >= 0x09 && c <= 0x0d) ? BLUE : RED,
);

/**
 * The point at distance d along a Hilbert curve on an n by n grid (n a power of two), oriented
 * like scurve's to start at (0, 0) and end at (0, n - 1).
 */
function hilbert(n: number, d: number): [number, number] {
  let x = 0;
  let y = 0;
  let t = d;
  for (let s = 1; s < n; s *= 2) {
    const rx = 1 & (t >> 1);
    const ry = 1 & (t ^ rx);
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      [x, y] = [y, x];
    }
    x += s * rx;
    y += s * ry;
    t >>= 2;
  }
  // The usual construction ends at (n - 1, 0); its mirror in the diagonal ends at (0, n - 1).
  return [y, x];
}

let curve: Uint32Array | null = null;

/** Pixel index of each point along the curve, computed once. */
function layout(): Uint32Array {
  if (!curve) {
    curve = new Uint32Array(POINTS);
    for (let i = 0; i < POINTS; i++) {
      const [x, y] = hilbert(SIDE, i);
      curve[i] = y * SIDE + x;
    }
  }
  return curve;
}

export function binvis(bytes: Uint8Array): Artwork {
  const pixels = new Uint8ClampedArray(SIDE * SIDE * QUADS * 4);
  const n = bytes.length;
  if (n === 0) {
    for (let p = 0; p < pixels.length; p += 4) {
      pixels[p] = pixels[p + 1] = pixels[p + 2] = 128;
      pixels[p + 3] = 255;
    }
  } else {
    const at = layout();
    const step = n / (POINTS * QUADS);
    for (let q = 0; q < QUADS; q++) {
      for (let i = 0; i < POINTS; i++) {
        const [r, g, b] = CLASS[bytes[Math.floor((i + q * POINTS) * step)]];
        const p = (at[i] + q * POINTS) * 4;
        pixels[p] = r;
        pixels[p + 1] = g;
        pixels[p + 2] = b;
        pixels[p + 3] = 255;
      }
    }
  }
  return { kind: 'raster', width: SIDE, height: SIDE * QUADS, scale: 2, pixels };
}
