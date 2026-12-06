/**
 * 彩色玻璃 / Stained glass: the file leaded into church windows. The kind of file chooses the
 * window: a single lancet, two lancets under an oculus, three stepped lights, a mullioned
 * window in two tiers, or a rose over a gallery of small lights; and its glass. The glass is cut
 * into panes, read like a page from the top of the window to its sill; each pane is coloured by
 * its own slice of the file. A large design lies across the window, so neighbouring panes share
 * a family of colours and the window reads as one piece; the make-up of the file's bytes sets
 * the measures of the design, how pointed the arches are and how regular the leading. Empty
 * stretches stay clear, pale glass; text takes the design's colours; regular binary is leaded
 * into strips; noise-like data shatters its pane into deep shards. A stray byte in an empty
 * stretch shines as a lone jewel. Light falls through from above and spills onto the stone.
 */

import { PI, TAU, clamp, dcos, dsin, r1 } from '../../../../core/dmath.ts';
import { mix, unit } from '../../../../core/rng.ts';
import type { FileProfile } from '../../../../core/types.ts';
import { type Pt, closed, svgDocument } from '../draw.ts';
import { centroid, clipHalf as clip, dacos, dhypot, dsqrt, inradius } from '../geom.ts';
import { blend } from '../palette.ts';
import { type Cell, cells, character, dial, growth, stray, traits } from '../reading.ts';
import { H, W } from '../scene.ts';

interface Glazing {
  wall: string;
  lead: string;
  /** Colour families the window's design is laid out in. */
  families: readonly (readonly string[])[];
  /** Tint of clear glass. */
  clear: string;
  jewel: string;
}

const GLAZINGS: readonly Glazing[] = [
  { wall: '#16141b', lead: '#141216', families: [['#1d3f8f', '#2a5bb0', '#173478'], ['#a3162d', '#c43a2c'], ['#e0a526', '#d8c060']], clear: '#c9d6d8', jewel: '#e8b030' },
  { wall: '#1e1a14', lead: '#191510', families: [['#d98a2b', '#e8b04a', '#b8661e'], ['#5d7f3a', '#86a24e', '#3f6b4a'], ['#4f8fa8', '#2f6f8a']], clear: '#e4dcc0', jewel: '#7a3b8c' },
  { wall: '#171a17', lead: '#121412', families: [['#f2d32c', '#e8c020'], ['#1d6b46', '#2a7f52'], ['#2643a6', '#3456b8']], clear: '#e8ecd8', jewel: '#d8342c' },
  { wall: '#1b1214', lead: '#160e10', families: [['#b3122e', '#d0302a'], ['#e8662a', '#f08a2e', '#f4b33d'], ['#5a2a7a', '#7a3290']], clear: '#efd9c8', jewel: '#2a8f9a' },
  { wall: '#10161c', lead: '#0d1216', families: [['#1b8a8f', '#2aa0a0'], ['#2f5fa8', '#24488e', '#5a86c8'], ['#6a5acd', '#4b3f9a']], clear: '#d6e6ec', jewel: '#f0b43a' },
  { wall: '#1a1416', lead: '#141012', families: [['#8c1c3a', '#a8324a'], ['#1f6e4e', '#2f8a5e'], ['#e09a2a', '#c87a22']], clear: '#e6e2d4', jewel: '#3a6fc0' },
  // Grisaille: white and silver-stain glass in a wall of pale stone.
  { wall: '#b8b0a0', lead: '#2a2622', families: [['#e9e2c9', '#d9cfae', '#f3eddc'], ['#3a6ea5', '#2a4f7c'], ['#c9a227', '#a67c00']], clear: '#f4f1e6', jewel: '#b3122e' },
  { wall: '#1c1611', lead: '#17120d', families: [['#0f7173', '#17a398'], ['#f05d23', '#d1441a', '#f58f3c'], ['#f2e3bc', '#e8cf8f']], clear: '#efe6cf', jewel: '#7b2d8b' },
  { wall: '#130f1b', lead: '#0e0b15', families: [['#7b2cbf', '#9d4edd', '#5a189a'], ['#ff6d9a', '#e0457b'], ['#3fc1c9', '#2a9aa3']], clear: '#e8def8', jewel: '#ffd166' },
  { wall: '#131a14', lead: '#0e130f', families: [['#2d6a4f', '#40916c', '#1b4332'], ['#95d5b2', '#74c69d'], ['#d9a441', '#bc8a2f']], clear: '#e9f5db', jewel: '#c1121f' },
  // Deep red, gold and blue in a wall of pale stone.
  { wall: '#c2b8a4', lead: '#241c16', families: [['#8f1d21', '#b3261e'], ['#e0a12b', '#f0c04a'], ['#1f4e79', '#2a6f97']], clear: '#f3ead6', jewel: '#2a8f6a' },
  { wall: '#12161b', lead: '#0e1216', families: [['#a8dadc', '#cfe8ea'], ['#457b9d', '#1d3557'], ['#e63946', '#c1121f']], clear: '#f1faee', jewel: '#ffb703' },
];

