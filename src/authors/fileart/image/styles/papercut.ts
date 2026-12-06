/**
 * 剪纸 / Paper cut: the file as a stack of cut paper sheets. Each sheet is one stretch of the
 * file, from the front sheet at the start to the deepest at the end, and each has a window cut
 * through it; the windows shrink, drift toward a vanishing point and turn a little, so the
 * stack opens like a tunnel. The cut edge is read round its length, and a longer edge reads
 * more of the file: text cuts scallops, regular binary cuts with pinking shears, noise-like data
 * tears the paper, sparse data leaves small tabs, and an empty stretch is cut clean. The paper
 * itself is paler where the stretch is empty and deeper where it is noise-like. Every sheet
 * casts a soft shadow on the next. The kind of file picks the papers and the outline of the
 * windows (oval, squared, diamond, arched or six-sided); the file's own marks set where the
 * tunnel points, how far it turns and how tall the windows are.
 */

import { PI, TAU, dcos, dsin, r1 } from '../../../../core/dmath.ts';
import { mix, unit } from '../../../../core/rng.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { type Pt, grainFilter, relPath, svgDocument } from '../draw.ts';
import { dpow, dsqrt } from '../geom.ts';
import { blend, hexRgb, ramp } from '../palette.ts';
import { cells, character, dials, growth, stray } from '../reading.ts';
import { H, W } from '../scene.ts';

/** Paper colours from the front sheet to the back. Some stacks are dark in front and lit from behind. */
const STACKS: readonly (readonly string[])[] = [
  ['#f6dccb', '#f1a38c', '#d8607a', '#8a3a6e', '#3a1f4a'],
  ['#e9f2ea', '#a9d6c9', '#4fa3a0', '#226a78', '#0f3346'],
  ['#fbf0d6', '#f6cf7a', '#e89a3c', '#b8542a', '#5a2418'],
  ['#ebe8f6', '#b3b4e0', '#6f76c2', '#3a3f8a', '#141a45'],
  ['#f7f3ec', '#e6ddd0', '#cbbba6', '#a08a74', '#5e4c3e'],
  ['#fde4e6', '#f4a6b7', '#9a8fd6', '#4f6fb8', '#1b2f6b'],
  ['#eef3f6', '#bcd3df', '#e7b66b', '#d36b4a', '#3a2c3f'],
  ['#eef0dc', '#c5d49a', '#7fa35c', '#3f6f4a', '#16372f'],
  ['#1b1f33', '#343c66', '#6a5c94', '#d08a7c', '#f8dcae'],
  ['#fbe9e4', '#f3b7a6', '#d9777c', '#4c8a8f', '#173d4a'],
  ['#2a1719', '#6a1f26', '#b23a2e', '#e8894a', '#f9e3b6'],
  ['#f1f5f0', '#c9dccf', '#8fb5a8', '#5b7f8a', '#27384d'],
  ['#0f2a33', '#1f5560', '#3f8f8a', '#9fd0b0', '#f2f3d2'],
];
/** The stack for each kind of file; kinds of one family take the same or a neighbouring one. */
const STACK_OF = [0, 0, 9, 9, 1, 1, 7, 7, 2, 2, 10, 3, 3, 8, 8, 4, 4, 11, 5, 12, 5, 6, 6, 11];

/** The outline of the windows. */
type Shape = 'oval' | 'square' | 'diamond' | 'arch' | 'hex';
const SHAPE_OF: readonly Shape[] = [
  'oval', 'arch', 'square', 'hex', 'oval', 'diamond', 'square', 'hex',
  'arch', 'square', 'oval', 'square', 'diamond', 'hex', 'square', 'oval',
  'diamond', 'arch', 'hex', 'square', 'oval', 'arch', 'diamond', 'oval',
];

/** A point of the unit outline at angle t, whose cosine and sine are given. */
function outline(shape: Shape, t: number, co: number, si: number): Pt {
  const sx = co < 0 ? -1 : 1;
  const sy = si < 0 ? -1 : 1;
  const ax = Math.abs(co);
  const ay = Math.abs(si);
  switch (shape) {
    case 'oval':
      return [co, si];
    case 'square':
      return [sx * dsqrt(ax), sy * dsqrt(ay)];
    case 'diamond':
      return [1.12 * sx * ax * dsqrt(ax), 1.12 * sy * ay * dsqrt(ay)];
    case 'arch':
      // Round above, squared off below.
      return si < 0 ? [co, si] : [sx * dsqrt(dsqrt(ax)), 0.8 * dsqrt(dsqrt(ay))];
    case 'hex': {
      const a = t + PI / 6;
      const r = 0.9526 / dcos(a - (PI / 3) * Math.floor(a / (PI / 3)) - PI / 6);
      return [r * co, r * si];
    }
  }
}

/** How deep the cut edge bites, as a share of the window's size. */
const BITE: Record<Texture, number> = { void: 0, sparse: 0.035, text: 0.07, structured: 0.06, dense: 0.065 };
/** How far a sheet's paper is bleached (below 0) or deepened (above), in fifths, by what it holds. */
const DYE: Record<Texture, number> = { void: -2, sparse: -1, text: 0, structured: 0, dense: 1 };

