/**
 * Ambient: no melody in the usual sense. Short figures repeat on loops of different lengths,
 * so they keep meeting in new combinations over a slow, soft harmony, the way tape loops do.
 * The loops come from the file's first bytes; each bar's own bytes only colour the notes
 * that fall inside it.
 *
 * Ambient music has no introduction and no ending, only a fade in and a fade out: the pad and
 * the first loops rise out of silence over a bar or two, and at the end everything sinks back
 * under one long chord. The kind of file sets how slowly it all turns.
 *
 * It has no sections either. The harmony drifts round five chords, four bars each, so it never
 * lines up with anything eight bars long; and each voice swells and sinks on a slow wave of its
 * own length (the bells every thirteen bars, the voices every seventeen, the shimmer every
 * eleven), so the voices keep meeting in new combinations. The file moves the water line: where
 * it is busy more of each wave is heard, where it is empty only the crests.
 */

import { PI, clamp, dsin } from '../../../../core/dmath.ts';
import { L } from '../../../../core/lang.ts';
import { Rng, mix } from '../../../../core/rng.ts';
import { type BarContext, type FormInput, type Segment, type StyleDef, TEXTURE_LEVEL } from '../compose.ts';
import { comp, fadeIn, root, scale } from '../parts.ts';
import { METERS } from '../theory.ts';

interface Loop {
  /** Period in beats. */
  period: number;
  offset: number;
  /** Notes as [beat inside the loop, index into the pentatonic ladder, length in beats]. */
  notes: Array<[number, number, number]>;
}

const PERIODS = [5.5, 6.25, 7, 7.75, 8.5, 9.25, 10.75, 11.5, 13, 14.25];

/** The loops of one voice, derived once from the header. */
function loopsOf(seed: Uint8Array, voice: number): Loop[] {
  const rng = new Rng(mix(seed[voice * 3], seed[voice * 3 + 1], seed[voice * 3 + 2], voice));
  const count = 2;
  const loops: Loop[] = [];
  for (let k = 0; k < count; k++) {
    const period = PERIODS[(seed[voice * 4 + k] + k * 3 + voice) % PERIODS.length];
    const size = 1 + rng.int(3);
    const notes: Array<[number, number, number]> = [];
    let at = 0;
    let degree = rng.int(5);
    for (let i = 0; i < size; i++) {
      notes.push([at, degree, 2 + rng.int(3)]);
      at += 0.75 + rng.int(4) * 0.5;
      degree += rng.pick([-2, -1, 1, 2, 3]);
    }
    loops.push({ period, offset: rng.int(8) * 0.5, notes });
  }
  return loops;
}

/** Play every loop event that starts inside this bar. */
function loops(voice: number, low: number, high: number, vel: number) {
  return (ctx: BarContext): void => {
    if (ctx.final) return;
    const state = ctx.state as { loops?: Loop[] };
    state.loops ??= loopsOf(ctx.seed, voice);
    const ladder = scale(ctx, low, high, true);
    const start = ctx.time;
    const end = ctx.time + ctx.steps / 4;
    const rng = new Rng(mix(ctx.region?.hash ?? 0, voice, ctx.index));
    let marked = false;
    for (const loop of state.loops) {
      const first = Math.ceil((start - loop.offset - loop.notes[loop.notes.length - 1][0]) / loop.period);
      for (let k = Math.max(0, first); ; k++) {
        const base = loop.offset + k * loop.period;
        if (base >= end) break;
        for (const [at, degree, len] of loop.notes) {
          const t = base + at;
          if (t < start || t >= end) continue;
          // This bar's bytes may lift a note an octave or leave it out.
          const roll = ctx.region && ctx.region.odd > 0 ? rng.float() : 1;
          if (roll < 0.3) marked = true;
          if (roll < 0.12) continue;
          const lift = roll < 0.3 ? 5 : 0;
          const idx = Math.max(0, Math.min(ladder.length - 1, degree + 4 + lift));
          ctx.emit((t - start) * 4, len * 4, ladder[idx], vel * (0.75 + 0.25 * rng.float()));
        }
      }
    }
    // Where the bytes differ and no loop note showed it, the first voice adds one note of its own.
    if (voice === 0 && !marked && ctx.region && ctx.region.odd > 0) {
      ctx.emit(2 * rng.int(ctx.steps / 2), 8, ladder[Math.min(ladder.length - 1, 4 + rng.int(8))], vel * 0.8);
    }
  };
}

/**
 * How much of a voice is heard at a step of this bar, 0..1: a wave `period` bars long that
 * starts where the file's first bytes put it, raised where the file is busy and lowered where
 * it is empty.
 */
function presence(ctx: BarContext, period: number, voice: number, step: number): number {
  const turn = (ctx.index + step / ctx.steps) / period + ctx.seed[20 + voice] / 256;
  return clamp(0.5 + 0.5 * dsin(2 * PI * turn) + (TEXTURE_LEVEL[ctx.texture] - 2) * 0.12, 0, 1);
}

/** Play a voice on its wave: silent while less than `floor` of it would be heard, and never at full strength in a trough. */
function swelling(play: (ctx: BarContext) => void, period: number, voice: number, floor: number): (ctx: BarContext) => void {
  return (ctx) => play({
    ...ctx,
    emit: (step, len, pitch, vel, slide) => {
      const heard = presence(ctx, period, voice, step);
      if (heard >= floor) ctx.emit(step, len, pitch, vel * (0.5 + 0.5 * heard), slide);
    },
  });
}

