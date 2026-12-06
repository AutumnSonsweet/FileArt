/**
 * Piano: romantic solo piano. Eight-bar periods (the antecedent stops on the dominant, the
 * consequent closes through a cadential six-four), secondary dominants, a middle section in the
 * dominant or the relative major, an inner voice written against the melody and the bass, and a
 * melody that gathers ornaments toward the climax.
 *
 * The file picks the piece: a nocturne in 6/8 over wide broken chords, a waltz in 3/4, or a song
 * without words in 4/4 over a flowing left hand. It also picks how the piece begins: straight on
 * the tune, with an upbeat that climbs into it over a low dominant, or with a bar or two of the
 * accompaniment alone.
 *
 * Each kind of piece has the form that belongs to it. The nocturne is in three parts: the theme,
 * a middle section in the other key, and a reprise that is more ornate than the first time. The
 * waltz is a rondo: its refrain keeps coming back between episodes, and where the file has
 * sections of its own the refrain returns with the file's opening texture. The song without
 * words is a theme with variations, each dressed further than the last, one of them in the
 * parallel minor or major.
 */

import { L } from '../../../../core/lang.ts';
import type { BarContext, Character, FormInput, Opening, Segment, StyleDef } from '../compose.ts';
import { shade, snap } from '../form.ts';
import type { Cell } from '../melody.ts';
import { ladder, lead, leadIn, lift, root } from '../parts.ts';
import { METERS, type Mode, half } from '../theory.ts';

const KEYS = { wave: 'piano', sampled: 'piano', gm: 0 } as const;

/** Bass on one, the chord on two and three. */
function waltzHand(ctx: BarContext): void {
  const chord = ctx.chordAt(0);
  const bass = root(ctx, 0, 36);
  const upper = ladder(ctx, chord, bass + 12, bass + 26);
  if (ctx.final) {
    [bass, ...upper.slice(0, 3)].forEach((p, i) => ctx.emit(i * 0.6, ctx.steps - i * 0.6, p, 0.6));
    return;
  }
  ctx.emit(0, ctx.steps, bass, 0.72 * lift(ctx));
  if (ctx.energy >= 3) ctx.emit(0, ctx.steps, bass - 12, 0.5);
  const chordTones = upper.slice(0, 3);
  for (const step of [4, 8]) chordTones.forEach((p, i) => ctx.emit(step, 3.2, p, (step === 4 ? 0.46 : 0.4) * lift(ctx) * (i ? 0.9 : 1)));
}

/**
 * The left hand: bass note, then the chord spread over a tenth, one eighth each (sixteenths when
 * the song without words swells), held by the pedal until the harmony moves.
 */
function leftHand(ctx: BarContext): void {
  if (ctx.character === 'waltz') return waltzHand(ctx);
  const span = half(ctx.meter);
  const every = span === 8 && ctx.energy >= 3 ? 1 : 2;
  for (let start = 0; start < ctx.steps; start += span) {
    const chord = ctx.chordAt(start);
    const bass = root(ctx, start, 36);
    const wide = ladder(ctx, chord, bass + 7, bass + 22);
    if (ctx.final) {
      [bass, ...wide.slice(0, 3)].forEach((p, i) => ctx.emit(start + i * 0.6, ctx.steps - i * 0.6, p, 0.6));
      return;
    }
    // Bass, fifth and tenth: the third always sounds, high enough to stay clear.
    const top = wide[3] ?? wide[1];
    const mid = wide[2] ?? wide[1];
    const figure = span === 6
      ? ctx.energy >= 3 ? [bass, wide[0], mid, top, mid, wide[1]] : [bass, wide[0], mid, wide[1], mid, wide[0]]
      : every === 1 ? [bass, wide[0], wide[1], mid, top, mid, wide[1], wide[0]] : [bass, wide[0], mid, wide[1]];
    const hold = start + span < ctx.steps && ctx.chordAt(start + span) === chord ? ctx.steps - start : span;
    figure.forEach((p, i) => {
      if (p === undefined) return;
      const step = start + i * every;
      if (step >= start + span) return;
      ctx.emit(step, hold - i * every, p, (i === 0 ? 0.72 : 0.5) * lift(ctx));
    });
  }
}

