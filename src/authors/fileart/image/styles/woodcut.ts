/**
 * 版画: flat inks on cream paper, carved lines, a slightly wavering cut. The hour of the scene
 * picks the inks; its season, from the file's format, pulls them all a little toward one hue,
 * and the format also picks the cut of the plate the scene is printed from.
 */

import { r1 } from '../../../../core/dmath.ts';
import { Rng } from '../../../../core/rng.ts';
import { type Pt, closed, grainFilter, open, runs, svgDocument, sx, under } from '../draw.ts';
import { blend } from '../palette.ts';
import { type Feature, H, type Scene, type Tod, W } from '../scene.ts';

interface Inks {
  paper: string; ink: string; sky: [string, string, string]; sun: string; star: string;
  ridges: [string, string, string, string]; land: string; carve: string; water: string;
  foam: string; reflect: string; shore: string; accent: string; light: string; cloud: string;
}

const INKS: Record<Tod, Inks> = {
  night: {
    paper: '#ece2cb', ink: '#16242b', sky: ['#101b23', '#162731', '#1f3640'], sun: '#e4673f', star: '#e9dcb8',
    ridges: ['#4a6b71', '#3a5961', '#2d4952', '#213a43'], land: '#13232a', carve: '#4a6d72', water: '#22424a',
    foam: '#d9cfb3', reflect: '#1a343b', shore: '#0f1b20', accent: '#d9573a', light: '#f2c56b', cloud: '#2e4a55',
  },
  dusk: {
    paper: '#efe3cf', ink: '#2a2235', sky: ['#3d2c4a', '#8a4b5c', '#e0896a'], sun: '#f4c27a', star: '#f6e3c4',
    ridges: ['#7a5a78', '#5e4663', '#47374f', '#352b3f'], land: '#2a2235', carve: '#8a6c86', water: '#4a3d5c',
    foam: '#f2c9a0', reflect: '#3a3049', shore: '#1e1826', accent: '#e0896a', light: '#f7d08a', cloud: '#a8606a',
  },
  day: {
    paper: '#f1ead8', ink: '#1f3a38', sky: ['#a9cfcb', '#c3dfd9', '#e0ece0'], sun: '#e2603b', star: '#ffffff',
    ridges: ['#9bbfb9', '#7aa5a0', '#5b8a86', '#3f6e6b'], land: '#2f5450', carve: '#9cc4bc', water: '#5f9a9a',
    foam: '#e9f1e7', reflect: '#4c8584', shore: '#1f3a38', accent: '#c8492c', light: '#f4d27a', cloud: '#f7f3e8',
  },
  dawn: {
    paper: '#f3e7d3', ink: '#2f2230', sky: ['#e9a58c', '#f2c4a2', '#f8dfbd'], sun: '#e0563c', star: '#fff3e0',
    ridges: ['#c58f8a', '#a8737a', '#865c6a', '#674a5b'], land: '#4a3646', carve: '#c99a92', water: '#c48d86',
    foam: '#fbe8d2', reflect: '#a9767a', shore: '#2f2230', accent: '#d4503a', light: '#ffd98c', cloud: '#fbeee0',
  },
};

/**
 * The hue each season pulls the inks toward, and how far: as carved, spring, autumn, winter,
 * then rose, deep blue, gold, violet and teal weather.
 */
const SEASONS: ReadonlyArray<readonly [string, number]> = [
  ['#000000', 0], ['#6fa35c', 0.2], ['#c96a2b', 0.22], ['#cfdde8', 0.28], ['#d8587c', 0.2],
  ['#24468c', 0.22], ['#e3b23c', 0.2], ['#7b4fa6', 0.2], ['#1f9a8c', 0.2],
];

function seasoned(inks: Inks, season: number): Inks {
  const [hue, far] = SEASONS[season];
  if (!far) return inks;
  const out = {} as Record<string, string | string[]>;
  for (const [key, value] of Object.entries(inks) as Array<[string, string | string[]]>) {
    const k = key === 'paper' ? far / 2 : far;
    out[key] = typeof value === 'string' ? blend(value, hue, k) : value.map((v) => blend(v, hue, k));
  }
  return out as unknown as Inks;
}

const M = 60;

