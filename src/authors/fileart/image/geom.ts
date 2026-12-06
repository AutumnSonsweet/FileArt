/**
 * Plane geometry for the pictures, built only on + - * / so every engine lands on the same
 * coordinates (Math.sqrt, Math.hypot and Math.acos may differ in the last bit).
 */

import { PI, clamp, dcos, dlog2 } from '../../../core/dmath.ts';
import type { Pt } from './draw.ts';

/** x to the power p, for x >= 0: through log2 and a series for the fractional power of two. */
export function dpow(x: number, p: number): number {
  if (!(x > 0)) return 0;
  const y = p * dlog2(x);
  let n = Math.floor(y);
  const t = (y - n) * 0.6931471805599453;
  let term = 1;
  let sum = 1;
  for (let k = 1; k < 14; k++) {
    term *= t / k;
    sum += term;
  }
  for (; n > 0; n--) sum *= 2;
  for (; n < 0; n++) sum /= 2;
  return sum;
}

/** Square root by Newton's method from a scaled first guess. */
export function dsqrt(x: number): number {
  if (!(x > 0)) return 0;
  let m = x;
  let scale = 1;
  while (m > 4) { m /= 4; scale *= 2; }
  while (m < 1) { m *= 4; scale /= 2; }
  let g = (1 + m) / 2;
  for (let i = 0; i < 6; i++) g = (g + m / g) / 2;
  return g * scale;
}

export function dhypot(x: number, y: number): number {
  return dsqrt(x * x + y * y);
}

/** acos by bisection on dcos, for x in [-1, 1]. */
export function dacos(x: number): number {
  x = clamp(x, -1, 1);
  let lo = 0;
  let hi = PI;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (dcos(mid) > x) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Clip a convex polygon to the half-plane where (p - m) . n <= 0. */
export function clipHalf(poly: readonly Pt[], mx: number, my: number, nx: number, ny: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = (a[0] - mx) * nx + (a[1] - my) * ny;
    const db = (b[0] - mx) * nx + (b[1] - my) * ny;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export function centroid(poly: readonly Pt[]): Pt {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-9) return poly[0];
  return [cx / (3 * a), cy / (3 * a)];
}

/** Distance from p to the nearest edge of the polygon. */
export function inradius(poly: readonly Pt[], p: Pt): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    const dx = bx - ax;
    const dy = by - ay;
    const t = clamp(((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    best = Math.min(best, dhypot(p[0] - ax - t * dx, p[1] - ay - t * dy));
  }
  return best;
}

/** Shrink a polygon toward a point by factor k. */
export function shrink(poly: readonly Pt[], o: Pt, k: number): Pt[] {
  return poly.map(([x, y]) => [o[0] + (x - o[0]) * k, o[1] + (y - o[1]) * k]);
}
