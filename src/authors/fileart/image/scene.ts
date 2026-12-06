/**
 * The scene every Claude picture is drawn from. The file runs left to right across the
 * canvas like a coastline: empty stretches become open water, text grows forest, regular
 * binary builds villages, noise-like data rises into mountains, and stray bytes in an empty
 * stretch appear as boats. The distant ridges follow the file's texture profile, and bigger
 * files earn more ridges, stars and detail. Within one texture the land rises and falls with
 * how varied the bytes are, measured against the file's own range, so two files that are all
 * text still have two skylines. The hour comes from what most of the file is made of; the
 * season, the height of the horizon and the cut of the plate from its format; the trees from how
 * its text is written. The file's own marks raise or flatten the ridges, lift or lower the sun
 * and move the bands of the sky, a step at a time.
 */

import { clamp, dlog2, fbm, smoothstep } from '../../../core/dmath.ts';
import { Rng, mix } from '../../../core/rng.ts';
import type { FileProfile, Texture, Window } from '../../../core/types.ts';
import { character, dials } from './reading.ts';

export const W = 1200;
export const H = 1500;
/** Horizontal samples across the canvas. */
export const N = 240;

export type Tod = 'night' | 'dusk' | 'day' | 'dawn';
/** The cut of the printing plate: a plain sheet, an arched or oval one, or three panels side by side. */
export type Plate = 'sheet' | 'arch' | 'oval' | 'panels';
export type FeatureKind = 'pine' | 'tree' | 'house' | 'tower' | 'reed' | 'boat';

export interface Feature {
  kind: FeatureKind;
  x: number;
  /** Ground level under the feature. */
  y: number;
  size: number;
  seed: number;
}

export interface Ridge {
  /** Top edge, N + 1 samples. */
  top: number[];
  /** 0 = farthest. */
  depth: number;
}

export interface Scene {
  tod: Tod;
  /** 0..8: as carved, spring, autumn, winter, then five more weathers. */
  season: number;
  plate: Plate;
  /** Where the second and third bands of the sky begin. */
  bands: [number, number];
  tier: number;
  seed: number;
  horizon: number;
  /** Where the water ends and the foreground shore begins. */
  waterline: number;
  sun: { x: number; y: number; r: number };
  stars: Array<{ x: number; y: number; r: number }>;
  clouds: Array<{ x: number; y: number; w: number }>;
  ridges: Ridge[];
  /** Island tops, N + 1 samples; equal to the horizon where there is water. */
  land: number[];
  features: Feature[];
  boats: Feature[];
  /** Top edge of the foreground shore, N + 1 samples. */
  shore: number[];
  /** Texture under each sample, for styles that colour by it. */
  textures: Texture[];
}

const RELIEF: Record<Texture, number> = { void: 0, sparse: 0.25, text: 0.5, structured: 0.7, dense: 1 };
const LAND: Record<Texture, number> = { void: 0, sparse: 0.012, text: 0.03, structured: 0.034, dense: 0.05 };
const TOD: Record<Texture, Tod> = { void: 'night', sparse: 'night', text: 'dusk', structured: 'day', dense: 'dawn' };
/** The own range of a texture is read in steps this coarse, so an edit almost never moves it. */
const STEP = 1 / 32;

/** How high the horizon stands for each kind of file: a lake view, a wide sky or a wide sea. */
const LAKE = 0.58;
const SKY = 0.69;
const SEA = 0.46;
const HORIZON_OF = [LAKE, SKY, SEA, LAKE, SKY, LAKE, SEA, SKY, LAKE, SEA, SKY, LAKE, SEA, LAKE, SEA, LAKE, SKY, SEA, LAKE, SKY, LAKE, SEA, SKY, LAKE];
const PLATE_OF: readonly Plate[] = [
  'sheet', 'arch', 'sheet', 'panels', 'oval', 'sheet', 'arch', 'panels',
  'oval', 'sheet', 'sheet', 'panels', 'oval', 'arch', 'arch', 'panels',
  'oval', 'sheet', 'arch', 'panels', 'sheet', 'oval', 'arch', 'oval',
];
const SEASON_OF = [0, 1, 5, 2, 3, 6, 4, 7, 2, 6, 4, 8, 1, 5, 3, 7, 0, 8, 6, 5, 0, 1, 2, 4];

