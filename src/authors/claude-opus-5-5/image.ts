/**
 * Claude Opus 5.5, picture: a slide of diatoms under coloured light.
 *
 * Diatoms are single cells that live in shells of glass, each species with its own pattern of
 * pores and ribs. Victorian microscopists arranged them by hand into rosettes; under Rheinberg
 * illumination, a coloured filter turns the empty field one colour and every edge of glass
 * another. Here the file is cut into slices in reading order and each slice grows one shell:
 * the slice alone sets its species, pattern and fineness, so equal slices grow equal shells and
 * a one-byte edit regrows one shell. Size, slot and angle come from the file's length; the
 * light comes from the length and the first 64 bytes. A bigger file fills the slide: more
 * rings in the rosette, more loose shells around it.
 */

import { region, slices } from '../../core/bytes.ts';
import { PI, TAU, clamp, dcos, dlog2, dsin } from '../../core/dmath.ts';
import { L } from '../../core/lang.ts';
import { Rng, hashRange, mix } from '../../core/rng.ts';
import type { Artwork, Reader } from '../../core/types.ts';
import { type Rgb, blend, css, dsqrt, f1, f2, hex } from './util.ts';

export const W = 1200;
export const H = 1500;
const CX = W / 2;
const CY = H / 2;

/* ---------------------------------------------------------------- light */

interface Light {
  /** The field: bright centre, the colour of the stop, its dark rim. */
  field: readonly [string, string, string];
  /** Edge light from the two halves of the ring filter, and the white of thick glass. */
  a: string;
  b: string;
  core: string;
}

const LIGHTS: readonly Light[] = [
  { field: ['#24489a', '#122a66', '#050b22'], a: '#ffc76a', b: '#ff8f6b', core: '#fff4dc' },
  { field: ['#17706b', '#0b3d3c', '#021413'], a: '#ffa3b4', b: '#ffd9a6', core: '#fff1ef' },
  { field: ['#5a2266', '#2e0f38', '#0d0311'], a: '#a6f2cf', b: '#e9f7a1', core: '#f2fff8' },
  { field: ['#1c2633', '#0d131b', '#020304'], a: '#e4ecff', b: '#9fd2ff', core: '#ffffff' },
  { field: ['#7a1a2c', '#3f0b16', '#120205'], a: '#ffe27c', b: '#fff1b8', core: '#fffbe8' },
  { field: ['#2f5a2a', '#173014', '#050c04'], a: '#ffb48c', b: '#ffe28c', core: '#fff6ea' },
];

interface Ink {
  edge: string;
  fine: string;
  core: string;
  /** The field colour, for clear glass that shows the light behind it. */
  clear: string;
}

/* ---------------------------------------------------------------- shapes */

const deg = (a: number) => f1((a * 180) / PI);
const pt = (r: number, a: number) => `${f1(r * dcos(a))} ${f1(r * dsin(a))}`;

/** (1 - t^2)^q for q in {0.5, 0.75, 1}, without Math.pow. */
function bulge(t: number, q: number): number {
  const x = Math.max(0, 1 - t * t);
  if (q === 1) return x;
  const s = dsqrt(x);
  return q === 0.5 ? s : s * dsqrt(s);
}

/** A soft bump, 1 at 0, 0 beyond |x| = 1. */
function bump(x: number): number {
  const v = 1 - x * x;
  return v > 0 ? v * v : 0;
}

/** A ring of `n` dots: one dashed circle, its dash pattern fixed by pathLength. */
function dots(r: number, n: number, size: number, color: string, offset = 0, opacity = 1): string {
  const o = offset ? ` stroke-dashoffset="${f2(offset)}"` : '';
  const op = opacity < 1 ? ` stroke-opacity="${f2(opacity)}"` : '';
  return `<circle r="${f1(r)}" pathLength="${n}" stroke-dasharray="0 1"${o} stroke="${color}" stroke-width="${f2(size)}"${op}/>`;
}

/** Areolae over a disc from radius `inner` to `outer`. */
function areolae(inner: number, outer: number, rows: number, pattern: number, c: number, color: string, rng: Rng): string {
  const out: string[] = [];
  rows = Math.max(8, Math.min(rows, Math.floor((TAU * outer) / 3.4)));
  const pitch = (TAU * outer) / rows;
  const step = pitch * (0.92 + 0.3 * rng.float());
  const swell = rng.float() * 1.2 - 0.6;
  const fasc = 4 + 2 * rng.int(4);
  let m = 0;
  for (let r = outer; r > inner + step * 0.4; r -= step, m++) {
    let k = rows;
    if (pattern === 2) k = Math.max(fasc, fasc * Math.round((TAU * r) / pitch / fasc));
    const room = (TAU * r) / k;
    const t = (r - inner) / Math.max(1, outer - inner);
    const size = Math.min(room * 0.62, pitch * (0.36 + 0.16 * c) * (1 + swell * (t - 0.5)));
    if (size < 0.5) break;
    out.push(dots(r, k, size, color, pattern === 1 && m % 2 ? 0.5 : 0, 0.55 + 0.4 * t));
  }
  return out.join('');
}