/** A bar of upbeat: the left hand lets a low dominant ring, an open fifth with no third. */
function upbeatBass(ctx: BarContext): void {
  const bass = root(ctx, 0, 31);
  [bass, bass + 7, bass + 12].forEach((p, i) => ctx.emit(i * 0.7, ctx.steps - i * 0.7, p, 0.5 - i * 0.05));
}

/** Three eighths that climb into the tune's first note. */
function upbeat(ctx: BarContext): void {
  if (!ctx.ahead) return;
  const notes = leadIn(ctx, ctx.ahead.pitch, 3);
  notes.forEach((p, i) => ctx.emit(ctx.steps - 2 * (notes.length - i), 2.1, p, 0.5 + 0.08 * i));
}

/** Over the accompaniment alone, the right hand touches the chord softly off the beat. */
function shimmer(ctx: BarContext): void {
  const chord = ctx.chordAt(0);
  const tones = ladder(ctx, chord, 64, 76);
  const steps = ctx.character === 'waltz' ? [8] : ctx.steps === 12 ? [4, 10] : [6, 14];
  steps.forEach((step, k) => {
    const p = tones[(ctx.bar + k) % Math.max(1, tones.length)];
    if (p !== undefined) ctx.emit(step, ctx.steps - step, p, 0.3);
  });
}

/** Whether the intro is the upbeat bar (its harmony is the dominant) or the accompaniment alone. */
const isUpbeat = (ctx: BarContext) => ctx.chordAt(0).root === 4;

/** A deep octave under the downbeat when the music swells. */
function pedalTone(ctx: BarContext): void {
  ctx.emit(0, ctx.steps, root(ctx, 0, 28), 0.5);
}

/** The inner voice: the counter line, sustained under the melody. */
function inner(ctx: BarContext): void {
  for (const n of ctx.counter) ctx.emit(n.step, n.len, ctx.pitch(n.degree, ctx.chordAt(n.step)), 0.42 * swell(ctx) * lift(ctx));
}

/**
 * Two chords a bar; bar 4 ends each antecedent on the dominant, bars 7 and 8 close the consequent
 * through the cadential six-four. Secondary dominants (*VI7 to ii, *III7 to vi, *I7 to IV,
 * *II7 to V) colour the way.
 */
const MAJOR = {
  main: [
    'I I vi vi ii *II7 V^ V^ I I *VI7 ii I64 V^7 I I',
    'I I IV I6 ii6 *II7 V^ V^ I I *I7 IV I64 V^7 I I',
    'I I *III7 vi IV ii I64 V^ I I *VI7 ii I64 V^7 I I',
    'I V^ vi iii IV I6 ii V^ I V^ *I7 IV I64 V^7 I I',
  ],
  contrast: [
    'vi vi ii ii V^ V^ I I vi *III7 vi IV I64 V^7 I I',
    'IV IV I6 I ii ii V^ V^ IV IV I6 ii I64 V^7 I I',
    'ii ii V^ V^ I I vi vi ii ii *VI7 ii I64 V^7 I I',
  ],
};
const MINOR = {
  main: [
    'i i iv iv VI iv i64 V^ i i *III7 VI i64 V^7 i i',
    'i i *I7 iv VII III iv V^ i i *I7 iv i64 V^7 i i',
    'i iv VII III VI iv i64 V^ i iv VII III i64 V^7 i i',
  ],
  contrast: MAJOR.contrast,
};