/** Size tier 0..6: roughly one step per decade of bytes. */
export function tier(size: number): number {
  return clamp(Math.floor(dlog2(size + 1) / 3.3), 0, 6);
}

function windowAt(windows: Window[], u: number): Window | undefined {
  return windows.length ? windows[Math.min(windows.length - 1, Math.floor(u * windows.length))] : undefined;
}

/**
 * How varied each window's bytes are within the range its texture spans in this file, 0..1.
 * A texture whose windows are all alike reads 0.5 throughout.
 */
function ownRange(windows: Window[]): (w: Window | undefined) => number {
  const lo: Partial<Record<Texture, number>> = {};
  const hi: Partial<Record<Texture, number>> = {};
  for (const w of windows) {
    lo[w.texture] = Math.min(lo[w.texture] ?? 1, Math.floor(w.density / STEP) * STEP);
    hi[w.texture] = Math.max(hi[w.texture] ?? 0, Math.ceil(w.density / STEP) * STEP);
  }
  return (w) => {
    if (!w) return 0.5;
    const a = lo[w.texture]!;
    const b = hi[w.texture]!;
    return b - a > 1.5 * STEP ? clamp((w.density - a) / (b - a), 0, 1) : 0.5;
  };
}

function smooth(values: number[], radius: number): number[] {
  if (radius < 1) return values.slice();
  return values.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(values.length - 1, i + radius); j++) {
      sum += values[j];
      n++;
    }
    return sum / n;
  });
}

