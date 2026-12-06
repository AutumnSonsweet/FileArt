/**
 * Minimalism: one cell of notes on two marimbas. The second marimba slips one sixteenth ahead
 * every four bars, so the same notes keep forming new patterns against the first, while pulsing
 * chords swell and fade and the harmony moves only every two bars. The file is a process, and
 * so is the piece.
 *
 * The kind of file picks the cell: twelve notes in 3/4, or sixteen in 4/4, faster. The piece
 * begins as such pieces do, with the process itself: one marimba alone, a few notes of the cell,
 * then a note more each bar until the pattern is whole and the second marimba joins. It ends
 * the same way backwards, notes falling out until one is left.
 *
 * In between there are no sections that come back, only a process that goes one way. The
 * harmony walks once along a chain of chords, rocking between each chord and the next, and
 * never returns to a pair it has left; a longer piece goes round the chain again in sevenths,
 * and then in sevenths over a new bass. Notes are only ever added to the pattern and
 * instruments only ever join. Where the file is busy the next step comes sooner, and each time
 * the file moves into another section one note of the cell itself is exchanged, for good.
 */

import { PI, dsin } from '../../../../core/dmath.ts';
import { L } from '../../../../core/lang.ts';
import { Rng, mix } from '../../../../core/rng.ts';
import type { BarContext, Character, FormInput, Segment, StyleDef } from '../compose.ts';
import { level, turns } from '../form.ts';
import { comp, root, scale, through } from '../parts.ts';
import { METERS, type Mode, mod } from '../theory.ts';

interface Cell {
  /** Scale steps above the chord root, one per sixteenth; -1 is a rest. */
  notes: number[];
  /** The order in which positions join as the music grows. */
  order: number[];
}

/** The cell after `changes` of its notes have been exchanged, one for each time the file moved on. */
function cellOf(seed: Uint8Array, size: number, changes: number): Cell {
  const rng = new Rng(mix(seed[24], seed[25], seed[26], seed[27]));
  const notes: number[] = [];
  for (let i = 0; i < size; i++) {
    // Chord tones on the eighths, passing tones between them.
    notes.push(i === 0 ? 0 : i % 2 === 0 ? rng.pick([0, 2, 4, 7]) : rng.chance(0.15) ? -1 : rng.pick([1, 2, 3, 4, 5]));
  }
  const rest: number[] = [];
  for (let i = 1; i < size; i++) rest.push(i);
  const order = [0, ...rng.shuffle(rest)];
  const swap = new Rng(mix(seed[24], seed[25], 0xce11));
  for (let k = 0; k < changes; k++) {
    // One of the notes that always sound, and never the note it already was: every exchange is heard.
    const at = order[1 + swap.int(5)];
    notes[at] = swap.pick((at % 2 === 0 ? [0, 2, 4, 7] : [1, 2, 3, 4, 5]).filter((d) => d !== notes[at]));
  }
  return { notes, order };
}

/** The cell as it stands at this point of the piece; the ending keeps the last one. */
function cell(ctx: BarContext): Cell {
  const state = ctx.state as { cells?: Map<number, Cell>; changes?: number };
  const changes = ctx.body < 0 ? state.changes ?? 0 : ctx.stage;
  state.changes = changes;
  const cells = (state.cells ??= new Map());
  let c = cells.get(changes);
  if (!c) cells.set(changes, (c = cellOf(ctx.seed, ctx.steps, changes)));
  return c;
}

/** Pitches of the cell over the current chord, inside [low, high]. */
function realize(ctx: BarContext, c: Cell, step: number, low: number): Array<number | null> {
  const ladder = scale(ctx, low, low + 30);
  const chord = ctx.chordAt(step);
  const rootPc = mod(ctx.pitch(chord.root, chord), 12);
  const base = ladder.findIndex((p) => mod(p, 12) === rootPc);
  return c.notes.map((d) => (d < 0 ? null : ladder[Math.min(ladder.length - 1, base + d)]));
}

/** How many of the cell's positions sound in the body: the pattern fills in as the energy rises. */
function full(ctx: BarContext): number {
  return Math.round(([6, 8, 10, 11, 12][ctx.energy] * ctx.steps) / 12);
}

/**
 * The positions that sound in this bar. In the intro the pattern is built a note at a time; in
 * the outro it is taken apart again.
 */