function disc(s: number, rng: Rng, c: number, ink: Ink): string {
  const R = s / 2;
  const rows = 2 * (10 + rng.int(12) + Math.round(16 * c));
  const pattern = rng.int(3);
  const hyal = R * (0.05 + 0.25 * rng.float());
  const out = [`<circle r="${f1(R)}" fill="url(#glass)"/>`];
  out.push(areolae(hyal, R * 0.88, rows, pattern, c, ink.fine, rng));
  out.push(dots(R * 0.965, rows, Math.max(0.7, R * 0.016), ink.core, 0, 0.8));
  out.push(`<circle r="${f1(R)}" stroke="url(#lit)" stroke-width="${f2(Math.max(1.2, R * 0.03))}"/>`);
  out.push(`<circle r="${f1(R * 0.93)}" stroke="${ink.edge}" stroke-opacity=".4" stroke-width="${f2(Math.max(0.5, R * 0.007))}"/>`);
  if (hyal > R * 0.14) {
    const n = 5 + rng.int(4);
    out.push(`<circle r="${f1(hyal * 0.92)}" fill="${ink.clear}" fill-opacity=".35" stroke="${ink.edge}" stroke-opacity=".35" stroke-width="${f2(Math.max(0.5, R * 0.006))}"/>`);
    out.push(dots(hyal * 0.5, n, Math.max(1, hyal * 0.16), ink.core, 0, 0.85));
  } else {
    out.push(`<circle r="${f1(Math.max(1, R * 0.03))}" fill="${ink.core}"/>`);
  }
  // A few labiate processes break the symmetry, as they do in life.
  const lab = rng.int(4);
  for (let i = 0; i < lab; i++) {
    const a = rng.float() * TAU;
    out.push(`<circle cx="${f1(R * 0.84 * dcos(a))}" cy="${f1(R * 0.84 * dsin(a))}" r="${f1(Math.max(1, R * 0.03))}" fill="${ink.core}" fill-opacity=".9"/>`);
  }
  return out.join('');
}

function sectored(s: number, rng: Rng, c: number, ink: Ink): string {
  const R = s / 2;
  const S = 2 * (3 + rng.int(5));
  const hub = R * (0.12 + 0.12 * rng.float());
  let bright = '';
  let spokes = '';
  for (let k = 0; k < S; k++) {
    const a0 = (k * TAU) / S;
    const a1 = ((k + 1) * TAU) / S;
    if (k % 2 === 0) bright += `M${pt(hub, a0)}L${pt(R * 0.96, a0)}A${f1(R * 0.96)} ${f1(R * 0.96)} 0 0 1 ${pt(R * 0.96, a1)}L${pt(hub, a1)}Z`;
    spokes += `M${pt(hub, a0)}L${pt(R * 0.96, a0)}`;
  }
  const out = [`<circle r="${f1(R)}" fill="url(#glass)"/>`];
  out.push(`<path d="${bright}" fill="${ink.edge}" fill-opacity="${f2(0.1 + 0.08 * c)}"/>`);
  out.push(areolae(hub, R * 0.9, 2 * (12 + rng.int(10) + Math.round(14 * c)), 1, c, ink.fine, rng));
  out.push(`<path d="${spokes}" stroke="${ink.core}" stroke-opacity=".55" stroke-width="${f2(Math.max(0.6, R * 0.012))}"/>`);
  // An ocellus near the rim of every raised sector.
  for (let k = 0; k < S; k += 2) {
    const a = ((k + 0.5) * TAU) / S;
    const x = R * 0.8 * dcos(a);
    const y = R * 0.8 * dsin(a);
    out.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(Math.max(1.2, R * 0.05))}" stroke="${ink.core}" stroke-width="${f2(Math.max(0.6, R * 0.012))}" fill="${ink.clear}" fill-opacity=".4"/>`);
  }
  let star = '';
  for (let k = 0; k < 2 * S; k++) star += `${k ? 'L' : 'M'}${pt(k % 2 ? hub * 0.55 : hub, (k * PI) / S)}`;
  out.push(`<path d="${star}Z" fill="${ink.clear}" fill-opacity=".55" stroke="${ink.edge}" stroke-width="${f2(Math.max(0.6, R * 0.01))}"/>`);
  out.push(`<circle r="${f1(R)}" stroke="url(#lit)" stroke-width="${f2(Math.max(1.2, R * 0.032))}"/>`);
  return out.join('');
}

function spoked(s: number, rng: Rng, c: number, ink: Ink): string {
  const R = s / 2;
  const K = 2 * (12 + rng.int(10) + Math.round(12 * c));
  const n = Math.min(K, Math.floor((TAU * R * 0.95) / 2.6));
  const inner = R * (0.2 + 0.14 * rng.float());
  let ribs = '';
  for (let k = 0; k < n; k++) ribs += `M${pt(inner, (k * TAU) / n)}L${pt(R * 0.95, (k * TAU) / n)}`;
  let hubRibs = '';
  for (let k = 0; k < n / 2; k++) hubRibs += `M${pt(inner * 0.35, (k * 2 * TAU) / n)}L${pt(inner, (k * 2 * TAU) / n)}`;
  const out = [`<circle r="${f1(R)}" fill="url(#glass)"/>`];
  out.push(`<path d="${ribs}" stroke="${ink.fine}" stroke-width="${f2(Math.max(0.55, R * 0.009))}"/>`);
  out.push(`<path d="${hubRibs}" stroke="${ink.fine}" stroke-opacity=".7" stroke-width="${f2(Math.max(0.5, R * 0.006))}"/>`);
  const rings = 3 + rng.int(4);
  for (let i = 1; i <= rings; i++) {
    const r = inner + ((R * 0.95 - inner) * i) / (rings + 1);
    out.push(`<circle r="${f1(r)}" stroke="${ink.fine}" stroke-opacity=".5" stroke-width="${f2(Math.max(0.45, R * 0.005))}"/>`);
    // Beads where the web crosses the ribs.
    if (c > 0.4) out.push(dots(r, n, Math.max(0.8, R * 0.014), ink.core, 0, 0.6));
  }
  out.push(`<circle r="${f1(inner)}" stroke="${ink.core}" stroke-opacity=".8" stroke-width="${f2(Math.max(0.7, R * 0.014))}"/>`);
  out.push(`<circle r="${f1(inner * 0.35)}" fill="${ink.clear}" fill-opacity=".5" stroke="${ink.edge}" stroke-width="${f2(Math.max(0.5, R * 0.008))}"/>`);
  out.push(`<circle r="${f1(R)}" stroke="url(#lit)" stroke-width="${f2(Math.max(1.2, R * 0.03))}"/>`);
  out.push(`<circle r="${f1(R * 0.95)}" stroke="${ink.edge}" stroke-opacity=".6" stroke-width="${f2(Math.max(0.5, R * 0.008))}"/>`);
  return out.join('');
}

