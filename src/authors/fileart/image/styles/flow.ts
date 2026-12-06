/**
 * 流线 / Flow: ribbons drifting through a current. The kind of file chooses the current: a
 * stream across the page, a whirl about an eye, a fan spreading from a spring off the page,
 * rolling waves, a pair of eddies, or a bow round a far centre; and its inks. The make-up of the
 * file's bytes turns the current, moves its eye and sets how it is cut into ribbons, long and
 * fine or short and broad. The current runs strong over part of the page and slack over the
 * rest, where the ribbons thin out and the paper shows. The file, laid over a grid in reading
 * order, bends the current cell by cell: text ripples it, regular binary kinks it, noise-like
 * data twists it into curls; each ribbon takes its inks from what its cell is made of. An empty
 * stretch is slack water: fine pale threads that follow the current undisturbed, where a stray
 * byte sends out one bold ribbon. A one-byte edit bends the ribbons that pass one cell.
 */

import { PI, TAU, clamp, dcos, dsin, r1 } from '../../../../core/dmath.ts';
import { Rng, mix, unit } from '../../../../core/rng.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { svgDocument } from '../draw.ts';
import { dhypot } from '../geom.ts';
import { fbm2 } from '../noise.ts';
import { blend, choose } from '../palette.ts';
import { bits, cells, character, dials, growth, paletteOf, stray } from '../reading.ts';
import { H, W } from '../scene.ts';

/** The lie of the current. */
type Current = 'stream' | 'whirl' | 'fan' | 'waves' | 'eddies' | 'bow';

/** The current for each kind of file, by its place on the wheel of kinds. */
const CURRENT_OF: readonly Current[] = [
  'stream', 'waves', 'whirl', 'fan', 'waves', 'stream', 'bow', 'eddies', 'fan', 'bow', 'whirl', 'eddies',
  'stream', 'bow', 'waves', 'whirl', 'waves', 'fan', 'eddies', 'bow', 'stream', 'fan', 'whirl', 'eddies',
];

const TWIST: Record<Texture, number> = { void: 0, sparse: 0.35, text: 0.8, structured: 1.2, dense: 2.2 };
/** Which of the palette's colours a ribbon takes, by what its cell is made of: most often the first. */
const INKS: Record<Texture, readonly [number, number, number]> = {
  void: [4, 4, 4],
  sparse: [3, 4, 2],
  text: [0, 3, 2],
  structured: [2, 1, 4],
  dense: [1, 0, 3],
};

/**
 * Which way a slice leans, -1..1: how the weight of its bytes is split between its two halves,
 * against how it is split between its odd and even quarters. A few bytes more or less ahead of
 * the slice move this a little, not to somewhere else.
 */
function lean(bytes: Uint8Array, start: number, end: number): number {
  const n = end - start;
  const q = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    let sum = 0;
    for (let i = start + Math.floor((n * k) / 4), e = start + Math.floor((n * (k + 1)) / 4); i < e; i++) sum += bytes[i];
    q[k] = sum;
  }
  const x = q[0] + q[1] - q[2] - q[3];
  const y = q[0] + q[2] - q[1] - q[3];
  const m = Math.abs(x) + Math.abs(y);
  return m > 0 ? x / m : 0;
}

/** A smooth hump of height 1 and half-width 1. */
function bump(x: number): number {
  const s = x * x;
  return s >= 1 ? 0 : (1 - s) * (1 - s);
}