/** The shape of the window. */
type Shape = 'lancet' | 'twin' | 'triple' | 'tiers' | 'rose';

/** The glass and the window for each kind of file, by its place on the wheel of kinds. */
const GLAZING_OF = [0, 0, 4, 4, 1, 1, 9, 9, 2, 2, 3, 3, 8, 8, 7, 7, 7, 7, 10, 11, 6, 5, 5, 10];
const SHAPE_OF: readonly Shape[] = [
  'lancet', 'lancet', 'twin', 'twin', 'lancet', 'lancet', 'twin', 'twin', 'triple', 'triple', 'rose', 'rose',
  'rose', 'rose', 'tiers', 'tiers', 'tiers', 'tiers', 'triple', 'twin', 'lancet', 'tiers', 'tiers', 'rose',
];

type Design = (x: number, y: number) => number;

/** One opening in the wall. */
interface Light {
  inside(x: number, y: number, margin: number): boolean;
  outline: Pt[];
  area: number;
  box: [x0: number, y0: number, x1: number, y1: number];
  /** A point well inside. */
  heart: Pt;
}

/**
 * An arched light from x0 to x1 with its apex at `top`, standing on `sill`. Its two arcs have
 * radius k times the width: 0.5 gives a round head, 1 an equilateral arch, more a sharper one.
 */
function arch(x0: number, x1: number, top: number, sill: number, k: number): Light {
  const half = (x1 - x0) / 2;
  const R = 2 * half * k;
  const spring = top + dsqrt(R * R - (R - half) * (R - half));
  const lc = x0 + R;
  const rc = x1 - R;
  const apex = dacos(Math.min(1, (R - half) / R));
  const outline: Pt[] = [[x0, sill]];
  for (let n = 0; n <= 24; n++) {
    const a = PI + (apex * n) / 24;
    outline.push([lc + R * dcos(a), spring + R * dsin(a)]);
  }
  for (let n = 24; n >= 0; n--) {
    const a = (-apex * n) / 24;
    outline.push([rc + R * dcos(a), spring + R * dsin(a)]);
  }
  outline.push([x1, sill]);
  return {
    inside(x, y, margin) {
      if (x < x0 + margin || x > x1 - margin || y > sill - margin) return false;
      if (y >= spring) return true;
      return dhypot(x - lc, y - spring) <= R - margin && dhypot(x - rc, y - spring) <= R - margin;
    },
    outline,
    area: 2 * half * (sill - spring) + 1.4 * half * (spring - top),
    box: [x0, top, x1, sill],
    heart: [x0 + half, (spring + sill) / 2],
  };
}

function round(cx: number, cy: number, radius: number): Light {
  const outline: Pt[] = [];
  for (let n = 0; n < 64; n++) outline.push([cx + radius * dcos((TAU * n) / 64), cy + radius * dsin((TAU * n) / 64)]);
  return {
    inside: (x, y, margin) => dhypot(x - cx, y - cy) <= radius - margin,
    outline,
    area: PI * radius * radius,
    box: [cx - radius, cy - radius, cx + radius, cy + radius],
    heart: [cx, cy],
  };
}

function oblong(x0: number, y0: number, x1: number, y1: number): Light {
  return {
    inside: (x, y, margin) => x >= x0 + margin && x <= x1 - margin && y >= y0 + margin && y <= y1 - margin,
    outline: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
    area: (x1 - x0) * (y1 - y0),
    box: [x0, y0, x1, y1],
    heart: [(x0 + x1) / 2, (y0 + y1) / 2],
  };
}

const SILL = 1410;
/** The centre of a rose window. */
const ROSE_Y = 590;
const ROSE_R = 470;

