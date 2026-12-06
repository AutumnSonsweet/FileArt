/**
 * Lo-fi hip-hop: one four-bar loop of ninth chords that never resolves home with a dominant, the
 * way a sampled loop cycles under a beat; the melody changes over it while the loop stays. A
 * tine piano, a dusty swung beat, a breathy flute, tape wobble and vinyl.
 *
 * The kind of file sets the hour: a half-time beat late at night, the easy mid-tempo one, or a
 * harder boom-bap. A piece opens as these tracks do, with the loop alone and muffled, as if
 * sampled off a record, before the drums drop in; and it ends by letting the loop fade.
 *
 * The form is the loop itself, pass after pass, and what is laid over it or taken away: the
 * tune, the beat alone, an answering tune, a drop-out where the drums and bass stop and the keys
 * go on by themselves, a second tune. A file's own silences take the drums away and its thin
 * stretches the tune; where the file moves into another section the tape starts over.
 */

import { L } from '../../../../core/lang.ts';
import type { BarContext, Character, FormInput, Segment, StyleDef } from '../compose.ts';
import { arcEnergy, turns } from '../form.ts';
import { FILL, type Hit, bass, comp, drums, lead, lift, through } from '../parts.ts';
import { METERS, type Mode } from '../theory.ts';

/**
 * Loops of major and minor ninths moving by step or by the plagal fourth (IV to I, iv to i),
 * with a borrowed chord now and then; no V7 to I, which is the bossa's way, not this one's.
 */
const LOOPS: Record<'major' | 'dorian' | 'minor', string[]> = {
  major: ['IV9 iii7 ii9 I9', 'IV9 *III7 vi9 vi9', 'I9 iii7 IV9 IV9', 'vi9 IV9 I9 *III7', 'ii9 iii7 IV9 I9', 'IV9 bVII9 I9 I9'],
  dorian: ['i9 IV9 i9 IV9', 'i9 VII7 IV9 IV9', 'ii9 i9 VII7 i9', 'i9 v7 IV9 IV9'],
  minor: ['i9 iv9 VII7 III7', 'VI7 v7 i9 i9', 'i9 VI7 iv9 iv9', 'iv9 v7 VI7 VII7'],
};

/** Comping: a long chord when calm, then pushes that anticipate the next bar. */
const COMPING: Record<number, Hit[]> = {
  0: [[0, 15, 0.8]],
  1: [[0, 10, 0.85], [10, 6, 0.6]],
  2: [[0, 6, 0.85], [6, 2, 0.5], [10, 6, 0.7]],
  3: [[0, 3, 0.85], [3, 3, 0.55], [8, 4, 0.75], [14, 2, 0.6]],
  4: [[0, 3, 0.85], [3, 3, 0.55], [8, 4, 0.75], [14, 2, 0.6]],
};

type Grid = Record<number, string>;
/** Beats by energy, 1 to 4. */
const BEATS: Record<string, Record<number, Grid>> = {
  // Half-time: the snare falls once a bar, on three.
  late: {
    1: { 36: 'x...............', 37: '........o.......', 42: 'o...o...o...o...' },
    2: { 36: 'x.........-.....', 37: '........x.......', 42: 'o.-.o.-.o.-.o.-.' },
    3: { 36: 'x.....o...-.....', 38: '........x.......', 42: 'o.-.o.-.o.-.o.-.' },
    4: { 36: 'x.....o...o.....', 38: '........x......-', 42: 'o.o.o.o.o.o.o.o.' },
  },
  chill: {
    1: { 36: 'x.........x.....', 37: '....o.......o...', 42: 'o.-.o.-.o.-.o.-.' },
    2: { 36: 'x.........x.....', 38: '....x.......x...', 42: 'o.-.o.-.o.-.o.-.' },
    3: { 36: 'x......x..x.....', 38: '....x.......x..-', 42: 'o.o.o.o.o.o.o.o-' },
    4: { 36: 'x......x..x..-..', 38: '....x.......x...', 42: 'o-o-o-o-o-o-o-o-', 46: '..............o.' },
  },
  // Boom-bap: a heavy kick that doubles, a hard snare, the hat left open before the bar turns.
  bap: {
    1: { 36: 'x.....x...x.....', 38: '....o.......o...', 42: 'o.o.o.o.o.o.o.o.' },
    2: { 36: 'x.....x...x.....', 38: '....x.......x...', 42: 'o.o.o.o.o.o.o.o.' },
    3: { 36: 'x..x..x...x..x..', 38: '....x.......x...', 42: 'o.o.o.o.o.o.o.o.', 46: '..............o.' },
    4: { 36: 'x..x..x...xx.x..', 38: '....x..-....x..-', 42: 'o-o.o-o.o-o.o-o.', 46: '..............o.' },
  },
};