export function flow(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  // Dials from the make-up of the file's bytes; see reading.ts.
  const d = dials(profile);
  const seed = kin.kind;
  const rng = new Rng(seed);
  const names = ['nordic', 'matisse', 'rose', 'desert', 'riso', 'tidepool', 'lagoon', 'plum', 'bauhaus', 'ember', 'midnight'] as const;
  const pal = choose(names, paletteOf(kin, names.length));
  const form = CURRENT_OF[kin.slot];
  // The format says which way the palette's strong colours are turned.
  const turn = kin.slot % 4;
  const g = growth(profile.size);
  const cols = 4 + Math.round(g * 12);
  const rows = Math.round(cols * 1.25);
  const grid = cells(bytes, profile, cols * rows);
  const lone = grid.map((c) => stray(c, profile));
  // How far each cell bends the current: mostly by the lean of its bytes, a little by the bytes themselves.
  const twist = grid.map((c) => {
    if (c.texture === 'void') return c.odd ? 1.1 : 0;
    return TWIST[c.texture] * (0.92 * lean(bytes, c.start, c.end) + 0.16 * (bits(c.content, 3, 10) - 0.5));
  });
  const cw = W / cols;
  const ch = H / rows;
  const scale = 380 + 400 * d.l;
  // A plain stream wanders freely; the other currents keep their shape.
  const swirl = form === 'stream' ? 0.8 + d.u : 0.3 + 0.5 * d.u;
  // How the ribbons are cut: long and fine, or short and broad.
  const cut = d.v;

  // The slow current at a point, as a unit vector (bx, by), and how strongly it runs there
  // (run, 0..1). Points are measured in page widths from the middle of the page.
  const heading = PI * d.t;
  const ca = dcos(heading);
  const sa = dsin(heading);
  // The far side the fan springs from, or the bow bends round: the kind picks the half, the file the place.
  const side = heading + (kin.slot % 2 ? PI : 0);
  const farX = dcos(side);
  const farY = dsin(side);
  const eyeX = (d.l - 0.5) * 0.5;
  const eyeY = (d.v - 0.5) * 0.7;
  const pitch = (d.t - 0.5) * 1.4;
  const cp = dcos(PI / 2 + pitch);
  const sp = dsin(PI / 2 + pitch);
  const apart = 0.2 + 0.12 * d.l;
  let bx = 1;
  let by = 0;
  let run = 1;
  const current = (x: number, y: number): void => {
    const u = x / W - 0.5;
    const v = (y - H / 2) / W;
    switch (form) {
      case 'stream':
        bx = ca;
        by = sa;
        run = bump((v * ca - u * sa - (d.l - 0.5) * 0.5) / (0.3 + 0.22 * d.v));
        return;
      case 'whirl': {
        const dx = u - eyeX;
        const dy = v - eyeY;
        const r = dhypot(dx, dy) + 1e-6;
        bx = (dx * cp - dy * sp) / r;
        by = (dx * sp + dy * cp) / r;
        run = bump((r - 0.3 - 0.08 * d.u) / 0.34);
        return;
      }
      case 'fan': {
        const dx = u - 0.8 * farX;
        const dy = v - 0.95 * farY;
        const r = dhypot(dx, dy) + 1e-6;
        bx = dx / r;
        by = dy / r;
        run = clamp((1.45 - r) / 0.9, 0, 1);
        return;
      }
      case 'waves': {
        const a = heading + (0.5 + 0.5 * d.u) * dsin((TAU * (u * ca + v * sa)) / (0.4 + 0.5 * d.l));
        bx = dcos(a);
        by = dsin(a);
        run = 0.5 + 0.5 * dsin((TAU * (v * ca - u * sa)) / (0.35 + 0.4 * d.v) + TAU * d.l);
        return;
      }
      case 'eddies': {
        // Two eyes that turn against each other.
        const ax = u - apart * ca;
        const ay = v - (d.v - 0.5) * 0.3 - apart * sa;
        const cx = u + apart * ca;
        const cy = v - (d.v - 0.5) * 0.3 + apart * sa;
        const ra = ax * ax + ay * ay + 1e-6;
        const rc = cx * cx + cy * cy + 1e-6;
        const fx = -ay / ra + cy / rc;
        const fy = ax / ra - cx / rc;
        const n = dhypot(fx, fy) + 1e-9;
        bx = fx / n;
        by = fy / n;
        run = Math.max(bump((dhypot(ax, ay) - 0.14) / 0.26), bump((dhypot(cx, cy) - 0.14) / 0.26));
        return;
      }
      case 'bow': {
        const dx = u - 0.85 * farX;
        const dy = v - farY;
        const r = dhypot(dx, dy) + 1e-6;
        bx = -dy / r;
        by = dx / r;
        run = bump((r - 0.85 - (d.l - 0.5) * 0.4) / 0.42);
        return;
      }
    }
  };

  const twistAt = (x: number, y: number): number => {
    const u = clamp(x / cw - 0.5, 0, cols - 1);
    const v = clamp(y / ch - 0.5, 0, rows - 1);
    const i = Math.min(cols - 2, Math.floor(u));
    const j = Math.min(rows - 2, Math.floor(v));
    const fx = cols > 1 ? u - Math.max(0, i) : 0;
    const fy = rows > 1 ? v - Math.max(0, j) : 0;
    const s = (t: number) => t * t * (3 - 2 * t);
    const at = (a: number, b: number) => twist[clamp(b, 0, rows - 1) * cols + clamp(a, 0, cols - 1)];
    const ii = Math.max(0, i);
    const jj = Math.max(0, j);
    const top = at(ii, jj) + (at(ii + 1, jj) - at(ii, jj)) * s(fx);
    const bottom = at(ii, jj + 1) + (at(ii + 1, jj + 1) - at(ii, jj + 1)) * s(fx);
    return top + (bottom - top) * s(fy);
  };
  // One step along the current from a point: the slow current, turned by a slow swirl and by the cells.
  let ux = 1;
  let uy = 0;
  const aim = (x: number, y: number): void => {
    current(x, y);
    const a = swirl * TAU * (fbm2(x / scale, y / scale, seed, 3) - 0.5) + twistAt(x, y);
    const c = dcos(a);
    const s = dsin(a);
    ux = bx * c - by * s;
    uy = bx * s + by * c;
  };

  // Starting points on a jittered grid, visited in a shuffled but seeded order.
  const spacing = 70 - 24 * g;
  const starts: Array<[number, number, number]> = [];
  for (let y = -spacing; y < H + spacing; y += spacing) {
    for (let x = -spacing; x < W + spacing; x += spacing) {
      const k = mix(seed, Math.round(x), Math.round(y));
      starts.push([x + (unit(k) - 0.5) * spacing, y + (unit(mix(k, 1)) - 0.5) * spacing, unit(mix(k, 2))]);
    }
  }
  rng.shuffle(starts);

  const step = 9;
  const colors = pal.colors;
  const thread = blend(pal.bg, pal.ink, 0.38);
  // How often a ribbon takes the first and the second of its cell's inks.
  const first = 0.4 + 0.3 * d.v;
  const second = first + (1 - first) * (0.35 + 0.4 * d.l);
  let defs = '';
  let ribbons = '';
  let id = 0;
  for (const [sx, sy, lot] of starts) {
    current(sx, sy);
    // Slack water carries fewer ribbons.
    if (lot > 0.42 + 0.58 * run) continue;
    const ci = clamp(Math.floor(sy / ch), 0, rows - 1) * cols + clamp(Math.floor(sx / cw), 0, cols - 1);
    const c = grid[ci];
    // A ribbon's cut and ink belong to its place and to what its cell is made of, not to the
    // cell's very bytes, so a few bytes put in ahead of it leave it as it was.
    const k = mix(seed, 3, Math.round(sx), Math.round(sy));
    const calm = c.texture === 'void' && !lone[ci];
    const width = calm
      ? 2.6 + 2.4 * unit(k)
      : (5 + 22 * unit(k) * (0.4 + 0.6 * (c.texture === 'void' ? 0.5 : c.density))) * (0.7 + 0.7 * cut) * (0.34 + 0.66 * run);
    const length = Math.round((18 + Math.floor(unit(mix(k, 2)) * 36)) * (1.3 - 0.75 * cut) * (c.texture === 'void' ? 0.8 : 1));
    const lot2 = unit(mix(k, 5));
    const ink = lone[ci] ? 0 : INKS[c.texture][lot2 < first ? 0 : lot2 < second ? 1 : 2];
    const color = calm ? thread : colors[ink < 4 ? (ink + turn) % 4 : 4];
    const pts: Array<[number, number]> = [];
    let x = sx;
    let y = sy;
    // Trace both ways from the start so ribbons are centred on it.
    const back: Array<[number, number]> = [];
    for (let n = 0; n < length / 2; n++) {
      aim(x, y);
      x -= step * ux;
      y -= step * uy;
      back.push([x, y]);
    }
    back.reverse();
    pts.push(...back, [sx, sy]);
    x = sx;
    y = sy;
    for (let n = 0; n < length / 2; n++) {
      aim(x, y);
      x += step * ux;
      y += step * uy;
      pts.push([x, y]);
    }
    // Relative steps between rounded points keep the path short and exact.
    const q = pts.map(([px, py]) => [Math.round(px * 10), Math.round(py * 10)]);
    let path = `M${r1(q[0][0] / 10)} ${r1(q[0][1] / 10)}l`;
    for (let n = 1; n < q.length; n++) path += `${n > 1 ? ' ' : ''}${r1((q[n][0] - q[n - 1][0]) / 10)} ${r1((q[n][1] - q[n - 1][1]) / 10)}`;
    defs += `<path id="r${id}" d="${path}"/>`;
    ribbons += `<use href="#r${id}" stroke="${pal.bg}" stroke-width="${r1(width + 7)}"/><use href="#r${id}" stroke="${color}" stroke-width="${r1(width)}"/>`;
    id++;
  }
  const body = `<rect width="${W}" height="${H}" fill="${pal.bg}"/><g fill="none" stroke-linecap="round" stroke-linejoin="round">${ribbons}</g>`;
  return svgDocument(defs, body);
}
