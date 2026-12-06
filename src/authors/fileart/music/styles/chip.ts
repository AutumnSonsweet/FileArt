/**
 * 8-bit: two pulse channels, a triangle bass and a noise drum, with the old echo trick.
 * Eight-bar tunes that come back as a loop does in a game: the first tune returns after each
 * excursion, and the second pulse channel plays a countermelody against it.
 *
 * The kind of file picks the screen: an overworld march, a town theme that waltzes in 3/4, or a
 * battle, fast and in the minor over a bass in sixteenths. Game music does not warm up: the
 * tune starts on the first frame, or after a one-bar "ready" run up the scale. It ends the way
 * a stage does, on a two-bar jingle.
 *
 * The form is a level's: a tune of four strains that loops. Each time round the loop point more
 * of the sound chip joins (the countermelody, then the echo), and the last time round is a tone
 * up. Where the file moves into another section the game moves to the next stage: another tune,
 * starting again from two channels and the drum.
 */

import { L } from '../../../../core/lang.ts';
import type { BarContext, Character, FormInput, Segment, StyleDef, ThemeId } from '../compose.ts';
import { shade, spans } from '../form.ts';
import type { Cell } from '../melody.ts';
import { FILL, arpeggio, bass, drums, ladder, lead, leadIn, lift, root } from '../parts.ts';
import { METERS } from '../theory.ts';

type Grid = Record<number, string>;
/** Beats by energy, 2 to 4. */
const BEATS: Record<string, Record<number, Grid>> = {
  overworld: {
    2: { 36: 'x.......x.......', 38: '....x.......x...', 42: 'o.o.o.o.o.o.o.o.' },
    3: { 36: 'x.......x.x.....', 38: '....x.......x...', 42: 'o.o.o.o.o.o.o.o.' },
    4: { 36: 'x.....x.x.x.....', 38: '....x.......x..-', 42: 'oooooooooooooooo' },
  },
  battle: {
    2: { 36: 'x...x...x...x...', 38: '....x.......x...', 42: 'o.o.o.o.o.o.o.o.' },
    3: { 36: 'x..x..x.x..x..x.', 38: '....x.......x...', 42: 'oooooooooooooooo' },
    4: { 36: 'x.xx..x.x.xx..x.', 38: '....x..-....x.-x', 42: 'oooooooooooooooo' },
  },
  town: {
    2: { 36: 'x...........', 42: '....o...o...' },
    3: { 36: 'x...........', 38: '........o...', 42: 'o...o...o...' },
    4: { 36: 'x.........o.', 38: '....o...x...', 42: 'o.o.o.o.o.o.' },
  },
};
const FILLS: Record<string, Grid> = { overworld: FILL, battle: { 38: '........o-o-oxox', 36: 'x...x...........' }, town: { 38: '........o-ox', 36: 'x...........' } };

/** Chord arpeggios: slow broken chords when calm, the classic rapid chord flutter when busy. */
function flutter(ctx: BarContext): void {
  if (ctx.energy >= 3) return arpeggio(ctx, [0, 1, 2, 3], 0.5, 60, 84, 0.62, { accent: 0.1 });
  const pattern = ctx.texture === 'text' ? [0, 1, 2, 3, 2, 1] : ctx.texture === 'dense' ? [0, 2, 1, 3] : [0, 1, 2, 1];
  return arpeggio(ctx, pattern, 2, 60, 84, 0.7);
}

/** The melody again, a dotted eighth later and softer: how NES composers faked a delay. */
function echo(ctx: BarContext): void {
  for (const n of ctx.melody) {
    if (n.step + 3 >= ctx.steps) continue;
    ctx.emit(n.step + 3, Math.min(n.len, ctx.steps - n.step - 3) * 0.8, ctx.pitch(n.degree, ctx.chordAt(n.step)), 0.42);
  }
}

/** The second pulse channel: the counter line, clipped short so the tune stays in front. */
function counter(ctx: BarContext): void {
  for (const n of ctx.counter) ctx.emit(n.step, Math.max(1, n.len - 1), ctx.pitch(n.degree, ctx.chordAt(n.step)), 0.62);
}

function bassLine(ctx: BarContext): void {
  if (ctx.character === 'town') {
    // Oom-pah-pah on the triangle: root, then the fifth twice.
    return ctx.energy <= 1 ? bass(ctx, 'r.....', 2, 36, 0.85, 10) : bass(ctx, ctx.fill ? 'r.f.fa' : 'r.f.f.', 2, 36, 0.88, 2.5);
  }
  if (ctx.character === 'battle') {
    if (ctx.energy <= 1) return bass(ctx, 'rrrrrrrr', 2, 36, 0.85, 1.5);
    // A gallop: an eighth and two sixteenths on every beat.
    return bass(ctx, ctx.fill ? 'r.rrr.rro.oof.aa' : 'r.rrr.rro.oor.rr', 1, 36, 0.9, 0.9);
  }
  if (ctx.energy <= 1) return bass(ctx, 'r...r...', 2, 36, 0.85, 3);
  bass(ctx, ctx.fill ? 'rororora' : 'rorororo', 2, 36, 0.9, 1.7);
}

