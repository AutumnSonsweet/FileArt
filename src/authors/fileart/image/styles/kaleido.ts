/**
 * 万花筒 / Kaleidoscope: the file as chips of coloured glass between mirrors. One cell is filled
 * from the bytes in reading order, from the point where the mirrors meet outward, and the
 * mirrors repeat it. The kind of file chooses the tube: its glass, and how its mirrors stand.
 * Two mirrors make a rosette that fills the picture, with its own fainter reflection behind it
 * in the corners, or a medallion with smaller ones round it; three mirrors tile the whole
 * picture with triangles, at sixty degrees or at a right angle. The make-up of the file's bytes
 * sets how many mirrors a rosette has and how large the glass is cut. Every place in the cell
 * holds a piece of translucent glass with a small pale chip on it, both shaped by what its
 * bytes are: text lays broad leaning lenses with a petal, regular binary lozenges and tiles
 * with diamonds and beads, noise-like data broken facets with a splinter, and empty stretches
 * leave only fine lace, thin rings and pin-prick lights; a stray byte there is one bright
 * bead. Bigger files fill more rows with smaller pieces.
 */

import { PI, TAU, dcos, dsin, r1 } from '../../../../core/dmath.ts';
import { mix, unit } from '../../../../core/rng.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { type Pt, closed, svgDocument } from '../draw.ts';
import { dhypot, dsqrt } from '../geom.ts';
import { blend } from '../palette.ts';
import { type Cell, cells, character, dial, growth, stray, traits } from '../reading.ts';
import { H, W } from '../scene.ts';

interface Tube {
  bg: string;
  /** Chip colours: four strong ones and a pale one. */
  chips: readonly [string, string, string, string, string];
  /** Colour of the lace drawn by empty stretches. */
  lace: string;
}

