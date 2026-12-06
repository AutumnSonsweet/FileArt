/**
 * 孟菲斯 / Memphis: the file as a 1980s Memphis-group pattern, read like a page. The kind of
 * file chooses the sheet: its ground and colours, and the two big panels that set the stage (a
 * disc, a slab, a triangle, a half disc, a broad bar or a quarter disc in a corner), one of
 * them printed with dots, a grid or stripes. The make-up of the file's bytes moves the panels
 * about the page, turns them and sizes them, and places the zigzag and the ring. Then every
 * slice of the file drops one object onto the stage, in reading order. Text writes squiggles,
 * zigzags and coils; regular binary lays down patterned tiles, grids and stripes; noise-like
 * data plants bold solid shapes with hard shadows; empty stretches only scatter confetti, and
 * a stray byte there adds a bright burst of it. Bigger files fill the page with more, smaller
 * objects.
 */

import { PI, TAU, clamp, dcos, dsin, r1 } from '../../../../core/dmath.ts';
import { mix, unit } from '../../../../core/rng.ts';
import type { FileProfile } from '../../../../core/types.ts';
import { type Pt, closed, open, svgDocument } from '../draw.ts';
import { type Cell, cells, character, dials, growth, stray } from '../reading.ts';
import { H, W } from '../scene.ts';

interface Swatch {
  bg: string;
  /** The drawing ink: black, or white on a dark ground. */
  ink: string;
  /** Colours of the two big panels. */
  panels: readonly [string, string];
  /** Strong colours for objects. */
  pops: readonly [string, string, string, string, string];
}

const SWATCHES: readonly Swatch[] = [
  { bg: '#f9dbe6', ink: '#141414', panels: ['#bfeee0', '#fff0a6'], pops: ['#ff4f9a', '#ffd23f', '#1fbfb8', '#2d5bff', '#ff7a3d'] },
  { bg: '#d6f2ea', ink: '#141414', panels: ['#f9c8d9', '#fff3b0'], pops: ['#ef3e36', '#ffcb2f', '#2d5bff', '#ff8fc0', '#8b5cf6'] },
  { bg: '#fff3c4', ink: '#141414', panels: ['#c8dcff', '#ffc9d6'], pops: ['#ff4f9a', '#1fbfb8', '#2d5bff', '#ff7a3d', '#8b5cf6'] },
  { bg: '#e2dcf8', ink: '#141414', panels: ['#fff0a6', '#c2f0dc'], pops: ['#ff5d73', '#ffcb2f', '#16b6a8', '#3a4fe0', '#ff9a3d'] },
  { bg: '#f6f1e7', ink: '#141414', panels: ['#ffd1dc', '#bfe6ff'], pops: ['#ef3e36', '#ffd23f', '#1fbfb8', '#2d5bff', '#ff7ab8'] },
  { bg: '#cfe8ff', ink: '#141414', panels: ['#ffe8a3', '#ffc6d9'], pops: ['#ff4f9a', '#ffcb2f', '#12a89c', '#ef3e36', '#7b5cf6'] },
  // Strong grounds.
  { bg: '#18171c', ink: '#f6f1e7', panels: ['#2c3f8f', '#6a2c7a'], pops: ['#ff4f9a', '#ffd23f', '#1fd0c0', '#ff7a3d', '#8fa2ff'] },
  { bg: '#12b3a4', ink: '#141414', panels: ['#ffe066', '#ffb3d0'], pops: ['#ff4f6e', '#fff6e0', '#2d3bd6', '#ffb000', '#7a2fd0'] },
  { bg: '#ff8f78', ink: '#141414', panels: ['#ffe9a8', '#c4f0e2'], pops: ['#2d5bff', '#ffd23f', '#12a89c', '#fff6e0', '#7b2fbf'] },
  { bg: '#3350d4', ink: '#101018', panels: ['#ff9ec4', '#ffe066'], pops: ['#ff5d73', '#ffd23f', '#3fe0c5', '#fff6e0', '#ff8a3d'] },
  { bg: '#ffd447', ink: '#141414', panels: ['#ffa7c9', '#a4e6da'], pops: ['#ef3e36', '#2d5bff', '#12a89c', '#fff6e0', '#8b5cf6'] },
  { bg: '#d9d8d2', ink: '#141414', panels: ['#f6b8cf', '#ffe98a'], pops: ['#ef3e36', '#2d5bff', '#16b6a8', '#ff9a3d', '#141414'] },
];