export function papercut(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  const seed = kin.kind;
  const d = dials(profile);
  const stack = STACKS[STACK_OF[kin.slot]];
  const shape = SHAPE_OF[kin.slot];
  // The darker end of the stack, toward which a noise-like sheet is deepened.
  const lum = (hex: string) => hexRgb(hex).reduce((a, b) => a + b, 0);
  const deep = lum(stack[0]) < lum(stack[stack.length - 1]) ? stack[0] : stack[stack.length - 1];
  const g = growth(profile.size);
  const L = Math.round(7 + 9 * g);
  // Window size of sheet k, and the points round its edge: as many as its length earns, so the
  // large front sheets read more of the file than the small deep ones.
  const sizeOf = (k: number) => 500 * (1 - 0.86 * dpow(k / L, 0.75));
  const mean = Array.from({ length: L }, (_, k) => sizeOf(k)).reduce((a, b) => a + b, 0) / L;
  const per = 8;
  const points = Array.from({ length: L }, (_, k) => per * Math.max(3, Math.round(((144 + 96 * g) * sizeOf(k)) / mean / per)));
  const first = [0];
  for (const p of points) first.push(first[first.length - 1] + p);
  const parts = cells(bytes, profile, first[L]);

  // The tunnel: windows shrink and drift toward a vanishing point, turning as they go.
  // The whole stack turns by the same angle however many sheets it has, so a deep stack
  // doesn't wind its windows across each other.
  // Where it points, how far it turns and how tall the windows are come from the file's dials.
  const side = kin.slot % 2 ? -1 : 1;
  const vx = W / 2 + side * (d.l - 0.5) * 460;
  const vy = 770 + (d.v - 0.5) * 500;
  const twist = ((0.2 + 0.55 * d.t) * (mix(seed, 5) & 1 ? 1 : -1)) / L;
  const aspect = 1.04 + 0.14 * (d.l + d.u);

  // Deepest sheet first, so each nearer sheet lies over the ones behind it.
  let sheets = '';
  for (let k = L - 1; k >= 0; k--) {
    const f = k / L;
    const cx = W / 2 + (vx - W / 2) * dpow(f, 0.8);
    const cy = 760 + (vy - 760) * dpow(f, 0.8);
    const size = sizeOf(k);
    const turn = twist * k;
    const ct = dcos(turn);
    const st = dsin(turn);
    const pts: Pt[] = [];
    const P = points[k];
    let dye = 0;
    for (let m = 0; m < P; m++) {
      const c = parts[first[k] + m];
      dye += DYE[c.texture];
      const t = (TAU * m) / P;
      const co = dcos(t);
      const si = dsin(t);
      const [ux, uy] = outline(shape, t, co, si);
      // The bytes set how deep each bit of the edge bites, within a narrow range for the neat cuts.
      const bite = BITE[c.texture] * (0.9 + 0.2 * unit(mix(c.content, 3)));
      let e = 0;
      if (c.texture === 'text') e = bite * dsin((PI * ((m % per) + 0.5)) / per);
      else if (c.texture === 'structured') e = bite * (m % 2);
      else if (c.texture === 'dense') e = bite * (0.3 + 1.4 * unit(c.hash));
      else if (c.texture === 'sparse') e = c.odd ? bite : 0;
      else if (stray(c, profile)) e = 0.09;
      const r = size * (1 - e);
      const lx = ux * r;
      const ly = uy * r * aspect;
      pts.push([cx + lx * ct - ly * st, cy + lx * st + ly * ct]);
    }
    // The paper's own colour for its depth, bleached or deepened in steps by what the sheet holds.
    // The front sheet is the whole page and keeps its colour, so that an empty stretch at the
    // start of the file does not pale the whole picture.
    const depth = ramp(stack, L > 1 ? f / ((L - 1) / L) : 0);
    const tone = k ? Math.round(dye / P) / 5 : 0;
    const color = tone < 0 ? blend(depth, '#ffffff', -tone) : blend(depth, deep, tone);
    sheets += `<path d="M-60 -60H${W + 60}V${H + 60}H-60Z${relPath(pts, true)}" fill="${color}" fill-rule="evenodd" filter="url(#drop)"/>`;
  }

  // The back of the box, lit faintly from the front.
  const back = stack[stack.length - 1];
  const defs =
    `<filter id="drop" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur in="SourceAlpha" stdDeviation="10"/><feOffset dx="5" dy="12" result="s"/><feComponentTransfer in="s" result="t"><feFuncA type="linear" slope="0.42"/></feComponentTransfer><feMerge><feMergeNode in="t"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` +
    `<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${r1(vx)}" cy="${r1(vy)}" r="420"><stop offset="0" stop-color="${blend(back, '#ffffff', 0.35)}"/><stop offset="1" stop-color="${back}"/></radialGradient>` +
    grainFilter('fibre', blend(back, '#000000', 0.4), seed, 0.35);
  const body = `<rect width="${W}" height="${H}" fill="${back}"/><rect width="${W}" height="${H}" fill="url(#glow)"/>${sheets}<rect width="${W}" height="${H}" filter="url(#fibre)" opacity="0.5"/>`;
  return svgDocument(defs, body);
}
