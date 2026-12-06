/**
 * Guzheng: Chinese pentatonic modes (gong, zhi, shang, yu) instead of chords. The left hand
 * rolls up the five-note scale, the right hand sings with slides into notes and a tremolo on
 * the long ones, a dizi flute joins, and phrases open with a sweep across the strings.
 *
 * A piece is built the way the old solo pieces are, in sections that quicken: sanban, manban,
 * zhongban, kuaiban. The sanban is an opening in free time, written here as uneven note values
 * inside the bars: a sweep up the strings into a tremolo, a few slow notes that slide, one note
 * struck faster and faster. Then the beat enters. In the manban the tune is sung at half speed,
 * low on the instrument, over single plucked notes, with every long note held in a tremolo. The
 * zhongban takes the tune at its written speed over a rolling left hand, and the dizi joins. The
 * kuaiban is louder and holds nothing: new, quicker tunes and the first one again in running
 * notes, the thumb answering each tune note an octave below, the left hand in sixteenths, wood
 * block and drum.
 *
 * The count never changes (a score has one tempo), so the quickening is in the note values. The
 * kind of file sets the count and how the piece is shared out: a quiet file dwells in the
 * manban, a busy one hurries on to the kuaiban; and the joints between the sections fall where
 * the file itself changes, when it does near there. At the end the music slows and the strings
 * are swept once more.
 */

import { L } from '../../../../core/lang.ts';
import type { BarContext, Character, FormInput, Progressions, Segment, StyleDef } from '../compose.ts';
import { shade, snap } from '../form.ts';
import type { Cell } from '../melody.ts';
import { drums, lift, root, run, scale, tremolo } from '../parts.ts';
import { METERS, type Mode } from '../theory.ts';

/** Roots stay on the mode's five notes, so the harmony never leaves the scale. */
const BY_MODE: Partial<Record<Mode, Progressions>> = {
  major: {
    main: ['I I vi vi V V I I', 'I vi ii V I vi V I', 'vi vi I I ii ii V V', 'I iii vi V I iii V I'],
    contrast: ['vi iii V V ii ii V V', 'V V vi vi iii iii ii ii'],
  },
  mixolydian: {
    main: ['I I IV IV V V I I', 'I vi ii V I IV V I', 'IV IV I I vi vi V V'],
    contrast: ['vi vi IV IV ii ii V V', 'IV IV vi vi V V ii ii'],
  },
  dorian: {
    main: ['i i VII VII IV IV i i', 'i IV v i VII IV v i', 'i i ii ii v v i i'],
    contrast: ['IV IV VII VII v v ii ii', 'VII VII IV IV v v v v'],
  },
  minor: {
    main: ['i i VII VII v v i i', 'i III iv i VII v VII i', 'i VII III III iv iv v v'],
    contrast: ['III III VII VII iv iv v v', 'iv iv i i VII VII v v'],
  },
};

const STRING = { wave: 'pluck', release: 0.3, gm: 107 } as const;

/** The left hand: the scale from the chord's root, rolled in eighths or sixteenths. */
function leftHand(ctx: BarContext): void {
  const notes = scale(ctx, 43, 79, true);
  const r = root(ctx, 0, 43);
  const at = Math.max(0, notes.indexOf(r));
  if (ctx.final) {
    // The last sweep: slowly up the strings from the bass.
    [0, 2, 4, 5, 7, 9, 10].forEach((k, i) => notes[at + k] !== undefined && ctx.emit(i * 0.6, ctx.steps, notes[at + k], 0.6 - i * 0.03));
    return;
  }
  // Manban: one note a beat, an arch over two bars, left to ring. Zhongban: rolling eighths.
  // Kuaiban: sixteenths up and down the scale.
  const slow = ctx.section === 'man';
  const fast = ctx.section === 'kuai';
  const every = slow ? 4 : fast ? 1 : 2;
  const shape = slow ? (ctx.bar % 2 ? [4, 2, 5, 2] : [0, 2, 4, 2]) : fast ? [0, 2, 4, 5, 7, 5, 4, 2] : ctx.energy >= 3 ? [0, 4, 2, 4] : [0, 2, 4, 2];
  for (let step = 0, i = 0; step < ctx.steps; step += every, i++) {
    const k = shape[i % shape.length];
    const chordRoot = notes.indexOf(root(ctx, step, 43));
    const p = notes[(chordRoot >= 0 ? chordRoot : at) + k];
    if (p !== undefined) ctx.emit(step, slow ? 7 : every * 2, p, (step % 8 === 0 ? 0.7 : 0.5) * lift(ctx));
  }
  // A sweep up the strings into the next phrase.
  if (ctx.fill && ctx.energy >= 2) run(ctx, notes.filter((p) => p >= 60).slice(0, 10), ctx.steps - 0.5, 3, 0.55);
}