/** A big panel of the stage. */
type Piece = 'disc' | 'slab' | 'tri' | 'half' | 'bar' | 'quarter';

/** The sheet and its two panels for each kind of file, by its place on the wheel of kinds. */
const SWATCH_OF = [0, 0, 7, 7, 1, 1, 10, 4, 2, 2, 9, 9, 3, 3, 8, 6, 6, 8, 5, 11, 4, 5, 5, 10];
const STAGE_OF: ReadonlyArray<readonly [Piece, Piece]> = [
  ['disc', 'slab'], ['half', 'slab'], ['quarter', 'bar'], ['bar', 'disc'], ['tri', 'slab'], ['disc', 'bar'],
  ['quarter', 'slab'], ['half', 'tri'], ['bar', 'slab'], ['disc', 'tri'], ['quarter', 'disc'], ['half', 'bar'],
  ['tri', 'disc'], ['disc', 'slab'], ['bar', 'half'], ['quarter', 'tri'], ['slab', 'disc'], ['half', 'slab'],
  ['tri', 'bar'], ['quarter', 'slab'], ['disc', 'half'], ['bar', 'tri'], ['slab', 'half'], ['quarter', 'bar'],
];

type Frame = (u: number, v: number) => Pt;

/** One panel as a path: centred at (x, y), turned by a, of the given size. */
function panel(piece: Piece, x: number, y: number, a: number, size: number, corner: number): string {
  const f = frameAt(x, y, a, size);
  switch (piece) {
    case 'disc':
      return `M${r1(x - size)} ${r1(y)}a${r1(size)} ${r1(size)} 0 1 0 ${r1(2 * size)} 0a${r1(size)} ${r1(size)} 0 1 0 ${r1(-2 * size)} 0Z`;
    case 'slab':
      return closed([f(-0.82, -1.2), f(0.82, -1.2), f(0.82, 1.2), f(-0.82, 1.2)]);
    case 'tri':
      return closed([f(0, -1.3), f(1.2, 0.85), f(-1.2, 0.85)]);
    case 'half': {
      const pts: Pt[] = [];
      for (let k = 0; k <= 24; k++) pts.push(f(1.15 * dcos((PI * k) / 24), -1.15 * dsin((PI * k) / 24) + 0.4));
      return closed(pts);
    }
    case 'bar':
      return closed([f(-6, -0.5), f(6, -0.5), f(6, 0.5), f(-6, 0.5)]);
    case 'quarter': {
      // A quarter disc that fills one corner of the page.
      const cx = corner & 1 ? W : 0;
      const cy = corner & 2 ? H : 0;
      const r = size * 2.3;
      const pts: Pt[] = [[cx, cy]];
      for (let k = 0; k <= 24; k++) pts.push([cx + (corner & 1 ? -1 : 1) * r * dcos((PI * k) / 48), cy + (corner & 2 ? -1 : 1) * r * dsin((PI * k) / 48)]);
      return closed(pts);
    }
  }
}

