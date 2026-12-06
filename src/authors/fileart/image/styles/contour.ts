/**
 * 等高线 / Contours: the file as a sheet from a survey map. The kind of file chooses the lie of
 * the land (a massif, a mountain range, a valley, twin summits, a crater, a scarp, folded
 * ridges or a basin) and the inks the sheet is printed in; the make-up of its bytes turns and
 * shifts that landform and sets how closely the contours are drawn. The file is laid over the
 * sheet in reading order and each cell's bytes set the ground there: text is rolling wooded
 * lowland, regular binary is higher ground with rows of buildings, noise-like data rises into
 * rugged rock with spot heights, thin data is marsh, and every empty stretch is open water with
 * a shoreline, the sea floor sounded in faint lines. A stray byte in an empty stretch stands
 * out of the water as an islet with a beacon. Layer tints and a light from the north-west give
 * the relief.
 */

import { PI, TAU, clamp, dcos, dsin, r1 } from '../../../../core/dmath.ts';
import { mix, unit } from '../../../../core/rng.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { svgDocument } from '../draw.ts';
import { dhypot, dsqrt } from '../geom.ts';
import { fbm2 } from '../noise.ts';
import { bmpDataUrl } from '../bitmap.ts';
import { hexRgb, ramp } from '../palette.ts';
import { bits, cells, character, dial, growth, stray, traits } from '../reading.ts';
import { H, W } from '../scene.ts';

interface MapInk {
  paper: string;
  /** Line colours from the lowest to the highest level. */
  lines: readonly string[];
  /** Layer tints from low to high ground. */
  tint: readonly string[];
  /** The tints are rock units taken in turn, as on a geological sheet, not heights. */
  units?: boolean;
  grid: string;
  water: string;
  shore: string;
  wood: string;
  built: string;
  /** How strongly the relief is shaded. */
  shade: number;
}

