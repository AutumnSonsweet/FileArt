/**
 * Synthwave: an eighties track in a night-drive minor key. An octave-pumping bass in eighths, a
 * gated snare, a wide pad, a sixteenth arpeggio through the delay, and a saw lead that slides
 * into its long notes.
 *
 * It is built the way electronic tracks are, in four-bar blocks: the theme over the groove, a
 * build (the snare doubling up, the bass hammering one note, the kick gone in the last bar),
 * and the drop, where the hook comes in over everything. Between rounds comes a breakdown: the
 * drums stop and the pad and arpeggio carry on alone. Where the file goes quiet the track
 * breaks down; where it is busy the drop comes twice. The last drop is a tone up.
 *
 * The kind of file picks the road: a slow dreamwave in half time, the night drive, or outrun,
 * fast, with the kick on every beat and the bass in sixteenths. A track builds up from nothing:
 * the arpeggio alone, quiet and rising, then the pad, the bass, a drum fill. It ends as the
 * records do, the arpeggio left running over a held chord while everything fades.
 */

import { L } from '../../../../core/lang.ts';
import type { BarContext, Character, FormInput, Segment, StyleDef } from '../compose.ts';
import { level, shade, turns } from '../form.ts';
import { FILL, arpeggio, bass, comp, drums, harmony, ladder, lift, through } from '../parts.ts';
import { METERS } from '../theory.ts';

type Grid = Record<number, string>;
/** Beats by energy, 2 to 4. */
const BEATS: Record<string, Record<number, Grid>> = {
  drive: {
    2: { 36: 'x.......x.......', 38: '....x.......x...', 42: 'o.o.o.o.o.o.o.o.' },
    3: { 36: 'x.......x.......', 38: '....x.......x...', 42: 'o-o-o-o-o-o-o-o-' },
    4: { 36: 'x...x...x...x...', 38: '....x.......x...', 42: 'o-o-o-o-o-o-o-o-', 46: '..o...o...o...o.' },
  },
  // Half time: one big snare a bar.
  dream: {
    2: { 36: 'x...............', 38: '........x.......', 42: 'o...o...o...o...' },
    3: { 36: 'x.........o.....', 38: '........x.......', 42: 'o.o.o.o.o.o.o.o.' },
    4: { 36: 'x.....o...o.....', 38: '........x.......', 42: 'o.o.o.o.o.o.o.o.', 46: '..............o.' },
  },
  outrun: {
    2: { 36: 'x...x...x...x...', 38: '....x.......x...', 42: 'o.o.o.o.o.o.o.o.' },
    3: { 36: 'x...x...x...x...', 38: '....x.......x...', 42: 'o-o-o-o-o-o-o-o-', 46: '..o...o...o...o.' },
    4: { 36: 'x...x...x...x.x.', 38: '....x.......x...', 42: 'oooooooooooooooo', 46: '..o...o...o...o.', 45: '.............o.o' },
  },
};

/** The melody, with a slide into long notes that leap. Each bar starts fresh, so bars stay independent. */
function sliding(ctx: BarContext): void {
  let prev: number | undefined;
  for (const n of ctx.melody) {
    const pitch = ctx.pitch(n.degree, ctx.chordAt(n.step));
    const slide = prev !== undefined && n.len >= 4 && Math.abs(pitch - prev) >= 3 ? Math.sign(prev - pitch) * 2 : 0;
    ctx.emit(n.step, n.len * 0.95, pitch, 0.85 * lift(ctx), slide);
    prev = pitch;
  }
}

/** The build's bass: one note in eighths, louder every bar, and a step up into the drop. */
function buildBass(ctx: BarContext): void {
  const push = 0.6 + 0.3 * through(ctx);
  bass(ctx, ctx.bar === ctx.bars - 1 ? 'rrrrrraa' : 'rrrrrrrr', 2, 33, push, 1.6);
}

function bassLine(ctx: BarContext): void {
  if (ctx.section === 'build') return buildBass(ctx);
  // In the breakdown the bass only marks each chord.
  if (ctx.section === 'break') return bass(ctx, 'r.......', 2, 33, 0.6, 14);
  if (ctx.character === 'dream') return ctx.energy <= 1 ? bass(ctx, 'r.......', 2, 33, 0.85, 14) : bass(ctx, ctx.fill ? 'r..r..ra' : 'r..r..r.', 2, 33, 0.88, 4);
  if (ctx.character === 'outrun') {
    if (ctx.energy <= 1) return bass(ctx, 'rrrrrrrr', 2, 33, 0.85, 1.5);
    // Sixteenths on the root, the octave on every off-beat.
    return bass(ctx, ctx.fill ? 'rrorrrorrrorrraa' : 'rrorrrorrrorrror', 1, 33, 0.9, 0.85);
  }
  if (ctx.energy <= 1) return bass(ctx, 'r...r...', 2, 33, 0.85, 3.5);
  bass(ctx, ctx.fill ? 'rororoaa' : 'rorororo', 2, 33, 0.9, 1.6);
}