export function buildScene(bytes: Uint8Array, profile: FileProfile): Scene {
  const { windows } = profile;
  const t = tier(profile.size);
  // The kind of file only, so neither an edit nor a few bytes more reshuffle the sky.
  const kin = character(bytes, profile);
  const seed = kin.kind;
  const rng = new Rng(seed);
  const d = dials(profile);
  const tod = TOD[kin.lead];
  const rise = ownRange(windows);
  const horizon = Math.round(H * HORIZON_OF[kin.slot]);
  // Everything above the horizon keeps its proportions under a higher or lower sky.
  const sky = horizon / (H * LAKE);
  const lift = sky * (0.92 + 0.18 * d.v);
  const waterline = Math.round(H * 0.865);
  const xs = Array.from({ length: N + 1 }, (_, i) => (i * W) / N);

  // Relief of the file along the canvas, and how it varies within each texture.
  const at = (i: number) => windowAt(windows, Math.min(0.9999, i / N));
  const reliefs = xs.map((_, i) => {
    const w = at(i);
    return w ? RELIEF[w.texture] * (0.55 + 0.45 * rise(w)) : 0;
  });
  const swell = xs.map((_, i) => {
    const w = at(i);
    return w && w.texture !== 'void' ? rise(w) - 0.5 : 0;
  });
  const textures = xs.map((_, i) => windowAt(windows, Math.min(0.9999, i / N))?.texture ?? 'void');

  const ridgeCount = [1, 1, 2, 2, 3, 3, 4][t];
  const heights = [0.27, 0.2, 0.14, 0.09];
  const ridges: Ridge[] = [];
  for (let k = 0; k < ridgeCount; k++) {
    const curve = smooth(reliefs, [26, 14, 8, 4][k]);
    const own = smooth(swell, [9, 6, 4, 3][k]);
    const freq = [2.2, 3.4, 5, 7][k];
    const top = xs.map((_, i) => {
      const u = i / N;
      const base = fbm(u * freq, seed + 101 * k, 3 + k);
      const r = curve[i];
      const jag = fbm(u * freq * 4, seed + 977 * k, 3) * r;
      return horizon - H * heights[k] * lift * Math.max(0.08, 0.3 + 0.42 * base + 0.38 * r + 0.18 * jag + 0.7 * own[i]);
    });
    ridges.push({ top, depth: k });
  }

  // Islands: each sample rises by its texture, softened so shores slope.
  const rawLand = xs.map((_, i) => {
    const w = windowAt(windows, Math.min(0.9999, i / N));
    if (!w || w.texture === 'void') return 0;
    const rough = w.texture === 'dense' ? 0.09 * w.density * fbm((i / N) * 18, seed + 7, 3) : 0.01 * fbm((i / N) * 30, seed + 9, 2);
    return H * (LAND[w.texture] * (0.5 + rise(w)) + rough);
  });
  const land = smooth(rawLand, 3).map((h) => (h < 3 ? horizon : horizon - h));

  // Trees by how the text is written: pines for Chinese, Japanese and Korean and for short
  // lines such as verse and code, round crowns for prose; one tree in five is of the other kind.
  const info = profile.textInfo;
  const pines = info ? info.cjk >= 0.3 || (info.lines > 0 && profile.size / info.lines <= 48) : false;
  const features: Feature[] = [];
  const boats: Feature[] = [];
  let lastX = -Infinity;
  windows.forEach((w, i) => {
    const x = ((i + 0.5) / windows.length) * W;
    const ground = land[Math.round((x / W) * N)];
    const wseed = mix(seed, i, w.mode);
    if (w.texture === 'void') {
      // Any byte that breaks a uniform run is a boat on the water.
      if (w.modeShare < 1 && boats.length < 12) {
        boats.push({ kind: 'boat', x, y: horizon + H * (0.035 + 0.05 * ((i * 7) % 5) / 4), size: 26 + (w.mode % 3) * 6, seed: wseed });
      }
      return;
    }
    if (ground >= horizon - 2) return;
    const spacing = w.texture === 'structured' ? 26 : w.texture === 'text' ? 11 : 32;
    if (x - lastX < spacing) return;
    lastX = x;
    if (w.texture === 'text') {
      const other = Math.round(w.density * 997) % 5 === 0;
      features.push({ kind: pines !== other ? 'pine' : 'tree', x, y: ground, size: 18 + 26 * w.text * rise(w), seed: wseed });
    } else if (w.texture === 'structured') {
      features.push({ kind: w.mode > 200 ? 'tower' : 'house', x, y: ground, size: 18 + (w.mode % 5) * 3, seed: wseed });
    } else if (w.texture === 'sparse') {
      features.push({ kind: 'reed', x, y: ground, size: 14 + (w.mode % 4) * 3, seed: wseed });
    }
  });

  // The sun stands over the largest stretch of the file's highest ground; a file that is all one
  // texture keeps it at a fixed place.
  let high = profile.sections[0];
  for (const s of profile.sections) {
    if (RELIEF[s.texture] > RELIEF[high.texture] || (s.texture === high.texture && s.end - s.start > high.end - high.start)) high = s;
  }
  const level = !high || profile.sections.every((s) => s.texture === high.texture);
  const sunU = level ? 0.7 : 0.18 + (0.64 * (high.start + high.end)) / 2 / profile.size;
  const sun = {
    x: W * sunU,
    y: sky * H * ((tod === 'day' ? 0.17 : tod === 'night' ? 0.2 : 0.3) + 0.16 * (d.t - 0.5)),
    r: (48 + 7 * t) * (0.8 + 0.5 * d.l),
  };

  const stars: Scene['stars'] = [];
  if (tod === 'night' || tod === 'dusk') {
    const count = tod === 'night' ? 30 + 16 * t : 10 + 5 * t;
    for (let i = 0; i < count; i++) {
      stars.push({ x: rng.range(0, W), y: rng.range(0, horizon - H * 0.2) * smoothstep(rng.float() + 0.2), r: rng.pick([1, 1, 1.5, 2, 2.6]) });
    }
  }
  const clouds: Scene['clouds'] = [];
  if (tod === 'day' || tod === 'dawn') {
    const count = 2 + Math.floor(t / 2);
    for (let i = 0; i < count; i++) clouds.push({ x: rng.range(0.05, 0.85) * W, y: rng.range(0.08, 0.36) * H * sky, w: rng.range(160, 340) });
  }

  // A low bank that rises gently toward the corner away from the sun.
  const bank = sun.x > W / 2 ? (i: number) => i / N : (i: number) => 1 - i / N;
  const shore = xs.map((_, i) => waterline + H * 0.025 * fbm((i / N) * 6, seed + 31, 3) - H * 0.03 * smoothstep((0.3 - bank(i)) / 0.3));

  const bands: [number, number] = [horizon * (0.24 + 0.3 * d.t), horizon * (0.6 + 0.22 * d.l)];
  return { tod, season: SEASON_OF[kin.slot], plate: PLATE_OF[kin.slot], bands, tier: t, seed, horizon, waterline, sun, stars, clouds, ridges, land, features, boats, shore, textures };
}