function stellate(s: number, rng: Rng, c: number, ink: Ink): string {
  const R = s / 2;
  const n = 5 + rng.int(9);
  const hub = R * (0.3 + 0.18 * rng.float());
  const out = [`<circle r="${f1(R)}" fill="url(#glass)"/>`];
  out.push(areolae(hub, R * 0.9, 2 * (14 + rng.int(12) + Math.round(14 * c)), 1, c, ink.fine, rng));
  out.push(`<circle r="${f1(hub)}" fill="${ink.clear}" fill-opacity=".6"/>`);
  const half = (PI / n) * (0.16 + 0.08 * rng.float());
  let rays = '';
  let lines = '';
  for (let k = 0; k < n; k++) {
    const a = (k * TAU) / n;
    rays += `M${pt(hub * 0.92, a - half * 0.5)}L${pt(R * 0.97, a - half)}L${pt(R * 0.97, a + half)}L${pt(hub * 0.92, a + half * 0.5)}Z`;
    lines += `M0 0L${pt(hub * 0.92, a + PI / n)}`;
  }
  out.push(`<path d="${rays}" fill="${ink.clear}" fill-opacity=".7" stroke="${ink.core}" stroke-opacity=".85" stroke-width="${f2(Math.max(0.6, R * 0.011))}" stroke-linejoin="round"/>`);
  out.push(`<path d="${lines}" stroke="${ink.edge}" stroke-opacity=".7" stroke-width="${f2(Math.max(0.5, R * 0.007))}"/>`);
  out.push(`<circle r="${f1(hub)}" stroke="${ink.edge}" stroke-opacity=".6" stroke-width="${f2(Math.max(0.5, R * 0.008))}"/>`);
  out.push(`<circle r="${f1(R)}" stroke="url(#lit)" stroke-width="${f2(Math.max(1.2, R * 0.03))}"/>`);
  return out.join('');
}

/** Point in polygon by crossings, exact arithmetic. */
function inside(poly: ReadonlyArray<readonly [number, number]>, x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Dots on a hexagonal lattice inside a polygon (shrunk by `keep`). */
function lattice(poly: ReadonlyArray<readonly [number, number]>, R: number, pitch: number, keep: number): string {
  let d = '';
  const dy = pitch * 0.866;
  for (let j = -Math.ceil(R / dy); j * dy <= R; j++) {
    const y = j * dy;
    const shift = j % 2 ? pitch / 2 : 0;
    for (let x = -Math.ceil(R / pitch) * pitch + shift; x <= R; x += pitch) {
      if (inside(poly, x / keep, y / keep)) d += `M${f1(x)} ${f1(y)}h0`;
    }
  }
  return d;
}

function triangle(s: number, rng: Rng, c: number, ink: Ink): string {
  const R = s / 2;
  const sides = rng.chance(0.25) ? 4 : 3;
  const b = (rng.float() * 0.34 - 0.12) * R;
  const v = Array.from({ length: sides }, (_, k) => -PI / 2 + (k * TAU) / sides);
  const poly: Array<[number, number]> = [];
  let d = '';
  let inner = '';
  for (let k = 0; k < sides; k++) {
    const a0 = v[k];
    const a1 = v[(k + 1) % sides];
    const am = (a0 + a1 + (k === sides - 1 ? TAU : 0)) / 2;
    const m = R * dcos(PI / sides);
    const [x0, y0, x1, y1] = [R * dcos(a0), R * dsin(a0), R * dcos(a1), R * dsin(a1)];
    const [qx, qy] = [(m + b) * dcos(am) * 2 - (x0 + x1) / 2, (m + b) * dsin(am) * 2 - (y0 + y1) / 2];
    if (!k) d += `M${f1(x0)} ${f1(y0)}`;
    d += `Q${f1(qx)} ${f1(qy)} ${f1(x1)} ${f1(y1)}`;
    if (!k) inner += `M${f1(x0 * 0.86)} ${f1(y0 * 0.86)}`;
    inner += `Q${f1(qx * 0.86)} ${f1(qy * 0.86)} ${f1(x1 * 0.86)} ${f1(y1 * 0.86)}`;
    for (let i = 0; i < 16; i++) {
      const t = i / 16;
      const u = 1 - t;
      poly.push([u * u * x0 + 2 * u * t * qx + t * t * x1, u * u * y0 + 2 * u * t * qy + t * t * y1]);
    }
  }
  const pitch = Math.max(3.2, R * (0.13 - 0.06 * c) * (0.8 + 0.4 * rng.float()));
  const out = [`<path d="${d}Z" fill="url(#glass)"/>`];
  out.push(`<path d="${lattice(poly, R, pitch, 0.9)}" stroke="${ink.fine}" stroke-opacity=".85" stroke-width="${f2(pitch * (0.42 + 0.14 * c))}"/>`);
  out.push(`<path d="${inner}Z" stroke="${ink.edge}" stroke-opacity=".45" stroke-width="${f2(Math.max(0.5, R * 0.008))}"/>`);
  for (const a of v) {
    const [x, y] = [R * 0.78 * dcos(a), R * 0.78 * dsin(a)];
    out.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(R * 0.1)}" fill="${ink.clear}" fill-opacity=".55" stroke="${ink.core}" stroke-width="${f2(Math.max(0.6, R * 0.012))}"/>`);
    out.push(`<g transform="translate(${f1(x)} ${f1(y)})">${dots(R * 0.06, 8 + rng.int(6), Math.max(0.7, R * 0.014), ink.core, 0, 0.8)}</g>`);
  }
  if (rng.chance(0.5)) out.push(dots(R * 0.12, sides * 2, Math.max(0.8, R * 0.025), ink.core));
  out.push(`<path d="${d}Z" stroke="url(#lit)" stroke-width="${f2(Math.max(1.2, R * 0.03))}" stroke-linejoin="round"/>`);
  return out.join('');
}