const INKS: readonly MapInk[] = [
  // An atlas plate: green lowland to brown heights.
  {
    paper: '#f3eee2', lines: ['#5f7a45', '#8a7a3a', '#9a6a34', '#7f4526', '#4f261c'],
    tint: ['#a3cc98', '#bdd8a4', '#d6e2b0', '#eee6b8', '#e8cd98', '#d6ab7c', '#bf8a66', '#efe9e2'],
    grid: '#8a8374', water: '#a9cfe0', shore: '#3f7ea6', wood: '#3f7a45', built: '#3a2a24', shade: 0.3,
  },
  // Black ink on cream.
  {
    paper: '#f6f1e7', lines: ['#2b2a28', '#2b2a28'], tint: ['#f6f1e7', '#f0eada', '#e9e1cd', '#e1d7c0'],
    grid: '#a69e8f', water: '#d7e0df', shore: '#2b2a28', wood: '#2b2a28', built: '#2b2a28', shade: 0.16,
  },
  // A night sheet.
  {
    paper: '#0f1c29', lines: ['#4b85a8', '#7fb7b2', '#d7dfbf', '#f4cb8d', '#f48f6c'],
    tint: ['#0f2233', '#143047', '#1b3f5a', '#24506c', '#2f627c'],
    grid: '#3a5470', water: '#081019', shore: '#5fa8d0', wood: '#7fb7b2', built: '#f4cb8d', shade: 0.4,
  },
  // Two-colour print, blue to red.
  {
    paper: '#f4ede4', lines: ['#0068a8', '#5a4fa8', '#c2408a', '#f04f48'], tint: ['#e4edf5', '#efe6f0', '#f8dde0', '#fbcfc0'],
    grid: '#a9a096', water: '#c4dcf0', shore: '#0068a8', wood: '#5a4fa8', built: '#c2408a', shade: 0.2,
  },
  // Slate and amber.
  {
    paper: '#1c1a1e', lines: ['#77747e', '#b2adb1', '#ece0c8', '#f3a712'], tint: ['#201e23', '#2a262b', '#352f31', '#443a35', '#57463a'],
    grid: '#48444b', water: '#0f0e12', shore: '#8f9bb0', wood: '#b2adb1', built: '#f3a712', shade: 0.4,
  },
  // A forest survey.
  {
    paper: '#ebe6d6', lines: ['#2f4f4a', '#456a44', '#7f7240', '#6a3f28'], tint: ['#c3d6b4', '#d3dcb6', '#e2ddb4', '#e3c9a0', '#d6b08c'],
    grid: '#948d78', water: '#b5d0d2', shore: '#2f6f7a', wood: '#2f6b3a', built: '#3a2f28', shade: 0.3,
  },
  // Desert country.
  {
    paper: '#f6ead8', lines: ['#b0763c', '#a0522d', '#7a3420', '#4f2016'], tint: ['#f0d9b0', '#ecc48c', '#e3a66a', '#d4844e', '#b9603c', '#8f4430'],
    grid: '#9a8468', water: '#9fd0c8', shore: '#2f8478', wood: '#6f7f3a', built: '#3a1f18', shade: 0.3,
  },
  // Ice and rock.
  {
    paper: '#eef3f6', lines: ['#6a5a4a', '#5a7ea0', '#3f78b0', '#2a5f9a'], tint: ['#c9d8cf', '#d9e3dc', '#e6edf0', '#f2f6f9', '#ffffff'],
    grid: '#8f9aa3', water: '#bcd6ea', shore: '#2a5f9a', wood: '#4a7a5a', built: '#2a2a30', shade: 0.26,
  },
  // A geological sheet: each band between index contours is another rock.
  {
    paper: '#f5f0e6', lines: ['#6a5a50', '#4a3a34'], tint: ['#f6d9a8', '#c8e0b0', '#f2b8b0', '#c9c0e6', '#f7ec9a', '#d2cbb4'], units: true,
    grid: '#8f867a', water: '#c6e2f0', shore: '#3a6f96', wood: '#4a7a4a', built: '#3a2a2a', shade: 0.18,
  },
  // A blueprint.
  {
    paper: '#1f4a8a', lines: ['#9fc3f0', '#dceaff'], tint: ['#1a4280', '#1f4a8a', '#27559a', '#3062aa'],
    grid: '#7fa6de', water: '#163868', shore: '#ffffff', wood: '#bcd6f6', built: '#ffffff', shade: 0.3,
  },
  // Sepia, as on an old sheet.
  {
    paper: '#e9dcc0', lines: ['#7a5a36', '#5a3d22', '#3f2a18'], tint: ['#e2d2ae', '#dcc79c', '#d2b888', '#c4a574'],
    grid: '#8f7a58', water: '#c5d0c0', shore: '#4f6a66', wood: '#5a5a2a', built: '#3f2a18', shade: 0.24,
  },
  // Rain forest by night.
  {
    paper: '#10201a', lines: ['#5fa07a', '#a8d08a', '#e8e2a0', '#f0b060'], tint: ['#12281f', '#173527', '#1f4430', '#2b553a', '#3b6844'],
    grid: '#3a5a48', water: '#0a1512', shore: '#6fc0c0', wood: '#a8d08a', built: '#f0b060', shade: 0.4,
  },
];

/** The lie of the land. */
type Form = 'massif' | 'range' | 'valley' | 'twin' | 'crater' | 'scarp' | 'folds' | 'basin';

/** The inks and the landform for each kind of file, by its place on the wheel of kinds. */
const INK_OF = [0, 0, 3, 3, 10, 10, 1, 1, 8, 8, 2, 2, 11, 11, 4, 4, 4, 4, 6, 9, 7, 5, 5, 6];
const FORM_OF: readonly Form[] = [
  'massif', 'folds', 'scarp', 'valley', 'range', 'twin', 'folds', 'basin', 'valley', 'scarp', 'crater', 'massif',
  'twin', 'basin', 'range', 'folds', 'range', 'twin', 'crater', 'scarp', 'basin', 'valley', 'massif', 'crater',
];

const HEIGHT: Record<Texture, number> = { void: 0.24, sparse: 0.12, text: 0.4, structured: 0.6, dense: 0.85 };
/** How far one cell may stand above or below its neighbours: calm lowland, rugged peaks. */
const RUGGED: Record<Texture, number> = { void: 0, sparse: 0.04, text: 0.05, structured: 0.09, dense: 0.2 };

/** Catmull-Rom weights for fraction t. */
function weights(t: number): [number, number, number, number] {
  const t2 = t * t;
  const t3 = t2 * t;
  return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2];
}