/** The waltz moves one chord a bar; the fourth bar is the dominant, the eighth the tonic. */
const WALTZ_MAJOR = {
  main: [
    'I I ii6 V^ *VI7 ii V^7 I',
    'I vi ii V^ I IV V^7 I',
    'I I V^7 V^ ii V^7 I I',
    'I *VI7 ii V^ IV I64 V^7 I',
  ],
  contrast: ['IV I ii V^ IV I V^7 I', 'vi ii V^7 V^ vi ii V^7 I', 'ii V^7 I vi ii ii V^7 I'],
};
const WALTZ_MINOR = {
  main: ['i i iv V^ VI iv V^7 i', 'i VII III V^ i iv V^7 i', 'i iv i64 V^ VI III V^7 i'],
  contrast: WALTZ_MAJOR.contrast,
};

/** Phrase shape: louder toward the third bar, softer as it closes. */
function swell(ctx: BarContext): number {
  return [0.9, 1, 1.08, 0.92, 0.85][Math.min(4, ctx.bar % 4)];
}

const RHYTHMS_68: readonly Cell[] = [
  [[0, 6], [6, 4], [10, 2]],
  [[0, 4], [4, 2], [6, 6]],
  [[0, 2], [2, 2], [4, 2], [6, 6]],
  [[0, 3], [3, 1], [4, 2], [6, 4], [10, 2]],
  [[0, 8], [8, 2], [10, 2]],
  [[0, 6], [6, 2], [8, 2], [10, 2]],
];
const RHYTHMS_34: readonly Cell[] = [
  [[0, 8], [8, 4]],
  [[0, 4], [4, 4], [8, 4]],
  [[0, 6], [6, 2], [8, 4]],
  [[0, 4], [4, 2], [6, 2], [8, 4]],
  [[0, 2], [2, 2], [4, 4], [8, 4]],
  [[0, 8], [8, 2], [10, 2]],
];
const RHYTHMS_44: readonly Cell[] = [
  [[0, 8], [8, 4], [12, 4]],
  [[0, 6], [6, 2], [8, 8]],
  [[0, 4], [4, 4], [8, 6], [14, 2]],
  [[0, 3], [3, 1], [4, 4], [8, 8]],
  [[0, 8], [8, 2], [10, 2], [12, 4]],
  [[0, 4], [4, 2], [6, 2], [8, 8]],
];

const RANGE = [64, 86] as const;

const CHARACTERS: Record<string, Character> = {
  nocturne: { name: L('夜曲', 'Nocturne'), meter: METERS['6/8'], tempo: [66, 88] },
  waltz: {
    name: L('圆舞曲', 'Waltz'), meter: METERS['3/4'], tempo: [104, 132], elaborate: 2,
    progressions: (mode: Mode) => (mode === 'minor' ? WALTZ_MINOR : WALTZ_MAJOR),
    counter: { low: 55, high: 74, every: 'bar', suspensions: true },
    melody: { kind: 'tonal', range: RANGE, rhythms: RHYTHMS_34 },
  },
  song: { name: L('无词歌', 'Song without words'), meter: METERS['4/4'], tempo: [78, 98], melody: { kind: 'tonal', range: RANGE, rhythms: RHYTHMS_44 } },
};

/** How the piece begins, by the kind of file: on the tune, with an upbeat, or with the accompaniment alone. */
function opening(pick: number, cap: number): Opening {
  if (pick === 0 || cap < 1) return { bars: 0 };
  if (pick === 1) return { bars: 1, chords: ['V'] };
  return { bars: Math.min(2, cap), chords: ['I', 'I'] };
}

const THEME = L('主题', 'Theme');

