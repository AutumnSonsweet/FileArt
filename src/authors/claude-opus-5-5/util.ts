/** Small exact helpers shared by the three readers. Only + - * / and the dmath functions. */

import { clamp } from '../../core/dmath.ts';

/** Square root by Newton's method from a scaled first guess; the same in every engine. */
export function dsqrt(x: number): number {
  if (!(x > 0)) return 0;
  let m = x;
  let scale = 1;
  while (m > 4) {
    m /= 4;
    scale *= 2;
  }
  while (m < 1) {
    m *= 4;
    scale /= 2;
  }
  let g = (1 + m) / 2;
  for (let i = 0; i < 6; i++) g = (g + m / g) / 2;
  return g * scale;
}

/** A coordinate with one decimal, as SVG text. */
export function f1(x: number): string {
  const v = Math.round(x * 10) / 10;
  return v === 0 ? '0' : String(v);
}

/** Two decimals, for fine strokes and opacities. */
export function f2(x: number): string {
  const v = Math.round(x * 100) / 100;
  return v === 0 ? '0' : String(v);
}

export type Rgb = readonly [number, number, number];

export function hex(c: string): Rgb {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function css([r, g, b]: Rgb): string {
  const h = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function blend(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