function keys(ctx: BarContext): void {
  // In a drop-out the keys are all there is: soft, rolled, as in the opening.
  if (ctx.section === 'drop') return comp(ctx, [[0, 15, 0.5]], 48, 67, 1, { roll: 0.45 });
  comp(ctx, COMPING[ctx.energy], 50, 72, lift(ctx), { roll: ctx.energy <= 1 ? 0.3 : 0.12 });
}

/**
 * The loop alone, played soft so the tines sound dull, as off an old record; each chord rolled,
 * a little louder each bar.
 */
function sampled(ctx: BarContext): void {
  comp(ctx, [[0, 15, 0.42 + 0.2 * through(ctx)]], 48, 67, 1, { roll: 0.45 });
}

function beat(ctx: BarContext): void {
  // A drop-out: nothing until a snare run brings the beat back.
  if (ctx.section === 'drop') {
    if (ctx.bar === ctx.bars - 1) drums(ctx, { 38: '............o-ox' }, 0.7);
    return;
  }
  const grids = BEATS[ctx.character] ?? BEATS.chill;
  const grid = grids[Math.max(1, ctx.energy)];
  drums(ctx, ctx.fill && ctx.energy >= 2 ? { ...grid, ...FILL } : grid, 0.78);
}

function bassLine(ctx: BarContext): void {
  // The bass slips back in under the second half of a drop-out.
  if (ctx.section === 'drop') {
    if (ctx.bar >= ctx.bars / 2) bass(ctx, 'r.......', 2, 36, 0.7, 13);
    return;
  }
  if (ctx.character === 'late') return bass(ctx, ctx.energy >= 3 ? 'r.....fa' : 'r.......', 2, 36, 0.85, ctx.energy >= 3 ? 9 : 13);
  if (ctx.character === 'bap') return bass(ctx, ctx.energy <= 1 ? 'r..r....' : ctx.energy >= 4 ? 'r..r.rfa' : 'r..r..fa', 2, 36, 0.88, 2.6);
  bass(ctx, ctx.energy <= 1 ? 'r.......' : ctx.energy >= 4 ? 'r..r.f.a' : 'r....f.a', 2, 36, 0.85, ctx.energy <= 1 ? 13 : 3);
}

const CHARACTERS: Record<string, Character> = {
  late: { name: L('深夜', 'Late night'), tempo: [62, 72], swing: 0.5 },
  chill: { name: L('松弛', 'Chill'), tempo: [74, 84], swing: 0.6 },
  bap: { name: L('Boom-bap', 'Boom-bap'), tempo: [86, 96], swing: 0.72, master: { lowpass: 7000, crackle: 0.6, wobble: 0.6, drive: 0.55 } },
};

/* ------------------------------------------------------------------ form */

type Pass = 'tune' | 'answer' | 'second' | 'beat' | 'drop';
/** Eight passes of the loop, the way a beat tape is cut. */
const TAPE: readonly Pass[] = ['tune', 'tune', 'beat', 'answer', 'drop', 'second', 'second', 'beat'];
const NAMES = { tune: L('旋律', 'Tune'), beat: L('节拍', 'Beat'), drop: L('停鼓', 'Drop-out') };

function tape({ units: n, slots }: FormInput): Segment[] {
  const varied = slots.some((s) => s.texture !== slots[0].texture);
  const out: Segment[] = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const slot = slots[i];
    if (turns(slots, i)) at = 0;
    let pass = TAPE[at++ % TAPE.length];
    if (varied && slot.texture === 'void') pass = 'drop';
    else if (varied && slot.texture === 'sparse' && pass !== 'drop') pass = 'beat';
    // Never two drop-outs running on, and the piece neither starts in one nor ends without its tune.
    if (pass === 'drop' && (i === 0 || out[i - 1].section === 'drop')) pass = 'beat';
    if (i === n - 1 && (pass === 'drop' || pass === 'beat')) pass = 'tune';
    const other = slot.motif % 2 === 1;
    const section = pass === 'beat' || pass === 'drop' ? pass : 'tune';
    const energy = arcEnergy((i + 0.5) / n, slot);
    out.push({
      bars: 4,
      role: pass === 'answer' ? 'B' : (pass === 'second') !== other ? 'C' : 'A',
      section,
      label: NAMES[section],
      join: i > 0 && out[i - 1].section === section,
      energy: section === 'drop' ? energy : Math.max(1, energy),
      tacet: section !== 'tune',
    });
  }
  return out;
}

