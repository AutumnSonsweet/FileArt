/**
 * Deterministic math for the audio path. Math.exp, Math.pow, Math.tanh and the trigonometric
 * functions may differ in the last bit between engines, and a rendered WAV must be identical in
 * every browser. These use only + - * / and exact operations (floor, round), so they match
 * everywhere. Accuracy is about 1e-15 for exp2 and about 1e-7 for the rest, far below hearing.
 */

import { dcos, dlog2, dsin } from '../../core/dmath.ts';

export { dcos as cos, dsin as sin };

const LN2 = 0.6931471805599453;
const LOG2E = 1.4426950408889634;

/** 1/k! for k = 0..13. */
const FACT = Array.from({ length: 14 }, (_, k) => {
  let f = 1;
  for (let i = 2; i <= k; i++) f *= i;
  return 1 / f;
});

/** 2^n for integer n in [-1074, 1023], built by exact doubling. */
const POW2 = new Float64Array(2098);
{
  let v = 1;
  for (let n = 0; n <= 1023; n++, v *= 2) POW2[n + 1074] = v;
  v = 1;
  for (let n = 0; n >= -1074; n--, v /= 2) POW2[n + 1074] = v;
}

export function exp2(x: number): number {
  if (x !== x) return NaN;
  if (x >= 1024) return Infinity;
  if (x < -1074) return 0;
  const n = Math.round(x);
  const t = (x - n) * LN2;
  let p = FACT[13];
  for (let k = 12; k >= 0; k--) p = p * t + FACT[k];
  const k = n < -1022 ? -1022 : n;
  // Split the scaling so a subnormal result is still reached in two exact-ish steps.
  return p * POW2[k + 1074] * POW2[n - k + 1074];
}

export function exp(x: number): number {
  return exp2(x * LOG2E);
}

/** a^b for a > 0. */
export function pow(a: number, b: number): number {
  return exp2(b * dlog2(a));
}

export function tan(x: number): number {
  return dsin(x) / dcos(x);
}

export function tanh(x: number): number {
  if (x > 20) return 1;
  if (x < -20) return -1;
  if (x > -1e-5 && x < 1e-5) return x;
  const e = exp(2 * x);
  return (e - 1) / (e + 1);
}

export function hypot(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}