function active(ctx: BarContext, c: Cell): Set<number> {
  let count = full(ctx);
  if (ctx.role === 'intro') count = Math.round(3 + (full(ctx) - 3) * through(ctx, ctx.steps));
  else if (ctx.role === 'outro') count = Math.round(full(ctx) - (full(ctx) - 2) * through(ctx, ctx.steps));
  const on = new Set(c.order.slice(0, Math.max(ctx.role === 'outro' ? 1 : 3, Math.min(ctx.steps, count))));
  if (ctx.role !== 'intro' && ctx.role !== 'outro' && ctx.region && ctx.region.odd > 0) {
    // A byte that differs from its neighbours adds or removes one sounding note in this bar only:
    // one of the next three to join, or one of the last three that did.
    const pick = ctx.region.hash >>> 1;
    const notes = c.order.filter((i) => c.notes[i] >= 0);
    const next = notes.filter((i) => !on.has(i)).slice(0, 3);
    const last = notes.filter((i) => on.has(i)).slice(-3);
    if (ctx.region.hash & 1 && next.length) on.add(next[pick % next.length]);
    else if (last.length > 1) on.delete(last[pick % last.length]);
  }
  return on;
}

function marimba(phase: (ctx: BarContext) => number, low: number, vel: number) {
  return (ctx: BarContext): void => {
    const c = cell(ctx);
    if (ctx.final) {
      const pitches = realize(ctx, c, 0, low).filter((p): p is number => p !== null);
      ctx.emit(0, ctx.steps, pitches[0], vel);
      return;
    }
    const pitches = realize(ctx, c, 0, low);
    const on = active(ctx, c);
    const shift = phase(ctx);
    const group = ctx.steps === 16 ? 4 : 3;
    for (let step = 0; step < ctx.steps; step++) {
      const i = (step + shift) % ctx.steps;
      const p = pitches[i];
      if (p === null || !on.has(i)) continue;
      ctx.emit(step, 1.5, p, vel * (step % group === 0 ? 1 : 0.82));
    }
  };
}

/** One sixteenth further ahead every four bars of the body; together again for the ending. */
const phasing = (ctx: BarContext) => (ctx.body < 0 ? 0 : Math.floor(ctx.body / 4) % ctx.steps);

/** Pulsing chords in eighths that swell over two bars and fade. */
function pulse(ctx: BarContext): void {
  if (ctx.final) return comp(ctx, [], 55, 72, 0.6);
  const rise = ctx.bar % 2 === 0;
  for (let step = 0; step < ctx.steps; step += 2) {
    const t = (step + (rise ? 0 : ctx.steps)) / (2 * ctx.steps);
    comp(ctx, [[step, 1.8, 0.3 + 0.45 * dsin(PI * t)]], 55, 72);
  }
}

const first = marimba(() => 0, 60, 0.75);
const second = marimba(phasing, 60, 0.7);

const CHARACTERS: Record<string, Character> = {
  phase: { name: L('相位', 'Phase'), meter: METERS['3/4'], tempo: [98, 116] },
  pulse: { name: L('脉冲', 'Pulse'), meter: METERS['4/4'], tempo: [112, 132] },
};

/* ------------------------------------------------------------------ form */

/** Chains of the six consonant chords of each mode, from the tonic outward. */
const CHAINS: Partial<Record<Mode, readonly string[]>> = {
  major: ['I vi IV ii V iii', 'I iii vi IV ii V', 'I IV ii vi iii V'],
  mixolydian: ['I vi IV ii VII v', 'I v VII IV ii vi', 'I IV VII v ii vi'],
  dorian: ['i VII IV ii v III', 'i III VII IV ii v', 'i IV VII III v ii'],
  minor: ['i VI iv VII III v', 'i III VI iv VII v', 'i iv VII III VI v'],
};

/** The chain a piece walks: once through in triads, again in sevenths, a third time in sevenths over their thirds. */
function chain(seed: Uint8Array, mode: Mode, laps: number): string[] {
  const chains = CHAINS[mode] ?? CHAINS.major!;
  const base = chains[seed[28] % chains.length].split(' ');
  return ['', '7', '76'].slice(0, laps).flatMap((suffix) => base.map((c) => c + suffix));
}

function process({ units: n, slots, seed, mode }: FormInput): Segment[] {
  const chords = chain(seed, mode, n <= 10 ? 1 : n <= 24 ? 2 : 3);
  const pairs = chords.length - 1;
  const out: Segment[] = [];
  let energy = 1;
  let changes = 0;
  let step = 0;
  let before = -1;
  for (let i = 0; i < n; i++) {
    const pair = Math.min(pairs - 1, Math.floor((i * pairs) / n));
    const [x, y] = [chords[pair], chords[pair + 1]];
    // Instruments join a quarter of the way at a time, a step sooner where the file is busy; none ever leaves.
    const joined = Math.max(energy, Math.min(4, 1 + Math.floor((4 * (i + 0.5)) / n) + (level(slots[i]) >= 3 ? 1 : 0)));
    if (turns(slots, i)) changes++;
    const moved = pair !== before || joined !== energy || turns(slots, i);
    if (moved) step++;
    [energy, before] = [joined, pair];
    out.push({ bars: 8, role: 'A', section: 'process', stage: changes, label: L(`第 ${step} 步`, `Step ${step}`), join: !moved, energy, chords: [x, x, y, y, x, x, y, y] });
  }
  return out;
}

