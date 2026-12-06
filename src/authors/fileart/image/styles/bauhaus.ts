/**
 * 构成 / Bauhaus: the file as a wall of square tiles, read like a page. Each tile is cut from
 * a small vocabulary of circles, quarter circles, arches, bars and triangles, picked by the
 * bytes of its own slice. Equal slices give equal tiles, so a uniform file prints a regular
 * pattern and a varied file a varied one. Empty stretches stay calm, text draws bars, regular
 * binary draws blocks and arches, noise-like data draws full circles. The kind of file picks the
 * palette and the colour the wall leans on; the file's own marks set how much of the wall is
 * left as paper and how much takes that colour.
 */

import { r1 } from '../../../../core/dmath.ts';
import { mix } from '../../../../core/rng.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { svgDocument } from '../draw.ts';
import { PALETTES, type Palette, type PaletteName } from '../palette.ts';
import { cells, character, dials, growth } from '../reading.ts';
import { H, W } from '../scene.ts';

type Shape = 'quarter' | 'half' | 'circle' | 'target' | 'diagonal' | 'bars' | 'lens' | 'arch' | 'square' | 'dots' | 'plain';

const SHAPES: Record<Texture, readonly Shape[]> = {
  void: ['quarter', 'half', 'plain', 'quarter', 'lens', 'plain', 'half', 'dots'],
  sparse: ['dots', 'quarter', 'half', 'plain', 'lens', 'dots', 'quarter', 'arch'],
  text: ['bars', 'bars', 'half', 'quarter', 'bars', 'arch', 'lens', 'square'],
  structured: ['square', 'arch', 'diagonal', 'half', 'target', 'quarter', 'square', 'diagonal'],
  dense: ['circle', 'target', 'lens', 'diagonal', 'circle', 'quarter', 'arch', 'target'],
};

/** The palette for each kind of file; kinds of one family take the same or a neighbouring one. */
const PALETTE_OF: readonly PaletteName[] = [
  'bauhaus', 'bauhaus', 'matisse', 'matisse', 'nordic', 'nordic', 'desert', 'desert',
  'rose', 'rose', 'riso', 'riso', 'riso', 'moss', 'plum', 'tidepool',
  'tidepool', 'lagoon', 'indigo', 'ember', 'ember', 'midnight', 'midnight', 'plum',
];

/** Corner k: 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left. */
function corner(x: number, y: number, s: number, k: number): [number, number] {
  return [x + (k === 1 || k === 2 ? s : 0), y + (k >= 2 ? s : 0)];
}

function quarter(x: number, y: number, s: number, k: number, r: number): string {
  const [cx, cy] = corner(x, y, s, k);
  const dx = k === 0 || k === 3 ? r : -r;
  const dy = k <= 1 ? r : -r;
  const sweep = dx * dy > 0 ? 1 : 0;
  return `M${r1(cx)} ${r1(cy)}L${r1(cx + dx)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 0 ${sweep} ${r1(cx)} ${r1(cy + dy)}Z`;
}

/** Half disc standing on side k (0 top, 1 right, 2 bottom, 3 left), radius r. */
function half(x: number, y: number, s: number, k: number, r: number): string {
  const c = s / 2;
  switch (k) {
    case 0: return `M${r1(x + c - r)} ${r1(y)}A${r1(r)} ${r1(r)} 0 0 0 ${r1(x + c + r)} ${r1(y)}Z`;
    case 1: return `M${r1(x + s)} ${r1(y + c - r)}A${r1(r)} ${r1(r)} 0 0 0 ${r1(x + s)} ${r1(y + c + r)}Z`;
    case 2: return `M${r1(x + c + r)} ${r1(y + s)}A${r1(r)} ${r1(r)} 0 0 0 ${r1(x + c - r)} ${r1(y + s)}Z`;
    default: return `M${r1(x)} ${r1(y + c + r)}A${r1(r)} ${r1(r)} 0 0 0 ${r1(x)} ${r1(y + c - r)}Z`;
  }
}