export function memphis(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  // Dials from the make-up of the file's bytes; see reading.ts.
  const d = dials(profile);
  const seed = kin.kind;
  const sw = SWATCHES[SWATCH_OF[kin.slot]];
  const g = growth(profile.size);
  const cols = 3 + Math.round(4 * g);
  const rows = Math.round(cols * 1.3);
  const sx = (W - 120) / cols;
  const sy = (H - 140) / rows;
  const grid = cells(bytes, profile, cols * rows);

  // The stage: two big panels, a zigzag band and a heavy ring. The kind of file picks the
  // panels; the dials place, turn and size them.
  const [one, two] = STAGE_OF[kin.slot];
  const corner = (kin.slot >> 1) & 3;
  const ax = W * (0.24 + 0.52 * d.l);
  const ay = H * (0.26 + 0.48 * d.v);
  // The second panel keeps to the other side of the page from the first.
  const bx = W * (0.74 - 0.48 * d.l);
  const by = H * (0.72 - 0.44 * d.t);
  const turnA = (d.t - 0.5) * 1.2;
  const turnB = (d.v - 0.5) * 0.9;
  const first = panel(one, ax, ay, turnA, 250 + 110 * d.u + 60 * d.t, corner);
  const second = panel(two, bx, by, turnB, 240 + 90 * d.l, corner ^ 3);
  let stage = `<path d="${first}" fill="${sw.panels[0]}"/><path d="${second}" fill="${sw.panels[1]}"/><path d="${second}" fill="url(#print)"/>`;
  // Polka dots, a grid or stripes printed on the second panel, by format.
  const turn = r1((turnB * 180) / PI);
  const print = [
    `<pattern id="print" patternUnits="userSpaceOnUse" width="34" height="34" patternTransform="rotate(${turn})"><circle cx="17" cy="17" r="3.2" fill="${sw.ink}" fill-opacity="0.85"/></pattern>`,
    `<pattern id="print" patternUnits="userSpaceOnUse" width="58" height="58" patternTransform="rotate(${turn})"><path d="M0 0H58M0 0V58" stroke="${sw.ink}" stroke-width="5"/></pattern>`,
    `<pattern id="print" patternUnits="userSpaceOnUse" width="40" height="40" patternTransform="rotate(${turn})"><path d="M0 10H40" stroke="${sw.ink}" stroke-width="9"/></pattern>`,
  ][kin.slot % 3];
  // A thick zigzag band across the page.
  const bandY = 200 + 1100 * ((d.v + d.t) / 2);
  const amp = 26 + 14 * d.u;
  const step = 48 + 22 * d.l;
  const slope = (d.t - 0.5) * 0.4;
  const zig: Pt[] = [];
  for (let x = -40, k = 0; x < W + 60; x += step, k++) zig.push([x, bandY + (k % 2 ? amp : -amp) + (x - W / 2) * slope]);
  stage += `<path d="${open(zig)}" fill="none" stroke="${sw.pops[kin.slot % 5]}" stroke-width="16" stroke-linejoin="miter"/>`;
  // A heavy ring.
  stage += `<circle cx="${r1(140 + 920 * d.t)}" cy="${r1(180 + 1140 * ((d.l + d.v) / 2))}" r="${r1(60 + 40 * d.u)}" fill="none" stroke="${sw.ink}" stroke-width="13"/>`;

  // One object per slice, near its place in the page.
  let objects = '';
  for (const c of grid) {
    const i = c.index % cols;
    const j = Math.floor(c.index / cols);
    const k = mix(seed, i, j);
    const x = 60 + (i + 0.5 + 0.5 * (unit(k) - 0.5)) * sx;
    const y = 70 + (j + 0.5 + 0.5 * (unit(mix(k, 1)) - 0.5)) * sy;
    const size = Math.min(sx, sy) * (0.62 + 0.3 * unit(mix(c.content, 9)));
    objects += object(c, x, y, size, sw, stray(c, profile));
  }

  const body = `<rect width="${W}" height="${H}" fill="${sw.bg}"/>${stage}${objects}`;
  return svgDocument(print, body);
}

/** A rotated local frame centred at (x, y), scaled by s. */
function frameAt(x: number, y: number, a: number, s: number): Frame {
  const ca = dcos(a);
  const sa = dsin(a);
  return (u, v) => [x + (u * ca - v * sa) * s, y + (u * sa + v * ca) * s];
}