export const lofi: StyleDef = {
  id: 'lofi',
  name: L('Lo-fi', 'Lo-fi'),
  meter: METERS['4/4'],
  tempo: [74, 84],
  modes: ['major', 'major', 'dorian', 'minor'],
  swing: 0.6,
  humanize: 0.02,
  phrase: 4,
  characters: CHARACTERS,
  choose: (t) => (t.temper === 'still' || (t.temper === 'prose' && t.cjk) ? 'late' : t.temper === 'dense' || t.temper === 'structured' ? 'bap' : 'chill'),
  // The whole loop once before the beat; a short piece hears only its last bars.
  opening: (info) => ({ bars: Math.min(info.traits.sizeClass ? 4 : 2, info.cap) }),
  form: tape,
  // The loop does not cadence: it goes round once more and fades, then one last chord. A short
  // piece stops sooner, on the plagal step home.
  closing: (info) => (info.totalBars < 24
    ? { restate: 2, cadence: ['IV9'], last: 'I9' }
    : { restate: 4, cadence: ['IV9'], last: 'I9', fade: true }),
  ground: true,
  elaborate: 1,
  progressions: (mode: Mode) => {
    const loops = LOOPS[mode === 'dorian' || mode === 'minor' ? mode : 'major'];
    return { main: loops, contrast: loops };
  },
  melody: {
    kind: 'tonal',
    range: [62, 81],
    rhythms: [
      [[0, 3], [4, 2], [6, 4], [12, 4]],
      [[2, 2], [4, 4], [10, 2], [12, 4]],
      [[0, 4], [6, 2], [8, 6]],
      [[0, 2], [2, 2], [4, 6], [12, 2], [14, 2]],
      [[4, 2], [6, 2], [8, 4], [14, 2]],
      [[0, 6], [8, 2], [10, 6]],
    ],
  },
  reverb: { size: 0.55, damp: 0.6 },
  echo: { beats: 0.75, feedback: 0.3 },
  master: { lowpass: 6200, crackle: 0.6, wobble: 0.8, drive: 0.45 },
  layers: [
    {
      name: L('电钢琴', 'Electric piano'), from: 0, gain: 0.36, pan: -0.15, reverb: 0.3, echo: 0.06,
      patch: { wave: 'epiano', brightness: 0.45, release: 0.35, gm: 4 },
      play: keys,
      intro: sampled,
    },
    {
      name: L('长笛', 'Flute'), from: 1, gain: 0.3, pan: 0.18, reverb: 0.35, echo: 0.2,
      patch: { wave: 'flute', breath: 0.35, attack: 0.05, decay: 0.4, sustain: 0.8, release: 0.2, cutoff: 3200, vibrato: 0.14, vibratoDelay: 0.3, vibratoRate: 4.8, sampled: 'flute', gm: 73 },
      play: (ctx) => lead(ctx, 0.8 * lift(ctx), 0.9),
    },
    {
      name: L('贝斯', 'Bass'), from: 0, gain: 0.55, pan: 0, reverb: 0.04, echo: 0,
      patch: { wave: 'pluck', brightness: 0.18, decay: 2.2, release: 0.15, gm: 33 },
      play: bassLine,
      // The bass slips in under the second half of the loop.
      intro: (ctx) => ctx.bar >= ctx.bars / 2 && ctx.bars >= 2 && bass(ctx, 'r.......', 2, 36, 0.7, 13),
    },
    {
      name: L('鼓', 'Drums'), from: 1, gain: 0.5, pan: 0, reverb: 0.06, echo: 0,
      patch: { wave: 'kit', kit: 'soft' },
      play: beat,
      // Nothing until the pickup: a snare run in the last beat, and the beat drops on the next bar.
      intro: (ctx) => ctx.bar === ctx.bars - 1 && drums(ctx, { 38: '............o-ox' }, 0.7),
    },
    {
      name: L('弦乐', 'Tape strings'), from: 3, gain: 0.12, pan: 0.25, reverb: 0.5, echo: 0,
      patch: { wave: 'supersaw', detune: 9, cutoff: 1100, attack: 0.7, decay: 1, sustain: 0.8, release: 1.2, sampled: 'strings', gm: 49 },
      play: (ctx) => comp(ctx, [[0, 16, 0.55]], 60, 79),
    },
    {
      name: L('颤音琴', 'Vibraphone'), from: 4, gain: 0.18, pan: -0.3, reverb: 0.4, echo: 0.3,
      patch: { wave: 'modal', partials: [[1, 1, 1], [4, 0.3, 3], [10, 0.06, 8]], decay: 1.8, click: 0.05, brightness: 0.4, gm: 11 },
      play: (ctx) => lead(ctx, 0.5, 1, 1),
    },
  ],
};
