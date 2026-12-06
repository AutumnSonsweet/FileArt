/**
 * Deterministic math. Math.sin, Math.log and friends may differ in the last bit between
 * engines; these versions use only exact IEEE operations, so shapes and decisions built
 * from them are identical everywhere. Accuracy is about 1e-7, plenty for art.
 */

import { mix, unit } from './rng.ts';

export const PI = 3.141592653589793;
export const TAU = 2 * PI;
const HALF_PI = PI / 2;

export function dsin(x: number): number {
  x -= TAU * Math.round(x / TAU);
  if (x > HALF_PI) x = PI - x;
  else if (x < -HALF_PI) x = -PI - x;
  const x2 = x * x;
  return x * (1 + x2 * (-1 / 6 + x2 * (1 / 120 + x2 * (-1 / 5040 + x2 * (1 / 362880 + x2 * (-1 / 39916800))))));
}

export function dcos(x: number): number {
  return dsin(x + HALF_PI);
}

/** log2 for x > 0. */
export function dlog2(x: number): number {
  if (!(x > 0)) return -Infinity;
  let e = 0;
  while (x >= 2) { x /= 2; e++; }
  while (x < 1) { x *= 2; e--; }
  const t = (x - 1) / (x + 1);
  const t2 = t * t;
  const ln = 2 * t * (1 + t2 * (1 / 3 + t2 * (1 / 5 + t2 * (1 / 7 + t2 * (1 / 9 + t2 / 11)))));
  return e + ln / 0.6931471805599453;
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Smooth 1-D value noise in [0, 1). */
export function noise1(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = unit(mix(seed, i));
  const b = unit(mix(seed, i + 1));
  return a + (b - a) * f * f * (3 - 2 * f);
}

/** Fractal value noise in [0, 1). */
export function fbm(x: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise1(x, seed + o * 1013);
    norm += amp;
    amp *= 0.5;
    x *= 2;
  }
  return sum / norm;
}

/** Round for stable SVG output. */
export function r1(x: number): string {
  const v = Math.round(x * 10) / 10;
  return Object.is(v, -0) ? '0' : String(v);
}
