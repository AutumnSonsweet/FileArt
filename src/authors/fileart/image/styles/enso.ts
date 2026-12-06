/**
 * 一笔 / Ensō: the whole file as one brush stroke. The kind of file chooses the paper and ink
 * and the stroke: a circle left open, a spiral wound inward, a broad half moon, or a leaning
 * oval. The make-up of the file's bytes sets where the brush comes down, how large the stroke
 * is and where it sits on the sheet, how far round it goes and how broad the brush is. The file
 * runs along the stroke from its first byte to its last; each stretch decides how much ink each
 * bristle carries there. Text keeps the brush steady and combs it into even lines, regular
 * binary leaves streaks, noise-like data floods it, spreads it wide and throws spatter, and
 * empty stretches let the brush run dry and narrow into flying white. The brush thins as it
 * travels, the way a loaded brush does. A carved seal from the file's first bytes sits below.
 */

import { TAU, clamp, dcos, dsin, r1 } from '../../../../core/dmath.ts';
import { Rng, hashRange, mix, unit } from '../../../../core/rng.ts';
import type { FileProfile, Texture } from '../../../../core/types.ts';
import { svgDocument } from '../draw.ts';
import { fbm2 } from '../noise.ts';
import { cells, character, dials, growth } from '../reading.ts';
import { H, W } from '../scene.ts';

interface Paper {
  paper: string;
  ink: string;
  seal: string;
  wash: string;
}

const PAPERS: readonly Paper[] = [
  { paper: '#f1ebdf', ink: '#171615', seal: '#b2382a', wash: '#d9d0bf' },
  { paper: '#ece5d6', ink: '#1f2a44', seal: '#b2382a', wash: '#d2cab8' },
  { paper: '#1c1e24', ink: '#ece4d2', seal: '#c8492f', wash: '#2a2d35' },
  { paper: '#efe7da', ink: '#7a2418', seal: '#1f1d1b', wash: '#ddd2c0' },
  { paper: '#e3ddd1', ink: '#121212', seal: '#a8362a', wash: '#cfc7b8' },
  { paper: '#14202b', ink: '#d9b56a', seal: '#c8492f', wash: '#1d2c39' },
  // Tea-stained paper and sepia.
  { paper: '#e2d0aa', ink: '#46291a', seal: '#a8362a', wash: '#c9b386' },
  // A vermilion ground.
  { paper: '#b53a2a', ink: '#1a1110', seal: '#f1e6d0', wash: '#972d20' },
  // Gold leaf.
  { paper: '#d6b25a', ink: '#17130c', seal: '#a32a1e', wash: '#b58f3e' },
  // Cinnabar on black.
  { paper: '#151413', ink: '#d8452c', seal: '#e8dcc4', wash: '#24201d' },
  // Celadon and pine soot.
  { paper: '#dde6da', ink: '#1f3a2e', seal: '#b2382a', wash: '#c2d0c0' },
  // White on indigo.
  { paper: '#27335a', ink: '#f2efe6', seal: '#c8492f', wash: '#1c2646' },
  // Shell pink on plum.
  { paper: '#38202f', ink: '#f0d9d2', seal: '#d8a23a', wash: '#281622' },
];

/** The shape of the stroke. */
type Stroke = 'enso' | 'spiral' | 'moon' | 'oval';

/** The paper and the stroke for each kind of file, by its place on the wheel of kinds. */
const PAPER_OF = [0, 0, 1, 1, 6, 6, 10, 10, 2, 2, 8, 8, 3, 3, 9, 11, 11, 12, 4, 9, 5, 7, 5, 12];
const STROKE_OF: readonly Stroke[] = [
  'enso', 'moon', 'spiral', 'oval', 'enso', 'oval', 'moon', 'spiral', 'enso', 'spiral', 'oval', 'moon',
  'spiral', 'enso', 'moon', 'oval', 'spiral', 'enso', 'moon', 'oval', 'enso', 'spiral', 'oval', 'moon',
];

