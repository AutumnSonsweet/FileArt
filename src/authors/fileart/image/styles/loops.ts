/**
 * 环纹 / Loops: Truchet tiles. Each square holds two quarter circles in one of two
 * orientations, and one bit of its own slice of the file picks which. Taken together the arcs
 * join into winding loops and blobs, two-coloured by a checkerboard rule that stays consistent
 * whatever the bits are, or into pipes that wander over the paper. Equal slices give equal
 * tiles, so a uniform file weaves a regular lattice and a varied one meanders. The second colour
 * says what the bytes are, the same way in every picture: the palette's strongest colour for
 * noise-like data, the next for text, then regular binary, then sparse data, and a pale wash for
 * empty stretches. The kind of file picks the palette, the cut of the sheet (whole, in two
 * panels, in strips, or seen through a round, arched or diamond window) and whether it is woven
 * of blobs or pipes; the file's own marks set the weight of the line and slide the window.
 */

import { clamp, r1 } from '../../../../core/dmath.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { svgDocument } from '../draw.ts';
import { PALETTES, type PaletteName, blend } from '../palette.ts';
import { cells, character, dials, growth } from '../reading.ts';
import { H, W } from '../scene.ts';

const TONE: Record<Texture, number> = { dense: 0, text: 1, structured: 2, sparse: 3, void: 4 };

/** The palette for each kind of file; kinds of one family take the same or a neighbouring one. */
const PALETTE_OF: readonly PaletteName[] = [
  'ink', 'ink', 'desert', 'desert', 'nordic', 'nordic', 'rose', 'matisse',
  'matisse', 'bauhaus', 'riso', 'tidepool', 'tidepool', 'riso', 'plum', 'lagoon',
  'lagoon', 'indigo', 'moss', 'moss', 'ember', 'midnight', 'plum', 'midnight',
];

/** The cut of the sheet. */
type Form = 'sheet' | 'pair' | 'strips' | 'medal' | 'arch' | 'diamond';
const FORM_OF: readonly Form[] = [
  'sheet', 'pair', 'medal', 'strips', 'sheet', 'arch', 'strips', 'diamond',
  'sheet', 'arch', 'medal', 'sheet', 'diamond', 'pair', 'strips', 'medal',
  'sheet', 'arch', 'pair', 'sheet', 'medal', 'strips', 'diamond', 'arch',
];
/** Kinds of file woven of pipes rather than blobs. */
const PIPES = [0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1];

const MARGIN = 70;
const GAP = 46;