/** Outline of a valve along the x axis, from a half-width profile over t in [-1, 1]. */
function valve(len: number, hw: (t: number) => number, n = 40): { d: string; inner: string } {
  const top: string[] = [];
  const bottom: string[] = [];
  const topIn: string[] = [];
  const bottomIn: string[] = [];
  for (let i = 0; i <= n; i++) {
    const t = -dcos((PI * i) / n);
    const x = (t * len) / 2;
    const w = hw(t);
    top.push(`${f1(x)} ${f1(-w)}`);
    bottom.push(`${f1(-x)} ${f1(hw(-t))}`);
    topIn.push(`${f1(x * 0.97)} ${f1(-w * 0.84)}`);
    bottomIn.push(`${f1(-x * 0.97)} ${f1(hw(-t) * 0.84)}`);
  }
  return { d: `M${top.join('L')}L${bottom.join('L')}Z`, inner: `M${topIn.join('L')}L${bottomIn.join('L')}Z` };
}

function navicula(s: number, rng: Rng, c: number, ink: Ink): string {
  const len = s;
  const wide = len * (0.15 + 0.15 * rng.float());
  const q = [0.5, 0.75, 1][rng.int(3)];
  const neck = rng.chance(0.35) ? 0.18 + 0.2 * rng.float() : 0;
  const wave = rng.chance(0.2) ? 0.07 : 0;
  const hw = (t: number) => (wide / 2) * bulge(t, q) * (1 - neck * bump((Math.abs(t) - 0.72) / 0.14)) * (1 + wave * dcos(3 * PI * t));
  const { d, inner } = valve(len, hw);
  const axial = wide * (0.04 + 0.08 * rng.float());
  const centre = 0.03 + 0.1 * rng.float();
  const stauros = rng.chance(0.2);
  const style = rng.int(3);
  const count = Math.max(8, Math.min(Math.round((10 + rng.int(12) + 18 * c) * (style === 2 ? 0.55 : 1)), Math.floor(len / 5)));
  let striae = '';
  for (let i = 0; i < count; i++) {
    const t = -0.9 + (1.8 * (i + 0.5)) / count;
    if (Math.abs(t) < (stauros ? 0.13 : centre)) continue;
    const x = (t * len) / 2;
    const outer = hw(t) * 0.8;
    if (outer < axial + 1) continue;
    const lean = (Math.abs(t) < 0.66 ? 1 : -0.7) * Math.sign(t) * (outer - axial) * 0.32;
    for (const side of [-1, 1]) striae += `M${f1(x)} ${f1(side * axial * 1.6)}L${f1(x + lean)} ${f1(side * outer)}`;
  }
  const sw = Math.max(0.55, len * (style === 2 ? 0.011 : 0.0045));
  const dash = style === 1 ? ` stroke-dasharray="0 ${f2(Math.max(1.6, sw * 2.6))}"` : '';
  const out = [`<path d="${d}" fill="url(#glass)"/>`];
  out.push(`<path d="${striae}" stroke="${ink.fine}" stroke-width="${f2(style === 1 ? sw * 1.5 : sw)}"${dash} stroke-opacity=".9"/>`);
  out.push(`<path d="${inner}" stroke="${ink.edge}" stroke-opacity=".35" stroke-width="${f2(Math.max(0.5, len * 0.003))}"/>`);
  const gap = (centre * len) / 2;
  const end = len * 0.44;
  const hook = (rng.float() - 0.5) * wide * 0.25;
  out.push(`<path d="M${f1(-end)} ${f1(hook)}Q${f1(-end * 0.8)} 0 ${f1(-gap)} 0M${f1(gap)} 0Q${f1(end * 0.8)} 0 ${f1(end)} ${f1(-hook)}" stroke="${ink.core}" stroke-width="${f2(Math.max(0.6, len * 0.0045))}"/>`);
  out.push(`<ellipse rx="${f1(Math.max(1.2, len * 0.014))}" ry="${f1(Math.max(1, axial * 1.3))}" fill="${ink.core}" fill-opacity=".9"/>`);
  for (const side of [-1, 1]) out.push(`<circle cx="${f1(side * len * 0.455)}" r="${f1(Math.max(0.9, len * 0.008))}" fill="${ink.core}"/>`);
  out.push(`<path d="${d}" stroke="url(#lit)" stroke-width="${f2(Math.max(1, len * 0.008))}" stroke-linejoin="round"/>`);
  return out.join('');
}