function carvedLines(top: readonly number[], floor: number, offsets: number[], color: string, rng: Rng, width = 1.6, opacity = 1): string {
  let out = '';
  for (const d of offsets) {
    let pts: Pt[] = [];
    const flush = () => {
      if (pts.length > 3) out += `<path d="${open(pts)}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${width}" fill="none" stroke-linecap="round"/>`;
      pts = [];
    };
    for (let i = 0; i < top.length; i++) {
      const y = top[i] + d;
      // Gaps where the gouge lifted, and nothing below the base of the form.
      if (y > floor - 4 || rng.chance(0.035)) flush();
      else pts.push([sx(i), y]);
    }
    flush();
  }
  return out;
}

function feature(f: Feature, c: Inks, night: boolean): string {
  const { x, y, size: s } = f;
  const rng = new Rng(f.seed);
  switch (f.kind) {
    case 'pine': {
      const w = s * 0.42;
      const tiers = [0, 0.32, 0.6].map((k) => {
        const top = y - s * (1 - k * 0.55) - 4;
        const base = y - s * (0.42 - k * 0.42) * 0.9;
        const hw = w * (1 - k * 0.3);
        return `M${r1(x)} ${r1(top)}L${r1(x + hw)} ${r1(base)}L${r1(x - hw)} ${r1(base)}Z`;
      }).join('');
      return `<path d="${tiers}" fill="${c.land}"/><path d="M${r1(x)} ${r1(y - s * 0.9)}V${r1(y)}" stroke="${c.carve}" stroke-width="1.2"/>`;
    }
    case 'tree': {
      const r = s * 0.36;
      const cy = y - s * 0.62;
      return `<path d="M${r1(x)} ${r1(y)}V${r1(cy)}" stroke="${c.land}" stroke-width="3"/><circle cx="${r1(x)}" cy="${r1(cy)}" r="${r1(r)}" fill="${c.land}"/><path d="M${r1(x - r * 0.6)} ${r1(cy)}a${r1(r * 0.6)} ${r1(r * 0.6)} 0 0 1 ${r1(r * 0.6)} ${r1(-r * 0.6)}" stroke="${c.carve}" stroke-width="1.3" fill="none"/>`;
    }
    case 'house': {
      const w = s * 0.9;
      const h = s * 0.62;
      const roof = rng.chance(0.5) ? c.accent : c.ink;
      return `<rect x="${r1(x - w / 2)}" y="${r1(y - h)}" width="${r1(w)}" height="${r1(h + 2)}" fill="${c.foam}"/><path d="M${r1(x - w / 2 - 3)} ${r1(y - h)}L${r1(x)} ${r1(y - h - s * 0.45)}L${r1(x + w / 2 + 3)} ${r1(y - h)}Z" fill="${roof}"/><rect x="${r1(x - s * 0.12)}" y="${r1(y - h * 0.62)}" width="${r1(s * 0.22)}" height="${r1(s * 0.22)}" fill="${night ? c.light : c.land}"/>`;
    }
    case 'tower': {
      const w = s * 0.42;
      const h = s * 2.2;
      return `<path d="M${r1(x - w / 2)} ${r1(y)}L${r1(x - w / 3)} ${r1(y - h)}H${r1(x + w / 3)}L${r1(x + w / 2)} ${r1(y)}Z" fill="${c.foam}"/><rect x="${r1(x - w / 2)}" y="${r1(y - h * 0.55)}" width="${r1(w)}" height="${r1(h * 0.12)}" fill="${c.accent}"/><rect x="${r1(x - w / 3)}" y="${r1(y - h - s * 0.3)}" width="${r1((w * 2) / 3)}" height="${r1(s * 0.3)}" fill="${night ? c.light : c.ink}"/><path d="M${r1(x - w / 2)} ${r1(y - h - s * 0.3)}L${r1(x)} ${r1(y - h - s * 0.6)}L${r1(x + w / 2)} ${r1(y - h - s * 0.3)}Z" fill="${c.accent}"/>`;
    }
    case 'reed': {
      let d = '';
      for (let k = 0; k < 4; k++) {
        const dx = (k - 1.5) * 3;
        d += `M${r1(x + dx)} ${r1(y)}q${r1(dx * 0.6)} ${r1(-s * 0.5)} ${r1(dx * 1.4 + rng.range(-2, 2))} ${r1(-s * (0.7 + rng.float() * 0.4))}`;
      }
      return `<path d="${d}" stroke="${c.land}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    }
    case 'boat': {
      const w = s;
      const sail = rng.chance(0.5) ? c.foam : c.accent;
      return `<path d="M${r1(x - w / 2)} ${r1(y - 5)}H${r1(x + w / 2)}L${r1(x + w / 3)} ${r1(y + 3)}H${r1(x - w / 3)}Z" fill="${c.shore}"/><path d="M${r1(x - 1)} ${r1(y - 6)}V${r1(y - w * 1.05)}L${r1(x - w * 0.45)} ${r1(y - 7)}Z" fill="${sail}"/><path d="M${r1(x + 1)} ${r1(y - w * 0.8)}L${r1(x + w * 0.32)} ${r1(y - 7)}H${r1(x + 1)}Z" fill="${c.foam}"/>`;
    }
  }
}

export function woodcut(scene: Scene): string {
  const c = seasoned(INKS[scene.tod], scene.season);
  const rng = new Rng(scene.seed);
  const { horizon, waterline } = scene;
  const night = scene.tod === 'night' || scene.tod === 'dusk';
  let body = '';

  // Sky in three cut bands, with carved streaks thickening toward the horizon.
  const [b1, b2] = scene.bands;
  body += `<rect width="${W}" height="${horizon + 2}" fill="${c.sky[0]}"/><rect y="${r1(b1)}" width="${W}" height="${r1(horizon - b1 + 2)}" fill="${c.sky[1]}"/><rect y="${r1(b2)}" width="${W}" height="${r1(horizon - b2 + 2)}" fill="${c.sky[2]}"/>`;
  let streaks = '';
  for (let y = M + 30; y < horizon - 30; y += 15 + rng.int(9)) {
    let x = M + rng.range(-40, 60);
    while (x < W - M) {
      const len = rng.range(60, 260) * (0.6 + y / horizon);
      if (rng.chance(0.55)) streaks += `M${r1(x)} ${r1(y)}h${r1(len)}`;
      x += len + rng.range(30, 160);
    }
  }
  body += `<path d="${streaks}" stroke="${c.paper}" stroke-opacity="${night ? 0.13 : 0.35}" stroke-width="1.6"/>`;

  for (const s of scene.stars) {
    body += s.r > 1.8
      ? `<path d="M${r1(s.x - s.r * 2)} ${r1(s.y)}h${r1(s.r * 4)}M${r1(s.x)} ${r1(s.y - s.r * 2)}v${r1(s.r * 4)}" stroke="${c.star}" stroke-width="1.2"/>`
      : `<circle cx="${r1(s.x)}" cy="${r1(s.y)}" r="${r1(s.r)}" fill="${c.star}"/>`;
  }

  const { x: sxp, y: syp, r } = scene.sun;
  body += `<circle cx="${r1(sxp)}" cy="${r1(syp)}" r="${r1(r * 1.35)}" fill="none" stroke="${c.sun}" stroke-opacity="0.35" stroke-width="2"/><circle cx="${r1(sxp)}" cy="${r1(syp)}" r="${r1(r)}" fill="${c.sun}"/>`;
  for (const [k, h] of [[0.18, 6], [0.42, 5], [0.63, 3.5]] as const) {
    body += `<rect x="${r1(sxp - r - 4)}" y="${r1(syp + r * k)}" width="${r1(2 * r + 8)}" height="${h}" fill="${c.sky[1]}"/>`;
  }

  for (const cl of scene.clouds) {
    body += `<rect x="${r1(cl.x)}" y="${r1(cl.y)}" width="${r1(cl.w)}" height="22" rx="11" fill="${c.cloud}"/><rect x="${r1(cl.x + cl.w * 0.22)}" y="${r1(cl.y - 14)}" width="${r1(cl.w * 0.5)}" height="20" rx="10" fill="${c.cloud}"/><path d="M${r1(cl.x + 16)} ${r1(cl.y + 12)}h${r1(cl.w * 0.55)}" stroke="${c.sky[0]}" stroke-opacity="0.3" stroke-width="1.5"/>`;
  }

  const tone = (k: number) => c.ridges[4 - scene.ridges.length + k];
  for (const ridge of scene.ridges) {
    body += `<path d="${closed(under(ridge.top, horizon + 2))}" fill="${tone(ridge.depth)}"/>`;
    body += carvedLines(ridge.top, horizon, [10, 24, 42], c.paper, rng.fork(ridge.depth), 1.3, 0.22);
  }

  // Water, reflections and the glitter path under the sun.
  body += `<rect y="${horizon}" width="${W}" height="${H - horizon}" fill="${c.water}"/>`;
  for (const [a, b] of runs(scene.land, horizon)) {
    const mirrored: Pt[] = [[sx(a), horizon]];
    for (let i = a; i <= b; i++) mirrored.push([sx(i), horizon + (horizon - scene.land[i]) * 0.7]);
    mirrored.push([sx(b), horizon]);
    body += `<path d="${closed(mirrored)}" fill="${c.reflect}"/>`;
  }
  let glitter = '';
  for (let y = horizon + 8, k = 0; y < waterline - 6; y += 9 + k * 0.6, k++) {
    const len = Math.max(6, r * 1.3 - k * 3) * rng.range(0.6, 1.2);
    glitter += `M${r1(sxp - len / 2 + rng.range(-8, 8))} ${r1(y)}h${r1(len)}`;
  }
  body += `<path d="${glitter}" stroke="${c.sun}" stroke-width="3" stroke-opacity="0.8"/>`;
  let waves = '';
  const rows = 14 + scene.tier * 3;
  for (let k = 0; k < rows; k++) {
    const y = horizon + 10 + ((waterline - horizon) * (k + rng.float() * 0.5)) / rows;
    for (let n = 0; n < 3 + scene.tier; n++) {
      const x = rng.range(M - 30, W - M);
      const len = rng.range(18, 70) * (0.6 + (y - horizon) / (waterline - horizon));
      waves += `M${r1(x)} ${r1(y)}q${r1(len / 2)} -3 ${r1(len)} 0`;
    }
  }
  body += `<path d="${waves}" stroke="${c.foam}" stroke-opacity="0.5" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;

  for (const [a, b] of runs(scene.land, horizon)) {
    body += `<path d="${closed(under(scene.land, horizon + 3, a, b))}" fill="${c.land}"/>`;
  }
  body += carvedLines(scene.land, horizon, [6, 13], c.carve, rng.fork(77), 1.2);
  for (const f of scene.features) body += feature(f, c, night);
  for (const f of scene.boats) body += feature(f, c, night);

  // Foreground shore with grass blades.
  body += `<path d="${closed(under(scene.shore, H + 2))}" fill="${c.shore}"/>`;
  let grass = '';
  for (let k = 0, n = 40 + 10 * scene.tier; k < n; k++) {
    const i = rng.int(scene.shore.length);
    const x = sx(i) + rng.range(-3, 3);
    const y = scene.shore[i] + 3;
    const h = rng.range(10, 38);
    grass += `M${r1(x - 2.5)} ${r1(y)}L${r1(x + rng.range(-6, 6))} ${r1(y - h)}L${r1(x + 2.5)} ${r1(y)}Z`;
  }
  body += `<path d="${grass}" fill="${c.shore}"/>`;

  // The plate: its outline clips the print and is drawn round it.
  const pw = W - 2 * M;
  const ph = H - 2 * M;
  let plate = `M${M} ${M}h${pw}v${ph}h${-pw}Z`;
  if (scene.plate === 'arch') plate = `M${M} ${H - M}V${M + pw / 2}a${pw / 2} ${pw / 2} 0 0 1 ${pw} 0V${H - M}Z`;
  else if (scene.plate === 'oval') plate = `M${M} ${H / 2}a${pw / 2} ${ph / 2} 0 1 0 ${pw} 0a${pw / 2} ${ph / 2} 0 1 0 ${-pw} 0Z`;
  else if (scene.plate === 'panels') {
    const gap = 24;
    const w = (pw - 2 * gap) / 3;
    plate = [0, 1, 2].map((k) => `M${r1(M + k * (w + gap))} ${M}h${r1(w)}v${ph}h${r1(-w)}Z`).join('');
  }
  const defs = `<clipPath id="plate"><path d="${plate}"/></clipPath><filter id="cut"><feTurbulence baseFrequency="0.035" numOctaves="2" seed="${scene.seed % 997}"/><feDisplacementMap in="SourceGraphic" scale="3.5"/></filter>${grainFilter('grain', c.paper, scene.seed, 0.45)}`;
  const doc = `<rect width="${W}" height="${H}" fill="${c.paper}"/><g clip-path="url(#plate)"><g filter="url(#cut)">${body}</g></g><path d="${plate}" fill="none" stroke="${c.ink}" stroke-width="3"/><rect width="${W}" height="${H}" filter="url(#grain)"/>`;
  return svgDocument(defs, doc);
}