function kit(ctx: BarContext): void {
  const beats = BEATS[ctx.character] ?? BEATS.overworld;
  const grid = beats[Math.min(4, Math.max(2, ctx.energy))];
  drums(ctx, ctx.fill ? { ...grid, ...(FILLS[ctx.character] ?? FILL) } : grid, 0.9);
}

/** "Ready": the lead runs up the scale in sixteenths and lands on the tune's first note. */
function ready(ctx: BarContext): void {
  if (!ctx.ahead) return;
  const count = ctx.steps === 12 ? 6 : 8;
  const notes = leadIn(ctx, ctx.ahead.pitch, count);
  notes.forEach((p, i) => ctx.emit(ctx.steps - notes.length + i, 0.9, p, 0.55 + 0.04 * i));
}

/** Under the run, the bass hammers the dominant in eighths. */
function readyBass(ctx: BarContext): void {
  const r = root(ctx, 0, 36);
  for (let step = 0; step < ctx.steps; step += 2) ctx.emit(step, 1.5, step >= ctx.steps - 4 ? r + 12 : r, 0.8);
}

/** The stage-clear jingle: the arpeggio channel races up the cadence chords and stops on the tonic. */
function jingle(ctx: BarContext): void {
  if (ctx.final) {
    const tones = ladder(ctx, ctx.chordAt(0), 60, 86);
    tones.slice(0, 4).forEach((p, i) => ctx.emit(i, i === 3 ? 6 : 1, p, 0.7));
    return;
  }
  arpeggio(ctx, [0, 1, 2, 3], 1, 60, 86, 0.66, { accent: 0.1 });
}

const PULSE = { attack: 0.004, decay: 0.15, sustain: 0.65, release: 0.05, chip: true } as const;

const RHYTHMS_44: readonly Cell[] = [
  [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]],
  [[0, 3], [3, 3], [6, 2], [8, 4], [12, 2], [14, 2]],
  [[0, 2], [2, 1], [3, 1], [4, 2], [6, 2], [8, 6], [14, 2]],
  [[0, 4], [4, 2], [6, 2], [8, 4], [12, 4]],
  [[0, 2], [2, 2], [4, 2], [6, 2], [8, 4], [12, 2], [14, 2]],
  [[2, 2], [4, 2], [6, 4], [10, 2], [12, 4]],
  [[0, 6], [6, 2], [8, 2], [10, 2], [12, 4]],
  [[0, 2], [4, 2], [6, 2], [8, 2], [10, 4], [14, 2]],
];
const RHYTHMS_34: readonly Cell[] = [
  [[0, 4], [4, 2], [6, 2], [8, 4]],
  [[0, 2], [2, 2], [4, 4], [8, 4]],
  [[0, 6], [6, 2], [8, 2], [10, 2]],
  [[0, 4], [4, 4], [8, 2], [10, 2]],
  [[0, 2], [2, 2], [4, 2], [6, 2], [8, 4]],
  [[0, 8], [8, 2], [10, 2]],
];

const RANGE = [67, 88] as const;

const CHARACTERS: Record<string, Character> = {
  overworld: { name: L('大地图', 'Overworld'), tempo: [132, 150] },
  town: {
    name: L('城镇', 'Town'), meter: METERS['3/4'], tempo: [108, 126], modes: ['major', 'major', 'lydian', 'mixolydian'],
    melody: { kind: 'tonal', range: RANGE, rhythms: RHYTHMS_34 },
    counter: { low: 57, high: 79, every: 'bar' },
  },
  battle: {
    name: L('战斗', 'Battle'), tempo: [156, 176], modes: ['minor', 'minor', 'dorian', 'minor'],
    progressions: {
      main: ['i VII VI V^ i VII VI V^', 'i i VI VII i i VI V^', 'i iv VII III VI iv V^ i', 'i VI VII i i VI VII V^'],
      contrast: ['VI VII i i VI VII V^ V^', 'iv iv i i VI VII V^ V^', 'III VII i VI III VII V^ V^'],
    },
  },
};

/* ------------------------------------------------------------------ form */

/** The strains of one pass through the loop: the map marches, the town strolls, the battle drives. */
const LOOPS: Record<string, string> = { overworld: 'AABC', town: 'ABAC', battle: 'AABB' };