function surirella(s: number, rng: Rng, c: number, ink: Ink): string {
  const len = s;
  const wide = len * (0.36 + 0.22 * rng.float());
  const egg = rng.float() * 0.5 - 0.25;
  const hw = (t: number) => (wide / 2) * bulge(t, 0.5) * (1 + egg * t);
  const { d, inner } = valve(len, hw);
  const n = Math.max(6, Math.min(8 + rng.int(8) + Math.round(8 * c), Math.floor(len / 9)));
  let costae = '';
  let fine = '';
  for (let i = 0; i < n; i++) {
    const t = -0.86 + (1.72 * (i + 0.5)) / n;
    const x = (t * len) / 2;
    const w = hw(t);
    const lean = t * wide * 0.12;
    for (const side of [-1, 1]) costae += `M${f1(x + lean)} ${f1(side * w * 0.84)}L${f1(x)} ${f1(side * w * 0.3)}`;
    if (i < n - 1) {
      const t2 = t + 0.86 / n;
      const x2 = (t2 * len) / 2;
      const w2 = hw(t2);
      for (const side of [-1, 1]) fine += `M${f1(x2)} ${f1(side * w2 * 0.78)}L${f1(x2)} ${f1(side * w2 * 0.36)}`;
    }
  }
  const out = [`<path d="${d}" fill="url(#glass)"/>`];
  if (c > 0.3) out.push(`<path d="${fine}" stroke="${ink.fine}" stroke-opacity=".45" stroke-width="${f2(Math.max(0.5, len * 0.004))}" stroke-dasharray="0 ${f2(Math.max(1.6, len * 0.012))}"/>`);
  out.push(`<path d="${costae}" stroke="${ink.core}" stroke-opacity=".75" stroke-width="${f2(Math.max(0.8, len * 0.012))}"/>`);
  out.push(`<path d="M${f1(-len * 0.4)} 0L${f1(len * 0.4)} 0" stroke="${ink.edge}" stroke-width="${f2(Math.max(0.6, len * 0.006))}" stroke-opacity=".8"/>`);
  out.push(`<path d="${inner}" stroke="${ink.edge}" stroke-opacity=".75" stroke-width="${f2(Math.max(0.6, len * 0.006))}"/>`);
  out.push(`<path d="${d}" stroke="url(#lit)" stroke-width="${f2(Math.max(1, len * 0.009))}" stroke-linejoin="round"/>`);
  return out.join('');
}

function sigmoid(s: number, rng: Rng, c: number, ink: Ink): string {
  const len = s;
  const wide = len * (0.1 + 0.06 * rng.float());
  const amp = len * (0.04 + 0.06 * rng.float()) * (rng.chance(0.5) ? 1 : -1);
  const n = 56;
  const C: Array<[number, number, number, number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const t = -dcos((PI * i) / n);
    const x = (t * len) / 2;
    const y = amp * dsin(PI * t);
    const dx = len / 2;
    const dy = amp * PI * dcos(PI * t);
    const k = dsqrt(dx * dx + dy * dy);
    C.push([x, y, -dy / k, dx / k, (wide / 2) * bulge(t, 0.75)]);
  }
  const side = (sign: number, scale: number) => C.map(([x, y, nx, ny, w]) => `${f1(x + sign * nx * w * scale)} ${f1(y + sign * ny * w * scale)}`);
  const d = `M${side(-1, 1).join('L')}L${side(1, 1).reverse().join('L')}Z`;
  const inner = `M${side(-1, 0.84).join('L')}L${side(1, 0.84).reverse().join('L')}Z`;
  const count = Math.max(16, Math.min(Math.round(36 + rng.int(20) + 30 * c), Math.floor(len / 3.2)));
  let striae = '';
  for (let i = 0; i < count; i++) {
    const t = -0.92 + (1.84 * (i + 0.5)) / count;
    const x = (t * len) / 2;
    const y = amp * dsin(PI * t);
    const dx = len / 2;
    const dy = amp * PI * dcos(PI * t);
    const k = dsqrt(dx * dx + dy * dy);
    const [nx, ny] = [-dy / k, dx / k];
    const w = (wide / 2) * bulge(t, 0.75);
    for (const sg of [-1, 1]) striae += `M${f1(x + sg * nx * w * 0.16)} ${f1(y + sg * ny * w * 0.16)}L${f1(x + sg * nx * w * 0.8)} ${f1(y + sg * ny * w * 0.8)}`;
  }
  const raphe = `M${C.slice(4, n - 3).map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}`;
  const out = [`<path d="${d}" fill="url(#glass)"/>`];
  out.push(`<path d="${striae}" stroke="${ink.fine}" stroke-opacity=".85" stroke-width="${f2(Math.max(0.5, len * 0.0032))}"/>`);
  out.push(`<path d="${inner}" stroke="${ink.edge}" stroke-opacity=".35" stroke-width="${f2(Math.max(0.5, len * 0.0025))}"/>`);
  out.push(`<path d="${raphe}" stroke="${ink.core}" stroke-width="${f2(Math.max(0.6, len * 0.0035))}"/>`);
  out.push(`<ellipse rx="${f1(Math.max(1.2, len * 0.01))}" ry="${f1(Math.max(1, wide * 0.08))}" fill="${ink.core}"/>`);
  out.push(`<path d="${d}" stroke="url(#lit)" stroke-width="${f2(Math.max(1, len * 0.006))}" stroke-linejoin="round"/>`);
  return out.join('');
}