/** The build's snare: quarters, then eighths, then sixteenths; the kick leaves for the last bar. */
const ROLL = ['x...x...x...x...', 'x...x...x.x.x.x.', 'x.x.x.x.x.x.x.x.', 'x.x.x.x.xxxxxxxx'];

function kit(ctx: BarContext): void {
  if (ctx.section === 'break') return;
  if (ctx.section === 'build') {
    const at = Math.min(3, Math.floor((4 * ctx.bar) / ctx.bars) + (ctx.bars < 4 ? 4 - ctx.bars : 0));
    const last = ctx.bar === ctx.bars - 1;
    return drums(ctx, last ? { 38: ROLL[3], 45: '............o.o.' } : { 36: 'x...x...x...x...', 38: ROLL[at] }, 0.55 + 0.3 * through(ctx, ctx.steps));
  }
  const beats = BEATS[ctx.character] ?? BEATS.drive;
  const grid: Grid = { ...beats[Math.min(4, Math.max(2, ctx.energy))] };
  // The drop lands on a crash.
  if (ctx.section === 'drop' && ctx.bar === 0) grid[49] = 'x...............';
  drums(ctx, ctx.fill ? { ...grid, ...FILL } : grid, 0.85);
}

const SEQUENCE = [0, 1, 2, 3, 2, 1, 2, 3];

/**
 * The sequencer's figure, rising out of silence over the intro. `guard` keeps the saw lead,
 * when it has to play the figure itself, from leaping a tritone on the way.
 */
function rising(low: number, high: number, guard: boolean) {
  return (ctx: BarContext): void => {
    let prev = ctx.state.last as number | undefined;
    for (let step = 0; step < ctx.steps; step++) {
      const rungs = ladder(ctx, ctx.chordAt(step), low, high);
      if (!rungs.length) continue;
      const pitch = rungs[SEQUENCE[step % SEQUENCE.length] % rungs.length];
      const lands = ctx.ahead && step === ctx.steps - 1 ? ctx.ahead.pitch : undefined;
      if (guard && ((prev !== undefined && Math.abs(pitch - prev) % 12 === 6) || (lands !== undefined && Math.abs(lands - pitch) % 12 === 6))) continue;
      ctx.emit(step, 1, pitch, (0.2 + 0.5 * through(ctx, step)) * (step % 4 === 0 ? 1 : 0.85));
      prev = pitch;
    }
    ctx.state.last = prev;
  };
}

/** The arpeggio left running into the fade; in the last bar the chord tones, held. */
function running(ctx: BarContext): void {
  arpeggio(ctx, SEQUENCE, 1, 60, 84, 0.7);
}

/** The sequencer: under the drops and the busier themes, alone with the pad in a breakdown, rising through a build. */
function sequencer(ctx: BarContext): void {
  if (ctx.section === 'build') return rising(60, 84, false)(ctx);
  if (ctx.section === 'break') return arpeggio(ctx, SEQUENCE, 2, 60, 84, 0.55);
  if (ctx.energy >= 3) arpeggio(ctx, SEQUENCE, 1, 60, 84, 0.7);
}

/* ------------------------------------------------------------------ form */

type Part = 'groove' | 'theme' | 'break' | 'build' | 'drop';
const NAMES = {
  groove: L('律动', 'Groove'), theme: L('主题', 'Theme'), break: L('间歇', 'Breakdown'), build: L('蓄势', 'Build'), drop: L('爆发', 'Drop'),
};

/** Tracks too short for a second round, by their length in four-bar units. */
const SHORT: ReadonlyArray<ReadonlyArray<readonly [Part, number]>> = [
  [],
  [['drop', 1]],
  [['drop', 2]],
  [['build', 1], ['drop', 2]],
  [['theme', 2], ['drop', 2]],
  [['theme', 2], ['build', 1], ['drop', 2]],
  [['groove', 1], ['theme', 2], ['build', 1], ['drop', 2]],
];