/** The right hand: slides into rising steps, tremolo on long notes when the music is full. */
function rightHand(ctx: BarContext): void {
  let prev: number | undefined;
  const slow = ctx.section === 'man';
  const fast = ctx.section === 'kuai';
  for (const n of ctx.melody) {
    const pitch = ctx.pitch(n.degree, ctx.chordAt(n.step));
    const vel = (n.step === 0 ? 0.85 : 0.75) * lift(ctx);
    if (fast && n.len >= 4 && n.len < 12) {
      // In the kuaiban nothing is held: the thumb answers every tune note an octave below, in eighths.
      for (let k = 0; k * 2 < n.len; k++) ctx.emit(n.step + k * 2, k % 2 ? 2 : 3, k % 2 ? pitch - 12 : pitch, k % 2 ? vel * 0.62 : k ? vel * 0.85 : vel);
    } else if (slow ? n.len >= 12 : n.len >= 8 && ctx.energy >= 2) {
      // A long note is kept alive with the tremolo (yaozhi); in the manban it is bent into first.
      ctx.emit(n.step, 1, pitch, vel, slow ? -2 : 0);
      tremolo(ctx, n.step + 1, n.len - 1, pitch, vel * 0.7, slow ? 1.5 : 2);
    } else {
      const slide = prev !== undefined && pitch > prev && pitch - prev <= 3 && n.len >= 4 ? -2 : 0;
      ctx.emit(n.step, n.len, pitch, vel, slide);
    }
    prev = pitch;
  }
}

/* ----------------------------------------------------------------- sanban */

type Gesture = 'open' | 'speak' | 'urge' | 'close';
/** What each bar of the free opening does, by its length in bars. */
const SANBAN: Record<number, readonly Gesture[]> = {
  1: ['open'],
  2: ['open', 'urge'],
  3: ['open', 'speak', 'urge'],
  4: ['open', 'speak', 'urge', 'close'],
};
const gesture = (ctx: BarContext): Gesture => (SANBAN[Math.min(4, ctx.bars)] ?? SANBAN[4])[Math.min(3, ctx.bar)];

/** The five-note ladder and the index of the tonic the right hand sings around. */
function strings(ctx: BarContext): { notes: number[]; home: number } {
  const notes = scale(ctx, 48, 93, true);
  const tonic = ctx.pitch(0) % 12;
  const home = Math.max(0, notes.findIndex((p) => p >= 64 && p % 12 === tonic));
  return { notes, home };
}

/** Onsets of one note struck faster and faster (cui): each gap shorter than the last. */
const URGE = [0, 3, 5.4, 7.3, 8.8, 10, 10.9, 11.6, 12.2, 12.7, 13.1, 13.5, 13.85, 14.2];

/** A note that falls from the string above: the upper note is only touched. */
function fall(ctx: BarContext, step: number, len: number, from: number, to: number, vel: number): void {
  ctx.emit(step, 0.7, from, vel * 0.8);
  ctx.emit(step + 0.6, len - 0.6, to, vel);
}

/**
 * Free time does not follow the count. The gestures of the opening are written a bar each for
 * about sixty-six beats a minute; at a faster count the opening holds fewer of them, each
 * stretched over more than a bar, so that they pass at the same unhurried speed. Returns the
 * context to play the gesture that starts in this bar (steps and lengths stretched), or null
 * when none does.
 */