function object(c: Cell, x: number, y: number, size: number, sw: Swatch, lit: boolean): string {
  const INK = sw.ink;
  const h = c.content;
  const pick = (shift: number) => sw.pops[(h >>> shift) % 5];
  const angle = (((h >>> 4) % 12) * PI) / 12;
  const f = frameAt(x, y, angle, size / 2);
  const line = (pts: Pt[], color: string, width: number) =>
    `<path d="${open(pts)}" fill="none" stroke="${color}" stroke-width="${r1(width)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const shape = (pts: Pt[], fill: string, shadow = true) =>
    (shadow ? `<path d="${closed(pts.map(([px, py]) => [px + 9, py + 9] as Pt))}" fill="${INK}"/>` : '') +
    `<path d="${closed(pts)}" fill="${fill}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
  const weight = clamp(size * 0.075, 6, 15);

  switch (c.texture) {
    case 'void': {
      // Confetti: a few short dashes and specks; a stray byte adds a bright star of them.
      const n = 4 + (h & 3) + (lit ? 4 : 0);
      let out = '';
      for (let k = 0; k < n; k++) {
        const q = mix(c.hash, k);
        const cx = x + (unit(q) - 0.5) * size;
        const cy = y + (unit(mix(q, 1)) - 0.5) * size;
        const a = unit(mix(q, 2)) * PI;
        const l = 9 + 9 * unit(mix(q, 3));
        const color = k % 3 === 2 ? INK : sw.pops[(q >>> 9) % 5];
        out += `<path d="M${r1(cx - l * dcos(a))} ${r1(cy - l * dsin(a))}L${r1(cx + l * dcos(a))} ${r1(cy + l * dsin(a))}" stroke="${color}" stroke-width="7" stroke-linecap="round"/>`;
      }
      return out;
    }
    case 'sparse': {
      // A little constellation of dots, or a ring.
      if ((h >>> 9) & 1) return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(size * 0.22)}" fill="none" stroke="${pick(11)}" stroke-width="${r1(weight)}"/>`;
      let out = '';
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
        if (((h >>> (u * 3 + v + 12)) & 1) === 0) continue;
        const [px, py] = f(u * 0.5, v * 0.5);
        out += `<circle cx="${r1(px)}" cy="${r1(py)}" r="${r1(size * 0.06)}" fill="${INK}"/>`;
      }
      return out || `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(size * 0.07)}" fill="${INK}"/>`;
    }
    case 'text': {
      const kind = (h >>> 9) % 4;
      const color = (h >>> 12) % 3 === 0 ? pick(14) : INK;
      const pts: Pt[] = [];
      if (kind === 0) {
        // Squiggle.
        for (let k = 0; k <= 40; k++) {
          const u = -1 + k / 20;
          pts.push(f(u, 0.28 * dsin(u * PI * 2.5)));
        }
      } else if (kind === 1) {
        // Zigzag.
        for (let k = 0; k <= 7; k++) pts.push(f(-1 + (2 * k) / 7, k % 2 ? 0.3 : -0.3));
      } else if (kind === 2) {
        // Coil.
        for (let k = 0; k <= 72; k++) {
          const t = (k / 72) * TAU * 4;
          pts.push(f(-0.85 + (1.7 * k) / 72 + 0.2 * dcos(t), 0.32 * dsin(t)));
        }
      } else {
        // Two parallel waves.
        const a: Pt[] = [];
        for (let k = 0; k <= 32; k++) {
          const u = -1 + k / 16;
          pts.push(f(u, -0.14 + 0.16 * dsin(u * PI * 2)));
          a.push(f(u, 0.2 + 0.16 * dsin(u * PI * 2)));
        }
        return line(pts, color, weight * 0.7) + line(a, color, weight * 0.7);
      }
      // Now and then a solid dot keeps the squiggle company.
      const dot = (h >>> 15) % 3 === 0 ? (() => {
        const [px, py] = f(0.75, 0.75);
        return `<circle cx="${r1(px)}" cy="${r1(py)}" r="${r1(size * 0.11)}" fill="${pick(17)}" stroke="${INK}" stroke-width="3.5"/>`;
      })() : '';
      return line(pts, color, weight) + dot;
    }
    case 'structured': {
      const kind = (h >>> 9) % 4;
      const fill = pick(11);
      const box: Pt[] = [f(-0.8, -0.8), f(0.8, -0.8), f(0.8, 0.8), f(-0.8, 0.8)];
      if (kind === 0) {
        // A grid tile.
        let d = '';
        for (let k = -2; k <= 2; k++) {
          const a = f(k * 0.32, -0.8);
          const b = f(k * 0.32, 0.8);
          const p = f(-0.8, k * 0.32);
          const q = f(0.8, k * 0.32);
          d += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}M${r1(p[0])} ${r1(p[1])}L${r1(q[0])} ${r1(q[1])}`;
        }
        return shape(box, sw.bg, false) + `<path d="${d}" stroke="${INK}" stroke-width="3"/>`;
      }
      if (kind === 1) {
        // A striped triangle.
        const tri: Pt[] = [f(0, -0.9), f(0.85, 0.7), f(-0.85, 0.7)];
        let d = '';
        for (let k = 1; k < 6; k++) {
          const v = -0.9 + (1.6 * k) / 6;
          const w = (0.85 * (v + 0.9)) / 1.6;
          const a = f(-w, v);
          const b = f(w, v);
          d += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
        }
        return shape(tri, fill) + `<path d="${d}" stroke="${INK}" stroke-width="4"/>`;
      }
      if (kind === 2) {
        // A tile of diagonal stripes.
        let d = '';
        for (let k = -5; k <= 5; k++) {
          // The stripe u = v + o, cut to the tile.
          const o = k * 0.27;
          const v0 = Math.max(-0.8, -0.8 - o);
          const v1 = Math.min(0.8, 0.8 - o);
          if (v1 - v0 < 0.05) continue;
          const a = f(v0 + o, v0);
          const b = f(v1 + o, v1);
          d += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
        }
        return shape(box, fill) + `<path d="${d}" stroke="${INK}" stroke-width="5" stroke-opacity="0.9"/>`;
      }
      // A checkered strip.
      let d = '';
      for (let k = 0; k < 4; k++) {
        const u0 = -0.9 + k * 0.45;
        d += closed([f(u0, k % 2 ? 0 : -0.45), f(u0 + 0.45, k % 2 ? 0 : -0.45), f(u0 + 0.45, k % 2 ? 0.45 : 0), f(u0, k % 2 ? 0.45 : 0)]);
      }
      return shape([f(-0.9, -0.45), f(0.9, -0.45), f(0.9, 0.45), f(-0.9, 0.45)], fill) + `<path d="${d}" fill="${INK}"/>`;
    }
    case 'dense': {
      const kind = (h >>> 9) % 5;
      const fill = pick(11);
      if (kind === 0) {
        const r = size * 0.42;
        return `<circle cx="${r1(x + 9)}" cy="${r1(y + 9)}" r="${r1(r)}" fill="${INK}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${fill}" stroke="${INK}" stroke-width="4"/>` +
          ((h >>> 14) & 1 ? `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.45)}" fill="${pick(17)}"/>` : '');
      }
      if (kind === 1) return shape([f(0, -0.95), f(0.9, 0.75), f(-0.9, 0.75)], fill);
      if (kind === 2) {
        // A half disc.
        const pts: Pt[] = [];
        for (let k = 0; k <= 16; k++) pts.push(f(0.9 * dcos((PI * k) / 16), -0.9 * dsin((PI * k) / 16) + 0.3));
        return shape(pts, fill);
      }
      if (kind === 3) {
        // A pill.
        const pts: Pt[] = [];
        for (let k = 0; k <= 12; k++) pts.push(f(0.55 + 0.35 * dcos(-PI / 2 + (PI * k) / 12), 0.35 * dsin(-PI / 2 + (PI * k) / 12)));
        for (let k = 0; k <= 12; k++) pts.push(f(-0.55 + 0.35 * dcos(PI / 2 + (PI * k) / 12), 0.35 * dsin(PI / 2 + (PI * k) / 12)));
        return shape(pts, fill);
      }
      // A quarter disc.
      const pts: Pt[] = [f(-0.7, 0.7)];
      for (let k = 0; k <= 12; k++) pts.push(f(-0.7 + 1.5 * dcos((-PI / 2) * (k / 12)), 0.7 + 1.5 * dsin((-PI / 2) * (k / 12))));
      return shape(pts, fill);
    }
  }
}