/** One rod of a star colony or a lone needle, along the x axis from 0 to len. */
function rod(len: number, wide: number, foot: number, c: number, ink: Ink, rng: Rng): string {
  const hw = (t: number) => {
    const u = (t + 1) / 2;
    const f = Math.max(0, 1 - u / 0.2);
    return (wide / 2) * (1 + foot * f * f) * (1 - 0.6 * bump((1 - u) / 0.06));
  };
  const { d } = valve(len, hw, 24);
  const ticks = Math.max(6, Math.min(Math.round(14 + rng.int(10) + 30 * c), Math.floor(len / 3)));
  let striae = '';
  for (let i = 0; i < ticks; i++) {
    const t = -0.92 + (1.84 * (i + 0.5)) / ticks;
    if (Math.abs(t) < 0.06) continue;
    const x = (t * len) / 2;
    const w = hw(t);
    for (const sg of [-1, 1]) striae += `M${f1(x)} ${f1(sg * w * 0.25)}L${f1(x)} ${f1(sg * w * 0.78)}`;
  }
  return `<g transform="translate(${f1(len / 2)} 0)"><path d="${d}" fill="url(#glass)"/><path d="${striae}" stroke="${ink.fine}" stroke-opacity=".8" stroke-width="${f2(Math.max(0.5, wide * 0.09))}"/><path d="M${f1(-len * 0.44)} 0L${f1(len * 0.44)} 0" stroke="${ink.core}" stroke-opacity=".6" stroke-width="${f2(Math.max(0.45, wide * 0.06))}"/><path d="${d}" stroke="url(#lit)" stroke-width="${f2(Math.max(0.8, wide * 0.1))}" stroke-linejoin="round"/></g>`;
}

function colony(s: number, rng: Rng, c: number, ink: Ink): string {
  const m = 5 + rng.int(5);
  const arm = (s / 2) * 0.95;
  const wide = Math.max(3, s * (0.028 + 0.014 * rng.float()));
  const spin = rng.float() * TAU;
  const out: string[] = [];
  for (let i = 0; i < m; i++) {
    const a = spin + (i * TAU) / m + (rng.float() - 0.5) * (TAU / m) * 0.3;
    const len = arm * (0.88 + 0.12 * rng.float());
    out.push(`<g transform="rotate(${deg(a)}) translate(${f1(wide * 0.4)} 0)">${rod(len, wide, 1.3, c, ink, rng)}</g>`);
  }
  return out.join('');
}

function needle(s: number, rng: Rng, c: number, ink: Ink): string {
  const wide = Math.max(4, s * (0.035 + 0.025 * rng.float()));
  return `<g transform="translate(${f1(-s / 2)} 0)">${rod(s, wide, 0.25, c, ink, rng)}</g>`;
}

type Draw = (s: number, rng: Rng, c: number, ink: Ink) => string;
type Family = 'centric' | 'pennate' | 'loose';

const CENTRIC: readonly Draw[] = [disc, disc, sectored, spoked, stellate, triangle];
const PENNATE: readonly Draw[] = [navicula, navicula, surirella, sigmoid];
const LOOSE: readonly Draw[] = [disc, sectored, spoked, stellate, triangle, navicula, surirella, sigmoid, colony, needle];

/** How a shape fills the space it is given: elongated shells take a longer slot. */
function long(draw: Draw): boolean {
  return draw === navicula || draw === sigmoid || draw === needle || draw === surirella;
}

/* ---------------------------------------------------------------- layout */

interface Slot {
  x: number;
  y: number;
  /** Diameter, or length for an elongated shell. */
  size: number;
  angle: number;
  family: Family;
  /** 0 in focus; 1 and 2 drift above or below the focal plane. */
  blur: number;
}

/** How many shells a file grows: one for a byte, about ninety-five at 10 MB. */
export function shellCount(size: number): number {
  if (size === 0) return 0;
  const g = dlog2(1 + size);
  return Math.min(size, Math.max(1, Math.round(1 + 0.17 * g * g)));
}


interface Ring {
  n: number;
  r: number;
  size: number;
  family: Family;
  /** Shells lie along the ring instead of pointing out from the centre. */
  along: boolean;
  outer: number;
}

/**
 * A rosette of whole rings around a central shell, each ring packed with shells of one size and
 * a multiple of the rosette's order, so it reads as one figure. What does not fill a ring lies
 * loose around it.
 */
