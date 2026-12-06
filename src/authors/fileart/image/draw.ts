import { r1 } from '../../../core/dmath.ts';
import { hexRgb } from './palette.ts';
import { H, N, W } from './scene.ts';

export type Pt = readonly [number, number];

/** x coordinate of sample i. */
export function sx(i: number): number {
  return (i * W) / N;
}

export function closed(points: readonly Pt[]): string {
  return points.length ? `M${points.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}Z` : '';
}

export function open(points: readonly Pt[]): string {
  return points.length ? `M${points.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}` : '';
}

/** Polygon under a sampled edge, from sample a to b, down to `bottom`. */
export function under(top: readonly number[], bottom: number, a = 0, b = top.length - 1): Pt[] {
  const pts: Pt[] = [[sx(a), bottom]];
  for (let i = a; i <= b; i++) pts.push([sx(i), top[i]]);
  pts.push([sx(b), bottom]);
  return pts;
}

/** Runs of samples where the edge rises above `level`. */
export function runs(top: readonly number[], level: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start = -1;
  for (let i = 0; i <= top.length; i++) {
    const up = i < top.length && top[i] < level - 0.5;
    if (up && start < 0) start = i;
    if (!up && start >= 0) {
      out.push([Math.max(0, start - 1), Math.min(top.length - 1, i)]);
      start = -1;
    }
  }
  return out;
}

/**
 * A polyline as one absolute move and relative steps between points rounded to tenths, so the
 * text stays short and every vertex lands exactly where an absolute path would put it.
 */
export function relPath(points: readonly Pt[], close = false): string {
  if (!points.length) return '';
  const q = points.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]);
  let d = `M${r1(q[0][0] / 10)} ${r1(q[0][1] / 10)}`;
  for (let n = 1; n < q.length; n++) d += `${n > 1 ? ' ' : 'l'}${r1((q[n][0] - q[n - 1][0]) / 10)} ${r1((q[n][1] - q[n - 1][1]) / 10)}`;
  return close ? `${d}Z` : d;
}

/** A smooth closed curve through the points (Catmull-Rom as cubic Béziers). */
export function smoothClosed(points: readonly Pt[]): string {
  const n = points.length;
  if (n < 3) return closed(points);
  const at = (i: number) => points[(i + n) % n];
  let d = `M${r1(at(0)[0])} ${r1(at(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return `${d}Z`;
}

export function svgDocument(defs: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs}</defs>${body}</svg>`;
}

/** Fine paper grain: speckles in `color` at low opacity. */
export function grainFilter(id: string, color: string, seed: number, strength = 0.5): string {
  const [r, g, b] = hexRgb(color).map((v) => r1(v / 255));
  return `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${seed % 1000}"/><feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 ${r1(strength * 4)} -${r1(strength * 2.2)}"/></filter>`;
}