/** A smooth hill of height 1 and half-width 1. */
function bump(x: number): number {
  const s = x * x;
  return s >= 1 ? 0 : (1 - s) * (1 - s);
}

export function contour(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  const tr = traits(profile);
  // Four dials from the make-up of the file's bytes; see reading.ts.
  const dv = dial(tr.variety, 4);
  const dt = dial(tr.tone, 6);
  const dl = dial(tr.low, 4);
  const du = dial(tr.uneven, 2);
  const seed = kin.kind;
  const ink = INKS[INK_OF[kin.slot]];
  const form = FORM_OF[kin.slot];
  const g = growth(profile.size);
  const cols = 5 + Math.round(g * 19);
  const rows = Math.round(cols * 1.25);
  // The survey is finer for a bigger file: the field is sampled every STEP pixels.
  const STEP = Math.round(11 - 5 * g);
  const cw = W / cols;
  const ch = H / rows;

  // Cell heights, then a light blur so neighbouring cells merge into landforms. Water is not
  // blurred: one empty cell is one pool.
  const grid = cells(bytes, profile, cols * rows);
  const lone = grid.map((c) => stray(c, profile));
  const raw = grid.map((c, n) => {
    if (c.texture === 'void') return lone[n] ? 0.5 : HEIGHT.void;
    return HEIGHT[c.texture] + 0.08 * c.density + RUGGED[c.texture] * (bits(c.hash, 0, 8) - 0.5);
  });
  const pool = grid.map((c, n) => (c.texture !== 'void' ? 0 : lone[n] ? -1.5 : 1));
  const at = (i: number, j: number) => raw[clamp(j, 0, rows - 1) * cols + clamp(i, 0, cols - 1)];
  // Both grids with a rim two cells deep, so the fine sampling needs no bounds checks.
  const pc = cols + 4;
  const ground = new Float64Array(pc * (rows + 4));
  const water = new Float64Array(pc * (rows + 4));
  for (let j = -2; j < rows + 2; j++) {
    for (let i = -2; i < cols + 2; i++) {
      let s = 4 * at(i, j);
      s += 2 * (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1));
      s += at(i - 1, j - 1) + at(i + 1, j - 1) + at(i - 1, j + 1) + at(i + 1, j + 1);
      const o = (j + 2) * pc + i + 2;
      ground[o] = s / 16;
      water[o] = pool[clamp(j, 0, rows - 1) * cols + clamp(i, 0, cols - 1)];
    }
  }

  // The landform, in its own frame: turned and shifted by the dials.
  const turn = PI * dt;
  const ca = dcos(turn);
  const sa = dsin(turn);
  const ox = (dl - 0.5) * 0.24;
  const oy = (dv - 0.5) * 0.3;
  const long = 1 + 0.5 * du;
  const phase = TAU * dl;
  const land = (x: number, y: number): number => {
    const u = x / W - 0.5 - ox;
    const v = (y / H - 0.5) * 1.25 - oy;
    const p = u * ca + v * sa;
    const q = v * ca - u * sa;
    switch (form) {
      case 'massif':
        return bump(dhypot(p / long, q * long) / 0.7);
      case 'basin':
        return 1 - bump(dhypot(p / long, q * long) / 0.75);
      case 'range':
        return bump((q - 0.08 * dsin(5 * p + phase)) / (0.3 + 0.1 * du)) * (0.72 + 0.28 * dcos(9 * p + phase));
      case 'valley':
        return 1 - bump((q - 0.1 * dsin(4.5 * p + phase)) / (0.34 + 0.1 * du)) * (0.85 + 0.15 * dcos(6 * p));
      case 'twin': {
        const a = bump(dhypot(p - 0.23, q) / 0.42);
        const b = 0.85 * bump(dhypot(p + 0.25, q * long) / 0.4);
        return a + b - a * b;
      }
      case 'crater': {
        const r = dhypot(p, q * long);
        const rim = 0.3 + 0.06 * du;
        return Math.max(bump((r - rim) / 0.2), r < rim ? 0.3 : 0);
      }
      case 'scarp': {
        const s = (q + 0.07 * dsin(6 * p + phase)) / 0.16;
        return 0.5 + (0.5 * s) / dsqrt(1 + s * s);
      }
      case 'folds':
        return 0.5 + 0.36 * dcos(TAU * (2.2 + 1.6 * du) * (q + 0.05 * dsin(5 * p + phase)));
    }
  };

  // Sample the fields on a fine grid: the height of the ground, how wet it is, and the sea floor.
  const nx = Math.floor(W / STEP) + 1;
  const ny = Math.floor(H / STEP) + 1;
  const field = new Float64Array(nx * ny);
  const wet = new Float64Array(nx * ny);
  const floor = new Float64Array(nx * ny);
  const xi = new Int32Array(nx);
  const xw: number[][] = [];
  for (let x = 0; x < nx; x++) {
    const u = (x * STEP * cols) / W - 0.5;
    xi[x] = Math.floor(u);
    xw.push(weights(u - xi[x]));
  }
  let anyWater = false;
  for (let y = 0; y < ny; y++) {
    const v = (y * STEP * rows) / H - 0.5;
    const j = Math.floor(v);
    const wy = weights(v - j);
    for (let x = 0; x < nx; x++) {
      const wx = xw[x];
      let data = 0;
      let damp = 0;
      for (let b = 0; b < 4; b++) {
        const o = (j + 1 + b) * pc + xi[x] + 1;
        data += wy[b] * (wx[0] * ground[o] + wx[1] * ground[o + 1] + wx[2] * ground[o + 2] + wx[3] * ground[o + 3]);
        damp += wy[b] * (wx[0] * water[o] + wx[1] * water[o + 1] + wx[2] * water[o + 2] + wx[3] * water[o + 3]);
      }
      const form01 = land(x * STEP, y * STEP);
      const detail = 0.12 * (fbm2((x * STEP) / 260, (y * STEP) / 260, seed, 3) - 0.5);
      const o = y * nx + x;
      field[o] = 0.05 + 0.55 * data + 0.33 * form01 + detail;
      floor[o] = 0.8 * form01 + 1.5 * detail + 0.1;
      // The sheet's own edge is dry, so that every shoreline closes on itself.
      const edge = x === 0 || y === 0 || x === nx - 1 || y === ny - 1;
      wet[o] = edge ? 0 : damp;
      if (damp > 0.5) anyWater = true;
    }
  }

  // Contours of the land. How closely the lines are drawn belongs to the file.
  const levels = Math.round((30 + g * 20) * (0.8 + 0.5 * du));
  const width = 1.8;
  // Squares wholly under water carry no contours.
  const sunk = new Uint8Array(nx * ny);
  if (anyWater) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const o = j * nx + i;
        if (wet[o] > 0.5 && wet[o + 1] > 0.5 && wet[o + nx] > 0.5 && wet[o + nx + 1] > 0.5) sunk[o] = 1;
      }
    }
  }
  let paths = '';
  isolines(field, nx, ny, 0.5 / levels, 1 / levels, levels, STEP, anyWater ? sunk : null).forEach((lines, k) => {
    if (!lines) return;
    const index = k % 5 === 4;
    const color = ramp(ink.lines, k / (levels - 1));
    paths += `<path d="${lines}" stroke="${color}" stroke-width="${r1(index ? width * 1.9 : width)}"${index ? '' : ' stroke-opacity="0.8"'}/>`;
  });

  // Layer tints, one colour per band between lines (a band turns at its line), shaded by a light from the north-west and
  // softened by scaling up.
  const rgb = new Uint8Array(nx * ny * 3);
  const cache: Array<[number, number, number] | undefined> = [];
  const units = ink.tint.length;
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const o = y * nx + x;
      const band = clamp(Math.floor(field[o] * levels + 0.5), 0, levels);
      let c = cache[band];
      if (!c) {
        const color = ink.units ? ink.tint[Math.floor(band / 5) % units] : ramp(ink.tint, band / levels);
        cache[band] = c = hexRgb(color);
      }
      const gx = field[x < nx - 1 ? o + 1 : o] - field[x > 0 ? o - 1 : o];
      const gy = field[y < ny - 1 ? o + nx : o] - field[y > 0 ? o - nx : o];
      const lit = clamp(((gx + gy) * 110) / STEP, -0.5, 0.5);
      const k = 1 + 2 * ink.shade * lit;
      rgb[o * 3] = clamp(Math.round(c[0] * k), 0, 255);
      rgb[o * 3 + 1] = clamp(Math.round(c[1] * k), 0, 255);
      rgb[o * 3 + 2] = clamp(Math.round(c[2] * k), 0, 255);
    }
  }
  const tint = `<image x="${-STEP / 2}" y="${-STEP / 2}" width="${nx * STEP}" height="${ny * STEP}" preserveAspectRatio="none" href="${bmpDataUrl(nx, ny, rgb)}"/>`;

  // What stands on the ground, cell by cell: woods on text, rows of buildings on regular
  // binary, rock and spot heights on noise-like data, marsh on thin data, a beacon on an islet.
  const dryAt = (x: number, y: number) => wet[clamp(Math.round(y / STEP), 0, ny - 1) * nx + clamp(Math.round(x / STEP), 0, nx - 1)] < 0.3;
  const per = clamp(Math.round((cw * ch) / 7000), 1, 4);
  let woods = '';
  let marsh = '';
  let houses = '';
  let roads = '';
  let rocks = '';
  let scree = '';
  let beacons = '';
  for (let n = 0; n < grid.length; n++) {
    const c = grid[n];
    const x0 = (n % cols) * cw;
    const y0 = Math.floor(n / cols) * ch;
    const spot = (k: number): [number, number] => {
      const q = mix(c.hash, k);
      return [x0 + cw * (0.12 + 0.76 * unit(q)), y0 + ch * (0.12 + 0.76 * unit(mix(q, 1)))];
    };
    switch (c.texture) {
      case 'void': {
        if (lone[n]) {
          const x = r1(x0 + cw / 2);
          const y = r1(y0 + ch / 2);
          beacons += `<circle cx="${x}" cy="${y}" r="4.5" fill="${ink.built}"/><circle cx="${x}" cy="${y}" r="10" fill="none" stroke="${ink.built}" stroke-width="1.4"/>`;
        }
        break;
      }
      case 'sparse': {
        for (let k = 0; k < per; k++) {
          const [x, y] = spot(k);
          if (dryAt(x, y)) marsh += `M${r1(x - 5)} ${r1(y)}h10m-8 -1.5v-3m3 3v-4.5m3 4.5v-3`;
        }
        break;
      }
      case 'text': {
        for (let k = 0; k <= per; k++) {
          const [x, y] = spot(k);
          if (dryAt(x, y)) woods += `M${r1(x - 3.2)} ${r1(y)}a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0m3.2 3.2v4`;
        }
        break;
      }
      case 'structured': {
        // A road with buildings on either side.
        const y = y0 + ch * (0.25 + 0.5 * unit(mix(c.hash, 7)));
        const xa = x0 + cw * 0.12;
        const xb = x0 + cw * 0.88;
        if (!dryAt(xa, y) || !dryAt(xb, y)) break;
        roads += `M${r1(xa)} ${r1(y)}H${r1(xb)}`;
        const count = 2 + per + (c.content % 2);
        for (let k = 0; k < count; k++) {
          const x = xa + ((xb - xa) * (k + 0.5)) / count - 2.5;
          houses += `M${r1(x)} ${r1((c.content >>> (k + 3)) & 1 ? y + 3.5 : y - 8.5)}h5v5h-5z`;
        }
        break;
      }
      case 'dense': {
        if (c.content % 3 === 0) {
          const [x, y] = spot(0);
          if (dryAt(x, y)) rocks += `M${r1(x)} ${r1(y - 5)}l4.5 8h-9z`;
        }
        for (let k = 1; k <= per + 1; k++) {
          const [x, y] = spot(k);
          if (dryAt(x, y)) scree += `M${r1(x)} ${r1(y)}h0m3 2h0m-5 1.5h0`;
        }
        break;
      }
    }
  }
  const top = ink.lines[ink.lines.length - 1];
  const symbols =
    (woods ? `<path d="${woods}" fill="none" stroke="${ink.wood}" stroke-width="1.3"/>` : '') +
    (marsh ? `<path d="${marsh}" fill="none" stroke="${ink.shore}" stroke-width="1.3"/>` : '') +
    (roads ? `<path d="${roads}" fill="none" stroke="${ink.built}" stroke-width="1.1"/>` : '') +
    (houses ? `<path d="${houses}" fill="${ink.built}"/>` : '') +
    (scree ? `<path d="${scree}" fill="none" stroke="${top}" stroke-width="1.8" stroke-linecap="round"/>` : '') +
    (rocks ? `<path d="${rocks}" fill="${top}"/>` : '');

  // Open water over every empty stretch, its shoreline, and soundings of the sea floor.
  let sea = '';
  let seaClip = '';
  if (anyWater) {
    const shore = isolines(wet, nx, ny, 0.5, 1, 1, STEP, null)[0];
    if (shore) {
      const dry = new Uint8Array(nx * ny);
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const o = j * nx + i;
          if (wet[o] <= 0.5 && wet[o + 1] <= 0.5 && wet[o + nx] <= 0.5 && wet[o + nx + 1] <= 0.5) dry[o] = 1;
        }
      }
      const soundings = isolines(floor, nx, ny, 0.06, 0.12, 9, STEP, dry).join('');
      seaClip = `<clipPath id="sea"><path d="${shore}" clip-rule="evenodd"/></clipPath>`;
      sea =
        `<path d="${shore}" fill="${ink.water}" fill-rule="evenodd" stroke="${ink.shore}" stroke-width="2.6" stroke-linejoin="round"/>` +
        (soundings ? `<path d="${soundings}" clip-path="url(#sea)" fill="none" stroke="${ink.shore}" stroke-opacity="0.4" stroke-width="1.2"/>` : '');
    }
  }

  // Survey crosses, a scale bar as long as the file is large, a north point, and a frame.
  const m = 46;
  let crosses = '';
  for (let y = 250; y < H - m; y += 250) {
    for (let x = 200; x < W - m; x += 200) crosses += `M${x - 7} ${y}h14M${x} ${y - 7}v14`;
  }
  const parts = 2 + Math.round(4 * g);
  const bx = m + 34;
  const by = H - m - 44;
  let bar = `<rect x="${bx - 10}" y="${by - 10}" width="${parts * 44 + 20}" height="30" fill="${ink.paper}" fill-opacity="0.85"/><rect x="${bx}" y="${by}" width="${parts * 44}" height="10" fill="${ink.paper}" stroke="${ink.grid}" stroke-width="1.5"/>`;
  for (let k = 0; k < parts; k += 2) bar += `<rect x="${bx + k * 44}" y="${by}" width="44" height="10" fill="${ink.grid}"/>`;
  const cx = W - m - 62;
  const cy = m + 62;
  const north =
    `<circle cx="${cx}" cy="${cy}" r="30" fill="${ink.paper}" fill-opacity="0.85" stroke="${ink.grid}" stroke-width="1.5"/>` +
    `<path d="M${cx} ${cy - 24}l8 24h-16z" fill="${ink.grid}"/><path d="M${cx} ${cy + 24}l8 -24h-16z" fill="none" stroke="${ink.grid}" stroke-width="1.5" stroke-linejoin="round"/>`;
  const frame = `<rect x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m}" fill="none" stroke="${ink.grid}" stroke-width="1.5"/><rect x="${m - 10}" y="${m - 10}" width="${W - 2 * m + 20}" height="${H - 2 * m + 20}" fill="none" stroke="${ink.grid}" stroke-width="4"/>`;
  const defs = `<clipPath id="map"><rect x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m}"/></clipPath>${seaClip}`;
  const body =
    `<rect width="${W}" height="${H}" fill="${ink.paper}"/>` +
    `<g clip-path="url(#map)">${tint}<g fill="none" stroke-linejoin="round" stroke-linecap="round">${paths}</g>${symbols}${sea}${beacons}</g>` +
    `<path d="${crosses}" stroke="${ink.grid}" stroke-width="1.2"/>${bar}${north}${frame}`;
  return svgDocument(defs, body);
}