/** The track's blocks in order, each with its length in units. */
function layout({ units: n, slots, voices }: FormInput): Array<readonly [Part, number]> {
  // The groove alone needs the drum machine; a smaller piece builds for longer instead.
  const band = voices >= 4;
  if (n < SHORT.length) return n === 6 && !band ? [['theme', 2], ['build', 2], ['drop', 2]] : SHORT[n].slice();
  const out: Array<readonly [Part, number]> = [];
  let at = 0;
  const add = (part: Part, units: number) => {
    out.push([part, units]);
    at += units;
  };
  // The last drop is kept back.
  let left = n - 2;
  for (let round = 0; left >= 5; round++) {
    left -= 5;
    const last = left < 5;
    const room = (cost: number) => (last ? left >= cost : left - cost >= 5);
    const here = level(slots[Math.min(n - 1, at)]);
    // After the first round the track breaks down where the file is quiet, and every other round otherwise.
    const breaks = round > 0 && (here <= 1 || (here < 3 && round % 2 === 1));
    const odd = last && left % 2 === 1;
    if (breaks) {
      if (last && left >= 4) {
        left -= 2;
        add('theme', 2);
      }
      add('break', 2);
      if (odd) left -= 1;
      add('build', odd ? 2 : 1);
    } else {
      const groove = band && room(1) && (odd || (!last && (round === 0 || turns(slots, at))));
      if (groove || odd) left -= 1;
      if (groove) add('groove', 1);
      add('theme', 2);
      if (last && left >= 4) {
        left -= 2;
        add('break', 2);
      }
      add('build', odd && !groove ? 2 : 1);
    }
    add('drop', 2);
    if (room(2) && (last || level(slots[Math.min(n - 1, at)]) >= 3)) {
      left -= 2;
      add('drop', 2);
    }
  }
  add('drop', 2);
  return out;
}

function track(input: FormInput): Segment[] {
  const { units: n, slots } = input;
  const parts = layout(input);
  const out: Segment[] = [];
  let at = 0;
  parts.forEach(([part, units], i) => {
    const slot = slots[Math.min(n - 1, at)];
    const seg: Segment = { bars: units * 4, role: 'chorus', section: part, label: NAMES[part], energy: 3, join: parts[i - 1]?.[0] === part };
    if (part === 'groove') {
      seg.role = 'verse';
      seg.tacet = true;
      seg.energy = shade(2, slot, 2, 3);
    } else if (part === 'theme') {
      seg.role = 'verse';
      seg.theme = slot.motif % 2 ? 'C' : 'A';
      seg.energy = shade(2, slot, 1, 3);
    } else if (part === 'break') {
      seg.role = 'bridge';
      seg.energy = 1;
    } else if (part === 'build') {
      seg.role = 'pre';
      seg.energy = 2;
      if (units === 1) seg.from = 4;
    } else if (i === parts.length - 1 && n >= 7) {
      // The last drop carries the climax, a whole tone up in a track long enough.
      seg.energy = 4;
      seg.join = false;
      if (n >= 12) seg.shift = 2;
    } else seg.energy = shade(3, slot, 3, 4);
    out.push(seg);
    at += units;
  });
  return out;
}

const CHARACTERS: Record<string, Character> = {
  dream: { name: L('梦境', 'Dreamwave'), tempo: [80, 92], modes: ['dorian', 'dorian', 'minor', 'minor'], reverb: { size: 0.92, damp: 0.35 } },
  drive: { name: L('夜行', 'Night drive'), tempo: [96, 112] },
  outrun: { name: L('疾驰', 'Outrun'), tempo: [122, 138], master: { drive: 0.4 } },
};

