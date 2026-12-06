/**
 * Music box: a round on steel tines. One eight-bar ground runs under every phrase, so a phrase
 * can come back as a second voice eight bars later, and a third eight bars after that, as in a
 * canon over a ground. The file picks the cylinder: a waltz in 3/4, a lullaby rocking in 6/8,
 * or a dance in 4/4. A music box has no introduction: the lid opens on the tune. At the end the
 * spring runs down.
 *
 * The form is the cylinder's: one short tune, sixteen bars, played turn after turn. The first
 * turn is the tune alone, then the round joins, then the bells and the third voice. A cylinder
 * can hold a second tune and shift across to it: it does where the file changes texture, and
 * every third turn in a long file that never changes. The last turn winds down: the voices
 * leave, the comb starts missing teeth, and the ending slows almost to a stop.
 */

import { L } from '../../../../core/lang.ts';
import type { BarContext, Character, FormInput, Segment, StyleDef } from '../compose.ts';
import { shade } from '../form.ts';
import type { Cell } from '../melody.ts';
import { ladder, lead, root, through } from '../parts.ts';
import { METERS } from '../theory.ts';

/** Comb tines ring at about 1 : 6.27 : 17.55, with a faint octave from the cylinder. */
const TINE = { wave: 'modal', partials: [[1, 1, 1], [2, 0.06, 2], [6.27, 0.24, 6], [17.55, 0.05, 14]], decay: 1.7, click: 0.3, brightness: 0.6, release: 0.6, gm: 10 } as const;

/** The low tines: oom-pah-pah in 3/4, a rocking broken chord in 6/8, bass and chord by turns in 4/4. */
function accompany(ctx: BarContext): void {
  const chord = ctx.chordAt(0);
  const low = root(ctx, 0, 48);
  const upper = ladder(ctx, chord, low + 7, low + 19);
  if (ctx.final) {
    [low, ...upper.slice(0, 3)].forEach((p, i) => ctx.emit(i * 0.5, ctx.steps, p, 0.6));
    return;
  }
  const busy = ctx.energy >= 3 || ctx.texture === 'text';
  // The bass tine rings under the whole bar, as a comb's low teeth do.
  ctx.emit(0, ctx.steps, low, 0.7);
  if (tired(ctx)) {
    // Winding down: the bass and one tine after it.
    if (upper[0] !== undefined) ctx.emit(ctx.meter.pulses[1] ?? ctx.steps / 2, ctx.steps / 2, upper[0], 0.36);
    return;
  }
  if (ctx.character === 'lullaby') {
    const rock = busy ? [upper[0], upper[1], upper[2] ?? upper[0], upper[1], upper[0]] : [undefined, upper[0], upper[1], undefined, upper[0]];
    rock.forEach((p, i) => p !== undefined && ctx.emit(2 + i * 2, 4, p, i === 2 ? 0.48 : 0.4));
  } else if (ctx.character === 'dance') {
    ctx.emit(8, 8, root(ctx, 8, 48) === low ? upper[1] ?? low + 7 : root(ctx, 8, 48), 0.55);
    if (busy) [upper[0], upper[1], upper[0], upper[2] ?? upper[1], upper[0], upper[1]].forEach((p, i) => p !== undefined && i !== 2 && ctx.emit(2 + i * 2 + (i > 2 ? 2 : 0), 2, p, 0.42));
    else for (const step of [4, 12]) upper.slice(0, 2).forEach((p) => ctx.emit(step, 4, p, 0.42));
  } else if (busy) {
    [upper[0], upper[1], upper[2], upper[1]].forEach((p, i) => p !== undefined && ctx.emit(4 + i * 2, 2, p, 0.45));
  } else {
    for (const step of [4, 8]) upper.slice(0, 2).forEach((p) => ctx.emit(step, 4, p, 0.42));
  }
}

/** The second half of the last phrase, when the spring has nearly run down. */
const tired = (ctx: BarContext) => ctx.section === 'wind' && ctx.energy <= 1 && ctx.bar >= ctx.bars / 2;

