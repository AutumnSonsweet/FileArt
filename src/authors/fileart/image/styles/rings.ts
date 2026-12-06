/**
 * 年轮 / Tree rings: the file as a piece of timber, seen on its sawn face. The kind of file
 * chooses the timber and how it was sawn: a round of the log, a slab cut on the slant, half a
 * log, a wedge split out of it, the corner of a great trunk that fills the page, or the squared
 * end of a beam. The make-up of the file's bytes sets the size of the piece, how it lies on the
 * page, where the pith sits in it and how its good and lean years fall. The file grows from the
 * pith outward, one ring per stretch, the way a tree lays down one ring a year. Each ring is
 * read along its length, so its bytes decide how dark and thick its latewood runs and how it
 * wavers, and how dark the wood of that year is. Empty stretches are pale years; text lays down
 * even rings; regular binary leaves a double ring; noise-like data makes hard years, with dark
 * wood, tight latewood, knots and cracks that run out toward the bark.
 */

import { PI, TAU, clamp, dcos, dsin, fbm, r1 } from '../../../../core/dmath.ts';
import { Rng, mix, unit } from '../../../../core/rng.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { type Pt, closed, smoothClosed, svgDocument } from '../draw.ts';
import { dpow } from '../geom.ts';
import { noise2 } from '../noise.ts';
import { blend } from '../palette.ts';
import { cells, character, dials, growth, stray } from '../reading.ts';
import { H, W } from '../scene.ts';

interface Timber {
  ground: string;
  bark: string;
  /** Pale outer sapwood and darker inner heartwood. */
  sap: string;
  heart: string;
  /** Latewood lines. */
  line: string;
  /** Ground shadow under the log, or null for a flat print of the section. */
  shadow: string | null;
}

const TIMBERS: readonly Timber[] = [
  // Prints pulled from the cut face, in one ink on paper.
  { ground: '#efe8da', bark: '#1f2c3d', sap: '#efe8da', heart: '#e6decd', line: '#1f2c3d', shadow: null },
  { ground: '#f2ece0', bark: '#a63a24', sap: '#f2ece0', heart: '#eedfd0', line: '#a63a24', shadow: null },
  { ground: '#e8e4da', bark: '#1b1a18', sap: '#e8e4da', heart: '#e0dbcf', line: '#1b1a18', shadow: null },
  // Cut wood lying on a table.
  { ground: '#e9e2d4', bark: '#4a3526', sap: '#e8cfa6', heart: '#cfa06a', line: '#8a5a32', shadow: '#b7ab96' },
  { ground: '#1f1c19', bark: '#2b2018', sap: '#cfab82', heart: '#8a6040', line: '#4f321e', shadow: '#0e0c0b' },
  { ground: '#2b3641', bark: '#d9d3c5', sap: '#f3e6cc', heart: '#e6cb9c', line: '#a8824f', shadow: '#1b232b' },
  // More prints: green on paper, white on indigo, gold on black.
  { ground: '#eef0e4', bark: '#27492f', sap: '#eef0e4', heart: '#e3e8d4', line: '#27492f', shadow: null },
  { ground: '#1d2a4a', bark: '#e9e4d6', sap: '#1d2a4a', heart: '#24345a', line: '#e9e4d6', shadow: null },
  { ground: '#141312', bark: '#d8b45c', sap: '#141312', heart: '#1e1b17', line: '#d8b45c', shadow: null },
  // Cherry on sage, walnut on cream, birch on terracotta, driftwood on deep teal.
  { ground: '#cfd6c4', bark: '#5a2d22', sap: '#e6b48c', heart: '#b9603c', line: '#7a3320', shadow: '#a4ab97' },
  { ground: '#efe9dc', bark: '#1d1612', sap: '#8a6a4c', heart: '#3d2a1e', line: '#1a120d', shadow: '#c6bda9' },
  { ground: '#b85c3e', bark: '#f1e6d2', sap: '#f6ead2', heart: '#e9d3a8', line: '#b08a58', shadow: '#8c432d' },
  { ground: '#123a3f', bark: '#8f9a94', sap: '#d9ddd2', heart: '#aab3a8', line: '#59665f', shadow: '#0a2529' },
];