/** Chance a bristle carries ink, by what the bytes are. */
const INK: Record<Texture, number> = { void: 0.3, sparse: 0.5, text: 0.84, structured: 0.64, dense: 0.985 };
/** How wide the brush spreads there, against its usual width. */
const SPREAD: Record<Texture, number> = { void: 0.74, sparse: 0.86, text: 0.98, structured: 1, dense: 1.16 };
/** In text two bristles of every so many are lifted, leaving fine white lines. */
const COMB = 5;

export function enso(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  // Dials from the make-up of the file's bytes; see reading.ts.
  const d = dials(profile);
  const seed = kin.kind;
  const rng = new Rng(seed);
  const paper = PAPERS[PAPER_OF[kin.slot]];
  const form = STROKE_OF[kin.slot];
  const g = growth(profile.size);
  // Which way round the brush goes belongs to the kind of file; where it comes down, how large
  // the stroke is, where it sits and how broad the brush is belong to the file.
  const way = rng.chance(0.5) ? 1 : -1;
  const start = rng.float() * TAU + TAU * 0.75 * d.t;
  const turns = form === 'spiral' ? 1.55 + 0.4 * d.l : form === 'moon' ? 0.46 + 0.16 * d.l : 0.74 + 0.2 * d.l;
  const sweep = turns * TAU * way;
  const radius = (form === 'moon' ? 330 : form === 'spiral' ? 300 : 250) + 150 * d.v;
  const squash = form === 'oval' ? 0.58 + 0.14 * d.u : 0.94 + 0.1 * rng.float();
  // An oval leans; the other strokes are near enough round for it not to show.
  const lean = form === 'oval' ? (d.t - 0.5) * 1.8 : 0;
  const cl = dcos(lean);
  const sl = dsin(lean);
  // A spiral winds inward as it goes.
  const wind = form === 'spiral' ? 0.56 : 0;
  // A half moon is hung so that its arc, not its centre, sits in the middle of the sheet.
  const mid = start + sweep / 2;
  const hang = form === 'moon' ? 0.45 * radius : 0;
  const cx = W / 2 + (d.l - 0.5) * 200 - hang * dcos(mid);
  const cy = 740 + (d.t - 0.5) * 240 - hang * dsin(mid);
  const maxWidth = (form === 'moon' ? 120 : 76) + 70 * d.u + 50 * (1 - d.v);
  const segs = 60 + Math.round(g * 220);
  const steps = 220 + Math.round(g * 160);
  const bristles = 34 + Math.round(g * 46);
  const parts = cells(bytes, profile, segs);

  // A point of the stroke: at angle a, `out` from the middle of the page along the radius.
  const at = (a: number, out: number): [number, number] => {
    const x = out * dcos(a);
    const y = out * squash * dsin(a);
    return [cx + x * cl - y * sl, cy + x * sl + y * cl];
  };
  // Centre line along the stroke, sampled finer than the file's segments.
  const centre: Array<[number, number]> = [];
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    const wob = 1 + 0.045 * (fbm2(u * 3, 0.5, seed, 3) - 0.5);
    centre.push([start + sweep * u, radius * wob * (1 - wind * u)]);
  }
  // The spread follows the bytes, eased from one stretch to the next so the edge stays smooth.
  const spreadAt = (u: number) => {
    const x = u * segs - 0.5;
    const i = Math.floor(x);
    const a = SPREAD[parts[clamp(i, 0, segs - 1)].texture];
    const b = SPREAD[parts[clamp(i + 1, 0, segs - 1)].texture];
    return a + (b - a) * (x - i);
  };
  const widthAt = (u: number) => {
    const onset = clamp(u / 0.04, 0, 1);
    const fade = 1 - 0.62 * u * u;
    return maxWidth * (0.55 + 0.45 * onset) * fade * spreadAt(u);
  };

  let strokes = '';
  let spatter = '';
  for (let b = 0; b < bristles; b++) {
    const across = (b + 0.5) / bristles - 0.5;
    let path = '';
    let run = 0;
    let last: [number, number] | null = null;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const c = parts[Math.min(segs - 1, Math.floor(u * segs))];
      // The tail dries out from the edges inward.
      const dry = clamp((u - 0.7) / 0.3, 0, 1) * (0.4 + Math.abs(across) * 1.6);
      // Ink runs in streaks along each bristle; the bytes under the brush shift the odds.
      const streak = fbm2(u * 14, b * 3.7, seed + 5, 2) + 0.3 * (unit(mix(c.hash, b)) - 0.5);
      const combed = c.texture === 'text' && (b + 2) % COMB < 2;
      const inked = !combed && streak < INK[c.texture] * (1 - 0.8 * dry) && Math.abs(across) < 0.5 - 0.06 * dry;
      const [a, rad] = centre[k];
      const drift = (fbm2(u * 6, b * 0.37, seed + 11, 2) - 0.5) * 0.12;
      const [fx, fy] = at(a, rad + (across + drift) * widthAt(u));
      const px = Math.round(fx * 10) / 10;
      const py = Math.round(fy * 10) / 10;
      if (!inked) {
        last = null;
        run = 0;
        continue;
      }
      // Long runs restart from the previous point, so no gap shows; they restart at fixed places
      // along the stroke, a different one for each bristle, so a change in one stretch leaves the
      // rest of the path as it was.
      if (last && run > 0 && (k + 3 * b) % 10 === 0) {
        path += `M${r1(last[0])} ${r1(last[1])}`;
        run = 0;
      }
      if (!last) path += `M${r1(px)} ${r1(py)}`;
      else path += `l${r1(px - last[0])} ${r1(py - last[1])}`;
      last = [px, py];
      run++;
    }
    const w = (maxWidth / bristles) * (1.5 + 0.8 * unit(mix(seed, b)));
    if (path) strokes += `<path d="${path}" stroke-width="${r1(w)}" opacity="${unit(mix(seed, b, 1)) < 0.25 ? '0.7' : '0.9'}"/>`;
  }
  // Spatter where the bytes are noise-like.
  for (let k = 0; k < segs; k++) {
    const c = parts[k];
    if (c.texture !== 'dense' || (c.hash & 7) !== 0) continue;
    const [a, rad] = centre[Math.round((k / segs) * steps)];
    const out = (unit(mix(c.hash, 9)) < 0.5 ? -1 : 1) * widthAt(k / segs) * (0.6 + unit(mix(c.hash, 10)));
    const n = 1 + (c.hash >>> 29);
    for (let s = 0; s < n; s++) {
      const jitter = 30 * (unit(mix(c.hash, 20 + s)) - 0.5);
      const [x, y] = at(a, rad + out + jitter);
      spatter += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(2 + 7 * unit(mix(c.hash, 30 + s)))}"/>`;
    }
  }

  // Seal: a 4 by 4 carving from the file's first bytes, in a small square at the foot of the
  // sheet, on the side the kind of file gives it.
  const size = 74;
  const sx = kin.slot % 2 ? 176 : W - 176 - size;
  const sy = H - 250;
  let carve = '';
  const cut = mix(seed, hashRange(bytes, 0, Math.min(64, bytes.length)), 77);
  for (let k = 0; k < 16; k++) {
    if (!((cut >>> k) & 1)) continue;
    const i = k % 4;
    const j = k >> 2;
    carve += `M${r1(sx + 9 + i * 14)} ${r1(sy + 9 + j * 14)}h12v12h-12Z`;
  }
  const seal = `<rect x="${r1(sx)}" y="${r1(sy)}" width="${size}" height="${size}" rx="5" fill="${paper.seal}"/><path d="${carve}" fill="${paper.paper}" opacity="0.92"/>`;

  const defs = `<filter id="bleed" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="${seed % 997}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G"/></filter><radialGradient id="wash" cx="50%" cy="48%" r="60%"><stop offset="0" stop-color="${paper.wash}" stop-opacity="0"/><stop offset="1" stop-color="${paper.wash}" stop-opacity="0.9"/></radialGradient>`;
  const body = `<rect width="${W}" height="${H}" fill="${paper.paper}"/><rect width="${W}" height="${H}" fill="url(#wash)"/><g filter="url(#bleed)"><g fill="none" stroke="${paper.ink}" stroke-linecap="round" stroke-linejoin="round">${strokes}</g><g fill="${paper.ink}" opacity="0.85">${spatter}</g></g>${seal}`;
  return svgDocument(defs, body);
}