/** The nocturne: theme, middle section, reprise. The middle begins where the file changes, when it does near there. */
function ternary({ units: n, slots }: FormInput): Segment[] {
  const middle = n < 3 ? 0 : Math.max(1, Math.round(n * 0.28));
  const first = n < 3 ? Math.min(n, 1) : snap(slots, Math.round((n - middle) * 0.55), 1, 1, n - middle - 1);
  const reprise = n - first - middle;
  const out: Segment[] = [];
  for (let i = 0; i < first; i++) {
    // The second strain answers the theme, and sings where the file's second texture lies.
    const second = i > 0 && (i % 4 === 2 || slots[i].motif % 2 === 1);
    out.push({ bars: 8, role: second ? 'C' : 'A', section: 'theme', label: THEME, join: i > 0, energy: shade(i ? 2 : 1, slots[i], 1, 3), elaborate: Math.min(1, i) });
  }
  for (let j = 0; j < middle; j++) {
    const slot = slots[first + j];
    out.push({ bars: 8, role: 'B', theme: j % 2 ? 'D' : 'B', section: 'middle', label: L('中段', 'Middle section'), join: j > 0, energy: shade(3, slot, 2, 4), elaborate: Math.min(2, 1 + j) });
  }
  for (let k = 0; k < reprise; k++) {
    const slot = slots[first + middle + k];
    const last = k === reprise - 1;
    const second = k % 2 === 1 && !last;
    // Fullest in the middle of the reprise; the last phrase lets go.
    const energy = reprise === 1 ? 3 : last ? 2 : k === 0 ? 3 : 4;
    out.push({ bars: 8, role: second ? 'C' : 'A', section: 'reprise', label: L('再现', 'Reprise'), join: k > 0, energy: shade(energy, slot, 2, 4), elaborate: last && reprise > 2 ? 2 : 3 });
  }
  return out;
}

/**
 * The waltz: a rondo. The refrain comes back after every episode; in a file with sections of its
 * own, it comes back wherever the file returns to the texture it began with.
 */
function rondo({ units: n, slots }: FormInput): Segment[] {
  const home = slots[0].motif;
  const out: Segment[] = [];
  let run = 0;
  let episodes = 0;
  let refrains = 0;
  for (let i = 0; i < n; i++) {
    const before = out[out.length - 1];
    const wasRefrain = !before || before.section === 'refrain';
    let refrain = slots[i].motif === home;
    // Never two episodes or (after an opening pair) two refrains running on, and the refrain has the last word.
    if (wasRefrain && refrain && run >= (i === 1 && n % 2 === 0 ? 2 : 1)) refrain = false;
    if (!wasRefrain && !refrain && run >= 2) refrain = true;
    if (i === 0 || i === n - 1) refrain = true;
    run = refrain === wasRefrain ? run + 1 : 1;
    if (refrain) {
      refrains++;
      const energy = i === 0 ? 2 : i === n - 1 && n > 2 ? 4 : 3;
      out.push({ bars: 8, role: 'A', section: 'refrain', label: L('叠句', 'Refrain'), join: wasRefrain && i > 0, energy: shade(energy, slots[i], 1, 4), elaborate: Math.min(2, refrains - 1) });
    } else {
      if (wasRefrain) episodes++;
      const theme = (['B', 'C', 'D'] as const)[(episodes - 1 + slots[i].motif) % 3];
      out.push({
        bars: 8, role: theme === 'C' ? 'C' : 'B', theme, section: 'episode', label: L(`插部 ${episodes}`, `Episode ${episodes}`), join: !wasRefrain,
        energy: shade(2, slots[i], 1, 3), elaborate: 1,
      });
    }
  }
  return out;
}

/**
 * The song without words: a theme and variations. Each variation dresses the tune further; one
 * in five turns to the parallel key, or, in a file with two textures, every one that lies in the
 * second. A long piece plays the plain theme once more at the end.
 */