function unhurried(ctx: BarContext): BarContext | null {
  const count = Math.max(1, Math.min(ctx.bars, Math.round((ctx.bars * 66) / ctx.bpm)));
  const stretch = ctx.bars / count;
  for (let g = 0; g < count; g++) {
    const start = g * stretch * ctx.steps;
    if (Math.floor(start / ctx.steps + 1e-9) !== ctx.bar) continue;
    const offset = start - ctx.bar * ctx.steps;
    return { ...ctx, bar: g, bars: count, emit: (step, len, pitch, vel, slide) => ctx.emit(offset + step * stretch, len * stretch, pitch, vel, slide) };
  }
  return null;
}

/** The right hand of the free opening. Nothing here falls on the beat except the first note. */
function sanban(wide: BarContext): void {
  const ctx = unhurried(wide);
  if (!ctx) return;
  const { notes, home } = strings(ctx);
  const at = (k: number) => notes[Math.max(0, Math.min(notes.length - 1, home + k))];
  const last = ctx.bar === ctx.bars - 1;
  const what = gesture(ctx);
  if (what === 'open') {
    // A sweep up the strings (guazou) into the fifth above the tonic, held in a tremolo (yaozhi).
    run(ctx, notes.slice(Math.max(0, home - 7), home + 4), 4.6, 2.4, 0.62, 1);
    tremolo(ctx, 5.2, last ? 6.5 : 8.4, at(3), 0.6, 2.2);
    if (!last) fall(ctx, 14.3, 3, at(3), at(2), 0.55);
  } else if (what === 'speak') {
    // A few slow notes, each bent into, none of them on a beat.
    ctx.emit(1.2, 4.6, at(5), 0.7, -2);
    ctx.emit(6.1, 3.2, at(4), 0.6);
    fall(ctx, 9.5, 2.4, at(4), at(3), 0.58);
    ctx.emit(12.3, 5, at(2), 0.66, -2);
  } else if (what === 'urge') {
    const stop = last ? 11 : URGE.length;
    URGE.slice(0, stop).forEach((step, i) => ctx.emit(step, 2, at(0), 0.5 + 0.02 * i));
  } else {
    // Down across the strings to the low tonic, and a breath.
    run(ctx, notes.slice(Math.max(0, home - 5), home + 6).reverse(), 5, 2.4, 0.6, 6);
  }
  // The beat enters: a quick sweep that lands on the first downbeat.
  if (last) run(ctx, notes.slice(Math.max(0, home - 4), home + 1), 15.7, 3, 0.6, 0.6);
}

/** Under the free opening the left hand only sets the low strings ringing. */
function sanbanBass(wide: BarContext): void {
  const ctx = unhurried(wide);
  if (!ctx) return;
  const r = root(ctx, 0, 43);
  const what = gesture(ctx);
  [r, r + 7, r + 12].forEach((p, i) => ctx.emit(i * 0.5, ctx.steps - i * 0.5, p, (what === 'open' ? 0.62 : 0.45) - i * 0.04));
  if (what === 'speak' || what === 'close') ctx.emit(8.6, 7, r + 7, 0.4);
}

/** The dizi doubles the longer notes an octave up and lets them breathe. It waits out the manban. */
function dizi(ctx: BarContext): void {
  if (ctx.section === 'man') return;
  for (const n of ctx.melody) {
    if (n.len < 3) continue;
    const pitch = ctx.pitch(n.degree, ctx.chordAt(n.step)) + 12;
    ctx.emit(n.step, n.len * 0.95, pitch > 98 ? pitch - 12 : pitch, 0.7 * lift(ctx));
  }
}

/** One long breath of the dizi over the second bar of the opening. */
function diziCall(wide: BarContext): void {
  const ctx = unhurried(wide);
  if (!ctx || ctx.bar !== 1) return;
  const { notes, home } = strings(ctx);
  ctx.emit(2.5, 11, notes[Math.min(notes.length - 1, home + 8)], 0.5, -1);
}

/** After the last note, a quiet sweep up to the high tonic. */
function rightOut(ctx: BarContext): void {
  rightHand(ctx);
  if (!ctx.final) return;
  const { notes, home } = strings(ctx);
  run(ctx, notes.slice(home + 1, home + 11), 7, 1.6, 0.42, ctx.steps - 7);
}

