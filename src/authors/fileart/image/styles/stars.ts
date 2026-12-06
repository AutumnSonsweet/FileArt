/**
 * 星图 / Star chart: the file as a plate from an old star atlas. The kind of file chooses the
 * plate: its paper or night sky, and how the sky is projected onto it: a conic plate with the
 * pole above or below, a flat equatorial plate, or a round planisphere with the pole at its
 * centre, read outward ring by ring. The file is read across the plate; each region shows the
 * stars of its slice, sized by its bytes. Text forms constellations, regular binary gathers
 * into clusters, noise-like data spreads a rich field of faint stars, and empty stretches are
 * left off the chart: blank regions a shade away from the sky, where a stray byte shines as a
 * new star. The Milky Way crosses the plate as one band, on a course set by the make-up of the
 * file's bytes, and it shines only where the file gives it light: bright clouds and star dust
 * over noise-like data, a thin veil over text, and a gap over every empty stretch.
 */

import { PI, TAU, clamp, dcos, dsin, r1 } from '../../../../core/dmath.ts';
import { Rng, mix, unit } from '../../../../core/rng.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { type Pt, open, svgDocument } from '../draw.ts';
import { dacos, dhypot, dpow, dsqrt } from '../geom.ts';
import { blend } from '../palette.ts';
import { type Cell, cells, character, dial, growth, stray, traits } from '../reading.ts';
import { H, W } from '../scene.ts';

interface Plate {
  bg: string;
  grid: string;
  star: string;
  accent: string;
  milky: string;
  /** Stars glow on a dark sky; on paper they are printed dots. */
  dark: boolean;
}

const PLATES: readonly Plate[] = [
  { bg: '#0f1a33', grid: '#c9b37a', star: '#fff3d6', accent: '#e9b44c', milky: '#c9d6ff', dark: true },
  { bg: '#ece2c8', grid: '#6b5a44', star: '#2a2118', accent: '#a8442c', milky: '#a8916a', dark: false },
  { bg: '#0b0c10', grid: '#7f8a99', star: '#ffffff', accent: '#9fc3ff', milky: '#a7b6cc', dark: true },
  { bg: '#163f72', grid: '#a9c8ea', star: '#ffffff', accent: '#ffd27a', milky: '#cfe2ff', dark: true },
  { bg: '#0f2b2b', grid: '#bfae84', star: '#fbf3dc', accent: '#e48a5a', milky: '#cfe7d9', dark: true },
  { bg: '#f1ead9', grid: '#2c3e5c', star: '#15233b', accent: '#b5452b', milky: '#9fb0c8', dark: false },
  { bg: '#241a36', grid: '#b3a0cf', star: '#fff5e6', accent: '#f2a65a', milky: '#d9c8f0', dark: true },
  { bg: '#2d1a18', grid: '#c7a27a', star: '#fff1d8', accent: '#ec8a5c', milky: '#ecc9a4', dark: true },
  { bg: '#27343a', grid: '#9fb5ae', star: '#f6f8f1', accent: '#f0c05a', milky: '#c2d6d1', dark: true },
  { bg: '#dfe3e0', grid: '#4a5258', star: '#14181b', accent: '#8a2a2a', milky: '#8e9aa0', dark: false },
  { bg: '#f0ddd0', grid: '#6e423c', star: '#2d1715', accent: '#1f5f7a', milky: '#cf9f8c', dark: false },
  { bg: '#dbe5ea', grid: '#2a4a68', star: '#12283d', accent: '#b0502a', milky: '#8fb0c8', dark: false },
  { bg: '#1e1b18', grid: '#b8a888', star: '#fffaf0', accent: '#ff8c61', milky: '#dccdb8', dark: true },
];

/** How the sky is laid on the plate. */
type Sky = 'north' | 'south' | 'flat' | 'strips' | 'polar' | 'twin';

/** The plate and the projection for each kind of file, by its place on the wheel of kinds. */
const PLATE_OF = [0, 0, 6, 6, 1, 1, 5, 5, 2, 2, 3, 3, 4, 4, 7, 8, 8, 8, 7, 9, 10, 11, 11, 12];
const SKY_OF: readonly Sky[] = [
  'north', 'north', 'strips', 'strips', 'north', 'north', 'strips', 'strips', 'south', 'south', 'polar', 'polar',
  'polar', 'polar', 'twin', 'twin', 'twin', 'twin', 'flat', 'flat', 'flat', 'south', 'south', 'polar',
];