/**
 * Marching squares on a sampled field for `count` evenly spaced levels from t0: each level's
 * isolines as an SVG path, or "". Squares marked in `skip` are left out. One pass over the
 * grid finds every level a square crosses; each level's pieces are then joined into polylines.
 */
function isolines(field: Float64Array, nx: number, ny: number, t0: number, dt: number, count: number, STEP: number, skip: Uint8Array | null): string[] {
  // Edge keys: horizontal edge from (i, j) to (i + 1, j) is 2 * (j * nx + i); vertical is that + 1.
  const segs: number[][] = [];
  for (let k = 0; k < count; k++) segs.push([]);
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const o = j * nx + i;
      if (skip && skip[o]) continue;
      const a = field[o];
      const b = field[o + 1];
      const c = field[o + nx + 1];
      const d = field[o + nx];
      const lo = Math.min(a, b, c, d);
      const hi = Math.max(a, b, c, d);
      const k0 = Math.max(0, Math.ceil((lo - t0) / dt) - 1);
      const k1 = Math.min(count - 1, Math.ceil((hi - t0) / dt));
      for (let k = k0; k <= k1; k++) {
        const t = t0 + k * dt;
        const kind = (a > t ? 8 : 0) | (b > t ? 4 : 0) | (c > t ? 2 : 0) | (d > t ? 1 : 0);
        if (kind === 0 || kind === 15) continue;
        const s = segs[k];
        const top = 2 * o;
        const bottom = 2 * (o + nx);
        const left = 2 * o + 1;
        const right = 2 * (o + 1) + 1;
        switch (kind) {
          case 1: case 14: s.push(left, bottom); break;
          case 2: case 13: s.push(bottom, right); break;
          case 3: case 12: s.push(left, right); break;
          case 4: case 11: s.push(top, right); break;
          case 6: case 9: s.push(top, bottom); break;
          case 7: case 8: s.push(left, top); break;
          default: {
            const centre = (a + b + c + d) / 4 > t;
            if ((kind === 5) === centre) s.push(left, top, bottom, right);
            else s.push(left, bottom, top, right);
          }
        }
      }
    }
  }
  // Each edge is crossed at most twice by one level: once from each square it borders.
  const size = 2 * nx * ny;
  const n1 = new Int32Array(size).fill(-1);
  const n2 = new Int32Array(size).fill(-1);
  const seen = new Uint8Array(size);
  const out: string[] = [];
  for (let k = 0; k < count; k++) {
    const s = segs[k];
    if (!s.length) {
      out.push('');
      continue;
    }
    const t = t0 + k * dt;
    for (let m = 0; m < s.length; m += 2) {
      const a = s[m];
      const b = s[m + 1];
      if (n1[a] < 0) n1[a] = b;
      else n2[a] = b;
      if (n1[b] < 0) n1[b] = a;
      else n2[b] = a;
    }
    let d = '';
    // Walk the links into polylines, starting from open ends first.
    const walk = (start: number) => {
      let prev = -1;
      let cur = start;
      let pts = '';
      let n = 0;
      while (cur >= 0 && !seen[cur]) {
        seen[cur] = 1;
        const base = cur >> 1;
        const i = base % nx;
        const j = (base - i) / nx;
        const a = field[base];
        const b = cur & 1 ? field[base + nx] : field[base + 1];
        const f = clamp((t - a) / (b - a), 0, 1);
        pts += (n ? 'L' : 'M') + (cur & 1 ? `${i * STEP} ${r1((j + f) * STEP)}` : `${r1((i + f) * STEP)} ${j * STEP}`);
        n++;
        let next = n1[cur];
        if (next === prev || seen[next]) {
          next = n2[cur];
          if (next >= 0 && (next === prev || seen[next])) next = -1;
        }
        prev = cur;
        cur = next;
      }
      const closed = n2[start] >= 0 && n > 2;
      // Tiny loops are survey noise; leave them out.
      if (n > (closed ? 7 : 1)) d += closed ? `${pts}Z` : pts;
    };
    for (let m = 0; m < s.length; m++) if (n2[s[m]] < 0 && !seen[s[m]]) walk(s[m]);
    for (let m = 0; m < s.length; m++) if (!seen[s[m]]) walk(s[m]);
    for (let m = 0; m < s.length; m++) {
      n1[s[m]] = -1;
      n2[s[m]] = -1;
      seen[s[m]] = 0;
    }
    out.push(d);
  }
  return out;
}