/** The tune. As the spring runs down the comb misses the quick notes between the beats, and plays softer. */
function tune(ctx: BarContext): void {
  if (!tired(ctx)) return lead(ctx, 0.8, 1.2);
  const kept = ctx.melody.filter((n) => n.len >= 4 || ctx.meter.pulses.includes(n.step));
  lead({ ...ctx, melody: kept }, 0.8 - 0.3 * through(ctx), 1.2);
}

/**
 * A later entry of the round: the plain melody of `back` bars ago, moved by `octave`. Only in the
 * body, where every phrase has the same chords; the copy comes from the plain line, so a bar's
 * bytes still change only that bar.
 */
function entry(back: number, octave: number, vel: number) {
  return (ctx: BarContext): void => {
    if (ctx.body < back || ctx.final) return;
    for (const n of ctx.skeleton(back)) ctx.emit(n.step, n.len, ctx.pitch(n.degree, ctx.chordAt(n.step)) + 12 * octave, vel);
  };
}

/** A glockenspiel an octave up on the long notes only. */
function sparkle(ctx: BarContext): void {
  for (const n of ctx.melody) if (n.len >= 4) ctx.emit(n.step, n.len, ctx.pitch(n.degree, ctx.chordAt(n.step)) + 12, 0.45);
}

const RHYTHMS_34: readonly Cell[] = [
  [[0, 4], [4, 4], [8, 4]],
  [[0, 6], [6, 2], [8, 4]],
  [[0, 8], [8, 2], [10, 2]],
  [[0, 4], [4, 2], [6, 2], [8, 4]],
  [[0, 2], [2, 2], [4, 4], [8, 4]],
  [[0, 4], [4, 8]],
  [[0, 6], [6, 6]],
];
const RHYTHMS_68: readonly Cell[] = [
  [[0, 6], [6, 4], [10, 2]],
  [[0, 4], [4, 2], [6, 6]],
  [[0, 6], [6, 6]],
  [[0, 4], [4, 2], [6, 4], [10, 2]],
  [[0, 2], [2, 2], [4, 2], [6, 6]],
  [[0, 6], [6, 2], [8, 2], [10, 2]],
];
const RHYTHMS_44: readonly Cell[] = [
  [[0, 4], [4, 4], [8, 8]],
  [[0, 6], [6, 2], [8, 4], [12, 4]],
  [[0, 2], [2, 2], [4, 4], [8, 8]],
  [[0, 4], [4, 2], [6, 2], [8, 4], [12, 4]],
  [[0, 8], [8, 4], [12, 4]],
  [[0, 3], [3, 1], [4, 4], [8, 8]],
  [[0, 4], [4, 4], [8, 4], [12, 4]],
];

const RANGE = [72, 93] as const;

const CHARACTERS: Record<string, Character> = {
  waltz: { name: L('圆舞曲', 'Waltz'), meter: METERS['3/4'], tempo: [84, 104], melody: { kind: 'tonal', range: RANGE, rhythms: RHYTHMS_34 } },
  lullaby: { name: L('摇篮曲', 'Lullaby'), meter: METERS['6/8'], tempo: [76, 92], melody: { kind: 'tonal', range: RANGE, rhythms: RHYTHMS_68 } },
  dance: { name: L('小舞曲', 'Dance'), meter: METERS['4/4'], tempo: [96, 116], melody: { kind: 'tonal', range: RANGE, rhythms: RHYTHMS_44 } },
};

/* ------------------------------------------------------------------ form */