const PERCUSSION: Record<number, Record<number, string>> = {
  3: { 77: 'x.......o.......', 76: '....o.......o...' },
  4: { 45: 'x.......x.......', 77: 'x...o...o...o...', 76: '..o...o...o...o.' },
};

const RHYTHMS: readonly Cell[] = [
  [[0, 6], [6, 2], [8, 8]],
  [[0, 4], [4, 2], [6, 2], [8, 8]],
  [[0, 8], [8, 4], [12, 4]],
  [[0, 3], [3, 1], [4, 4], [8, 6], [14, 2]],
  [[0, 2], [2, 2], [4, 8], [12, 4]],
  [[0, 6], [6, 4], [10, 6]],
];
/** The fast section moves in eighths and quarters. */
const FAST_RHYTHMS: readonly Cell[] = [
  [[0, 2], [2, 2], [4, 4], [8, 4], [12, 4]],
  [[0, 4], [4, 2], [6, 2], [8, 4], [12, 4]],
  [[0, 2], [2, 2], [4, 2], [6, 2], [8, 8]],
  [[0, 3], [3, 1], [4, 4], [8, 2], [10, 2], [12, 4]],
  [[0, 4], [4, 4], [8, 2], [10, 2], [12, 4]],
  [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 2], [14, 2]],
];

const RANGE = [67, 89] as const;
/** The manban lies low on the instrument; the zhongban and the kuaiban sing where the strings are bright. */
const LOW = [55, 72] as const;

/**
 * The count is the kuaiban's; the manban before it moves at half of that. A quiet file gives a
 * piece that dwells in the manban and ends in a moderate kuaiban, a busy one a piece that is
 * mostly fast.
 */
const CHARACTERS: Record<string, Character> = {
  manban: { name: L('慢板为主', 'Mostly manban'), tempo: [84, 96] },
  zhongban: { name: L('三段均分', 'Even'), tempo: [96, 108] },
  kuaiban: { name: L('快板为主', 'Mostly kuaiban'), tempo: [110, 126] },
};

/* ------------------------------------------------------------------ form */

/** The share of the piece in the manban, and in the manban and zhongban together. */
const SHARES: Record<string, readonly [number, number]> = { manban: [0.46, 0.76], zhongban: [0.34, 0.66], kuaiban: [0.24, 0.52] };

function quickening({ units: n, slots, character }: FormInput): Segment[] {
  const [a, b] = SHARES[character] ?? SHARES.zhongban;
  // Two joints, each put where the file changes if it does within a phrase of the place.
  // A piece of one phrase is all zhongban, one of two goes from slow to fast.
  const first = n < 2 ? 0 : n === 2 ? 1 : snap(slots, Math.max(1, Math.round(n * a)), 1, 1, n - 2);
  const second = n < 3 ? Math.max(first, 2 - n) : snap(slots, Math.max(first + 1, Math.round(n * b)), 1, first + 1, n - 1);
  const out: Segment[] = [];
  for (let i = 0; i < n; i++) {
    const slot = slots[i];
    if (i < first) {
      // Half speed: each eight bars are one four-bar line, a question and then its answer.
      const open = i % 2 === 0 && i < first - 1;
      out.push({
        bars: 8, role: i % 4 === 2 ? 'B' : 'A', section: 'man', label: L('慢板', 'Manban, slow'), join: i > 0, augment: true, range: LOW,
        energy: shade(i ? 2 : 1, slot, 1, 2), elaborate: Math.min(1, i), ending: open ? 'half' : 'full',
      });
    } else if (i < second) {
      const j = i - first;
      out.push({ bars: 8, role: j % 2 ? 'B' : 'A', section: 'zhong', label: L('中板', 'Zhongban, moderate'), join: j > 0, energy: shade(2, slot, 2, 3), elaborate: Math.min(2, 1 + j) });
    } else {
      // The quick tunes, and every fourth phrase the first tune again, in running notes.
      const j = i - second;
      const role = j % 4 === 2 ? 'B' : j % 4 === 3 ? 'A' : 'C';
      out.push({
        bars: 8, role, theme: role === 'B' ? 'D' : role, section: 'kuai', label: L('快板', 'Kuaiban, fast'), join: j > 0,
        energy: i === n - 1 ? 4 : shade(3, slot, 3, 4), elaborate: role === 'A' ? 3 : Math.min(2, j),
      });
    }
  }
  return out;
}