export const synthwave: StyleDef = {
  id: 'synthwave',
  name: L('合成器浪潮', 'Synthwave'),
  meter: METERS['4/4'],
  tempo: [96, 112],
  modes: ['dorian', 'minor', 'minor', 'minor'],
  swing: 0,
  humanize: 0,
  phrase: 8,
  characters: CHARACTERS,
  choose: (t) => (t.temper === 'still' || t.temper === 'prose' ? 'dream' : t.temper === 'dense' || t.temper === 'structured' ? 'outrun' : 'drive'),
  // The build: four bars, two in a short piece.
  opening: (info) => ({ bars: Math.min(info.traits.sizeClass ? 4 : 2, info.cap) }),
  unit: 4,
  form: track,
  closing: { restate: 2, cadence: ['VI', 'VII'], last: 'i', fade: true },
  song: true,
  elaborate: 1,
  progressions: {
    main: ['i VI III VII i VI VII i', 'i VII VI VII i VII VI i', 'i iv VI V^ i iv V^ i', 'VI VII i i VI VII i i'],
    pre: ['iv iv VI VI iv iv VII VII', 'VI VI VII VII iv iv V^ V^', 'iv VI iv VI VII VII V^ V^'],
    chorus: ['i VI III VII i VI VII i', 'VI VII i III VI VII i i', 'iv VI VII i iv VI VII i'],
    contrast: ['VI III VII i VI III VII i', 'iv v VI VII iv v VI VII', 'VI VII III i iv VI VII VII'],
  },
  melody: {
    kind: 'tonal',
    range: [62, 84],
    hooks: [
      [[0, 3], [3, 3], [6, 2], [8, 8]],
      [[0, 2], [2, 4], [6, 2], [8, 6], [14, 2]],
      [[0, 6], [6, 6], [12, 4]],
      [[0, 4], [4, 2], [6, 6], [12, 4]],
    ],
    rhythms: [
      [[0, 6], [6, 2], [8, 8]],
      [[0, 4], [4, 4], [8, 4], [12, 4]],
      [[0, 2], [2, 2], [4, 6], [10, 6]],
      [[0, 3], [3, 5], [8, 8]],
      [[0, 8], [8, 2], [10, 2], [12, 4]],
      [[2, 2], [4, 4], [8, 6], [14, 2]],
    ],
  },
  reverb: { size: 0.85, damp: 0.4 },
  echo: { beats: 0.75, feedback: 0.4 },
  master: { drive: 0.3 },
  layers: [
    {
      name: L('合成贝斯', 'Synth bass'), from: 0, gain: 0.5, pan: 0, reverb: 0.03, echo: 0,
      patch: { wave: 'saw', cutoff: 380, resonance: 1.1, filterEnv: 2.5, filterDecay: 0.12, attack: 0.003, decay: 0.2, sustain: 0.7, release: 0.06, gm: 38 },
      play: bassLine,
      // Long roots under the build; eighths in its last bar. With only the lead beside it, it holds the floor from the start.
      intro: (ctx) => (ctx.bar === ctx.bars - 1 && ctx.bars > 1
        ? bass(ctx, 'rrrrrraa', 2, 33, 0.8, 1.6)
        : (ctx.voices < 3 || ctx.bar >= ctx.bars / 2) && bass(ctx, 'r.......', 2, 33, 0.7, 15)),
    },
    {
      name: L('主音', 'Lead'), from: 1, gain: 0.28, pan: 0.08, reverb: 0.35, echo: 0.3,
      patch: { wave: 'saw', cutoff: 2600, resonance: 0.9, filterEnv: 0.6, filterDecay: 0.4, attack: 0.02, decay: 0.3, sustain: 0.75, release: 0.25, vibrato: 0.16, vibratoDelay: 0.3, vibratoRate: 5.5, gm: 81 },
      play: sliding,
      // In a small piece there is no sequencer voice: the lead plays its figure.
      intro: (ctx) => ctx.voices < 5 && rising(62, 84, true)(ctx),
    },
    {
      name: L('铺底', 'Pad'), from: 0, gain: 0.17, pan: -0.1, reverb: 0.6, echo: 0,
      patch: { wave: 'supersaw', detune: 18, cutoff: 1500, filterEnv: 0.8, filterDecay: 1.2, attack: 0.4, decay: 1, sustain: 0.85, release: 1.2, gm: 90 },
      play: (ctx) => comp(ctx, [[0, 16, 0.7]], 55, 76),
      // The pad swells in from the second bar.
      intro: (ctx) => ctx.bar >= 1 && comp(ctx, [[0, 16, 0.3 + 0.4 * through(ctx)]], 55, 76),
    },
    {
      name: L('鼓机', 'Drum machine'), from: 2, gain: 0.5, pan: 0, reverb: 0.25, echo: 0,
      patch: { wave: 'kit', kit: 'gated' },
      play: kit,
      // Toms and snare down into the first verse.
      intro: (ctx) => ctx.bar === ctx.bars - 1 && drums(ctx, { 36: 'x.......x.......', 45: '........o.o.....', 38: '............o-ox' }, 0.8),
      outro: (ctx) => !ctx.final && ctx.bar < 2 && kit(ctx),
    },
    {
      name: L('琶音', 'Arpeggio'), from: 1, gain: 0.16, pan: -0.35, reverb: 0.3, echo: 0.55,
      patch: { wave: 'pulse', duty: 0.3, cutoff: 3000, attack: 0.002, decay: 0.12, sustain: 0.3, release: 0.08, gm: 81 },
      play: sequencer,
      intro: rising(60, 84, false),
      outro: running,
    },
    {
      name: L('和声', 'Harmony'), from: 4, gain: 0.16, pan: 0.35, reverb: 0.4, echo: 0.3,
      patch: { wave: 'supersaw', detune: 10, cutoff: 2400, attack: 0.02, decay: 0.3, sustain: 0.7, release: 0.25, gm: 81 },
      play: (ctx) => harmony(ctx, 0.6),
    },
  ],
};