interface Site {
  p: Pt;
  light: number;
  i: number;
  j: number;
  /** Where its row stands down the window, for the order of reading. */
  row: number;
}

export function glass(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  const tr = traits(profile);
  // Dials from the make-up of the file's bytes; see reading.ts.
  const p = dial(tr.tone, 6);
  const q = dial(tr.low, 4);
  const v = dial(tr.variety, 4);
  const u = dial(tr.uneven, 2);
  const seed = kin.kind;
  const gl = GLAZINGS[GLAZING_OF[kin.slot]];
  const shape = SHAPE_OF[kin.slot];
  const g = growth(profile.size);

  // The openings. How pointed the arches are is the file's.
  const point = 0.72 + 0.5 * v;
  const lights: Light[] = [];
  // Stone tracery laid over the glass of a rose.
  let tracery = '';
  // A blind arch that gathers several lights into one window.
  let hood = '';
  if (shape === 'lancet') lights.push(arch(190, W - 190, 96, SILL, 0.6 + 0.7 * v));
  else if (shape === 'twin') {
    lights.push(round(W / 2, 286, 168), arch(150, 574, 520, SILL, point), arch(626, 1050, 520, SILL, point));
    hood = closed(arch(96, W - 96, 60, SILL + 44, 0.62).outline);
  } else if (shape === 'triple') {
    const drop = 110 + 120 * v;
    lights.push(arch(140, 412, 96 + drop, SILL, point), arch(452, 748, 96, SILL, point), arch(788, 1060, 96 + drop, SILL, point));
  } else if (shape === 'tiers') {
    // Mullions and a transom: arched lights above, plain ones below.
    const n = 2 + Math.round(2 * q);
    const transom = 560 + 300 * v;
    const pitch = (940 + 36) / n;
    for (let k = 0; k < n; k++) lights.push(arch(130 + k * pitch, 130 + (k + 1) * pitch - 36, 110, transom - 18, 0.5 + 0.5 * p));
    for (let k = 0; k < n; k++) lights.push(oblong(130 + k * pitch, transom + 18, 130 + (k + 1) * pitch - 36, SILL));
  } else {
    lights.push(round(W / 2, ROSE_Y, ROSE_R));
    for (let n = 0; n < 5; n++) lights.push(arch(152 + n * 182, 320 + n * 182, 1140, SILL, 0.5 + 0.4 * v));
    const spokes = 6 + 2 * Math.round(q);
    const hub = ROSE_R * (0.16 + 0.08 * p);
    const foil = (PI * ROSE_R * 0.8) / spokes;
    const ring = (cx: number, cy: number, r: number) => `M${r1(cx - r)} ${r1(cy)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0`;
    tracery = ring(W / 2, ROSE_Y, hub);
    for (let n = 0; n < spokes; n++) {
      const a = (TAU * n) / spokes - PI / 2;
      const mid = a + PI / spokes;
      tracery += `M${r1(W / 2 + hub * dcos(a))} ${r1(ROSE_Y + hub * dsin(a))}L${r1(W / 2 + (ROSE_R - foil * 0.9) * dcos(a))} ${r1(ROSE_Y + (ROSE_R - foil * 0.9) * dsin(a))}`;
      // A foil between each pair of spokes, against the rim.
      tracery += ring(W / 2 + (ROSE_R - foil) * dcos(mid), ROSE_Y + (ROSE_R - foil) * dsin(mid), foil * 0.8);
    }
  }
  const bx0 = Math.min(...lights.map((l) => l.box[0]));
  const by0 = Math.min(...lights.map((l) => l.box[1]));
  const bx1 = Math.max(...lights.map((l) => l.box[2]));
  const by1 = Math.max(...lights.map((l) => l.box[3]));

  // Panes: sites on a grid in each light. A file whose stretches are all alike gets regular
  // quarries, each row set half a pane off the last; an uneven one gets panes cut every which
  // way. They are read row by row down the whole window, across all its lights.
  const target = Math.round(24 + 210 * g * g + 36 * g);
  const s = dsqrt(lights.reduce((n, l) => n + l.area, 0) / target);
  const jitter = 0.24 + 0.52 * u;
  const offset = 0.25 * (1 - u);
  const grids: Array<{ cols: number; rows: number; at: Array<Pt | null> }> = [];
  const sites: Site[] = [];
  lights.forEach((l, k) => {
    const [x0, y0, x1, y1] = l.box;
    const cols = Math.max(1, Math.round((x1 - x0) / s));
    const rows = Math.max(1, Math.round((y1 - y0) / s));
    const sx = (x1 - x0) / cols;
    const sy = (y1 - y0) / rows;
    const margin = Math.min(s * 0.2, (x1 - x0) * 0.12);
    const at: Array<Pt | null> = [];
    let any = false;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const h = mix(seed, k, i, j);
        const x = x0 + (i + 0.5 + (j % 2 ? offset : -offset) + jitter * (unit(h) - 0.5)) * sx;
        const y = y0 + (j + 0.5 + jitter * (unit(mix(h, 1)) - 0.5)) * sy;
        const ok = l.inside(x, y, margin);
        at.push(ok ? [x, y] : null);
        if (ok) {
          any = true;
          sites.push({ p: [x, y], light: k, i, j, row: y0 + (j + 0.5) * sy });
        }
      }
    }
    // A light too small for the grid still gets its glass.
    if (!any) {
      const j = rows >> 1;
      const i = cols >> 1;
      at[j * cols + i] = l.heart;
      sites.push({ p: l.heart, light: k, i, j, row: y0 + (j + 0.5) * sy });
    }
    grids.push({ cols, rows, at });
  });
  sites.sort((a, b) => a.row - b.row || a.p[0] - b.p[0] || a.light - b.light);
  const parts = cells(bytes, profile, sites.length);

  // The window's large design: which colour family each spot belongs to. The kind of file picks
  // the design; two of the file's dials set its measures.
  const mx = (bx0 + bx1) / 2;
  const high = by1 - by0;
  const rose = shape === 'rose';
  const fy = rose ? ROSE_Y : by0 + high * (0.28 + 0.14 * p);
  const sunY = rose ? ROSE_Y : by0 + high * (0.25 + 0.5 * p);
  const roseR = 190 + 110 * q;
  const slope = (0.35 + 0.5 * p) * (q < 0.5 ? 1 : -1);
  const pitch = 150 + 100 * q;
  const turnOf = (x: number, y: number, ox: number, oy: number) => {
    const d = dhypot(x - ox, y - oy);
    const a = d > 0 ? dacos((x - ox) / d) : 0;
    return (y < oy ? TAU - a : a) / TAU;
  };
  const designs: Design[] = [
    // A great medallion in the head of the window, ringed.
    (x, y) => (dhypot(x - mx, y - fy) < roseR ? 1 : dhypot(x - mx, y - fy) < roseR + 70 ? 2 : 0),
    // Rings spreading from a point low in the window: every other ring is the leading colour.
    (x, y) => [0, 1, 0, 2][Math.floor(dhypot(x - (bx0 + (bx1 - bx0) * (0.2 + 0.6 * p)), y - by1 - 90) / (pitch * 0.9)) % 4],
    // Diagonal bands, every other one the leading colour.
    (x, y) => [0, 1, 0, 2][Math.floor((x * slope + y + 4000) / pitch) % 4],
    // Flames: the leading colour above, a wavering edge, another colour at the foot.
    (x, y) => (y + 90 * dsin(x / 120) < by0 + high * (0.5 + 0.16 * p) ? 0 : y + 90 * dsin(x / 140 + 1) < by0 + high * (0.62 + 0.16 * p) + 80 * q ? 2 : 1),
    // Tall stripes side by side.
    (x) => [0, 1, 0, 2][Math.floor((x - mx + 4000 + pitch * p) / (pitch * 0.8)) % 4],
    // Chevrons pointing up the window.
    (x, y) => [0, 1, 0, 2][Math.floor((y + (0.5 + 0.6 * p) * Math.abs(x - mx) + 4000) / pitch) % 4],
    // Rays from a sun.
    (x, y) => {
      if (dhypot(x - mx, y - sunY) < 90 + 60 * q) return 1;
      return [0, 2, 0, 1][Math.floor(turnOf(x, y, mx, sunY) * (12 + 4 * Math.round(2 * q))) % 4];
    },
    // A lattice of lozenges.
    (x, y) => {
      const a = Math.floor((x - mx + (y - by0) * (0.6 + 0.5 * p) + 4000) / pitch);
      const b = Math.floor((x - mx - (y - by0) * (0.6 + 0.5 * p) + 4000) / pitch);
      return (a + b) % 2 ? ((a - b) % 4 === 0 ? 2 : 1) : 0;
    },
    // Rings about the middle.
    (x, y) => [1, 0, 2, 0][Math.floor(dhypot(x - mx, y - fy) / (pitch * 0.62)) % 4],
  ];
  // A rose is glazed about its centre.
  const design = designs[rose ? [6, 8, 0][kin.slot % 3] : kin.slot % 8];
  // The format says which colour family leads; the other two fall in either order.
  const first = kin.slot % 3;
  const fam = v < 0.5 ? [first, (first + 1) % 3, (first + 2) % 3] : [first, (first + 2) % 3, (first + 1) % 3];

  const fills = new Map<string, string>();
  const gradient = (color: string): string => {
    let id = fills.get(color);
    if (!id) fills.set(color, (id = `g${fills.size}`));
    return id;
  };

  const panes: string[] = lights.map(() => '');
  const reach = s * 1.3;
  for (let n = 0; n < sites.length; n++) {
    const { p: at, light, i, j } = sites[n];
    const grid = grids[light];
    // A pane at the edge of a light stops a little way into the stone.
    let poly: Pt[] = [[at[0] - reach, at[1] - reach], [at[0] + reach, at[1] - reach], [at[0] + reach, at[1] + reach], [at[0] - reach, at[1] + reach]];
    for (let dj = -2; dj <= 2; dj++) {
      for (let di = -2; di <= 2; di++) {
        if (!di && !dj) continue;
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= grid.cols || jj >= grid.rows) continue;
        const o = grid.at[jj * grid.cols + ii];
        if (!o) continue;
        poly = clip(poly, (at[0] + o[0]) / 2, (at[1] + o[1]) / 2, o[0] - at[0], o[1] - at[1]);
      }
    }
    const c = parts[n];
    const family = gl.families[fam[design(at[0], at[1]) % 3] % gl.families.length];
    const base = family[c.content % family.length];
    panes[light] += paneFor(c, poly, base, gl, gradient);
    if (stray(c, profile)) {
      const o = centroid(poly);
      panes[light] += `<circle cx="${r1(o[0])}" cy="${r1(o[1])}" r="${r1(inradius(poly, o) * 0.55)}" fill="url(#${gradient(gl.jewel)}a)"/>`;
    }
  }

  const openings = lights.map((l) => closed(l.outline)).join('');
  const leadWidth = r1(clamp(s * 0.075, 4, 9));
  // Antique glass is never even: every colour shades across its pane, one way or the other.
  const grads = [...fills]
    .map(([color, id]) => {
      const stops = `<stop offset="0" stop-color="${blend(color, '#ffffff', 0.2)}"/><stop offset="0.45" stop-color="${color}"/><stop offset="1" stop-color="${blend(color, '#000000', 0.28)}"/>`;
      return `<linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient><linearGradient id="${id}b" x1="1" y1="0" x2="0" y2="1">${stops}</linearGradient>`;
    })
    .join('');
  const defs =
    `${grads}<clipPath id="win"><path d="${openings}"/></clipPath>` +
    lights.map((l, k) => `<clipPath id="w${k}"><path d="${closed(l.outline)}"/></clipPath>`).join('') +
    `<radialGradient id="sky" gradientUnits="userSpaceOnUse" cx="${r1(mx)}" cy="${r1(by0 + high * 0.2)}" r="${r1(high * 0.95)}"><stop offset="0" stop-color="#ffffff" stop-opacity="0.26"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0.04"/><stop offset="1" stop-color="#000000" stop-opacity="0.32"/></radialGradient>` +
    `<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000000" stop-opacity="0.35"/><stop offset="0.6" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.25"/></linearGradient>` +
    `<filter id="bloom" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="58"/></filter>` +
    `<filter id="seedy" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.05" numOctaves="3" seed="${seed % 997}"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 -1.6 0.85"/></filter>`;

  // Ashlar courses on the wall, barely there.
  let joints = '';
  for (let y = 110, k = 0; y < H; y += 140, k++) {
    joints += `M0 ${y}H${W}`;
    for (let x = (k % 2) * 150 - 70; x < W; x += 300) joints += `M${x} ${y}v-140`;
  }
  const reveal = blend(gl.wall, '#ffffff', 0.07);
  const stone = blend(reveal, '#000000', 0.4);
  const many = lights.length > 1;
  const body =
    `<rect width="${W}" height="${H}" fill="${gl.wall}"/>` +
    `<path d="${joints}" stroke="#000000" stroke-opacity="0.3" stroke-width="2.5"/>` +
    `<rect width="${W}" height="${H}" fill="url(#wall)"/>` +
    (hood ? `<path d="${hood}" fill="${blend(gl.wall, '#000000', 0.22)}" stroke="${reveal}" stroke-width="12" stroke-linejoin="round"/>` : '') +
    `<g opacity="0.7" filter="url(#bloom)"><path d="${openings}" fill="${gl.families[fam[0]][0]}"/></g>` +
    `<path d="${openings}" fill="none" stroke="${reveal}" stroke-width="${many ? 44 : 64}" stroke-linejoin="round"/>` +
    `<path d="${openings}" fill="none" stroke="${stone}" stroke-width="${many ? 20 : 28}" stroke-linejoin="round"/>` +
    `<g stroke="${gl.lead}" stroke-width="${leadWidth}" stroke-linejoin="round">${panes.map((d, k) => `<g clip-path="url(#w${k})">${d}</g>`).join('')}</g>` +
    `<g clip-path="url(#win)">` +
    (tracery ? `<path d="${tracery}" fill="none" stroke="${stone}" stroke-width="15" stroke-linecap="round"/><path d="${tracery}" fill="none" stroke="${reveal}" stroke-width="5" stroke-linecap="round"/>` : '') +
    `<rect width="${W}" height="${H}" fill="url(#sky)" style="mix-blend-mode:screen"/><rect width="${W}" height="${H}" filter="url(#seedy)" opacity="0.18"/></g>` +
    `<path d="${openings}" fill="none" stroke="${gl.lead}" stroke-width="${many ? 10 : 14}" stroke-linejoin="round"/>`;
  return svgDocument(defs, body);
}