function variations({ units: n, slots, mode }: FormInput): Segment[] {
  const out: Segment[] = [{ bars: 8, role: 'A', section: 'theme', label: THEME, energy: shade(1, slots[0], 1, 2), elaborate: 0 }];
  const varied = slots.some((s) => s.motif !== slots[0].motif);
  const plan = [[1, 2], [2, 2], [3, 3], [1, 2], [3, 4]] as const;
  for (let k = 1; k < n; k++) {
    if (k === n - 1 && n >= 6) {
      out.push({ bars: 8, role: 'A', section: 'theme', label: L('主题重现', 'Theme again'), energy: 3, elaborate: 0 });
      break;
    }
    const cycle = (k - 1) % 5;
    const other = varied ? slots[k].motif !== slots[0].motif && slots[k].motif % 2 === 1 : cycle === 3;
    const [dress, energy] = other ? plan[3] : plan[cycle === 3 ? 1 : cycle];
    const name = other ? (mode === 'major' ? L('小调', 'minor') : L('大调', 'major')) : null;
    out.push({
      bars: 8, role: 'A', section: 'variation', stage: k, parallel: other,
      label: name ? L(`变奏 ${k}（${name.zh}）`, `Variation ${k}, ${name.en}`) : L(`变奏 ${k}`, `Variation ${k}`),
      energy: shade(energy, slots[k], 1, 4), elaborate: slots[k].texture === 'void' ? Math.max(0, dress - 1) : dress,
    });
  }
  return out;
}

export const piano: StyleDef = {
  id: 'piano',
  name: L('钢琴', 'Piano'),
  meter: METERS['6/8'],
  tempo: [66, 88],
  modes: ['major', 'major', 'minor', 'minor'],
  swing: 0,
  humanize: 0.018,
  phrase: 8,
  characters: CHARACTERS,
  // Words, silence and mixed files sing a nocturne, regular data turns a waltz, packed bytes flow in four.
  choose: (t) => (t.temper === 'dense' ? 'song' : t.temper === 'plain' || t.temper === 'structured' ? 'waltz' : 'nocturne'),
  opening: (info) => opening(info.traits.pick(3, 0x1a70), info.cap),
  form: (input) => (input.character === 'waltz' ? rondo(input) : input.character === 'song' ? variations(input) : ternary(input)),
  closing: (info) => (info.character === 'waltz'
    ? { restate: 2, cadence: ['ii6', 'V^7'], last: 'I', slow: [2, 0.3] }
    : { restate: 2, cadence: ['IV ii6', 'I64 V^7'], last: 'I', slow: [2, 0.4] }),
  modulation: true,
  counter: { low: 55, high: 74, suspensions: true },
  elaborate: 3,
  progressions: (mode: Mode) => (mode === 'minor' ? MINOR : MAJOR),
  melody: { kind: 'tonal', range: RANGE, rhythms: RHYTHMS_68 },
  reverb: { size: 0.8, damp: 0.35 },
  echo: { beats: 1, feedback: 0 },
  master: {},
  layers: [
    {
      name: L('左手', 'Left hand'), from: 0, gain: 0.36, pan: -0.15, reverb: 0.3, echo: 0,
      patch: { ...KEYS, brightness: 0.38, release: 0.4 },
      play: leftHand,
      intro: (ctx) => (isUpbeat(ctx) ? upbeatBass(ctx) : leftHand(ctx)),
    },
    {
      name: L('右手', 'Right hand'), from: 1, gain: 0.5, pan: 0.12, reverb: 0.28, echo: 0,
      patch: { ...KEYS, brightness: 0.62, release: 0.3 },
      play: (ctx) => lead(ctx, 0.8 * lift(ctx) * swell(ctx), 1.05),
      intro: (ctx) => (isUpbeat(ctx) ? upbeat(ctx) : shimmer(ctx)),
    },
    {
      name: L('内声部', 'Inner voice'), from: 2, gain: 0.26, pan: 0.2, reverb: 0.3, echo: 0,
      patch: { ...KEYS, brightness: 0.45, release: 0.3 },
      play: inner,
    },
    {
      name: L('低八度', 'Low octave'), from: 3, gain: 0.3, pan: -0.25, reverb: 0.3, echo: 0,
      patch: { ...KEYS, brightness: 0.3, release: 0.5 },
      play: pedalTone,
    },
    {
      name: L('高八度', 'High octave'), from: 4, gain: 0.2, pan: 0.3, reverb: 0.35, echo: 0,
      patch: { ...KEYS, brightness: 0.7, release: 0.3 },
      play: (ctx) => lead(ctx, 0.5 * swell(ctx), 1, 1),
    },
  ],
};