export function loops(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  const d = dials(profile);
  const pal = PALETTES[PALETTE_OF[kin.slot]];
  const form = FORM_OF[kin.slot];
  const pipes = PIPES[kin.slot] === 1;
  const g = growth(profile.size);
  // The format picks one of three gauges of tile.
  const cols = Math.round((5 + g * 23) * [0.72, 1, 1.32][kin.slot % 3]);
  // Two panels stand side by side, three strips one above the other, a gap between them.
  const gapX = form === 'pair' ? GAP : 0;
  const s = (W - 2 * MARGIN - gapX) / cols;
  const gapY = form === 'strips' ? GAP : 0;
  const rows = Math.floor((H - 2 * MARGIN - 2 * gapY) / s);
  const top = (H - rows * s - 2 * gapY) / 2;
  const r = s / 2;
  const half = (cols + 1) >> 1;
  const panel = (i: number) => (gapX && i >= half ? 1 : 0);
  const strip = (j: number) => (gapY ? Math.min(2, Math.floor((j * 3) / rows)) : 0);
  // Tile edges. Neighbours in one panel meet on exactly the same coordinates.
  const XL = Array.from({ length: cols }, (_, i) => Number(r1(MARGIN + i * s + panel(i) * gapX)));
  const XR = Array.from({ length: cols }, (_, i) => Number(r1(MARGIN + (i + 1) * s + panel(i) * gapX)));
  const YT = Array.from({ length: rows }, (_, j) => Number(r1(top + j * s + strip(j) * gapY)));
  const YB = Array.from({ length: rows }, (_, j) => Number(r1(top + (j + 1) * s + strip(j) * gapY)));

  // A window cut in the sheet, and the tiles that show through it.
  const mx = W / 2;
  const my = H / 2;
  const bottom = top + rows * s;
  const archR = 430;
  let window = '';
  let has = (_x0: number, _y0: number, _x1: number, _y1: number) => true;
  const near = (x0: number, y0: number, x1: number, y1: number, cx: number, cy: number) => [clamp(cx, x0, x1) - cx, clamp(cy, y0, y1) - cy];
  if (form === 'medal') {
    const R = 500;
    window = `M${mx - R} ${my}A${R} ${R} 0 1 0 ${mx + R} ${my}A${R} ${R} 0 1 0 ${mx - R} ${my}Z`;
    has = (x0, y0, x1, y1) => {
      const [dx, dy] = near(x0, y0, x1, y1, mx, my);
      return dx * dx + dy * dy < R * R;
    };
  } else if (form === 'arch') {
    const y = r1(top + archR);
    window = `M${mx - archR} ${r1(bottom)}V${y}A${archR} ${archR} 0 0 1 ${mx + archR} ${y}V${r1(bottom)}Z`;
    has = (x0, y0, x1, y1) => {
      if (x1 <= mx - archR || x0 >= mx + archR) return false;
      if (y1 > top + archR) return true;
      const [dx, dy] = near(x0, y0, x1, y1, mx, top + archR);
      return dx * dx + dy * dy < archR * archR;
    };
  } else if (form === 'diamond') {
    const a = 520;
    const b = 610;
    window = `M${mx} ${my - b}L${mx + a} ${my}L${mx} ${my + b}L${mx - a} ${my}Z`;
    has = (x0, y0, x1, y1) => {
      const [dx, dy] = near(x0, y0, x1, y1, mx, my);
      return Math.abs(dx) / a + Math.abs(dy) / b < 1;
    };
  }
  // The window slides on the page with the file's dials; the tiles go with it.
  const slideX = form === 'arch' ? Math.round((d.l - 0.5) * 200) : 0;
  const slideY = form === 'medal' ? Math.round((d.v - 0.5) * 300) : form === 'diamond' ? Math.round((d.v - 0.5) * 120) : 0;

  const shown: number[] = [];
  for (let k = 0; k < cols * rows; k++) {
    const i = k % cols;
    const j = Math.floor(k / cols);
    if (has(XL[i], YT[j], XR[i], YB[j])) shown.push(k);
  }
  const grid = cells(bytes, profile, shown.length);

  // The line is fine or bold by the file's tone; pipes are slim or stout by its low bytes.
  const line = Math.max(1.5, s * (pipes ? 0.03 + 0.03 * d.t : 0.04 + 0.08 * d.t));
  const bore = s * (0.2 + 0.1 * d.l);
  // The first colour is the paper; the second depends on the tile's bytes.
  const tones = [pal.colors[0], pal.colors[1], pal.colors[2], pal.colors[3], blend(pal.bg, pal.colors[4], 0.5)];
  const ground = pal.bg;

  // One path per colour: abutting tiles inside one path leave no anti-aliased seams.
  const fills = new Map<string, string>();
  let arcs = '';
  shown.forEach((k, n) => {
    const c = grid[n];
    const i = k % cols;
    const j = Math.floor(k / cols);
    const x = XL[i];
    const y = YT[j];
    const x1 = XR[i];
    const y1 = YB[j];
    const o = (c.content >>> 7) & 1;
    const tone = tones[TONE[c.texture]];
    // Corners carrying arcs: o = 0 joins top-left with bottom-right, o = 1 the other pair.
    const [ax, ay, bx, by] = o === 0 ? [x, y, x1, y1] : [x1, y, x, y1];
    const sa = o === 0 ? 1 : -1;
    const arc = (cx: number, cy: number, dx: number, dy: number) =>
      `M${r1(cx + dx)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 0 ${dx * dy > 0 ? 1 : 0} ${r1(cx)} ${r1(cy + dy)}`;
    const two = arc(ax, ay, sa * r, r) + arc(bx, by, -sa * r, -r);
    arcs += two;
    if (pipes) {
      fills.set(tone, (fills.get(tone) ?? '') + two);
      return;
    }
    const discsFilled = (i + j + o) % 2 === 0;
    const disc = (cx: number, cy: number, dx: number, dy: number) =>
      `M${r1(cx)} ${r1(cy)}L${r1(cx + dx)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 0 ${dx * dy > 0 ? 1 : 0} ${r1(cx)} ${r1(cy + dy)}Z`;
    const discs = disc(ax, ay, sa * r, r) + disc(bx, by, -sa * r, -r);
    const shape = discsFilled ? discs : `M${x} ${y}H${x1}V${y1}H${x}Z${discs}`;
    fills.set(tone, (fills.get(tone) ?? '') + shape);
  });

  // The frame: round each panel or strip, or round the window.
  let frame = '';
  const edge = `fill="none" stroke="${pal.ink}" stroke-width="${r1(line * 1.6)}"`;
  if (window) frame = `<path d="${window}" ${edge}/>`;
  else {
    const xs = gapX ? [[0, half - 1], [half, cols - 1]] : [[0, cols - 1]];
    const third = (n: number) => Array.from({ length: rows }, (_, j) => j).filter((j) => strip(j) === n);
    const ys = gapY ? [0, 1, 2].map((n) => [third(n)[0], third(n)[third(n).length - 1]]) : [[0, rows - 1]];
    for (const [i0, i1] of xs) for (const [j0, j1] of ys) frame += `<rect x="${XL[i0]}" y="${YT[j0]}" width="${r1(XR[i1] - XL[i0])}" height="${r1(YB[j1] - YT[j0])}" ${edge}/>`;
  }
  const painted = pipes
    ? `<path d="${arcs}" fill="none" stroke="${pal.ink}" stroke-width="${r1(bore + 2 * line)}"/>` +
      [...fills].map(([tone, path]) => `<path d="${path}" fill="none" stroke="${tone}" stroke-width="${r1(bore)}"/>`).join('')
    : [...fills].map(([tone, path]) => `<path d="${path}" fill="${tone}" fill-rule="evenodd"/>`).join('') +
      `<path d="${arcs}" fill="none" stroke="${pal.ink}" stroke-width="${r1(line)}" stroke-linecap="round"/>`;
  const defs = window ? `<clipPath id="win"><path d="${window}"/></clipPath>` : '';
  const body =
    `<rect width="${W}" height="${H}" fill="${ground}"/>` +
    `<g transform="translate(${slideX} ${slideY})"><g${window ? ' clip-path="url(#win)"' : ''}>${painted}</g>${frame}</g>`;
  return svgDocument(defs, body);
}