/** How much light a stretch gives the Milky Way, by texture. */
const GLOW: Record<Texture, number> = { void: 0, sparse: 0.12, text: 0.3, structured: 0.6, dense: 1 };

const M = 90;
const X0 = M;
const X1 = W - M;
const Y0 = M;
const Y1 = H - M;

interface Star {
  x: number;
  y: number;
  r: number;
}

/** One region of the plate: the slice of the file it shows, and where its points fall. */
interface Patch {
  cell: Cell;
  /** A point of the region from two numbers 0..1. */
  at(u: number, v: number): Pt;
  /** Width and height in pixels, near enough. */
  w: number;
  h: number;
  /** Its outline as a closed path. */
  outline: string;
}

/** One piece of sky on the plate: a rectangle or a disc, cut into regions in reading order. */
interface Panel {
  /** Number of regions. */
  count: number;
  /** Its outline as SVG, without paint. */
  shape: string;
  inside(x: number, y: number): boolean;
  /** The region under a point of the panel. */
  index(x: number, y: number): number;
  patch(n: number, cell: Cell): Patch;
}

function rectPanel(x0: number, y0: number, x1: number, y1: number, cols: number, rows: number): Panel {
  const cw = (x1 - x0) / cols;
  const ch = (y1 - y0) / rows;
  return {
    count: cols * rows,
    shape: `<rect x="${r1(x0)}" y="${r1(y0)}" width="${r1(x1 - x0)}" height="${r1(y1 - y0)}"`,
    inside: (x, y) => x > x0 && x < x1 && y > y0 && y < y1,
    index: (x, y) => Math.floor((y - y0) / ch) * cols + Math.floor((x - x0) / cw),
    patch: (n, cell) => {
      const px = x0 + (n % cols) * cw;
      const py = y0 + Math.floor(n / cols) * ch;
      return { cell, at: (u, v) => [px + cw * u, py + ch * v], w: cw, h: ch, outline: `M${r1(px)} ${r1(py)}h${r1(cw)}v${r1(ch)}h${r1(-cw)}Z` };
    },
  };
}

/** A disc read outward from the pole, ring by ring, each ring clockwise from the top. */
function discPanel(cx: number, cy: number, radius: number, rings: number): Panel {
  const dr = radius / rings;
  return {
    count: 3 * rings * rings,
    shape: `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(radius)}"`,
    inside: (x, y) => dhypot(x - cx, y - cy) < radius,
    index: (x, y) => {
      const r = dhypot(x - cx, y - cy);
      const k = Math.min(rings - 1, Math.floor(r / dr));
      const of = 3 * (2 * k + 1);
      let a = r > 0 ? dacos((x - cx) / r) : 0;
      if (y < cy) a = TAU - a;
      const turn = (a + PI / 2) / TAU;
      return 3 * k * k + (Math.floor((turn - Math.floor(turn)) * of) % of);
    },
    patch: (n, cell) => {
      const k = Math.floor(dsqrt(n / 3));
      const of = 3 * (2 * k + 1);
      const a0 = -PI / 2 + (TAU * (n - 3 * k * k)) / of;
      const a1 = a0 + TAU / of;
      const corner = (r: number, a: number) => `${r1(cx + r * dcos(a))} ${r1(cy + r * dsin(a))}`;
      const inner = dr * k;
      const outer = dr * (k + 1);
      return {
        cell,
        // Evenly over the area: the square root keeps points from crowding toward the pole.
        at: (u, v) => {
          const r = dr * dsqrt(k * k + (2 * k + 1) * v);
          const a = a0 + (TAU * u) / of;
          return [cx + r * dcos(a), cy + r * dsin(a)];
        },
        w: (TAU * (k + 0.5) * dr) / of,
        h: dr,
        outline:
          `M${corner(inner, a0)}L${corner(outer, a0)}A${r1(outer)} ${r1(outer)} 0 0 1 ${corner(outer, a1)}L${corner(inner, a1)}` +
          (k ? `A${r1(inner)} ${r1(inner)} 0 0 0 ${corner(inner, a0)}` : '') +
          'Z',
      };
    },
  };
}