function rosette(count: number, order: number, rng: Rng): { slots: Slot[]; radius: number } {
  const centre: Slot = { x: 0, y: 0, size: 1, angle: rng.float() * TAU, family: 'centric', blur: 0 };
  if (count === 2) {
    // Two shells sit side by side rather than one inside a ring of one.
    const pair = [-1, 1].map((sg): Slot => ({ x: sg * 0.34, y: sg * -0.26, size: 0.62, angle: rng.float() * TAU, family: 'centric', blur: 0 }));
    return { slots: pair, radius: 0.75 };
  }
  const budget = count;
  const rings: Ring[] = [];
  let used = 1;
  let outer = 0.5;
  for (let j = 0; used < budget; j++) {
    const along = j > 0 && j % 2 === 0 && rng.chance(0.45);
    const pennate = j % 2 === 0;
    const gap = 0.05 + 0.015 * j;
    let n: number;
    let r: number;
    let size: number;
    let next: number;
    if (pennate && !along) {
      size = j === 0 ? 0.88 : 0.62 * outer;
      const rin = outer + gap;
      n = j === 0 ? Math.min(order, budget - 1) : order * Math.max(1, Math.floor((0.92 * TAU * rin) / (0.36 * size) / order));
      r = Math.max(rin, (n * 0.36 * size) / (0.92 * TAU)) + size / 2;
      next = r + size / 2;
    } else if (along) {
      size = 0.55 * outer;
      r = outer + gap + 0.18 * size;
      n = order * Math.max(1, Math.floor((0.9 * TAU * r) / (1.04 * size) / order));
      next = r + 0.18 * size;
    } else {
      size = 0.34 * outer;
      r = outer + gap + size / 2;
      n = order * Math.max(1, Math.floor((0.84 * TAU * r) / size / order));
      // Let the discs swell into the room their count leaves them.
      size = Math.min(0.46 * outer, (0.84 * TAU * r) / n);
      r = outer + gap + size / 2;
      next = r + size / 2;
    }
    if (j > 0 && used + n > budget) break;
    rings.push({ n, r, size, family: pennate ? 'pennate' : 'centric', along, outer: next });
    used += n;
    outer = next;
  }
  // Rings whose shells would come out too small to read are left to lie loose.
  while (rings.length > 1 && (rings[rings.length - 1].size / rings[rings.length - 1].outer) * 470 < 34) rings.pop();
  const slots: Slot[] = [centre];
  const twist = rng.float();
  rings.forEach(({ n, r, size, family, along }, j) => {
    const phase = (j % 2 ? 0.5 : 0) + (j > 1 ? twist : 0);
    for (let i = 0; i < n; i++) {
      const a = ((i + phase) * TAU) / n - PI / 2;
      slots.push({ x: r * dcos(a), y: r * dsin(a), size, angle: along ? a + PI / 2 : a, family, blur: 0 });
    }
  });
  return { slots, radius: rings.length ? rings[rings.length - 1].outer : 0.5 };
}


function layout(count: number, seed: number): { slots: Slot[]; radius: number } {
  if (count === 0) return { slots: [], radius: 0 };
  const rng = new Rng(mix(seed, 0x5107));
  const order = [6, 6, 7, 8, 8, 9, 10, 12][rng.int(8)];
  const ros = rosette(count, Math.min(order, Math.max(1, count - 1)), rng);
  const loose = count - ros.slots.length;
  // The rosette shrinks as loose shells need room around it.
  const radius = loose > 0 ? clamp(430 + 6 * dsqrt(ros.slots.length), 380, 520) : clamp(250 + 40 * ros.slots.length, 260, 545);
  const scale = radius / ros.radius;
  const slots = ros.slots.map((s) => ({ ...s, x: CX + s.x * scale, y: CY + s.y * scale, size: s.size * scale }));
  if (count === 1) slots[0].size = Math.min(slots[0].size, 560);

  // Loose shells: darts thrown at the slide, avoiding the rosette and one another.
  const free = W * H - PI * (radius + 30) * (radius + 30);
  const typical = Math.min(190, 0.62 * dsqrt(free / Math.max(1, loose)));
  const placed: Array<[number, number, number]> = [];
  for (let i = 0; i < loose; i++) {
    let size = typical * (0.7 + 0.6 * rng.float());
    for (let tries = 0; ; tries++) {
      if (tries % 400 === 399) size *= 0.85;
      const last = tries > 4000;
      const r = size / 2;
      // Each loose shell keeps to its own quarter of the slide, so they spread evenly.
      const qx = (i & 1) === 1;
      const qy = (i & 2) === 2;
      const x = last ? 20 + rng.float() * (W - 40) : (qx ? CX : 20) + rng.float() * (CX - 20);
      const y = last ? 20 + rng.float() * (H - 40) : (qy ? CY : 20) + rng.float() * (CY - 20);
      const dx = x - CX;
      const dy = y - CY;
      if (!last && dsqrt(dx * dx + dy * dy) < radius + 34 + r * 0.9) continue;
      if (!last && placed.some(([px, py, pr]) => (px - x) * (px - x) + (py - y) * (py - y) < (pr + r) * (pr + r) * 0.86)) continue;
      placed.push([x, y, r]);
      const blur = rng.chance(0.3) ? 1 + rng.int(2) : 0;
      slots.push({ x, y, size, angle: rng.float() * TAU, family: 'loose', blur });
      break;
    }
  }
  return { slots, radius };
}

/* ---------------------------------------------------------------- slide */

