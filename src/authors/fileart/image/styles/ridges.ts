/**
 * 山脊线 / Ridgelines: the file as a stack of traces, in the manner of the Unknown Pleasures
 * cover. Each line is one slice of the file, read left to right across the middle of the page;
 * lines further down stand in front and hide the ones behind. The kind of file chooses the inks
 * and the landform that runs through the stack: a massif, a narrow pulsar, twin summits, a
 * ridge that drifts across the page, a swell of waves, or a single cone; some inks tint every
 * layer, so the stack reads as ranges fading into the distance. The make-up of the file's bytes
 * moves and stretches that landform and sets how wide and tall the stack stands. The landform
 * rises only as far as the bytes let it: highest over noise-like data, lower over text, hardly
 * at all over an empty stretch. Over it the bytes write their own detail: a slice of a few
 * bytes shows its bits as a row of bumps, text ripples with its words, regular binary steps in
 * plateaus, noise-like data bristles with spikes, and an empty stretch lies flat, except where
 * a stray byte throws up a single needle.
 */

import { PI, TAU, clamp, dsin, r1, smoothstep } from '../../../../core/dmath.ts';
import { hashRange, mix, unit } from '../../../../core/rng.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { type Pt, relPath, svgDocument } from '../draw.ts';
import { dhypot } from '../geom.ts';
import { fbm2 } from '../noise.ts';
import { ramp } from '../palette.ts';
import { cells, character, dials, fillOf, growth, stray } from '../reading.ts';
import { H, W } from '../scene.ts';

interface Ink {
  bg: string;
  /** Line colours from the back of the stack to the front. */
  lines: readonly string[];
  /** Colour of a line that carries a stray byte in an empty stretch. */
  hot: string;
  /** Tints of the layers from the back of the stack to the front, where the ink has them. */
  fills?: readonly string[];
}

const INKS: readonly Ink[] = [
  { bg: '#0c0c0d', lines: ['#f3f0e8'], hot: '#f3f0e8' },
  { bg: '#16111b', lines: ['#4b3a78', '#c0587a', '#f5b06a'], hot: '#fff1d6' },
  { bg: '#f0ebdf', lines: ['#1b1a19'], hot: '#c8402c' },
  { bg: '#0e1828', lines: ['#55709a', '#e9dfc8'], hot: '#f2b45a' },
  { bg: '#f4eee3', lines: ['#2f55a4', '#1d2a52'], hot: '#ef5a4c' },
  { bg: '#0a2a2f', lines: ['#2f7c7a', '#cfeee0'], hot: '#ffcf6b' },
  { bg: '#e9e4d8', lines: ['#8a4a2e', '#2a1f1a'], hot: '#2a1f1a' },
  // Red ink on cream.
  { bg: '#f3efe6', lines: ['#c9482f'], hot: '#1b1a19' },
  // Ranges at sunset, the far ones pale.
  { bg: '#fbe3b4', lines: ['#fdebc8', '#f7b98c', '#e0808c', '#a85f9a', '#5a3a70'], hot: '#fff7e0', fills: ['#f7c987', '#ee9460', '#c8556a', '#7c3570', '#2b1a3f'] },
  // Ranges in fog.
  { bg: '#eef1f2', lines: ['#f6f9fa', '#d3dde2', '#aebfc8', '#8098a4', '#5b7482'], hot: '#e4572e', fills: ['#dfe6ea', '#b9c8d0', '#8ea3ae', '#5f7885', '#33495a'] },
  // A night sea, the near swells lit.
  { bg: '#06111b', lines: ['#16384c', '#1e556b', '#2b7c86', '#48a79c', '#9fe0cc'], hot: '#ffd166', fills: ['#0a1c2b', '#0f3044', '#14495c', '#1c6b74', '#4aa594'] },
  { bg: '#10291c', lines: ['#3f8f5f', '#e8f0c8'], hot: '#ffcf6b' },
  { bg: '#f6e7d8', lines: ['#e07a5f', '#3d405b'], hot: '#3d405b' },
];

/** The landform that runs through the stack. */
type Range = 'massif' | 'pulsar' | 'twin' | 'drift' | 'swell' | 'cone';

/** The inks and the landform for each kind of file, by its place on the wheel of kinds. */
const INK_OF = [0, 0, 4, 4, 2, 2, 7, 7, 9, 9, 1, 1, 3, 3, 10, 10, 10, 5, 6, 11, 5, 12, 12, 8];
const RANGE_OF: readonly Range[] = [
  'massif', 'pulsar', 'drift', 'swell', 'cone', 'twin', 'swell', 'drift', 'twin', 'massif', 'cone', 'pulsar',
  'drift', 'swell', 'swell', 'cone', 'massif', 'pulsar', 'twin', 'drift', 'massif', 'cone', 'swell', 'pulsar',
];