export const guzheng: StyleDef = {
  id: 'guzheng',
  name: L('古筝', 'Guzheng'),
  meter: METERS['4/4'],
  tempo: [96, 108],
  modes: ['major', 'mixolydian', 'dorian', 'minor'],
  pentatonicKey: true,
  swing: 0,
  humanize: 0.012,
  phrase: 8,
  characters: CHARACTERS,
  choose: (t) => (t.temper === 'still' || t.temper === 'plain' ? 'manban' : t.temper === 'dense' ? 'kuaiban' : 'zhongban'),
  // The sanban: two bars in short pieces (one where there is no room for more), four from there on.
  opening: (info) => {
    const bars = [2, 2, 4, 4][info.traits.sizeClass];
    return { bars: Math.min(bars, info.cap), chords: ['I', 'I', 'I', 'I'], label: L('散板', 'Sanban, free') };
  },
  form: quickening,
  closing: (info) => ({ restate: 2, cadence: info.totalBars < 24 ? ['V'] : ['V', 'V'], last: 'I', slow: [2, 0.5] }),
  progressions: (mode) => BY_MODE[mode] ?? BY_MODE.major!,
  melody: { kind: 'tonal', pentatonic: true, range: RANGE, rhythms: RHYTHMS, alt: FAST_RHYTHMS },
  reverb: { size: 0.85, damp: 0.4 },
  echo: { beats: 1, feedback: 0 },
  master: {},
  layers: [
    {
      name: L('古筝（右手）', 'Guzheng, right hand'), from: 1, gain: 0.5, pan: 0.12, reverb: 0.3, echo: 0,
      patch: { ...STRING, brightness: 0.72, decay: 3.2 },
      play: rightHand,
      intro: sanban,
      outro: rightOut,
    },
    {
      name: L('古筝（左手）', 'Guzheng, left hand'), from: 0, gain: 0.4, pan: -0.15, reverb: 0.3, echo: 0,
      patch: { ...STRING, brightness: 0.55, decay: 2.8 },
      play: leftHand,
      intro: sanbanBass,
    },
    {
      name: L('笛子', 'Dizi'), from: 2, gain: 0.26, pan: 0.25, reverb: 0.4, echo: 0,
      patch: { wave: 'flute', breath: 0.45, attack: 0.05, decay: 0.5, sustain: 0.85, release: 0.2, cutoff: 5200, vibrato: 0.26, vibratoDelay: 0.25, vibratoRate: 5.6, gm: 72 },
      play: dizi,
      intro: diziCall,
    },
    {
      name: L('低音弦', 'Low strings'), from: 2, gain: 0.34, pan: -0.25, reverb: 0.3, echo: 0,
      patch: { ...STRING, brightness: 0.3, decay: 4 },
      play: (ctx) => {
        const r = root(ctx, 0, 31);
        ctx.emit(0, ctx.steps, r, 0.75);
        if (!ctx.final) ctx.emit(0.3, ctx.steps, r + 7, 0.55);
      },
    },
    {
      name: L('木鱼与鼓', 'Wood block and drum'), from: 3, gain: 0.3, pan: 0.05, reverb: 0.25, echo: 0,
      patch: { wave: 'kit', kit: 'soft' },
      play: (ctx) => !ctx.final && drums(ctx, PERCUSSION[Math.max(3, ctx.energy)], 0.7),
    },
    {
      name: L('弦乐', 'Strings'), from: 4, gain: 0.12, pan: 0, reverb: 0.6, echo: 0,
      patch: { wave: 'supersaw', detune: 8, cutoff: 900, attack: 0.8, decay: 1, sustain: 0.85, release: 1.5, sampled: 'strings', gm: 48 },
      play: (ctx) => {
        const r = root(ctx, 0, 48);
        ctx.emit(0, ctx.steps, r, 0.5);
        ctx.emit(0, ctx.steps, r + 7, 0.45);
      },
    },
  ],
};