export const minimal: StyleDef = {
  id: 'minimal',
  name: L('极简', 'Minimalism'),
  meter: METERS['3/4'],
  tempo: [98, 116],
  modes: ['major', 'mixolydian', 'dorian', 'minor'],
  swing: 0,
  humanize: 0,
  phrase: 8,
  characters: CHARACTERS,
  // Regular and packed data count in four; text, silence and mixed files turn in three.
  choose: (t) => (t.temper === 'structured' || t.temper === 'dense' || t.temper === 'plain' ? 'pulse' : 'phase'),
  // The build stays on the chain's first chord.
  opening: (info) => ({ bars: Math.min(4, info.cap), chords: Array<string>(4).fill(chain(info.seed, info.mode, 1)[0]) }),
  form: process,
  closing: (info) => ({ restate: 0, cadence: info.totalBars < 24 ? ['IV', 'V'] : ['IV', 'IV', 'V', 'V'], last: 'I' }),
  progressions: {
    main: ['vi vi IV IV I I V V', 'I I vi vi IV IV V V', 'ii ii IV IV vi vi I I', 'IV IV V V vi vi I I', 'I I iii iii IV IV ii ii'],
    contrast: ['iii iii vi vi IV IV V V', 'IV IV ii ii V V I I'],
  },
  melody: { kind: 'none' },
  reverb: { size: 0.55, damp: 0.5 },
  echo: { beats: 0.75, feedback: 0 },
  master: {},
  layers: [
    {
      name: L('马林巴 1', 'Marimba 1'), from: 0, gain: 0.48, pan: -0.35, reverb: 0.2, echo: 0,
      patch: { wave: 'modal', decay: 0.9, click: 0.2, brightness: 0.5, release: 0.2, sampled: 'marimba', gm: 12 },
      play: first,
      intro: first,
      outro: first,
    },
    {
      name: L('马林巴 2', 'Marimba 2'), from: 1, gain: 0.44, pan: 0.35, reverb: 0.2, echo: 0,
      patch: { wave: 'modal', decay: 0.9, click: 0.2, brightness: 0.55, release: 0.2, sampled: 'marimba', gm: 12 },
      play: second,
      // The second player comes in under the first for the last bar of a long build, in unison.
      intro: (ctx) => ctx.bars >= 3 && ctx.bar === ctx.bars - 1 && marimba(() => 0, 60, 0.4)(ctx),
      outro: second,
    },
    {
      name: L('脉冲和弦', 'Pulsing chords'), from: 2, gain: 0.22, pan: 0, reverb: 0.4, echo: 0,
      patch: { wave: 'organ', drawbars: [0, 6, 0, 5, 0, 2, 0, 0, 0], release: 0.08, gm: 19 },
      play: pulse,
    },
    {
      name: L('低音', 'Bass'), from: 2, gain: 0.4, pan: 0, reverb: 0.15, echo: 0,
      patch: { wave: 'modal', decay: 1.6, click: 0.1, brightness: 0.3, release: 0.4, sampled: 'marimba', gm: 12 },
      play: (ctx) => {
        ctx.emit(0, ctx.steps, root(ctx, 0, 36), 0.8);
        if (ctx.energy >= 3 && !ctx.final) ctx.emit(8, 4, root(ctx, 8, 36) + 7, 0.6);
      },
    },
    {
      name: L('颤音琴', 'Vibraphone'), from: 3, gain: 0.2, pan: 0.15, reverb: 0.5, echo: 0,
      patch: { wave: 'modal', partials: [[1, 1, 1], [4, 0.25, 3], [10, 0.05, 8]], decay: 3, click: 0.05, brightness: 0.35, release: 0.6, gm: 11 },
      play: (ctx) => ctx.bar % 2 === 0 && comp(ctx, [[0, ctx.steps * 2, 0.55]], 67, 84),
    },
    {
      name: L('钢琴', 'Piano'), from: 4, gain: 0.22, pan: -0.15, reverb: 0.35, echo: 0,
      patch: { wave: 'piano', brightness: 0.55, release: 0.2, sampled: 'piano', gm: 0 },
      play: (ctx) => {
        if (ctx.final) return;
        const pitches = realize(ctx, cell(ctx), 0, 72);
        for (let i = 0; i < ctx.steps / 2; i++) {
          const p = pitches[i * 2];
          if (p !== null) ctx.emit(i * 2, 2, p, 0.5);
        }
      },
    },
  ],
};