/** One pane; regular binary leads it into parallel strips, noise-like data into shards. */
function paneFor(c: Cell, poly: Pt[], base: string, gl: Glazing, gradient: (color: string) => string): string {
  const way = (c.hash >>> 4) & 1 ? 'a' : 'b';
  const shape = (pts: Pt[], color: string) => (pts.length > 2 ? `<path d="${closed(pts)}" fill="url(#${gradient(color)}${way})"/>` : '');
  switch (c.texture) {
    case 'void':
      return shape(poly, blend(gl.clear, base, 0.2));
    case 'sparse':
      return shape(poly, blend(gl.clear, base, 0.4));
    case 'text':
      return shape(poly, base);
    case 'structured': {
      // Strips across the pane, alternating full and pale glass.
      const axis = (c.content >>> 6) & 1;
      const vs = poly.map((p) => p[axis]);
      const lo = Math.min(...vs);
      const hi = Math.max(...vs);
      const n = 2 + ((c.content >>> 7) & 1);
      const at = (v: number): [number, number] => (axis ? [0, v] : [v, 0]);
      let out = '';
      for (let k = 0; k < n; k++) {
        let piece = poly;
        if (k > 0) piece = clip(piece, ...at(lo + ((hi - lo) * k) / n), ...at(-1));
        if (k < n - 1) piece = clip(piece, ...at(lo + ((hi - lo) * (k + 1)) / n), ...at(1));
        out += shape(piece, k % 2 ? blend(base, gl.clear, 0.5) : base);
      }
      return out;
    }
    case 'dense': {
      const o = centroid(poly);
      const a = unit(c.hash) * TAU;
      const halves = [clip(poly, o[0], o[1], dcos(a), dsin(a)), clip(poly, o[0], o[1], -dcos(a), -dsin(a))];
      const pieces: Pt[][] = [halves[0]];
      if ((c.hash >>> 8) & 1) {
        const b = a + 1.3 + unit(mix(c.hash, 3));
        pieces.push(clip(halves[1], o[0], o[1], dcos(b), dsin(b)), clip(halves[1], o[0], o[1], -dcos(b), -dsin(b)));
      } else pieces.push(halves[1]);
      const deep = [base, blend(base, '#000000', 0.3), gl.families[(c.hash >>> 12) % gl.families.length][0]];
      return pieces.map((pts, k) => shape(pts, deep[(k + (c.hash >>> 20)) % deep.length])).join('');
    }
  }
}