export function stars(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  const tr = traits(profile);
  // Four dials from the make-up of the file's bytes; see reading.ts.
  const dv = dial(tr.variety, 4);
  const dt = dial(tr.tone, 6);
  const dl = dial(tr.low, 4);
  const du = dial(tr.uneven, 2);
  // Touches every file of a kind shares, and the loose background stars, which are the file's own.
  const rng = new Rng(kin.kind);
  const own = new Rng(mix(kin.kind, dv * 16, dt * 16, dl * 16, du * 16));
  const pl = PLATES[PLATE_OF[kin.slot]];
  const sky = SKY_OF[kin.slot];
  const g = growth(profile.size);
  const ink = pl.grid;
  const band = 16;

  // The pieces of sky on the plate, by projection, with their graticule and ecliptic. The
  // measures of both come from the dials.
  const panels: Panel[] = [];
  let graticule = '';
  let ticks = '';
  let rims = '';
  const ecliptic: Pt[][] = [];
  const cols = 3 + Math.round(7 * g);
  const flatLines = (x0: number, y0: number, x1: number, y1: number, tick: boolean) => {
    const step = 96 + 12 * Math.round(4 * dl);
    for (let x = W / 2 - step * Math.ceil((W / 2 - x0) / step) + step * 0.5 * Math.round(dv); x < x1; x += step) {
      if (x <= x0) continue;
      graticule += `M${r1(x)} ${r1(y0)}V${r1(y1)}`;
      if (tick) ticks += `M${r1(x)} ${Y1}v${band + 10}M${r1(x)} ${Y0}v${-band - 10}`;
    }
    const mid = (y0 + y1) / 2;
    for (let y = mid - step * Math.ceil((mid - y0) / step) + step / 2; y < y1; y += step) if (y > y0) graticule += `M${r1(x0)} ${r1(y)}H${r1(x1)}`;
  };
  const disc = (cx: number, cy: number, radius: number, rings: number, flip: number) => {
    panels.push(discPanel(cx, cy, radius, rings));
    const step = radius / (4 + Math.round(3 * dl));
    for (let rho = step; rho < radius - 4; rho += step) graticule += circlePath(cx, cy, rho);
    for (let k = 0; k < 24; k++) {
      const a = (TAU * k) / 24;
      const from = k % 2 ? step * 2 : k % 6 ? step : 0;
      graticule += `M${r1(cx + from * dcos(a))} ${r1(cy + from * dsin(a))}L${r1(cx + radius * dcos(a))} ${r1(cy + radius * dsin(a))}`;
    }
    for (let k = 0; k < 96; k++) {
      const a = (TAU * k) / 96;
      const len = (k % 4 ? 0.018 : 0.036) * radius;
      ticks += `M${r1(cx + (radius + 5) * dcos(a))} ${r1(cy + (radius + 5) * dsin(a))}L${r1(cx + (radius + 5 + len) * dcos(a))} ${r1(cy + (radius + 5 + len) * dsin(a))}`;
    }
    rims +=
      `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${ink}" stroke-width="2"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${r1(radius * 1.06)}" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
    // The ecliptic is a circle off the pole.
    const ea = TAU * dt + (flip ? PI : 0);
    const line: Pt[] = [];
    for (let k = 0; k <= 72; k++) line.push([cx + 0.36 * radius * dcos(ea) + 0.78 * radius * dcos((TAU * k) / 72), cy + 0.36 * radius * dsin(ea) + 0.78 * radius * dsin((TAU * k) / 72)]);
    ecliptic.push(line);
  };
  let legend = '';
  if (sky === 'polar') {
    disc(W / 2, 706, 500, 2 + Math.round(5 * g), 0);
    // A scale of magnitudes under the planisphere: as many as the file is large enough to chart.
    const mags = 3 + Math.round(4 * g);
    for (let k = 0; k < mags; k++) legend += `<circle cx="${r1(W / 2 + (k - (mags - 1) / 2) * 64)}" cy="1316" r="${r1(6.4 * dpow(0.74, k))}" fill="${pl.star}"/>`;
    const half = mags * 32 + 28;
    legend += `<path d="M${W / 2 - half} 1286h${2 * half}M${W / 2 - half} 1346h${2 * half}" stroke="${ink}" stroke-width="1.2"/>`;
  } else if (sky === 'twin') {
    // Two hemispheres: the first half of the file above, the second below.
    const rings = 2 + Math.round(3 * g);
    disc(W / 2, 426, 300, rings, 0);
    disc(W / 2, 1074, 300, rings, 1);
  } else if (sky === 'strips') {
    // Three bands of sky one above the other, read like lines on a page.
    const gap = 48;
    const high = (Y1 - Y0 - 2 * gap) / 3;
    const rows = Math.max(1, Math.round((cols * 1.3) / 3));
    const lift = 0.3 * high;
    for (let k = 0; k < 3; k++) {
      const y0 = Y0 + k * (high + gap);
      panels.push(rectPanel(X0, y0, X1, y0 + high, cols, rows));
      flatLines(X0, y0, X1, y0 + high, false);
      rims += `<rect x="${X0}" y="${r1(y0)}" width="${X1 - X0}" height="${r1(high)}" fill="none" stroke="${ink}" stroke-width="2"/>`;
      // Each strip shows a third of the ecliptic's one wave round the sky.
      const line: Pt[] = [];
      for (let x = X0; x <= X1; x += 20) line.push([x, y0 + high / 2 + lift * dsin((TAU * (k + (x - X0) / (X1 - X0))) / 3 + TAU * dt)]);
      ecliptic.push(line);
    }
  } else {
    panels.push(rectPanel(X0, Y0, X1, Y1, cols, Math.round(cols * 1.3)));
    const line: Pt[] = [];
    if (sky === 'flat') {
      flatLines(X0, Y0, X1, Y1, true);
      // On a flat plate the ecliptic is one wave across the whole sky.
      const lift = 150 + 110 * dv;
      for (let x = X0 - 20; x <= X1 + 20; x += 20) line.push([x, H / 2 + lift * dsin((TAU * (x - X0)) / (X1 - X0) + TAU * dt)]);
    } else {
      // The pole sits above the plate, or below it for the southern sky.
      const south = sky === 'south';
      const px = W / 2 + (dt - 0.5) * 420;
      const far = 500 + 340 * dv;
      const py = south ? H + far : -far;
      const rhoMin = Math.abs((south ? Y1 : Y0) - py);
      const rhoMax = dhypot(Math.max(px - X0, X1 - px), Math.abs((south ? Y0 : Y1) - py)) + 10;
      const dRho = 100 + 12 * Math.round(4 * dl);
      for (let rho = Math.ceil(rhoMin / dRho) * dRho; rho < rhoMax; rho += dRho) {
        graticule += `M${r1(px - rho)} ${r1(py)}A${rho} ${rho} 0 0 ${south ? 1 : 0} ${r1(px + rho)} ${r1(py)}`;
      }
      for (let k = -24; k <= 24; k++) {
        const a = PI / 2 + k * 0.075;
        const ax = dcos(a);
        const ay = (south ? -1 : 1) * dsin(a);
        graticule += `M${r1(px + rhoMin * 0.98 * ax)} ${r1(py + rhoMin * 0.98 * ay)}L${r1(px + 3000 * ax)} ${r1(py + 3000 * ay)}`;
        // Where each hour line crosses the top and bottom edges, a long tick.
        for (const [y, dir] of [[Y1, 1], [Y0, -1]] as const) {
          const x = px + ((y - py) / ay) * ax;
          if (x > X0 && x < X1) ticks += `M${r1(x)} ${y}v${dir * (band + 10)}`;
        }
      }
      const e0 = (south ? 0.3 : 0.44) * H + 0.26 * H * dl;
      const e1 = (dv - 0.5) * 0.5;
      const e2 = 60 + 80 * du;
      const phase = rng.range(0, 6);
      for (let x = X0 - 20; x <= X1 + 20; x += 20) line.push([x, e0 + e1 * (x - W / 2) + e2 * dsin(x / 260 + phase)]);
    }
    ecliptic.push(line);
  }

  // The file is read through the panels in order, region by region.
  const total = panels.reduce((n, p) => n + p.count, 0);
  const grid = cells(bytes, profile, total);
  const patches: Patch[] = [];
  const first: number[] = [];
  for (const p of panels) {
    first.push(patches.length);
    for (let n = 0; n < p.count; n++) patches.push(p.patch(n, grid[patches.length]));
  }
  const inside = (x: number, y: number) => panels.some((p) => p.inside(x, y));
  const lookup = (x: number, y: number): Texture | null => {
    const k = panels.findIndex((p) => p.inside(x, y));
    return k < 0 ? null : grid[first[k] + panels[k].index(x, y)].texture;
  };
  const whole = panels.length === 1 && sky !== 'polar';

  // The Milky Way: one band across the plate. Which way it runs, where it crosses, how far it
  // wanders and how broad it is are the file's; how bright each stretch is depends on the bytes
  // of the region under it. A dark rift splits part of it.
  // Across two hemispheres it runs down the plate, so that it crosses both.
  const theta = sky === 'twin' ? PI / 2 + (dt - 0.5) * 1.1 : (dt - 0.5) * 2.3 + (sky === 'south' ? 0.5 : sky === 'flat' ? -0.4 : 0);
  const cx = W / 2;
  const cy = sky === 'polar' ? 706 : H / 2;
  const off = (dl - 0.5) * (sky === 'polar' ? 460 : sky === 'twin' ? 280 : 640);
  const wander = 40 + 90 * dv;
  const wide = 96 + 60 * du;
  const mphase = rng.range(0, 6);
  const ct = dcos(theta);
  const st = dsin(theta);
  const along = (s: number, t: number): Pt => [cx + s * ct - t * st, cy + s * st + t * ct];
  const course = (s: number) => off + wander * dsin(s / 300 + mphase);
  // On paper the Milky Way is printed: a light tint under a stipple of fine dots.
  const glow = pl.dark ? 1 : 0.9;
  const grains = pl.dark ? 16 : 44;
  const turn = r1((theta * 180) / PI);
  let clouds = '';
  let cores = '';
  let dust = '';
  const rift: Pt[] = [];
  const riftFrom = rng.range(-520, 120);
  const riftTo = riftFrom + rng.range(320, 620);
  // Under a blank region the band carries on as it was beside it, so that the region's edge
  // is the only thing that marks it; off the sky it goes out.
  const under: Array<Texture | null> = [];
  for (let s = -940; s <= 940; s += 36) under.push(lookup(...along(s, course(s))));
  const lights = under.map((t) => (t && t !== 'void' ? GLOW[t] : -1));
  for (let k = 1; k < lights.length; k++) if (under[k] === 'void' && lights[k] < 0) lights[k] = lights[k - 1];
  for (let k = lights.length - 2; k >= 0; k--) if (under[k] === 'void' && lights[k] < 0) lights[k] = lights[k + 1];
  for (let k = 0, s = -940; s <= 940; s += 36, k++) {
    const c = course(s);
    if (s >= riftFrom && s <= riftTo) rift.push(along(s, c + 0.3 * wide * dsin(s / 95 + mphase)));
    const light = lights[k];
    if (!(light > 0)) continue;
    const q = mix(kin.kind, 0x317, k);
    const [hx, hy] = along(s, c + (unit(q) - 0.5) * 0.3 * wide);
    const shine = Math.round(100 * glow * light * (0.8 + 0.4 * unit(mix(q, 1)))) / 100;
    clouds += `<ellipse cx="${r1(hx)}" cy="${r1(hy)}" rx="${r1(70 + 40 * unit(mix(q, 2)))}" ry="${r1(wide * (0.8 + 0.3 * unit(mix(q, 3))))}" transform="rotate(${turn} ${r1(hx)} ${r1(hy)})" fill="${pl.milky}" fill-opacity="${r1(0.16 * shine)}"/>`;
    const [kx, ky] = along(s, c + (unit(mix(q, 4)) - 0.5) * 0.7 * wide);
    cores += `<ellipse cx="${r1(kx)}" cy="${r1(ky)}" rx="${r1(46 + 30 * unit(mix(q, 5)))}" ry="${r1(wide * (0.22 + 0.16 * unit(mix(q, 6))))}" transform="rotate(${turn} ${r1(kx)} ${r1(ky)})" fill="${pl.milky}" fill-opacity="${Math.round(26 * shine) / 100}"/>`;
    for (let j = 0, n = under[k] === 'void' ? 0 : Math.round(light * grains); j < n; j++) {
      const p = mix(q, 16 + j);
      // Thickest along the middle of the band.
      const across = (unit(p) + unit(mix(p, 1)) + unit(mix(p, 2)) - 1.5) * wide * 0.9;
      const [dx, dy] = along(s + (unit(mix(p, 3)) - 0.5) * 36, c + across);
      if ((lookup(dx, dy) ?? 'void') !== 'void') dust += `M${r1(dx)} ${r1(dy)}h0`;
    }
  }

  // The faint background sky, in three magnitudes, and a few bright stars, so even an empty
  // plate has its landmarks.
  const anywhere = (pad: number): Pt => {
    for (;;) {
      const x = own.range(X0 + pad, X1 - pad);
      const y = own.range(Y0 + pad, Y1 - pad);
      if (inside(x - pad, y) && inside(x + pad, y) && inside(x, y - pad) && inside(x, y + pad)) return [x, y];
    }
  };
  const field = ['', '', ''];
  for (let k = 0; k < (whole ? 300 : 220); k++) {
    const [x, y] = anywhere(4);
    field[own.weighted([6, 3, 1])] += `M${r1(x)} ${r1(y)}h0`;
  }
  const big: Star[] = [];
  for (let k = 0, n = 7 + own.int(6); k < n; k++) {
    // Each has three places to choose from, and keeps off the blank regions if it can.
    const spots = [anywhere(30), anywhere(30), anywhere(30)];
    const [x, y] = spots.find((p) => lookup(p[0], p[1]) !== 'void') ?? spots[0];
    big.push({ x, y, r: own.range(1.8, 3.4) });
  }

  // Stars from the file, region by region.
  let small = '';
  let faint = '';
  let figures = '';
  let marks = '';
  for (const patch of patches) {
    const c = patch.cell;
    // A large region holds more stars than a small one, though not so many that a small file
    // outshines a large one.
    const area = clamp(dsqrt((patch.w * patch.h) / 12000), 1, 3);
    const len = c.end - c.start;
    const byteAt = (k: number) => (len > 0 ? bytes[c.start + ((k * 131) % len)] : 0);
    const size = (b: number) => 1.1 + 5.2 * dpow(((b * 7) & 255) / 255, 2.4);
    const place = (k: number, spread = 0.84): Pt => {
      const q = mix(c.hash, k);
      return patch.at(0.5 + spread * (unit(q) - 0.5), 0.5 + spread * (unit(mix(q, 1)) - 0.5));
    };
    switch (c.texture) {
      case 'void': {
        if (stray(c, profile)) {
          // A new star.
          const [x, y] = place(1, 0.5);
          big.push({ x, y, r: 4.5 });
          marks += `<circle cx="${r1(x)}" cy="${r1(y)}" r="13" fill="none" stroke="${pl.accent}" stroke-width="1.6"/>`;
        } else if ((c.hash & 3) === 0) {
          const [x, y] = place(2);
          small += `M${r1(x)} ${r1(y)}h0`;
        }
        break;
      }
      case 'sparse': {
        const n = 1 + (c.content % 3);
        for (let k = 0; k < n; k++) {
          const [x, y] = place(k);
          const r = size(byteAt(k)) * 0.8;
          if (r > 2) big.push({ x, y, r });
          else small += `M${r1(x)} ${r1(y)}h0`;
        }
        break;
      }
      case 'text': {
        // A constellation: four to six stars joined in a figure.
        const n = 4 + (c.content % 3);
        const pts: Star[] = [];
        for (let k = 0; k < n; k++) {
          const [x, y] = place(k, 0.78);
          pts.push({ x, y, r: Math.max(1.6, size(byteAt(k))) });
        }
        // Walk from star to nearest unvisited star, so the figure doesn't tangle.
        const order = [pts[0]];
        const left = pts.slice(1);
        while (left.length) {
          const last = order[order.length - 1];
          let best = 0;
          for (let k = 1; k < left.length; k++) {
            if (dhypot(left[k].x - last.x, left[k].y - last.y) < dhypot(left[best].x - last.x, left[best].y - last.y)) best = k;
          }
          order.push(left.splice(best, 1)[0]);
        }
        // Most such regions are drawn as a figure; the rest stay loose stars.
        if (c.content % 3 !== 0) {
          for (let k = 1; k < order.length; k++) figures += segment(order[k - 1], order[k]);
          if (n >= 5 && (c.content >>> 8) & 1) figures += segment(order[1], order[order.length - 1]);
        }
        for (const s of pts) big.push(s);
        break;
      }
      case 'structured': {
        // A cluster, ringed as the atlases mark them; now and then a loose group instead.
        if (c.content % 5 === 0) {
          for (let k = 0; k < 3; k++) {
            const [x, y] = place(20 + k);
            big.push({ x, y, r: Math.max(1.8, size(byteAt(k)) * 0.7) });
          }
          break;
        }
        const [mx, my] = place(0, 0.72);
        const n = 6 + (c.content % 7);
        const spread = Math.min(patch.w, patch.h) * 0.16;
        for (let k = 0; k < n; k++) {
          const q = mix(c.hash, 10 + k);
          const a = unit(q) * TAU;
          const d = spread * (unit(mix(q, 1)) + unit(mix(q, 2))) * 0.6;
          const r = size(byteAt(k)) * 0.7;
          const x = mx + d * dcos(a);
          const y = my + d * dsin(a);
          if (r > 1.6) big.push({ x, y, r });
          else small += `M${r1(x)} ${r1(y)}h0`;
        }
        if ((c.content >>> 5) & 1) marks += `<circle cx="${r1(mx)}" cy="${r1(my)}" r="${r1(spread * 1.6)}" fill="none" stroke="${pl.grid}" stroke-width="1.2" stroke-dasharray="3 4"/>`;
        break;
      }
      case 'dense': {
        // A rich field of faint stars, with a bright one now and then.
        const n = Math.round((10 + (c.content % 14)) * area);
        for (let k = 0; k < n; k++) {
          const [x, y] = place(k, 0.96);
          if (k % 4 === 3) faint += `M${r1(x)} ${r1(y)}h0`;
          else small += `M${r1(x)} ${r1(y)}h0`;
        }
        const bright = Math.round(area - 1) + ((c.content >>> 4) % 3 === 0 ? 1 : 0);
        for (let k = 0; k < bright; k++) {
          const [x, y] = place(99 + k, 0.8);
          big.push({ x, y, r: 2 + size(byteAt(k)) * 0.6 });
        }
        break;
      }
    }
  }

  // Bright stars: a disc, a glow on a dark sky, and spikes on the brightest.
  let starSvg = '';
  for (const s of big) {
    if (pl.dark && s.r > 2.4) starSvg += `<circle cx="${r1(s.x)}" cy="${r1(s.y)}" r="${r1(s.r * 2.6)}" fill="${pl.star}" fill-opacity="0.12"/>`;
    starSvg += `<circle cx="${r1(s.x)}" cy="${r1(s.y)}" r="${r1(s.r)}" fill="${pl.star}"/>`;
    if (s.r > 3.6) {
      const l = s.r * 3.2;
      starSvg += `<path d="M${r1(s.x - l)} ${r1(s.y)}h${r1(2 * l)}M${r1(s.x)} ${r1(s.y - l)}v${r1(2 * l)}" stroke="${pl.star}" stroke-width="1" stroke-opacity="0.8"/>`;
    }
  }

  // Border: a neat line and a graduated scale all round.
  let scale = '';
  for (let k = 0, x = X0; x < X1; x += 26, k++) {
    if (k % 2) scale += `M${r1(x)} ${Y0 - band}h${r1(Math.min(26, X1 - x))}v${band - 4}h${r1(-Math.min(26, X1 - x))}ZM${r1(x)} ${Y1 + 4}h${r1(Math.min(26, X1 - x))}v${band - 4}h${r1(-Math.min(26, X1 - x))}Z`;
  }
  for (let k = 0, y = Y0; y < Y1; y += 26, k++) {
    if (k % 2) scale += `M${X0 - band} ${r1(y)}v${r1(Math.min(26, Y1 - y))}h${band - 4}v${r1(-Math.min(26, Y1 - y))}ZM${X1 + 4} ${r1(y)}v${r1(Math.min(26, Y1 - y))}h${band - 4}v${r1(-Math.min(26, Y1 - y))}Z`;
  }
  const corner = (x: number, y: number) =>
    `<circle cx="${x}" cy="${y}" r="22" fill="${pl.bg}" stroke="${pl.grid}" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="12" fill="none" stroke="${pl.grid}" stroke-width="1"/><path d="M${x - 30} ${y}h60M${x} ${y - 30}v60M${x - 15} ${y - 15}l30 30M${x + 15} ${y - 15}l-30 30" stroke="${pl.grid}" stroke-width="1"/>`;

  // Where the sky does not fill the plate, the sheet around it is a shade away from the sky.
  const sheet = pl.dark ? blend(pl.bg, '#000000', 0.34) : blend(pl.bg, pl.grid, 0.13);
  // The charted sky is a touch lighter than the plate; an empty stretch of the file is left off
  // the chart, so its regions stand blank, as plain as a missing tile.
  const charted = pl.dark ? blend(pl.bg, pl.milky, 0.1) : pl.bg;
  const blank = pl.dark ? blend(pl.bg, '#000000', 0.5) : blend(pl.bg, pl.grid, 0.22);
  const gaps = patches.filter((p) => p.cell.texture === 'void').map((p) => p.outline).join('');
  const ground =
    (whole ? '' : `<rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" fill="${sheet}"/>`) +
    panels.map((p) => `${p.shape} fill="${charted}"/>`).join('');
  // Laid over the Milky Way, so that none of its light spills onto them.
  const blanks = gaps ? `<path d="${gaps}" fill="${blank}" stroke="${blank}" stroke-width="1.2" stroke-linejoin="round"/>` : '';
  const defs =
    `<clipPath id="plate">${panels.map((p) => `${p.shape}/>`).join('')}</clipPath>` +
    `<filter id="haze" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="30"/></filter>` +
    `<filter id="mist" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="13"/></filter>` +
    `<radialGradient id="vig" cx="50%" cy="50%" r="75%"><stop offset="0.55" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="${pl.dark ? 0.35 : 0.1}"/></radialGradient>`;
  const body =
    `<rect width="${W}" height="${H}" fill="${pl.bg}"/>${ground}` +
    `<g clip-path="url(#plate)">` +
    `<g filter="url(#haze)">${clouds}</g>` +
    `<g filter="url(#mist)">${cores}<path d="${open(rift)}" fill="none" stroke="${pl.bg}" stroke-opacity="0.5" stroke-width="${r1(wide * 0.22)}" stroke-linecap="round" stroke-linejoin="round"/></g>${blanks}` +
    `<path d="${graticule}" fill="none" stroke="${ink}" stroke-opacity="0.38" stroke-width="1.1"/>` +
    `<path d="${ecliptic.map(open).join('')}" fill="none" stroke="${pl.accent}" stroke-opacity="0.7" stroke-width="1.6" stroke-dasharray="10 7"/>` +
    `<path d="${dust}" stroke="${pl.star}" stroke-opacity="${pl.dark ? 0.5 : 0.4}" stroke-width="${pl.dark ? 1.5 : 1.3}" stroke-linecap="round"/>` +
    field.map((d, k) => `<path d="${d}" stroke="${pl.star}" stroke-opacity="${0.4 + 0.15 * k}" stroke-width="${1.3 + 0.8 * k}" stroke-linecap="round"/>`).join('') +
    `<path d="${figures}" stroke="${pl.accent}" stroke-opacity="0.75" stroke-width="1.5" fill="none"/>` +
    `<path d="${faint}" stroke="${pl.star}" stroke-opacity="0.55" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="${small}" stroke="${pl.star}" stroke-opacity="0.8" stroke-width="2.2" stroke-linecap="round"/>` +
    `${marks}${starSvg}</g>${rims}${legend}` +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `<rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" fill="none" stroke="${ink}" stroke-width="2"/>` +
    `<rect x="${X0 - band}" y="${Y0 - band}" width="${X1 - X0 + 2 * band}" height="${Y1 - Y0 + 2 * band}" fill="none" stroke="${ink}" stroke-width="1.5"/>` +
    `<rect x="${X0 - band - 8}" y="${Y0 - band - 8}" width="${X1 - X0 + 2 * band + 16}" height="${Y1 - Y0 + 2 * band + 16}" fill="none" stroke="${ink}" stroke-width="3"/>` +
    `<path d="${scale}" fill="${ink}" fill-opacity="0.8"/><path d="${ticks}" stroke="${ink}" stroke-width="1.2"/>` +
    corner(X0 - band - 8, Y0 - band - 8) + corner(X1 + band + 8, Y0 - band - 8) + corner(X0 - band - 8, Y1 + band + 8) + corner(X1 + band + 8, Y1 + band + 8);
  return svgDocument(defs, body);
}

function circlePath(cx: number, cy: number, r: number): string {
  return `M${r1(cx - r)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 1 0 ${r1(cx + r)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 1 0 ${r1(cx - r)} ${r1(cy)}`;
}

/** A constellation line that stops short of both stars. */
function segment(a: Star, b: Star): string {
  const d = dhypot(b.x - a.x, b.y - a.y);
  if (d < 1) return '';
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  const ga = clamp(a.r + 4, 0, d / 3);
  const gb = clamp(b.r + 4, 0, d / 3);
  return `M${r1(a.x + ux * ga)} ${r1(a.y + uy * ga)}L${r1(b.x - ux * gb)} ${r1(b.y - uy * gb)}`;
}