function cylinder({ units: n, slots }: FormInput): Segment[] {
  // The tune on the cylinder is two phrases long; the shortest pieces have room for one.
  const length = n <= 2 ? 1 : 2;
  const turns = Math.ceil(n / length);
  const single = slots.every((s) => s.span === slots[0].span);
  const out: Segment[] = [];
  for (let i = 0; i < n; i++) {
    const turn = Math.floor(i / length);
    const first = i % length === 0;
    const winding = n >= 2 && turn === turns - 1;
    const second = !winding && turn > 0 && (single ? turns >= 5 && turn % 3 === 2 : slots[turn * length].motif % 2 === 1);
    const base = turn === 0 ? (first ? 1 : 2) : turn === 1 ? 3 : 4;
    out.push({
      bars: 8,
      role: first ? (second ? 'C' : 'A') : 'B',
      theme: first ? (second ? 'C' : 'A') : second ? 'D' : 'B',
      section: winding ? 'wind' : 'turn',
      stage: turn,
      label: winding
        ? L('发条渐松', 'Winding down')
        : second ? L(`第 ${turn + 1} 遍，第二支曲`, `Turn ${turn + 1}, second tune`) : L(`第 ${turn + 1} 遍`, `Turn ${turn + 1}`),
      join: !first,
      // Winding down, the round stays for one more phrase and then only the tune is left.
      energy: winding ? (i === n - 1 ? 1 : 2) : shade(base, slots[i], 1, 4),
      elaborate: winding ? 0 : Math.min(2, turn),
    });
  }
  return out;
}

export const musicbox: StyleDef = {
  id: 'musicbox',
  name: L('八音盒', 'Music box'),
  meter: METERS['3/4'],
  tempo: [84, 104],
  modes: ['major', 'major', 'lydian', 'minor'],
  swing: 0,
  humanize: 0,
  phrase: 8,
  characters: CHARACTERS,
  // Quiet and regular files rock in 6/8, text turns as a waltz, packed bytes dance in four.
  choose: (t) => (t.temper === 'still' || t.temper === 'structured' ? 'lullaby' : t.temper === 'dense' ? 'dance' : 'waltz'),
  opening: () => ({ bars: 0 }),
  form: cylinder,
  // The tune once more as the spring runs down: over four bars each note comes later than the
  // last, until they are two and a half times as far apart.
  closing: { restate: 2, cadence: ['IV', 'V^'], last: 'I', slow: [4, 0.75] },
  ground: true,
  elaborate: 2,
  progressions: {
    main: ['I I IV I V^ V^ I I', 'I V^ vi iii IV I IV V^', 'I IV I V^ I IV V^ I', 'I iii IV I ii V^ I I'],
    contrast: ['IV IV I I ii ii V^ V^'],
  },
  melody: { kind: 'tonal', range: RANGE, rhythms: RHYTHMS_34 },
  reverb: { size: 0.5, damp: 0.45 },
  echo: { beats: 1, feedback: 0 },
  master: {},
  layers: [
    {
      name: L('旋律', 'Melody'), from: 1, gain: 0.5, pan: 0.08, reverb: 0.25, echo: 0,
      patch: TINE,
      play: tune,
    },
    {
      name: L('低音簧片', 'Low tines'), from: 0, gain: 0.42, pan: -0.12, reverb: 0.25, echo: 0,
      patch: { ...TINE, brightness: 0.45 },
      play: accompany,
    },
    {
      name: L('轮唱', 'Round'), from: 2, gain: 0.3, pan: 0.22, reverb: 0.25, echo: 0,
      patch: { ...TINE, brightness: 0.5 },
      play: entry(8, -1, 0.5),
    },
    {
      name: L('钟琴', 'Glockenspiel'), from: 3, gain: 0.2, pan: -0.25, reverb: 0.35, echo: 0,
      patch: { wave: 'modal', partials: [[1, 1, 1], [2.76, 0.32, 3], [5.4, 0.12, 6]], decay: 1.4, click: 0.2, brightness: 0.55, gm: 9 },
      play: sparkle,
    },
    {
      name: L('第三声部', 'Third voice'), from: 4, gain: 0.22, pan: -0.05, reverb: 0.3, echo: 0,
      patch: { ...TINE, brightness: 0.55 },
      play: entry(16, 0, 0.4),
    },
  ],
};