/** How the timber was sawn. */
type Cut = 'round' | 'slab' | 'half' | 'wedge' | 'trunk' | 'beam';

/** The timber and its cut for each kind of file, by its place on the wheel of kinds. */
const TIMBER_OF = [0, 0, 6, 6, 1, 1, 2, 2, 10, 10, 3, 3, 9, 9, 4, 4, 4, 8, 11, 7, 5, 12, 5, 11];
const CUT_OF: readonly Cut[] = [
  'round', 'half', 'slab', 'wedge', 'round', 'beam', 'trunk', 'half', 'trunk', 'round', 'slab', 'beam',
  'wedge', 'round', 'half', 'slab', 'trunk', 'wedge', 'beam', 'trunk', 'round', 'half', 'wedge', 'slab',
];

/** Latewood weight by texture: how dark and thick the ring's line runs. */
const LATE: Record<Texture, number> = { void: 0.18, sparse: 0.32, text: 0.5, structured: 0.55, dense: 0.95 };
/** How much the wood of a year is darkened (above 0) or bleached (below), by texture. */
const STAIN: Record<Texture, number> = { void: -0.55, sparse: -0.25, text: 0.04, structured: 0.13, dense: 0.28 };
/** How much the bytes make a ring waver, as a share of the ring's width. */
const WAVER: Record<Texture, number> = { void: 0.04, sparse: 0.12, text: 0.2, structured: 0.1, dense: 0.34 };