function tile(shape: Shape, x: number, y: number, s: number, k: number, h: number, fg: string, alt: string): string {
  const path = (d: string, fill = fg) => `<path d="${d}" fill="${fill}"/>`;
  const circle = (cx: number, cy: number, r: number, fill = fg) => `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${fill}"/>`;
  switch (shape) {
    case 'quarter':
      return path(quarter(x, y, s, k, s)) + ((h >>> 3) & 1 ? path(quarter(x, y, s, k, s * 0.5), alt) : '');
    case 'half':
      return path(half(x, y, s, k, s / 2)) + ((h >>> 3) & 1 ? path(half(x, y, s, (k + 2) & 3, s / 2), alt) : '');
    case 'circle':
      return circle(x + s / 2, y + s / 2, s * 0.42);
    case 'target':
      return circle(x + s / 2, y + s / 2, s * 0.44) + circle(x + s / 2, y + s / 2, s * 0.22, alt);
    case 'diagonal': {
      const [ax, ay] = corner(x, y, s, k);
      const [bx, by] = corner(x, y, s, (k + 1) & 3);
      const [cx, cy] = corner(x, y, s, (k + 3) & 3);
      return path(`M${r1(ax)} ${r1(ay)}L${r1(bx)} ${r1(by)}L${r1(cx)} ${r1(cy)}Z`);
    }
    case 'bars': {
      const n = 2 + ((h >>> 5) & 1);
      const w = s / (2 * n);
      let d = '';
      for (let j = 0; j < n; j++) {
        const o = w * (2 * j + 0.5);
        d += k & 1 ? `M${r1(x)} ${r1(y + o)}h${r1(s)}v${r1(w)}h${r1(-s)}Z` : `M${r1(x + o)} ${r1(y)}v${r1(s)}h${r1(w)}v${r1(-s)}Z`;
      }
      return path(d);
    }
    case 'lens': {
      const [ax, ay] = corner(x, y, s, k);
      const [bx, by] = corner(x, y, s, (k + 2) & 3);
      return path(`M${r1(ax)} ${r1(ay)}A${r1(s)} ${r1(s)} 0 0 1 ${r1(bx)} ${r1(by)}A${r1(s)} ${r1(s)} 0 0 1 ${r1(ax)} ${r1(ay)}Z`);
    }
    case 'arch':
      return path(half(x, y, s, k, s / 2)) + path(half(x, y, s, k, s / 3), alt) + path(half(x, y, s, k, s / 6));
    case 'square':
      return path(`M${r1(x + s * 0.2)} ${r1(y + s * 0.2)}h${r1(s * 0.6)}v${r1(s * 0.6)}h${r1(-s * 0.6)}Z`) +
        ((h >>> 3) & 1 ? path(`M${r1(x + s * 0.38)} ${r1(y + s * 0.38)}h${r1(s * 0.24)}v${r1(s * 0.24)}h${r1(-s * 0.24)}Z`, alt) : '');
    case 'dots': {
      let out = '';
      for (let j = 0; j < 4; j++) out += circle(x + s * (0.28 + 0.44 * (j & 1)), y + s * (0.28 + 0.44 * (j >> 1)), s * 0.1);
      return out;
    }
    case 'plain':
      return '';
  }
}

export function bauhaus(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  const d = dials(profile);
  const pal: Palette = PALETTES[PALETTE_OF[kin.slot]];
  const g = growth(profile.size);
  const cols = 3 + Math.round(g * 7);
  const margin = 72;
  const s = (W - 2 * margin) / cols;
  const rows = Math.floor((H - 2 * margin) / s);
  const top = (H - rows * s) / 2;
  const colors = [pal.bg, ...pal.colors];
  // The colour this kind of file leans on, so the wall reads as one composition; and how many
  // tiles in 28 are left as paper or take that colour, by the file's dials.
  const lead = 1 + (mix(kin.kind, 1) % 5);
  const paper = 8 + Math.round(8 * d.l);
  const leant = paper + 5 + Math.round(5 * d.t);

  const grid = cells(bytes, profile, cols * rows);
  // Now and then four matching tiles join into one large tile, for a change of scale.
  const joined = new Set<number>();
  const big = new Set<number>();
  for (let row = 0; row + 1 < rows; row += 2) {
    for (let col = 0; col + 1 < cols; col += 2) {
      const k = row * cols + col;
      const four = [k, k + 1, k + cols, k + cols + 1].map((n) => grid[n]);
      if (cols > 4 && four.every((c) => c.texture === four[0].texture) && (four[0].content >>> 20) % 5 === 0) {
        big.add(k);
        for (const c of four) joined.add(c.index);
      }
    }
  }

  let body = `<rect width="${W}" height="${H}" fill="${pal.bg}"/>`;
  for (const c of grid) {
    if (joined.has(c.index) && !big.has(c.index)) continue;
    const col = c.index % cols;
    const row = Math.floor(c.index / cols);
    const x = margin + col * s;
    const y = top + row * s;
    const size = big.has(c.index) ? 2 * s : s;
    const h = c.content;
    const shape = SHAPES[c.texture][h & 7];
    const k = ((h >>> 4) + row + col) & 3;
    // Background: mostly the paper or the lead colour; foreground differs from it.
    const bgPick = (h >>> 8) % 28;
    const bgIndex = bgPick < paper ? 0 : bgPick < leant ? lead : 1 + ((h >>> 11) % 5);
    let fgIndex = 1 + ((h >>> 14) % 5);
    if (fgIndex === bgIndex) fgIndex = (fgIndex % 5) + 1;
    let altIndex = 1 + ((h >>> 17) % 5);
    if (altIndex === fgIndex) altIndex = bgIndex;
    const bg = colors[bgIndex];
    // Backgrounds overlap their neighbours by a hair so no seam shows between equal colours.
    const back = bg !== pal.bg ? `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(size + 0.6)}" height="${r1(size + 0.6)}" fill="${bg}"/>` : '';
    body += `<g>${back}${tile(shape === 'plain' && size > s ? 'circle' : shape, x, y, size, k, h, colors[fgIndex], colors[altIndex])}</g>`;
  }
  body += `<rect x="${r1(margin)}" y="${r1(top)}" width="${r1(cols * s)}" height="${r1(rows * s)}" fill="none" stroke="${pal.ink}" stroke-width="3"/>`;
  return svgDocument('', body);
}