function stages({ units: n, slots, character }: FormInput): Segment[] {
  const loop = LOOPS[character] ?? LOOPS.overworld;
  // Where the file leaves the texture it began with, the second stage begins, with tunes of its own;
  // where it comes back, the first stage does. A stage lasts at least two phrases.
  const away = (slot: { motif: number }) => slot.motif !== slots[0].motif;
  const runs = spans(slots.map((slot) => ({ ...slot, span: away(slot) ? 1 : 0 })), 2);
  const out: Segment[] = [];
  let passes = 0;
  runs.forEach((run, r) => {
    const other = away(run.slot);
    for (let j = 0; j < run.len; j++) {
      const i = run.from + j;
      const [pass, at] = [Math.floor(j / 4), j % 4];
      if (at === 0 && j > 0) passes++;
      // A pass cut short still comes round to its first strain, and so does the end of the piece.
      const left = run.len - pass * 4;
      let strain = left >= 4 ? loop[at] : left === 3 ? 'ABA'[at] : 'A';
      if (i === n - 1 && n >= 3) strain = 'A';
      const theme: ThemeId = strain === 'B' ? (other ? 'D' : 'B') : (strain === 'A') !== other ? 'A' : 'C';
      const label = at === 0 && j > 0 ? L(`循环，${theme}`, `Loop, ${theme}`) : j === 0 && r > 0 ? L(`下一关，${theme}`, `Next stage, ${theme}`) : L(theme, theme);
      const before = out[i - 1];
      out.push({
        bars: 8,
        role: theme === 'A' || theme === 'C' ? theme : 'B',
        theme,
        section: strain,
        stage: passes,
        label,
        join: at > 0 && !!before && before.theme === theme,
        energy: shade(pass === 0 ? 2 : 3, slots[i], 1, 4),
      });
    }
    passes++;
  });
  // The last time round is a tone up, with everything the chip has. A last pass of one phrase
  // takes the pass before along.
  const tail = runs[runs.length - 1];
  let from = tail.from + 4 * Math.floor((tail.len - 1) / 4);
  if (n - from < 2 && from - 4 >= tail.from) from -= 4;
  if (from >= Math.max(3, n * 0.4)) for (let i = from; i < n; i++) Object.assign(out[i], { shift: 2, energy: 4 });
  return out;
}

export const chip: StyleDef = {
  id: 'chip',
  name: L('8-bit', '8-bit'),
  meter: METERS['4/4'],
  tempo: [132, 150],
  modes: ['major', 'mixolydian', 'major', 'minor'],
  swing: 0,
  humanize: 0,
  phrase: 8,
  characters: CHARACTERS,
  // Text strolls through town, packed bytes fight, everything else walks the map.
  choose: (t) => (t.temper === 'prose' || t.temper === 'plain' ? 'town' : t.temper === 'dense' ? 'battle' : 'overworld'),
  // Straight in, or one bar of run-up on the dominant: the file's kind decides.
  opening: (info) => (info.traits.pick(2, 0xc41b) && info.cap >= 1 ? { bars: 1, chords: ['V'] } : { bars: 0 }),
  form: stages,
  closing: { restate: 0, cadence: ['IV V'], last: 'I' },
  counter: { low: 57, high: 79 },
  elaborate: 1,
  progressions: {
    main: ['I V vi IV I V I I', 'I vi IV V I vi V I', 'vi IV I V vi IV V I', 'I IV vi V I IV V I', 'I iii IV V I iii V I'],
    contrast: ['IV V iii vi IV V ii V', 'vi V IV V vi V IV V', 'ii V I vi ii V IV V', 'IV I V vi IV I ii V'],
  },
  melody: { kind: 'tonal', range: RANGE, rhythms: RHYTHMS_44 },
  reverb: { size: 0.3, damp: 0.6 },
  echo: { beats: 0.75, feedback: 0 },
  master: {},
  layers: [
    {
      name: L('主旋律', 'Lead'), from: 1, gain: 0.42, pan: 0.05, reverb: 0.1, echo: 0,
      patch: { wave: 'pulse', duty: 0.25, ...PULSE, vibrato: 0.18, vibratoDelay: 0.22, vibratoRate: 6, gm: 80 },
      play: (ctx) => lead(ctx, 0.9 * lift(ctx), 0.86),
      intro: ready,
    },
    {
      name: L('低音', 'Bass'), from: 0, gain: 0.55, pan: 0, reverb: 0.02, echo: 0,
      patch: { wave: 'triangle', attack: 0.002, decay: 0.1, sustain: 0.9, release: 0.03, chip: true, gm: 38 },
      play: bassLine,
      intro: readyBass,
    },
    {
      name: L('琶音', 'Arpeggio'), from: 0, gain: 0.2, pan: -0.3, reverb: 0.12, echo: 0,
      patch: { wave: 'pulse', duty: 0.125, attack: 0.002, decay: 0.08, sustain: 0.5, release: 0.03, chip: true, gm: 81 },
      play: flutter,
      outro: jingle,
    },
    {
      name: L('鼓', 'Drums'), from: 2, gain: 0.5, pan: 0, reverb: 0.04, echo: 0,
      patch: { wave: 'kit', kit: 'chip' },
      play: kit,
      // A snare roll through the run-up.
      intro: (ctx) => drums(ctx, { 38: ctx.steps === 12 ? 'o...o...o-ox' : 'o...o...o.o.o-ox' }, 0.8),
    },
    {
      name: L('副旋律', 'Countermelody'), from: 3, gain: 0.22, pan: -0.2, reverb: 0.1, echo: 0,
      patch: { wave: 'pulse', duty: 0.5, ...PULSE, gm: 80 },
      play: counter,
    },
    {
      name: L('回声', 'Echo'), from: 4, gain: 0.3, pan: 0.35, reverb: 0.1, echo: 0,
      patch: { wave: 'pulse', duty: 0.5, ...PULSE, gm: 80 },
      play: echo,
    },
  ],
};