/** How much of the shared range shows through, and how loud the bytes are, by texture. */
const RANGE: Record<Texture, number> = { void: 0.1, sparse: 0.3, text: 0.66, structured: 0.8, dense: 1 };
const DETAIL: Record<Texture, number> = { void: 0, sparse: 0.25, text: 0.36, structured: 0.3, dense: 0.4 };

/** A smooth hill of height 1 and half-width 1. */
function bump(x: number): number {
  const s = x * x;
  return s >= 1 ? 0 : (1 - s) * (1 - s);
}

export function ridges(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  // Dials from the make-up of the file's bytes; see reading.ts.
  const d = dials(profile);
  const seed = kin.kind;
  const ink = INKS[INK_OF[kin.slot]];
  const form = RANGE_OF[kin.slot];
  const narrow = form === 'pulsar';
  // How close the peaks of the range stand, across and down the page.
  const across = (3 + 2.6 * d.l) * (narrow ? 1.7 : 1);
  const down = 3.6 + 3.4 * d.v;
  const g = growth(profile.size);
  const n = Math.round(40 + 46 * g);
  const P = Math.round(130 + 90 * g);
  // How wide and tall the stack stands.
  const side = (narrow ? 250 : 120) + 70 * d.l;
  const x0 = side;
  const x1 = W - side;
  const top = (narrow ? 370 : 420) + 90 * d.t;
  const bottom = 1250 + 50 * d.v;
  const gap = (bottom - top) / (n - 1);
  const amp = (150 + 40 * g) * (0.85 + 0.4 * d.v) * (narrow ? 1.2 : 1);
  const lines = cells(bytes, profile, n);

  // The band where bytes are read, as a share of the line either side of its middle, and where
  // that middle lies on each line: a drifting ridge carries the band across the page with it.
  const half = narrow ? 0.3 : 0.34 + 0.06 * d.v;
  const Q = Math.floor(2 * half * P) - 1;
  const lean = (d.t - 0.5) * 0.44;
  const middle = (v: number) => (form === 'drift' ? 0.5 + (v - 0.5) * lean : 0.5 + (d.l - 0.5) * 0.08);
  // The landform over the band, 0..1, at u across the band (0.5 its middle) and v down the stack.
  const waves = 1.5 + 2 * d.l;
  const rows = 1 + 2 * d.v;
  const apart = 0.15 + 0.07 * d.l;
  const mass = (u: number, v: number): number => {
    switch (form) {
      case 'massif':
      case 'pulsar':
        return 1;
      case 'drift':
        return bump((u - 0.5) / 0.34);
      case 'cone':
        return bump(dhypot((u - 0.5 - (d.l - 0.5) * 0.16) / 0.4, (v - 0.5 - (d.t - 0.5) * 0.3) / 0.5));
      case 'twin':
        return Math.max(bump(dhypot((u - 0.5 + apart) / 0.24, (v - 0.38 - 0.1 * d.t) / 0.42)), 0.85 * bump(dhypot((u - 0.5 - apart) / 0.24, (v - 0.66 + 0.1 * d.t) / 0.4)));
      case 'swell': {
        const s = 0.5 + 0.5 * dsin(TAU * (waves * u + rows * v + d.t));
        return s * s;
      }
    }
  };

  let paths = '';
  const env = new Float64Array(P + 1);
  for (let j = 0; j < n; j++) {
    const c = lines[j];
    const v = n > 1 ? j / (n - 1) : 0;
    const centre = middle(v);
    for (let i = 0; i <= P; i++) env[i] = smoothstep((half - Math.abs(i / P - centre)) / 0.2);
    const i0 = clamp(Math.round(P * centre - Q / 2), 0, P - Q + 1);
    const len = c.end - c.start;
    const sig = new Float64Array(P + 1);
    const spike = new Float64Array(P + 1);
    if (len > 0 && c.texture !== 'void' && len * 24 <= Q) {
      // A few bytes: each bit gets a stretch of the band, high bit first, and a set bit a bump.
      for (let q = 0; q < Q; q++) {
        const f = ((q + 0.5) * len * 8) / Q;
        const b = bytes[c.start + Math.floor(f / 8)];
        const within = f - Math.floor(f);
        sig[i0 + q] = ((b >> (7 - (Math.floor(f) & 7))) & 1) * dsin(PI * within) * dsin(PI * within);
      }
    } else if (len > 0) {
      // A stray byte or two in an empty stretch throws a needle; more of them read as sparse.
      const needles = stray(c, profile);
      const fill = fillOf(c, profile);
      for (let q = 0; q < Q; q++) {
        const a = c.start + Math.floor((q * len) / Q);
        const b = Math.max(a + 1, c.start + Math.floor(((q + 1) * len) / Q));
        let v = 0;
        if (c.texture === 'void' || c.texture === 'sparse') {
          let odd = 0;
          for (let k = a; k < b; k++) if (bytes[k] !== fill) odd++;
          if (odd && needles) spike[i0 + q] = 1;
          else v = odd / (b - a);
        } else if (c.texture === 'text') {
          // Letters by their place in the alphabet, digits high, spaces and breaks at zero.
          let sum = 0;
          for (let k = a; k < b; k++) sum += bytes[k] & 31;
          v = sum / (b - a) / 31;
        } else if (c.texture === 'structured') {
          let sum = 0;
          for (let k = a; k < b; k++) sum += bytes[k];
          v = Math.round((sum / (b - a) / 255) * 4) / 4;
        } else {
          const u = unit(hashRange(bytes, a, b));
          v = u * u * u * u;
        }
        sig[i0 + q] = v;
      }
      if (c.texture === 'text') blur(sig, 2);
      if (c.texture === 'sparse' || c.texture === 'void' || c.texture === 'structured') blur(sig, 1);
      // When a byte spans several samples, round off the steps so it reads as a hill, not a wall.
      if ((c.texture === 'dense' || c.texture === 'structured') && len * 3 < Q) {
        const r = Math.round(Q / len / 3);
        blur(sig, r);
        blur(sig, r);
      }
    }

    const y = top + j * gap;
    const pts: Pt[] = [];
    for (let i = 0; i <= P; i++) {
      const u = i / P;
      const e = env[i];
      const t = fbm2(u * across, (j / n) * down, seed, 3);
      // Soft at the top too, so no summit is cut flat.
      const range = Math.max(0, t - 0.36) / 0.34;
      const rough = (range * range) / (0.6 + 0.4 * range * range);
      const m = mass(u - centre + 0.5, v);
      const shared = form === 'massif' || narrow ? rough : m * (0.4 + 0.75 * rough);
      const quiet = 1.5 * (unit(mix(seed, j, i)) - 0.5) * (0.4 + 0.6 * (1 - e));
      let h = amp * e * (RANGE[c.texture] * shared * 1.5 + DETAIL[c.texture] * sig[i]) + quiet;
      if (spike[i]) h += amp * 0.9 * e;
      pts.push([x0 + ((x1 - x0) * i) / P, y - Math.max(0, h)]);
    }
    const color = ramp(ink.lines, n > 1 ? j / (n - 1) : 0);
    if (ink.fills) {
      // A tinted layer: the ground under the line is filled down to the next line.
      const tint = ramp(ink.fills, v);
      paths += `<rect x="${r1(x0)}" y="${r1(y - 0.5)}" width="${r1(x1 - x0)}" height="${r1(j < n - 1 ? gap + 1 : gap * 2.5)}" fill="${tint}" stroke="none"/><path d="${relPath(pts)}" fill="${tint}" stroke="${color}"/>`;
    } else paths += `<path d="${relPath(pts)}" stroke="${color}"/>`;
    // A needle is traced again in the accent colour, just where it stands.
    for (let i = 0; i <= P; i++) {
      if (!spike[i] || spike[i - 1]) continue;
      let e = i;
      while (e < P && spike[e + 1]) e++;
      paths += `<path d="${relPath(pts.slice(Math.max(0, i - 2), Math.min(P, e + 2) + 1))}" fill="none" stroke="${ink.hot}"/>`;
    }
  }

  const sw = r1(clamp(gap * 0.16, 1.6, 2.6));
  const body = `<rect width="${W}" height="${H}" fill="${ink.bg}"/><g fill="${ink.bg}" stroke-width="${sw}" stroke-linejoin="round">${paths}</g>`;
  return svgDocument('', body);
}

/** Box blur in place, radius r. */
function blur(v: Float64Array, r: number): void {
  const src = v.slice();
  for (let i = 0; i < v.length; i++) {
    let s = 0;
    let k = 0;
    for (let d = -r; d <= r; d++) {
      const at = i + d;
      if (at < 0 || at >= v.length) continue;
      s += src[at];
      k++;
    }
    v[i] = s / k;
  }
}
