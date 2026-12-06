/**
 * After Bin2PNG by Ingolfur Agustsson: the bytes, three at a time, become the red, green and blue
 * of one pixel, filling rows left to right and top to bottom. Bin2PNG has no license, so this is
 * a reimplementation of the idea, not a port.
 *
 * Changes: Bin2PNG makes rows 32,768 pixels wide and marks unused pixels transparent; here the
 * picture is as near square as the pixel count allows, unused pixels show a light checkerboard,
 * and a small picture is scaled up to about 512 pixels across.
 */

import type { Artwork } from '../../core/types.ts';

/** Smallest w with w * w >= n, exactly. */
function ceilSqrt(n: number): number {
  let w = Math.ceil(Math.sqrt(n));
  while (w * w < n) w++;
  while (w > 0 && (w - 1) * (w - 1) >= n) w--;
  return w;
}

export function bin2png(bytes: Uint8Array): Artwork {
  const n = bytes.length;
  const used = Math.ceil(n / 3);
  const width = Math.max(1, ceilSqrt(used));
  const height = Math.max(1, Math.ceil(used / width));
  const pixels = new Uint8ClampedArray(width * height * 4);
  const whole = n - (n % 3);
  let p = 0;
  for (let i = 0; i < whole; i += 3, p += 4) {
    pixels[p] = bytes[i];
    pixels[p + 1] = bytes[i + 1];
    pixels[p + 2] = bytes[i + 2];
    pixels[p + 3] = 255;
  }
  if (whole < n) {
    // One or two bytes left: they fill red, then green.
    pixels[p] = bytes[whole];
    if (whole + 1 < n) pixels[p + 1] = bytes[whole + 1];
    pixels[p + 3] = 255;
    p += 4;
  }
  for (let k = p >> 2; k < width * height; k++, p += 4) {
    const v = ((k % width) + Math.floor(k / width)) & 1 ? 0xcc : 0xff;
    pixels[p] = pixels[p + 1] = pixels[p + 2] = v;
    pixels[p + 3] = 255;
  }
  return { kind: 'raster', width, height, scale: Math.max(1, Math.floor(512 / width)), pixels };
}