/** Five chords, four bars each, round and round. */
const DRIFTS = [['I9', 'vi7', 'IV9', 'I9', 'V'], ['I9', 'IV9', 'vi7', 'ii7', 'IV9'], ['IV9', 'I9', 'vi7', 'IV9', 'Isus2']];

function drift({ slots, seed }: FormInput): Segment[] {
  const cycle = DRIFTS[seed[30] % DRIFTS.length];
  return slots.map((_, i) => {
    const [a, b] = [cycle[(2 * i) % 5], cycle[(2 * i + 1) % 5]];
    // One unbroken stretch: every voice may sound throughout, and its own wave decides when.
    return { bars: 8, role: 'A', section: 'drift', label: L('漂移', 'Drift'), join: i > 0, energy: 4, chords: [a, a, a, a, b, b, b, b] };
  });
}

const pad = (ctx: BarContext) => (ctx.final || ctx.bar % 2 === 0) && comp(ctx, [[0, ctx.steps * 2, 0.7]], 52, 74);
const pianoLoops = loops(0, 55, 88, 0.55);
const bellLoops = loops(1, 67, 96, 0.5);

export const ambient: StyleDef = {
  id: 'ambient',
  name: L('氛围', 'Ambient'),
  meter: METERS['4/4'],
  tempo: [54, 72],
  modes: ['lydian', 'major', 'mixolydian', 'dorian'],
  swing: 0,
  humanize: 0,
  phrase: 8,
  // A fade-in of two bars (one in the shortest piece), starting from more than half strength.
  opening: (info) => ({ bars: Math.min(2, info.cap), label: L('渐入', 'Fade in') }),
  form: drift,
  closing: { restate: 2, cadence: ['IV9', 'IV9'], last: 'I9', fade: true, label: L('渐出', 'Fade out') },
  progressions: {
    main: ['I9 I9 IV9 IV9 I9 I9 vi7 vi7', 'I9 I9 vi7 vi7 IV9 IV9 I9 I9', 'IV9 IV9 I9 I9 vi7 vi7 V V', 'vi7 vi7 IV9 IV9 I9 I9 V V'],
    contrast: ['IV9 IV9 vi7 vi7 IV9 IV9 V V', 'ii7 ii7 IV9 IV9 vi7 vi7 Isus2 Isus2'],
  },
  melody: { kind: 'none' },
  reverb: { size: 0.95, damp: 0.3 },
  echo: { beats: 1.5, feedback: 0.45 },
  master: { lowpass: 9000 },
  layers: [
    {
      name: L('铺底', 'Pad'), from: 0, gain: 0.2, pan: 0, reverb: 0.65, echo: 0,
      patch: { wave: 'supersaw', detune: 16, cutoff: 950, filterEnv: 0.5, filterDecay: 2, attack: 1.6, decay: 2, sustain: 0.85, release: 3, gm: 89 },
      // One swell every two bars, as long as the harmony holds.
      play: pad,
      // In the fade-in each swell stops where the body's first one begins.
      intro: fadeIn((ctx) => ctx.bar % 2 === 0 && comp(ctx, [[0, ctx.steps * Math.min(2, ctx.bars - ctx.bar), 0.7]], 52, 74), 0.6),
    },
    {
      name: L('钢琴回环', 'Piano loops'), from: 0, gain: 0.42, pan: -0.2, reverb: 0.55, echo: 0.35,
      patch: { wave: 'piano', brightness: 0.35, release: 1.2, sampled: 'piano', gm: 0 },
      play: swelling(pianoLoops, 9, 0, 0),
      intro: fadeIn(pianoLoops, 0.55),
    },
    {
      name: L('钟声回环', 'Bell loops'), from: 1, gain: 0.26, pan: 0.3, reverb: 0.6, echo: 0.45,
      patch: { wave: 'modal', partials: [[1, 1, 1], [2.76, 0.4, 2.5], [5.4, 0.2, 4], [8.93, 0.08, 6]], decay: 2.6, click: 0.04, brightness: 0.4, release: 1, gm: 14 },
      play: swelling(bellLoops, 13, 1, 0.3),
      intro: fadeIn(bellLoops, 0.45),
    },
    {
      name: L('低音', 'Drone'), from: 2, gain: 0.36, pan: 0, reverb: 0.2, echo: 0,
      patch: { wave: 'sine', attack: 1.2, decay: 2, sustain: 0.9, release: 2.5, gm: 89 },
      play: swelling((ctx) => ctx.bar % 2 === 0 && ctx.emit(0, ctx.steps * 2, root(ctx, 0, 33), 0.8), 23, 4, 0),
    },
    {
      name: L('人声回环', 'Voice loops'), from: 3, gain: 0.22, pan: 0.1, reverb: 0.7, echo: 0.2,
      patch: { wave: 'flute', breath: 0.12, attack: 0.6, decay: 1, sustain: 0.85, release: 1.6, cutoff: 1800, vibrato: 0.08, vibratoDelay: 0.6, vibratoRate: 4.2, gm: 52 },
      play: swelling(loops(2, 50, 74, 0.5), 17, 2, 0.4),
    },
    {
      name: L('高处', 'Shimmer'), from: 4, gain: 0.14, pan: -0.35, reverb: 0.8, echo: 0.5,
      patch: { wave: 'modal', partials: [[1, 1, 1], [3, 0.2, 3]], decay: 3, click: 0, brightness: 0.3, release: 1.4, gm: 88 },
      play: swelling(loops(3, 79, 100, 0.4), 11, 3, 0.5),
    },
  ],
};