const FAMILIES: Record<Family, readonly Draw[]> = { centric: CENTRIC, pennate: PENNATE, loose: LOOSE };

/** One shell, grown from its slice alone. */
function shell(slot: Slot, bytes: Uint8Array, start: number, end: number, light: Light): string {
  const size = bytes.length;
  const r = region(bytes, start, end);
  // A uniform slice grows the species of its fill byte, whatever its length, so a uniform
  // stretch grows a symmetric ring; one odd byte in it grows a different shell.
  const rng = new Rng(mix(r.odd ? r.hash : mix(r.mode, size, 0x0dd), 0xd1a7));
  const list = FAMILIES[slot.family];
  const draw = list[rng.int(list.length)];
  const c = clamp(0.12 + 0.88 * r.density, 0, 1);
  const tint = rng.float();
  const a = hex(light.a);
  const edge: Rgb = blend(a, hex(light.b), tint);
  const ink: Ink = { edge: css(edge), fine: css(blend(edge, hex(light.core), 0.3)), core: light.core, clear: light.field[2] };
  const s = slot.family === 'loose' && long(draw) ? slot.size * 1.3 : slot.size;
  const blur = slot.blur ? ` filter="url(#f${slot.blur})" opacity="${slot.blur === 1 ? '.8' : '.55'}"` : '';
  return `<g transform="translate(${f1(slot.x)} ${f1(slot.y)}) rotate(${deg(slot.angle)})"${blur}>${draw(s, rng, c, ink)}</g>`;
}

/** Dust and out-of-focus specks: the same for every file of this length and opening. */
function atmosphere(seed: number, light: Light): { far: string; near: string } {
  const rng = new Rng(mix(seed, 0xa7));
  let far = '';
  for (let i = 0; i < 9; i++) {
    const r = 30 + rng.float() * 90;
    far += `<circle cx="${f1(rng.float() * W)}" cy="${f1(rng.float() * H)}" r="${f1(r)}" fill="${light.a}" fill-opacity="${f2(0.025 + 0.035 * rng.float())}"/>`;
  }
  let near = '';
  for (let i = 0; i < 46; i++) {
    const r = 0.6 + rng.float() * rng.float() * 3.2;
    const c = rng.chance(0.5) ? light.core : light.b;
    near += `<circle cx="${f1(rng.float() * W)}" cy="${f1(rng.float() * H)}" r="${f1(r)}" fill="${c}" fill-opacity="${f2(0.15 + 0.35 * rng.float())}"/>`;
  }
  return { far, near };
}

export function slide(bytes: Uint8Array): string {
  const size = bytes.length;
  const seed = mix(size, hashRange(bytes, 0, Math.min(64, size)));
  const rng = new Rng(seed);
  const light = LIGHTS[rng.int(LIGHTS.length)];
  const count = shellCount(size);
  const { slots } = layout(count, seed);
  const parts = slices(size, count);
  const sharp: string[] = [];
  const soft: string[] = [];
  slots.forEach((slot, i) => (slot.blur ? soft : sharp).push(shell(slot, bytes, parts[i][0], parts[i][1], light)));
  const { far, near } = atmosphere(seed, light);
  const [f0, fm, fe] = light.field;
  const gx = CX + (rng.float() - 0.5) * 300;
  const gy = CY + (rng.float() - 0.5) * 360;
  const mid = css(blend(hex(light.a), hex(light.b), 0.5));
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    '<defs>',
    `<radialGradient id="field" gradientUnits="userSpaceOnUse" cx="${f1(gx)}" cy="${f1(gy)}" r="980"><stop offset="0" stop-color="${f0}"/><stop offset=".5" stop-color="${fm}"/><stop offset="1" stop-color="${fe}"/></radialGradient>`,
    '<radialGradient id="vignette" cx=".5" cy=".5" r=".72"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient>',
    `<radialGradient id="glass"><stop offset="0" stop-color="${light.a}" stop-opacity=".03"/><stop offset=".7" stop-color="${light.a}" stop-opacity=".07"/><stop offset=".93" stop-color="${light.a}" stop-opacity=".16"/><stop offset="1" stop-color="${light.b}" stop-opacity=".3"/></radialGradient>`,
    `<linearGradient id="lit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light.a}"/><stop offset=".5" stop-color="${mid}"/><stop offset="1" stop-color="${light.b}"/></linearGradient>`,
    `<filter id="bloom" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="6"/><feComponentTransfer><feFuncA type="linear" slope=".85"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
    '<filter id="f1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.8"/></filter>',
    '<filter id="f2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.6"/></filter>',
    '<filter id="far" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>',
    '</defs>',
    `<rect width="${W}" height="${H}" fill="url(#field)"/>`,
    `<g filter="url(#far)">${far}</g>`,
    `<g fill="none" stroke-linecap="round" filter="url(#bloom)">${soft.join('')}${sharp.join('')}</g>`,
    `<g filter="url(#f1)">${near}</g>`,
    `<rect width="${W}" height="${H}" fill="url(#vignette)"/>`,
    '</svg>',
  ].join('');
}

export const image: Reader<Artwork> = {
  styles: [{ id: 'diatoms', name: L('Claude Opus 5.5', 'Claude Opus 5.5') }],
  read({ bytes, style }) {
    if (style !== 'diatoms') throw new Error(`Unknown image style: ${style}`);
    return { kind: 'svg', width: W, height: H, svg: slide(bytes) };
  },
};