/** A smooth open curve through the points (Catmull-Rom as cubic Béziers), begun with `lead`. */
function smoothOpen(points: readonly Pt[], lead = 'M'): string {
  const n = points.length;
  const at = (i: number) => points[clamp(i, 0, n - 1)];
  let d = `${lead}${r1(at(0)[0])} ${r1(at(0)[1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d;
}

export function rings(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  // Dials from the make-up of the file's bytes; see reading.ts.
  const d = dials(profile);
  const seed = kin.kind;
  const rng = new Rng(seed);
  const wood = TIMBERS[TIMBER_OF[kin.slot]];
  const cut = CUT_OF[kin.slot];
  const g = growth(profile.size);
  const n = Math.round(12 + 66 * g);
  // Points along each ring; each reads its own part of the ring's stretch of the file.
  const M = Math.round(36 + 28 * g);
  // How much of a turn the rings show: all of it, half of it for half a log, a quarter for a wedge.
  const sector = cut === 'half' ? PI : cut === 'wedge' || cut === 'trunk' ? PI / 2 : TAU;
  const whole = sector === TAU;
  const R = cut === 'trunk' ? 1500 + 300 * d.l : cut === 'wedge' ? 860 + 90 * d.l : cut === 'half' ? 490 + 50 * d.l : cut === 'beam' ? 640 : cut === 'slab' ? 520 : 420 + 70 * d.l;
  // A whole section has its pith off centre and is a little out of round; a slab is an oval.
  const ex = whole ? (d.l - 0.5) * 0.26 : 0;
  const ey = whole ? (d.v - 0.5) * 0.22 : 0;
  const squash = cut === 'slab' ? 0.6 + 0.12 * d.u : whole ? 0.9 + 0.1 * d.u : 0.97;
  const spin = rng.range(0, TAU);
  // Which corner of the page a great trunk grows from.
  const corner = kin.slot % 4;
  const tilt =
    cut === 'trunk' ? [-PI / 2, PI, PI / 2, 0][corner]
    : cut === 'wedge' ? (-3 * PI) / 4 + (d.t - 0.5) * 0.9
    : cut === 'half' ? spin + (d.t - 0.5)
    : cut === 'slab' ? (kin.slot % 2 ? PI / 2 : 0) + (d.t - 0.5) * 1.2
    : cut === 'beam' ? (d.t - 0.5) * 0.5
    : spin + PI * d.t;
  const ct = dcos(tilt);
  const st = dsin(tilt);
  // Where the pith lies: so that the piece sits in the middle of the page, or at its corner.
  const turned = (x: number, y: number): Pt => [x * ct - y * st * squash, x * st + y * ct * squash];
  let px = W / 2;
  let py = cut === 'round' ? 790 : 760;
  if (cut === 'trunk') {
    px = corner === 1 || corner === 2 ? W + 30 : -30;
    py = corner < 2 ? H + 30 : -30;
  } else if (cut === 'half') {
    const [ox, oy] = turned(0, 0.42 * R);
    px -= ox;
    py -= oy;
  } else if (cut === 'wedge') {
    const [ox, oy] = turned(0.42 * R, 0.42 * R);
    px -= ox;
    py -= oy;
  } else if (cut === 'beam') {
    px += (d.l - 0.5) * 180;
    py += (d.v - 0.5) * 180;
  }
  const shape = (t: number, u: number) => {
    const lobe = 0.07 * (noise2(dcos(t) * 1.3 + 5, dsin(t) * 1.3 + 5, seed) - 0.5) + 0.035 * (noise2(dcos(t) * 3 + 9, dsin(t) * 3, seed + 1) - 0.5);
    return 1 + lobe * (0.3 + 0.7 * u);
  };
  const ring = (u: number, t: number, extra = 0): Pt => {
    const rr = R * u * shape(t, u) + extra;
    const [x, y] = turned(rr * dcos(t), rr * dsin(t));
    // Growth is shifted away from the pith toward one side.
    return [px + x + R * ex * u * (1 - u) * 2, py + y + R * ey * u * (1 - u) * 2];
  };
  // The angle at the middle of stretch m of a ring, and at the edge before it.
  const middle = (m: number) => (whole ? (TAU * m) / M : (sector * (m + 0.5)) / M);
  const before = (m: number) => (whole ? (TAU * (m - 0.5)) / M : (sector * m) / M);
  // Ring k ends at this share of the radius. Good and lean years come in runs, set by the
  // kind of file and shifted by the file, so the rings are uneven but an edit never moves them.
  const years = Array.from({ length: n }, (_, k) => 0.45 + 1.3 * dpow(fbm(k * 0.21 + 4 * d.v, seed + 3, 3), 1.5) * 1.6);
  const total = years.reduce((a, b) => a + b, 0);
  const edges = [0.035];
  for (const y of years) edges.push(edges[edges.length - 1] + (0.965 * y) / total);
  const edge = (k: number) => edges[k];

  const parts = cells(bytes, profile, n * M);
  const stains = new Map<Texture, string>();
  let late = '';
  let fine = '';
  let knots = '';
  let checks = '';
  for (let k = 0; k < n; k++) {
    const u = edge(k + 1);
    const width = R * (edge(k + 1) - edge(k));
    const outer: Pt[] = [];
    const inner: Pt[] = [];
    const mid: Pt[] = [];
    let double = 0;
    // The wood of the year, stretch by stretch: one band for each run of like bytes.
    for (let m = 0; m < M; ) {
      const texture = parts[k * M + m].texture;
      let e = m + 1;
      while (e < M && parts[k * M + e].texture === texture) e++;
      const band: Pt[] = [];
      for (let q = m; q <= e; q++) band.push(ring(u, before(q)));
      for (let q = e; q >= m; q--) band.push(ring(edge(k), before(q)));
      stains.set(texture, (stains.get(texture) ?? '') + closed(band));
      m = e;
    }
    for (let m = 0; m < M; m++) {
      const c = parts[k * M + m];
      const t = middle(m);
      const h = c.content;
      const sway = (unit(mix(h, 1)) - 0.5) * 2 * WAVER[c.texture] * width;
      const thick = clamp(width * (0.12 + 0.5 * LATE[c.texture] * (0.6 + 0.8 * unit(mix(h, 2)))), 1.2, width * 0.75);
      // A ring that is not closed runs on to the sawn faces at both its ends.
      const ends = whole ? [] : m === 0 ? [0] : m === M - 1 ? [sector] : [];
      for (const a of m === 0 ? [...ends, t] : [t, ...ends]) {
        outer.push(ring(u, a, sway));
        inner.push(ring(u, a, sway - thick));
        mid.push(ring(u, a, sway - width * 0.5));
      }
      if (c.texture === 'structured') double++;
      // Now and then a hard year grows round a knot: a dark eye in rings of its own.
      if (c.texture === 'dense' && (c.hash & 511) === 0 && k > n * 0.3) {
        const [x, y] = ring(u, t, -width * 0.5);
        const s = clamp(width * 2.2, 14, 30);
        const turn = r1(((t + tilt) * 180) / PI + 90);
        const eye = (f: number, extra: string) => `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(s * f)}" ry="${r1(s * f * 0.6)}" transform="rotate(${turn} ${r1(x)} ${r1(y)})" ${extra}/>`;
        knots += eye(1.9, `fill="none" stroke="${wood.line}" stroke-width="1.6" stroke-opacity="0.6"`) + eye(1.4, `fill="none" stroke="${wood.line}" stroke-width="2"`) + eye(0.8, `fill="${blend(wood.line, '#000000', 0.3)}"`);
      }
      // A stray byte in an empty year leaves a pin knot.
      if (stray(c, profile)) {
        const [x, y] = ring(u, t, -width * 0.5);
        knots += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(clamp(width * 0.45, 4, 9))}" fill="${blend(wood.line, '#000000', 0.3)}"/>`;
      }
      // Cracks: where a hard year meets a stray hash, the wood checks from here toward the bark.
      if (c.texture === 'dense' && ((c.hash >>> 8) & 63) === 0) {
        const pts: Pt[] = [];
        const steps = 6;
        const reach = Math.min(1 - u, 420 / R);
        for (let s = 0; s <= steps; s++) {
          const v = u + (reach * s) / steps;
          const wob = ((unit(mix(c.hash, s)) - 0.5) * 0.025 * 470) / R;
          pts.push(ring(Math.min(1.01, v), t + wob, 0));
        }
        const wide = 2 + 7 * (1 - u);
        // Across the crack: square to the way it runs.
        const [nx, ny] = turned(-dsin(t), dcos(t));
        const left = pts.map(([x, y], s) => [x + (nx * wide * s) / steps, y + (ny * wide * s) / steps] as Pt);
        const right = pts.map(([x, y], s) => [x - (nx * wide * s) / steps, y - (ny * wide * s) / steps] as Pt).reverse();
        checks += `<path d="${closed([...left, ...right])}"/>`;
      }
    }
    // A double ring for regular binary: a faint companion inside the main line.
    const weight = r1(0.55 + 0.45 * (k / n));
    const lines = whole ? smoothClosed(outer) + smoothClosed(inner) : `${smoothOpen(outer)}${smoothOpen(inner.reverse(), 'L')}Z`;
    late += `<path d="${lines}" fill-opacity="${weight}"/>`;
    const centre = whole ? smoothClosed(mid) : smoothOpen(mid);
    if (double > M / 3) fine += `<path d="${centre}" stroke-width="2.2" stroke-opacity="0.55"/>`;
    else if (width > 9) fine += `<path d="${centre}" stroke-width="1" stroke-opacity="0.18"/>`;
  }

  // Outline of the wood, the bark around it, and the pith.
  const pith = ring(0, 0);
  const rim: Pt[] = [];
  const bark: Pt[] = [];
  const round = whole ? 160 : 80;
  for (let m = 0; m < round + (whole ? 0 : 1); m++) {
    const t = (sector * m) / round;
    rim.push(ring(1.0, t, 3));
    bark.push(ring(1.0, t, 26 + 12 * noise2(m * 0.35, 3.3, seed + 7) + 6 * unit(mix(seed, m))));
  }
  let face = rim;
  let husk = bark;
  if (cut === 'beam') {
    // The squared end of a beam: no bark, and the outer rings run out at its sides.
    const s = 400;
    const cb = dcos(tilt);
    const sb = dsin(tilt);
    face = [];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([qx, qy], c) => {
      // Each corner is rounded off with a few points.
      for (let k = 0; k <= 6; k++) {
        const a = PI + (PI / 2) * (c + k / 6);
        const x = qx * (s - 36) + 36 * dcos(a);
        const y = qy * (s - 36) + 36 * dsin(a);
        face.push([W / 2 + x * cb - y * sb, 760 + x * sb + y * cb]);
      }
    });
    husk = face;
  } else if (!whole) {
    // A piece split along the grain: the sawn faces run straight in to the pith.
    face = [pith, ...rim];
    husk = [pith, ...bark];
  }

  // Rays: fine lines from the pith outward, and saw marks across the face.
  let rays = '';
  for (let k = 0; k < 90; k++) {
    const t = (sector * k) / 90 + 0.03 * unit(mix(seed, k, 3));
    const a = 0.12 + 0.5 * unit(mix(seed, k, 4));
    const b = Math.min(1, a + 0.15 + 0.4 * unit(mix(seed, k, 5)));
    const [x0, y0] = ring(a, t);
    const [x1, y1] = ring(b, t);
    rays += `M${r1(x0)} ${r1(y0)}L${r1(x1)} ${r1(y1)}`;
  }
  let saw = '';
  const sawAngle = rng.range(-0.5, 0.5);
  for (let k = -14; k <= 14; k++) {
    const off = k * 36;
    const rr = 1800;
    const ox = W / 2 + off * dcos(sawAngle) - rr * dsin(sawAngle);
    const oy = 790 + off * dsin(sawAngle) + rr * dcos(sawAngle);
    saw += `M${r1(ox)} ${r1(oy)}m-${rr} 0a${rr} ${rr} 0 1 0 ${2 * rr} 0a${rr} ${rr} 0 1 0 -${2 * rr} 0`;
  }

  const darkLine = blend(wood.line, '#000000', 0.35);
  const pale = blend(wood.sap, '#ffffff', 0.45);
  const outline = closed(face);
  const defs =
    `<radialGradient id="heart" gradientUnits="userSpaceOnUse" cx="${r1(pith[0])}" cy="${r1(pith[1])}" r="${r1(R)}"><stop offset="0" stop-color="${blend(wood.heart, wood.line, 0.15)}"/><stop offset="0.62" stop-color="${wood.heart}"/><stop offset="0.8" stop-color="${wood.sap}"/><stop offset="1" stop-color="${blend(wood.sap, '#ffffff', 0.1)}"/></radialGradient>` +
    `<clipPath id="face"><path d="${outline}"/></clipPath>` +
    `<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22"/></filter>` +
    `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9 0.02" numOctaves="2" seed="${seed % 997}"/><feColorMatrix values="0 0 0 0 0.2 0 0 0 0 0.12 0 0 0 0 0.05 0 0 0 0.5 -0.15"/></filter>`;
  const body =
    `<rect width="${W}" height="${H}" fill="${wood.ground}"/>` +
    (wood.shadow ? `<path d="${closed(husk.map(([x, y]) => [x + 14, y + 30] as Pt))}" fill="${wood.shadow}" filter="url(#soft)"/>` : '') +
    (cut === 'beam' ? '' : `<path d="${whole ? smoothClosed(husk) : closed(husk)}" fill="${wood.bark}"/>`) +
    `<path d="${outline}" fill="url(#heart)"/>` +
    `<g clip-path="url(#face)">` +
    [...stains].map(([texture, path]) => `<path d="${path}" fill="${STAIN[texture] < 0 ? pale : darkLine}" fill-opacity="${Math.abs(STAIN[texture])}"/>`).join('') +
    `<path d="${saw}" fill="none" stroke="${wood.line}" stroke-opacity="0.06" stroke-width="10"/>` +
    `<path d="${rays}" stroke="${wood.line}" stroke-opacity="0.16" stroke-width="1.2"/>` +
    `<g fill="${wood.line}" fill-rule="evenodd">${late}</g>` +
    `<g fill="none" stroke="${wood.line}">${fine}</g>` +
    `${knots}<g fill="${darkLine}" opacity="0.85">${checks}</g>` +
    `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="${wood.shadow ? 0.35 : 0.2}"/></g>` +
    `<path d="${outline}" fill="none" stroke="${blend(wood.bark, '#000000', 0.3)}" stroke-width="3" stroke-linejoin="round"/>` +
    `<circle cx="${r1(pith[0])}" cy="${r1(pith[1])}" r="5" fill="${darkLine}"/>`;
  return svgDocument(defs, body);
}