const TUBES: readonly Tube[] = [
  { bg: '#0d0b14', chips: ['#ff4f79', '#ffb84f', '#3fc1c9', '#8a6cff', '#f5f0e1'], lace: '#f5f0e1' },
  { bg: '#071f24', chips: ['#00b3a4', '#f2c14e', '#f78154', '#5fad56', '#e8f1f2'], lace: '#cfe8e4' },
  { bg: '#231019', chips: ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#f1e3d3'], lace: '#f1d9c4' },
  { bg: '#1a0f2e', chips: ['#ff6ec7', '#7df9ff', '#ffe66d', '#a16ae8', '#ffffff'], lace: '#e9dcff' },
  { bg: '#0c1a33', chips: ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#f7f3ea'], lace: '#dfe9f5' },
  { bg: '#111111', chips: ['#e03b2f', '#ffba08', '#3f88c5', '#16a085', '#f8f9fa'], lace: '#f8f9fa' },
  { bg: '#f3ecdd', chips: ['#d7402b', '#244a9a', '#e8a317', '#1c7c54', '#2b2622'], lace: '#3d3832' },
  { bg: '#2c180d', chips: ['#ff9f1c', '#e71d36', '#f6e7cb', '#2ec4b6', '#fff8ec'], lace: '#f6e7cb' },
  { bg: '#0e2416', chips: ['#9bd930', '#f9c80e', '#f86624', '#43bccd', '#f1faee'], lace: '#d8f3dc' },
  { bg: '#e9eef0', chips: ['#1f7a8c', '#e76f51', '#264653', '#e0a83a', '#14213d'], lace: '#33475b' },
  { bg: '#23263a', chips: ['#f7b267', '#f25c54', '#70d6ff', '#c9e265', '#f7f7ff'], lace: '#cfd2ff' },
  { bg: '#2e0f24', chips: ['#ff2e7e', '#fb6f24', '#ffbe0b', '#9b5de5', '#fff0f3'], lace: '#ffd6e7' },
];

/** How the mirrors stand. */
type Mirrors = 'rosette' | 'medallion' | 'sixty' | 'square';

/** The tube and its mirrors for each kind of file, by its place on the wheel of kinds. */
const TUBE_OF = [0, 0, 3, 3, 2, 2, 9, 9, 7, 7, 4, 4, 11, 11, 10, 1, 1, 10, 8, 5, 5, 10, 10, 6];
const MIRRORS_OF: readonly Mirrors[] = [
  'rosette', 'rosette', 'medallion', 'medallion', 'rosette', 'rosette', 'medallion', 'medallion', 'sixty', 'sixty', 'rosette', 'rosette',
  'sixty', 'sixty', 'square', 'square', 'square', 'square', 'medallion', 'square', 'rosette', 'sixty', 'sixty', 'rosette',
];
/** Fewest mirror pairs of a rosette, by kind; the file adds up to two. */
const FOLDS_OF = [5, 4, 6, 6, 6, 5, 4, 5, 6, 6, 5, 6, 6, 6, 4, 4, 4, 4, 5, 4, 4, 6, 6, 6];

/** Which chip colours each texture draws from, first the one that tints its facet. */
const HUES: Record<Texture, readonly number[]> = {
  void: [4],
  sparse: [4, 2],
  text: [0, 1, 4],
  structured: [2, 3, 1],
  dense: [3, 0, 1, 2],
};

const CX = W / 2;
const CY = H / 2;

/** One place for a chip in the cell between the mirrors, in the cell's own coordinates. */
interface Slot {
  /** Middle of the slot. */
  x: number;
  y: number;
  /** Unit vector pointing away from where the mirrors meet. */
  ux: number;
  uy: number;
  /** Room for a chip: the smaller of the slot's depth outward and its width across. */
  size: number;
  /** Depth outward and width across. */
  deep: number;
  wide: number;
}

export function kaleido(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  const tr = traits(profile);
  // Dials from the make-up of the file's bytes; see reading.ts.
  const dv = dial(tr.variety, 4);
  const dt = dial(tr.tone, 6);
  const dl = dial(tr.low, 4);
  const tube = TUBES[TUBE_OF[kin.slot]];
  const mirrors = MIRRORS_OF[kin.slot];
  const light = tube.bg > '#8';
  const g = growth(profile.size);
  // The format says which way the tube's strong colours are turned.
  const turn = kin.slot % 4;
  // How finely the chips are cut is the file's.
  const cut = 0.8 + 0.45 * dt;

  // The cell between the mirrors, its slots in reading order, and the copies the mirrors make.
  const slots: Slot[] = [];
  let outline: string;
  let copies = '';
  let under = '';
  let over = '';
  if (mirrors === 'rosette' || mirrors === 'medallion') {
    const n = FOLDS_OF[kin.slot] + Math.round(2 * dv);
    const alpha = PI / n;
    const reach = mirrors === 'rosette' ? 772 : 520;
    const rings = Math.max(3, Math.round((mirrors === 'rosette' ? 5 + 12 * g : 4 + 9 * g) * cut));
    // Rings swell and narrow in depth from the middle to the rim: how often belongs to the kind
    // of file, how much to the file.
    const waves = 2 + (kin.slot % 3);
    const swell = 0.3 + 0.5 * dl;
    const radius = (k: number) => {
      const t = k / rings;
      return 34 + (reach - 34) * (t - (swell * dsin(TAU * waves * t)) / (TAU * waves));
    };
    for (let k = 0; k < rings; k++) {
      const ra = radius(k);
      const rb = radius(k + 1);
      const of = Math.max(1, Math.round((((ra + rb) / 2) * alpha) / (rb - ra) / 1.3));
      for (let m = 0; m < of; m++) {
        const a0 = (alpha * m) / of;
        const a1 = (alpha * (m + 1)) / of;
        const mid = (a0 + a1) / 2;
        const rm = (ra + rb) / 2;
        slots.push({
          x: rm * dcos(mid),
          y: rm * dsin(mid),
          ux: dcos(mid),
          uy: dsin(mid),
          size: Math.min(rb - ra, rm * (a1 - a0)),
          deep: rb - ra,
          wide: rm * (a1 - a0),
        });
      }
    }
    const far = reach + 8;
    outline = closed([[0, 0], [far * 1.2 * dcos(-0.004), far * 1.2 * dsin(-0.004)], [far * 1.2 * dcos(alpha + 0.004), far * 1.2 * dsin(alpha + 0.004)]]);
    let rose = '';
    for (let k = 0; k < n; k++) {
      const a = r1((360 * k) / n);
      rose += `<use href="#w" transform="rotate(${a})"/><use href="#w" transform="rotate(${a}) scale(1 -1)"/>`;
    }
    under = `<g id="rose">${rose}</g>`;
    const at = (x: number, y: number, scale: number, opacity = 1) =>
      `<use href="#rose" transform="translate(${x} ${y}) scale(${scale})"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
    if (mirrors === 'rosette') {
      // Behind the rosette, its own larger and fainter reflection fills the corners.
      copies = at(CX, CY, 1.42, 0.5) + `<circle cx="${CX}" cy="${CY}" r="${reach}" fill="${tube.bg}"/>` + at(CX, CY, 1);
    } else {
      const rim = (x: number, y: number, r: number) =>
        `<circle cx="${x}" cy="${y}" r="${r1(r + 14)}" fill="${tube.bg}" stroke="${tube.lace}" stroke-width="2" stroke-opacity="0.7"/><circle cx="${x}" cy="${y}" r="${r1(r + 5)}" fill="none" stroke="${tube.lace}" stroke-width="1" stroke-opacity="0.5"/>`;
      copies = at(CX, CY, 2.4, 0.16);
      for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) copies += rim(x, y, reach * 0.7) + at(x, y, 0.7);
      for (const y of [0, H]) copies += rim(CX, y, reach * 0.34) + at(CX, y, 0.34);
      copies += rim(CX, CY, reach) + at(CX, CY, 1);
    }
  } else {
    // Three mirrors: the cell is a triangle, read from one corner in rows toward the far side.
    const sixty = mirrors === 'sixty';
    const side = sixty ? 560 + 160 * dl : 400 + 130 * dl;
    const v1: Pt = [side, 0];
    const v2: Pt = sixty ? [side / 2, (side * dsqrt(3)) / 2] : [side, side];
    const rows = Math.max(2, Math.round((2.6 + 6.4 * g) * cut));
    const corner = (r: number, i: number): Pt => [((r - i) * v1[0] + i * v2[0]) / rows, ((r - i) * v1[1] + i * v2[1]) / rows];
    // Chips point away from the first corner in one row of triangles and toward it in the next.
    const hx = (v1[0] + v2[0]) / 2;
    const hy = (v1[1] + v2[1]) / 2;
    const hl = dhypot(hx, hy);
    const room = (sixty ? 0.62 : 0.56) * (side / rows);
    for (let r = 0; r < rows; r++) {
      for (let m = 0; m < 2 * r + 1; m++) {
        const i = m >> 1;
        const tri = m % 2 ? [corner(r, i), corner(r, i + 1), corner(r + 1, i + 1)] : [corner(r, i), corner(r + 1, i), corner(r + 1, i + 1)];
        const way = m % 2 ? -1 : 1;
        slots.push({
          x: (tri[0][0] + tri[1][0] + tri[2][0]) / 3,
          y: (tri[0][1] + tri[1][1] + tri[2][1]) / 3,
          ux: (way * hx) / hl,
          uy: (way * hy) / hl,
          size: room,
          deep: room * 1.25,
          wide: room * 1.25,
        });
      }
    }
    // A hair wider than the cell, so no seam shows between copies.
    const mx = (v1[0] + v2[0]) / 3;
    const my = (v1[1] + v2[1]) / 3;
    outline = closed([[0, 0], v1, v2].map(([x, y]) => [x + (x - mx) * 0.004, y + (y - my) * 0.004] as Pt));
    // The mirrors carry each corner of the cell to corners of its own class, so a copy is known
    // by where its three corners lie.
    const copy = (a: Pt, b: Pt, c: Pt) => {
      const m11 = (b[0] - a[0]) / v1[0];
      const m21 = (b[1] - a[1]) / v1[0];
      const m12 = (c[0] - a[0] - m11 * v2[0]) / v2[1];
      const m22 = (c[1] - a[1] - m21 * v2[0]) / v2[1];
      const f = (v: number) => String(Math.round(v * 1e6) / 1e6);
      if (Math.max(a[0], b[0], c[0]) < 0 || Math.min(a[0], b[0], c[0]) > W || Math.max(a[1], b[1], c[1]) < 0 || Math.min(a[1], b[1], c[1]) > H) return;
      copies += `<use href="#w" transform="matrix(${f(m11)} ${f(m21)} ${f(m12)} ${f(m22)} ${r1(a[0])} ${r1(a[1])})"/>`;
    };
    if (sixty) {
      const e2: Pt = [side / 2, (side * dsqrt(3)) / 2];
      const at = (i: number, j: number): Pt => [CX + i * side + j * e2[0], CY + j * e2[1]];
      for (let j = -4; j <= 4; j++) {
        for (let i = -6; i <= 6; i++) {
          for (const tri of [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]]) {
            // Corners are of three classes, by (i - j) mod 3; the first corner of the cell is class 0.
            const by = [0, 1, 2].map((cls) => tri.find(([p, q]) => (((p - q) % 3) + 3) % 3 === cls)!);
            copy(at(by[0][0], by[0][1]), at(by[1][0], by[1][1]), at(by[2][0], by[2][1]));
          }
        }
      }
    } else {
      const at = (i: number, j: number): Pt => [CX + i * side, CY + j * side];
      for (let j = -5; j <= 5; j++) {
        for (let i = -4; i <= 4; i++) {
          // Each square is cut along the diagonal that joins its two even corners. Eight cells
          // meet at a corner whose coordinates are both even, where the cell's first corner goes.
          const even = (((i + j) % 2) + 2) % 2 === 0;
          const ends: Array<[number, number]> = even ? [[i, j], [i + 1, j + 1]] : [[i + 1, j], [i, j + 1]];
          const rights: Array<[number, number]> = even ? [[i + 1, j], [i, j + 1]] : [[i, j], [i + 1, j + 1]];
          const b = ends.find(([p]) => ((p % 2) + 2) % 2 === 0)!;
          const c = ends.find(([p]) => ((p % 2) + 2) % 2 === 1)!;
          for (const a of rights) copy(at(b[0], b[1]), at(a[0], a[1]), at(c[0], c[1]));
        }
      }
    }
    over = '';
  }
  const parts = cells(bytes, profile, slots.length);

  // Where each slice lies among the slices of its own texture, by how varied its bytes are: low,
  // middle or high. The bounds are averages over all of them, read coarsely, so a few bytes more
  // or less seldom move a slice from one side to the other.
  const sum: Partial<Record<Texture, [n: number, total: number, spread: number]>> = {};
  for (const c of parts) {
    const t = (sum[c.texture] ??= [0, 0, 0]);
    t[0]++;
    t[1] += c.density;
  }
  for (const c of parts) sum[c.texture]![2] += Math.abs(c.density - sum[c.texture]![1] / sum[c.texture]![0]);
  const level = (c: Cell): number => {
    const [n, total, spread] = sum[c.texture]!;
    const mid = total / n;
    const dev = spread / n;
    if (dev < 1 / 512) return 1;
    return c.density < Math.round((mid - 0.5 * dev) * 512) / 512 ? 0 : c.density > Math.round((mid + 0.5 * dev) * 512) / 512 ? 2 : 1;
  };

  let glass = '';
  let chips = '';
  let lace = '';
  slots.forEach((slot, i) => {
    const c = parts[i];
    // The four strong colours take turns by format; the pale fifth stays where it is.
    const hues = HUES[c.texture].map((k) => (k < 4 ? (k + turn) % 4 : k));
    const lv = level(c);
    if (c.texture === 'void') {
      // Every empty slot spins a thread of lace, so the mirrors always weave a web.
      const q = mix(i, 0x1ace);
      lace += `<circle cx="${r1(slot.x + slot.size * 0.2 * (unit(q) - 0.5))}" cy="${r1(slot.y + slot.size * 0.2 * (unit(mix(q, 1)) - 0.5))}" r="${r1(slot.size * 0.62)}" fill="${tube.lace}" fill-opacity="0.05" stroke="${tube.lace}" stroke-opacity="0.75" stroke-width="2"/>`;
      lace += drawChip(c, slot, tube, hues, lv, i, stray(c, profile));
    } else {
      glass += drawGlass(c, slot, tube, hues, lv);
      chips += drawChip(c, slot, tube, hues, lv, i, false);
    }
  });

  const edge = light ? blend(tube.bg, '#000000', 0.35) : '#000000';
  const defs =
    `<clipPath id="cell"><path d="${outline}"/></clipPath>` +
    `<g id="w" clip-path="url(#cell)"><g fill-opacity="0.74">${glass}</g>${lace}${chips}</g>${under}` +
    `<radialGradient id="glow" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="${tube.chips[turn]}" stop-opacity="${light ? 0.12 : 0.22}"/><stop offset="1" stop-color="${tube.chips[turn]}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx="50%" cy="50%" r="78%"><stop offset="0.72" stop-color="${edge}" stop-opacity="0"/><stop offset="1" stop-color="${edge}" stop-opacity="0.22"/></radialGradient>`;
  const body = `<rect width="${W}" height="${H}" fill="${tube.bg}"/><rect width="${W}" height="${H}" fill="url(#glow)"/>${copies}${over}<rect width="${W}" height="${H}" fill="url(#vig)"/>`;
  return svgDocument(defs, body);
}

/**
 * The large piece of glass in a slot, a little larger than the slot, so that neighbours overlap
 * and their colours mix. Text and regular binary shade from deep to bright with how varied their
 * bytes are among their own kind; noise-like data takes any of the strong colours.
 */
function drawGlass(c: Cell, slot: Slot, tube: Tube, hues: readonly number[], lv: number): string {
  const of = (k: number) => tube.chips[hues[k % hues.length]];
  const { x, y, ux, uy, deep, wide } = slot;
  const at = (du: number, dv: number): Pt => [x + du * deep * ux - dv * wide * uy, y + du * deep * uy + dv * wide * ux];
  const shade = [blend(tube.bg, of(0), 0.5), of(0), of(1)][lv];
  switch (c.texture) {
    case 'sparse':
      return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(slot.size * 0.34)}" fill="${blend(tube.bg, of(1), 0.45)}"/>`;
    case 'text': {
      // A broad petal, leaning one way or the other.
      const lean = ((c.content >>> 5) & 1 ? 1 : -1) * 0.22;
      return lens((du, dv) => at(du + lean * dv, dv), 0.68, 0.5, shade);
    }
    case 'structured': {
      // A lozenge, or a tile square to the mirrors.
      const pts: Pt[] = (c.content >>> 5) & 1 ? [at(-0.72, 0), at(0, 0.62), at(0.72, 0), at(0, -0.62)] : [at(-0.5, -0.46), at(-0.5, 0.46), at(0.5, 0.46), at(0.5, -0.46)];
      return `<path d="${closed(pts)}" fill="${shade}"/>`;
    }
    case 'dense': {
      // Two broken facets, a large one under a smaller, each turned anyhow.
      let out = '';
      for (let k = 0; k < 2; k++) {
        const q = mix(c.hash, 0x6a, k);
        const turn = unit(mix(q, 7)) * TAU;
        const pts = [0, 1, 2].map((j): Pt => {
          const a = turn + TAU * (j / 3 + 0.2 * (unit(mix(q, j)) - 0.5));
          const r = (k ? 0.5 : 0.82) * (0.6 + 0.4 * unit(mix(q, j + 3)));
          return at(r * dcos(a), r * dsin(a));
        });
        const color = of(q >>> 3);
        out += `<path d="${closed(pts)}" fill="${(q >>> 9) & 1 ? color : blend(color, tube.bg, 0.35)}"/>`;
      }
      return out;
    }
    default:
      return '';
  }
}

function drawChip(c: Cell, slot: Slot, tube: Tube, hues: readonly number[], lv: number, index: number, lit: boolean): string {
  const h = c.texture === 'void' ? mix(index, 0x51) : c.content;
  const pale = tube.chips[4];
  const second = tube.chips[hues[(lv + 2) % hues.length]];
  const size = slot.size * (0.85 + 0.3 * unit(mix(h, 6)));
  // Each chip lands a little off the middle of its slot, from its own bytes.
  const cx = slot.x + slot.size * 0.12 * (unit(mix(h, 11)) - 0.5);
  const cy = slot.y + slot.size * 0.12 * (unit(mix(h, 12)) - 0.5);
  // A local frame: u points outward, v across.
  const { ux, uy } = slot;
  const at = (du: number, dv: number): Pt => [cx + (du * ux - dv * uy) * size, cy + (du * uy + dv * ux) * size];
  const spin = (a: number) => (du: number, dv: number): Pt => at(du * dcos(a) - dv * dsin(a), du * dsin(a) + dv * dcos(a));
  const path = (pts: Pt[], fill: string, op = 0.9) => `<path d="${closed(pts)}" fill="${fill}" fill-opacity="${op}"/>`;
  const disc = (p: Pt, rad: number, fill: string, op = 0.92) => `<circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${r1(rad)}" fill="${fill}" fill-opacity="${op}"/>`;
  switch (c.texture) {
    case 'void': {
      // Lace: a ring of thread and a pin of light, bright where a stray byte sits.
      let out = `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(slot.size * 0.3)}" fill="none" stroke="${tube.chips[(h >>> 4) % 4]}" stroke-opacity="0.8" stroke-width="2"/>`;
      out += disc([cx, cy], lit ? slot.size * 0.22 : 3.5, lit ? tube.chips[1] : tube.lace, 0.95);
      return out;
    }
    case 'sparse': {
      let out = disc([cx, cy], size * 0.16, pale);
      if (h & 1) out += disc(at(0, 0.34), size * 0.08, second);
      return out;
    }
    case 'text': {
      // A petal that leans outward, a drop across it now and then, or a ring.
      const lean = (unit(mix(h, 7)) - 0.5) * 0.9;
      const len = 0.3 + 0.1 * unit(mix(h, 1));
      const wide = 0.1 + 0.07 * unit(mix(h, 2));
      if ((h >>> 12) % 5 === 0) return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(size * 0.2)}" fill="none" stroke="${pale}" stroke-opacity="0.9" stroke-width="${r1(size * 0.08)}"/>`;
      let out = lens(spin(lean), len, wide, pale, ' fill-opacity="0.9"');
      if ((h >>> 14) & 1) out += lens(spin(lean + PI / 2), len * 0.55, wide * 0.7, second, ' fill-opacity="0.9"');
      return out;
    }
    case 'structured': {
      // A diamond square to the mirrors, with a smaller one inside or beads either side.
      const s = 0.28 + 0.08 * unit(mix(h, 3));
      let out = path([at(-s, 0), at(0, s * 0.6), at(s, 0), at(0, -s * 0.6)], pale);
      if ((h >>> 11) & 1) out += path([at(-s * 0.5, 0), at(0, s * 0.3), at(s * 0.5, 0), at(0, -s * 0.3)], second, 0.95);
      else for (const k of [-1, 1]) out += disc(at(0, k * s * 0.9), size * 0.06, second, 0.95);
      return out;
    }
    case 'dense': {
      // A sharp splinter on top of the shards.
      const q = mix(c.hash, 0);
      const f = spin(unit(q) * TAU);
      const s = 0.2 + 0.16 * unit(mix(q, 3));
      const pts = [0, 2.0, 3.9].map((b, j) => {
        const reach = s * (0.6 + 0.6 * unit(mix(q, 4 + j)));
        return f(reach * dcos(b), reach * dsin(b));
      });
      return path(pts, (h >>> 2) & 1 ? pale : tube.chips[hues[(q >>> 7) % hues.length]], 0.8);
    }
  }
}

function lens(f: (du: number, dv: number) => Pt, len: number, wide: number, fill: string, opacity = ''): string {
  const [x0, y0] = f(-len, 0);
  const [x1, y1] = f(len, 0);
  const [ax, ay] = f(0, wide * 2);
  const [bx, by] = f(0, -wide * 2);
  return `<path d="M${r1(x0)} ${r1(y0)}Q${r1(ax)} ${r1(ay)} ${r1(x1)} ${r1(y1)}Q${r1(bx)} ${r1(by)} ${r1(x0)} ${r1(y0)}Z" fill="${fill}"${opacity}/>`;
}
