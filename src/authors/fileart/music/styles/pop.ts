/**
 * Pop: verses, a pre-chorus that climbs, and a chorus built on a hook stated twice in each half,
 * over the progressions pop is made of: I–V–vi–IV, vi–IV–I–V and the royal road IV–V–iii–vi.
 * A violin sings the tune over the piano's chords, as a voice would; the band drops out for the
 * verses and the last choruses go up a whole tone.
 *
 * The kind of file picks the song. Words and silence get a slow ballad (silence a sad one, in
 * the minor); text that is not prose, regular data and mixed files a mid-tempo song with a
 * backbeat; packed bytes a dance track: four on the floor, piano stabs off the beat, an octave
 * bass and a plucked riff. Every song opens with its chorus hook on the piano alone, and ends
 * its own way: the ballad slows into its last chord, the dance track stops on a hit.
 *
 * The form is a song's, counted in four-bar units: verse, a four-bar pre-chorus, chorus, round
 * again, then the bridge and the last chorus a tone up. What a song may add is decided by the
 * file under that spot: a second verse when it opens quietly, a four-bar interlude (the hook
 * on the piano) where it moves into another section or falls silent, a chorus sung twice where
 * it is busy, a middle bridge in a long song, a quiet chorus before the last one.
 */

import { L } from '../../../../core/lang.ts';
import type { BarContext, Character, FormInput, Layer, Progressions, Segment, StyleDef } from '../compose.ts';
import { level, shade, turns } from '../form.ts';
import type { Cell } from '../melody.ts';
import { FILL, type Hit, arpeggio, bass, comp, drums, lead, root, through } from '../parts.ts';
import { METERS, type Mode } from '../theory.ts';

const MAJOR: Progressions = {
  main: ['I V vi IV I V vi IV', 'vi IV I V vi IV I V', 'I iii vi IV I iii IV V', 'I V vi iii IV I IV V'],
  pre: ['IV V iii vi IV V IV V', 'ii iii IV V ii iii IV V', 'IV IV V V iii vi IV V'],
  chorus: ['I V vi IV I V IV V', 'IV V iii vi IV V I I', 'vi IV I V vi IV V I', 'I V vi iii IV I IV V'],
  contrast: ['vi IV I V vi IV V V', 'IV V vi vi IV V iii vi', 'ii V I vi ii IV V V'],
};

const MINOR: Progressions = {
  main: ['i VI III VII i VI III VII', 'i iv VII III i iv V^ V^', 'i VII VI VII i VII VI V^'],
  pre: ['VI VII i i VI VII V^ V^', 'iv v VI VII iv v VI VII'],
  chorus: ['VI VII III i VI VII III V^', 'i VI III VII i VI VII i', 'VI VII v i VI VII V^ i'],
  contrast: ['iv VII III VI iv VII V^ V^', 'VI III VII i VI III V^ V^'],
};

const progressions = (mode: Mode): Progressions => (mode === 'minor' ? MINOR : MAJOR);

const SONG_SECTIONS = new Set(['verse', 'pre', 'chorus', 'bridge']);

/** How hard the band plays: 0 the intro and verses, 1 the pre-chorus and bridge, 2 the chorus. */
function drive(ctx: BarContext): number {
  if (ctx.section === 'quiet' || ctx.section === 'interlude') return 0;
  if (ctx.role === 'chorus') return 2;
  if (ctx.role === 'pre' || ctx.role === 'bridge') return 1;
  return ctx.energy >= 3 && SONG_SECTIONS.has(ctx.role) ? 1 : 0;
}

/** Whether the piece has a bass player; without one the piano's left hand keeps the pulse. */
const hasBass = (ctx: BarContext) => ctx.voices >= (ctx.character === 'dance' ? 4 : 3);

/** The mid-tempo song's comping: pushed chords, then the 3-3-2 figure, then eighths that lean on it. */
const GROOVE: readonly Hit[][] = [
  [[0, 5, 0.55], [6, 2, 0.4], [8, 5, 0.5], [14, 2, 0.4]],
  [[0, 3, 0.6], [3, 3, 0.45], [6, 2, 0.5], [8, 3, 0.55], [11, 3, 0.45], [14, 2, 0.5]],
  [[0, 2, 0.64], [2, 1, 0.4], [3, 3, 0.55], [6, 2, 0.58], [8, 2, 0.62], [10, 1, 0.4], [11, 3, 0.55], [14, 2, 0.58]],
];

/** The dance track's piano: stabs off the beat, then the house figure. */
const STABS: readonly Hit[][] = [
  [[2, 1.5, 0.5], [6, 1.5, 0.45], [10, 1.5, 0.5], [14, 1.5, 0.45]],
  [[0, 2, 0.55], [3, 2, 0.5], [6, 2, 0.55], [10, 2, 0.5], [12, 2, 0.48]],
  [[0, 2, 0.62], [3, 2, 0.55], [6, 2, 0.6], [8, 1.5, 0.5], [11, 2, 0.58], [14, 2, 0.6]],
];

/** A broken chord that climbs from the fifth over the bass and turns back, held under the pedal. */
function broken(ctx: BarContext, low: number): void {
  const chord = ctx.chordAt(0);
  const tones = [ctx.pitch(chord.root + 4, chord), ctx.pitch(chord.root + 7, chord), ctx.pitch(chord.root + 9, chord), ctx.pitch(chord.root + 11, chord)];
  const fitted = tones.map((p) => {
    while (p < low + 7) p += 12;
    while (p > low + 26) p -= 12;
    return p;
  });
  [0, 1, 2, 3, 2, 1, 2].forEach((k, i) => ctx.emit(2 + 2 * i, 14 - 2 * i, fitted[k], 0.4 + (i % 2 ? 0 : 0.06)));
}

/**
 * The piano. Ballad: broken chords in the verses, quarter-note chords in the pre-chorus, driving
 * eighths in the chorus. The other songs comp in their own rhythm.
 */
function piano(ctx: BarContext): void {
  if (ctx.final) return comp(ctx, [], 50, 70, 0.8, { roll: ctx.character === 'dance' ? 0 : 0.3 });
  // The interlude is the intro again: the hook on the piano.
  if (ctx.section === 'interlude') return pianoIntro(ctx);
  const d = drive(ctx);
  const low = root(ctx, 0, 36);
  if (ctx.character === 'dance') {
    // Without a bass player the left hand walks the four beats in octaves.
    if (hasBass(ctx)) ctx.emit(0, 3, low, 0.6);
    else for (let beat = 0; beat < 4; beat++) ctx.emit(beat * 4, 2, root(ctx, beat * 4, 36) + (beat % 2 ? 12 : 0), beat ? 0.5 : 0.62);
    return comp(ctx, STABS[d], 57, 74, 0.95);
  }
  if (ctx.character === 'groove') {
    ctx.emit(0, 5.5, low, 0.62);
    ctx.emit(6, 2, low, 0.42);
    ctx.emit(8, 7.5, root(ctx, 8, 36), 0.55);
    return comp(ctx, GROOVE[d], 55, 72, 0.9);
  }
  ctx.emit(0, d === 2 ? 7.5 : 15.5, low, 0.62);
  if (d === 2) {
    ctx.emit(0, 7.5, low + 12, 0.5);
    ctx.emit(8, 7.5, root(ctx, 8, 36) + 12, 0.5);
    const hits = [0, 2, 4, 6, 8, 10, 12, 14].map((s) => [s, 1.8, s % 4 === 0 ? 0.62 : 0.45] as const);
    return comp(ctx, hits, 55, 72, 0.9);
  }
  if (d === 1) return comp(ctx, [[0, 3.6, 0.6], [4, 3.6, 0.48], [8, 3.6, 0.55], [12, 3.6, 0.48]], 55, 72, 0.9);
  broken(ctx, low);
}

/**
 * The intro: the chorus hook on the piano alone (in octaves in the faster songs), over the plainest
 * left hand the song has.
 */
function pianoIntro(ctx: BarContext): void {
  const low = root(ctx, 0, 36);
  const grow = 0.62 + 0.2 * through(ctx);
  for (const n of ctx.melody) {
    const pitch = ctx.pitch(n.degree, ctx.chordAt(n.step));
    ctx.emit(n.step, n.len * 0.96, pitch, grow * (n.step === 0 ? 1 : 0.9));
    if (ctx.character !== 'ballad') ctx.emit(n.step, n.len * 0.9, pitch - 12, grow * 0.6);
  }
  if (ctx.character === 'dance') {
    ctx.emit(0, 3, low, 0.55);
    return comp(ctx, STABS[0], 52, 67, 0.7);
  }
  if (ctx.character === 'groove') {
    ctx.emit(0, 7.5, low, 0.58);
    ctx.emit(8, 7.5, root(ctx, 8, 36), 0.5);
    return comp(ctx, [[0, 7, 0.5], [8, 7, 0.45]], 50, 65, 0.8);
  }
  ctx.emit(0, 15.5, low, 0.58);
  comp(ctx, [[0, 15, 0.5]], 48, 64, 0.8, { roll: 0.5 });
}

type Grid = Record<number, string>;
const BEATS: Record<string, readonly Grid[]> = {
  ballad: [
    { 37: '....o.......o...', 42: 'o...o...o...o...' },
    { 36: 'x.......x.......', 37: '....o.......o...', 42: 'o.o.o.o.o.o.o.o.' },
    { 36: 'x......x..x.....', 38: '....x.......x...', 42: 'o-o-o-o-o-o-o-o-' },
  ],
  groove: [
    { 36: 'x.........o.....', 37: '....o.......o...', 42: 'o.o.o.o.o.o.o.o.' },
    { 36: 'x.....o...x.....', 38: '....x.......x...', 42: 'o.o.o.o.o.o.o.o.' },
    { 36: 'x.....x...x..o..', 38: '....x.......x..-', 42: 'o-o-o-o-o-o-o-o-', 54: '....o.......o...' },
  ],
  dance: [
    { 36: 'x...x...x...x...', 42: '..o...o...o...o.' },
    { 36: 'x...x...x...x...', 39: '....o.......o...', 42: 'o.o.o.o.o.o.o.o.' },
    { 36: 'x...x...x...x...', 38: '....x.......x...', 39: '....o.......o...', 42: 'o-.-o-.-o-.-o-.-', 46: '..o...o...o...o.' },
  ],
};

function kit(ctx: BarContext): void {
  if (ctx.final) return drums(ctx, {}, 0.7);
  const d = drive(ctx);
  const beat = BEATS[ctx.character]?.[d] ?? BEATS.ballad[d];
  const grid: Grid = ctx.fill ? { ...beat, ...FILL } : { ...beat };
  // A crash opens every chorus.
  if (d === 2 && ctx.bar === 0) grid[49] = 'x...............';
  drums(ctx, grid, 0.72);
}

/** In the intro the drums wait: a fill into the verse, and under the dance hook the kick from halfway. */
function kitIntro(ctx: BarContext): void {
  const last = ctx.bar === ctx.bars - 1;
  if (ctx.character === 'dance' && ctx.bar >= ctx.bars / 2) return drums(ctx, last ? { 36: 'x...x...x...x...', 38: '............o-ox' } : { 36: 'x...x...x...x...', 42: '..o...o...o...o.' }, 0.66);
  if (last && ctx.character !== 'ballad') drums(ctx, { 38: '............o-ox', 42: 'o...o...o...o...' }, 0.6);
}

/** The bass: whole notes in the ballad's verse and a 3-3-2 push in its chorus; octaves on the dance floor. */
function bassLine(ctx: BarContext): void {
  const d = drive(ctx);
  if (ctx.character === 'dance') {
    if (d === 0) return bass(ctx, 'r...r...', 2, 33, 0.8, 3);
    if (d === 1) return bass(ctx, '.r.r.r.r', 2, 33, 0.82, 1.6);
    return bass(ctx, ctx.fill ? 'r.oror.a' : 'r.or.ror', 2, 33, 0.88, 1.6);
  }
  if (ctx.character === 'groove') {
    if (d === 0) return bass(ctx, 'r..r....', 2, 33, 0.8, 5);
    if (d === 1) return bass(ctx, 'r..r..r.', 2, 33, 0.82, 4);
    return bass(ctx, ctx.fill ? 'r..rr.fa' : 'r..rr.f.', 2, 33, 0.86, 3);
  }
  if (d === 0) return bass(ctx, 'r.......', 2, 33, 0.8, 15);
  if (d === 1) return bass(ctx, 'r...r...', 2, 33, 0.8, 7.5);
  bass(ctx, ctx.fill ? 'r..r..ra' : 'r..r..r.', 2, 33, 0.85, 3);
}

/** Sustained strings from the pre-chorus on, voiced higher in the chorus. */
function pad(ctx: BarContext): void {
  const d = drive(ctx);
  if (!d && !ctx.final) return;
  comp(ctx, [[0, 16, d === 2 ? 0.7 : 0.55]], d === 2 ? 62 : 57, d === 2 ? 81 : 76);
}

/** The tune, louder in the chorus; the interlude leaves it to the piano. */
function melody(ctx: BarContext): void {
  if (ctx.section !== 'interlude') lead(ctx, [0.72, 0.8, 0.9][drive(ctx)], 0.95);
}

/** The dance track's plucked riff: chord tones on the off-beats, from the pre-chorus on. */
function pluck(ctx: BarContext): void {
  if (ctx.final || !drive(ctx)) return;
  arpeggio(ctx, drive(ctx) === 2 ? [0, -1, 2, 1, -1, 2, 3, -1] : [-1, 0, -1, 2, -1, 1, -1, 2], 2, 67, 86, 0.6, { accent: 0.1 });
}

/** A string countermelody under the chorus, written against the tune and the bass. */
function cello(ctx: BarContext): void {
  for (const n of ctx.counter) ctx.emit(n.step, n.len, ctx.pitch(n.degree, ctx.chordAt(n.step)), 0.5);
}

const PIANO = { wave: 'piano', sampled: 'piano', gm: 0 } as const;
/** Bowed strings: FM at a 1 : 1 ratio is the fallback for the recorded instrument. */
const BOW = { wave: 'fm', ratio: 1, indexDecay: 8, decay: 0.4, sustain: 0.85, vibratoDelay: 0.25, vibratoRate: 5.5 } as const;

const PIANO_LAYER: Layer = {
  name: L('钢琴', 'Piano'), from: 0, gain: 0.34, pan: -0.12, reverb: 0.3, echo: 0,
  patch: { ...PIANO, brightness: 0.42, release: 0.35 },
  play: piano,
  intro: pianoIntro,
};
const MELODY_LAYER: Layer = {
  name: L('旋律', 'Melody'), from: 0, gain: 0.42, pan: 0.08, reverb: 0.32, echo: 0.12,
  patch: { ...BOW, index: 1.6, cutoff: 3200, attack: 0.07, release: 0.3, vibrato: 0.16, sampled: 'violin', gm: 40 },
  play: melody,
};
const BASS_LAYER: Layer = {
  name: L('贝斯', 'Bass'), from: 1, gain: 0.48, pan: 0, reverb: 0.05, echo: 0,
  patch: { wave: 'pluck', brightness: 0.22, decay: 2.6, release: 0.15, gm: 33 },
  play: bassLine,
  // The bass joins the hook for its second half, except in the ballad.
  intro: (ctx) => ctx.character !== 'ballad' && ctx.bar >= ctx.bars / 2 && bass(ctx, 'r.......', 2, 33, 0.7, 15),
};
const DRUM_LAYER: Layer = {
  name: L('鼓', 'Drums'), from: 2, gain: 0.44, pan: 0, reverb: 0.12, echo: 0,
  patch: { wave: 'kit', kit: 'soft' },
  play: kit,
  intro: kitIntro,
};
const STRING_LAYER: Layer = {
  name: L('弦乐', 'Strings'), from: 2, gain: 0.16, pan: 0.2, reverb: 0.55, echo: 0,
  patch: { wave: 'supersaw', detune: 12, cutoff: 1800, attack: 0.5, decay: 1, sustain: 0.85, release: 1.2, sampled: 'strings', gm: 48 },
  play: pad,
  // Under the ballad's hook the strings hold the chord, very softly.
  intro: (ctx) => ctx.character === 'ballad' && comp(ctx, [[0, 16, 0.35 + 0.2 * through(ctx)]], 57, 76),
};
const CELLO_LAYER: Layer = {
  name: L('大提琴', 'Cello'), from: 3, gain: 0.22, pan: -0.25, reverb: 0.45, echo: 0,
  patch: { ...BOW, index: 1.3, cutoff: 1800, attack: 0.09, release: 0.35, vibrato: 0.12, sampled: 'cello', gm: 42 },
  play: cello,
};

/**
 * The dance band: the drums come before the bass, a tight electronic kit, a brighter bass, a
 * plucked riff. The tune goes to a bright FM lead: a bowed violin does not sit on a drum machine.
 */
const DANCE_LAYERS: readonly Layer[] = [
  PIANO_LAYER,
  {
    ...MELODY_LAYER, gain: 0.36, echo: 0.2,
    patch: { wave: 'fm', ratio: 2, index: 2, indexDecay: 0.45, attack: 0.008, decay: 0.3, sustain: 0.72, release: 0.16, cutoff: 5200, vibrato: 0.1, vibratoDelay: 0.3, vibratoRate: 5.5, gm: 85 },
  },
  { ...DRUM_LAYER, from: 1, gain: 0.46, reverb: 0.08, patch: { wave: 'kit', kit: 'electro' } },
  { ...BASS_LAYER, patch: { wave: 'pluck', brightness: 0.42, decay: 1.6, release: 0.08, gm: 36 } },
  STRING_LAYER,
  {
    name: L('拨弦', 'Pluck'), from: 2, gain: 0.2, pan: 0.3, reverb: 0.3, echo: 0.25,
    patch: { wave: 'modal', decay: 0.5, click: 0.25, brightness: 0.6, release: 0.15, sampled: 'marimba', gm: 12 },
    play: pluck,
  },
  CELLO_LAYER,
];

/** Rhythms with more push for the faster songs: off-beat entries and tied eighths. */
const FAST_RHYTHMS: readonly Cell[] = [
  [[0, 2], [2, 2], [4, 2], [6, 4], [10, 2], [12, 4]],
  [[2, 2], [4, 2], [6, 2], [8, 2], [10, 6]],
  [[0, 3], [3, 3], [6, 2], [8, 4], [12, 4]],
  [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]],
  [[0, 4], [6, 2], [8, 2], [10, 2], [12, 4]],
];
const FAST_HOOKS: readonly Cell[] = [
  [[0, 2], [2, 2], [4, 2], [6, 2], [8, 4], [12, 4]],
  [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]],
  [[0, 2], [3, 3], [6, 2], [8, 2], [10, 6]],
  [[0, 4], [4, 2], [6, 4], [10, 2], [12, 4]],
  [[2, 2], [4, 2], [6, 2], [8, 4], [12, 2], [14, 2]],
];

const RANGE = [62, 84] as const;

const CHARACTERS: Record<string, Character> = {
  ballad: {
    name: L('抒情慢歌', 'Ballad'), tempo: [60, 76],
    // Silence sings the sad one.
    mode: (t) => (t.temper === 'still' || t.pick(4, 0xba11) === 0 ? 'minor' : 'major'),
  },
  groove: {
    name: L('中速', 'Mid-tempo'), tempo: [88, 108], modes: ['major', 'major', 'major', 'minor'],
    melody: { kind: 'tonal', range: RANGE, rhythms: FAST_RHYTHMS, hooks: FAST_HOOKS },
  },
  dance: {
    name: L('舞曲', 'Dance'), tempo: [116, 128], humanize: 0.004,
    mode: (t) => (t.pick(2, 0xda2c) ? 'minor' : 'major'),
    melody: { kind: 'tonal', range: RANGE, rhythms: FAST_RHYTHMS, hooks: FAST_HOOKS },
    echo: { beats: 0.75, feedback: 0.22 },
    reverb: { size: 0.55, damp: 0.5 },
    layers: DANCE_LAYERS,
  },
};

/* ------------------------------------------------------------------ form */

type Part = 'verse' | 'pre' | 'chorus' | 'bridge' | 'interlude' | 'quiet';
const NAMES: Record<Part, ReturnType<typeof L>> = {
  verse: L('主歌', 'Verse'), pre: L('导歌', 'Pre-chorus'), chorus: L('副歌', 'Chorus'), bridge: L('桥段', 'Bridge'),
  interlude: L('间奏', 'Interlude'), quiet: L('轻声副歌', 'Quiet chorus'),
};

/** Songs too short for a bridge, by their length in four-bar units. */
const SHORT: ReadonlyArray<ReadonlyArray<readonly [Part, number]>> = [
  [],
  [['chorus', 1]],
  [['chorus', 2]],
  [['verse', 1], ['chorus', 2]],
  [['verse', 2], ['chorus', 2]],
  [['verse', 2], ['pre', 1], ['chorus', 2]],
  [['verse', 2], ['pre', 2], ['chorus', 2]],
  [['verse', 2], ['pre', 1], ['chorus', 2], ['chorus', 2]],
  [['verse', 2], ['pre', 1], ['chorus', 2], ['bridge', 1], ['chorus', 2]],
];

/** The song's parts in order, each with its length in units. */
function layout({ units: n, slots }: FormInput): Array<readonly [Part, number]> {
  if (n < SHORT.length) return SHORT[n].slice();
  const out: Array<readonly [Part, number]> = [];
  let at = 0;
  const add = (part: Part, units: number) => {
    out.push([part, units]);
    at += units;
  };
  const quiet = (i: number) => level(slots[Math.min(n - 1, i)]) <= 2;
  // The ending is kept back: the bridge and the last chorus.
  let left = n - 4;
  let lastQuiet = false;
  for (let cycle = 0; left >= 5; cycle++) {
    left -= 5;
    const last = left < 5;
    // What this round may add. The last round takes up exactly what is left over.
    const room = (cost: number) => (last ? left >= cost : left - cost >= 5);
    const take = (cost: number) => (left -= cost);
    if (cycle > 0 && room(1) && (last ? left % 2 === 1 : turns(slots, at) || level(slots[at]) === 0)) {
      take(1);
      add('interlude', 1);
    }
    add('verse', 2);
    if (cycle === 0 && room(2) && quiet(0)) {
      take(2);
      add('verse', 2);
    }
    const long = last && left % 2 === 1;
    if (long) take(1);
    add('pre', long ? 2 : 1);
    add('chorus', 2);
    if (room(2) && (last ? left >= 4 || !quiet(n - 3) : cycle > 0 && level(slots[at]) >= 3)) {
      take(2);
      add('chorus', 2);
    }
    if (!last && cycle % 3 === 2 && room(2)) {
      take(2);
      add('bridge', 2);
    }
    if (last && left >= 2) {
      take(2);
      lastQuiet = true;
    }
  }
  add('bridge', 2);
  if (lastQuiet) add('quiet', 2);
  add('chorus', 2);
  return out;
}

function song(input: FormInput): Segment[] {
  const { units: n, slots } = input;
  const parts = layout(input);
  const out: Segment[] = [];
  let at = 0;
  let verse = 0;
  parts.forEach(([part, units], i) => {
    const slot = slots[Math.min(n - 1, at)];
    const before = parts[i - 1]?.[0];
    const final = part === 'chorus' && i === parts.length - 1;
    const seg: Segment = { bars: units * 4, role: 'chorus', section: part, label: NAMES[part], energy: 3, join: before === part };
    if (part === 'verse') {
      // The file still shades each section: busy bytes play it a step harder, empty ones softer.
      seg.role = 'verse';
      seg.theme = slot.motif % 2 ? 'C' : 'A';
      seg.energy = verse = shade(1, slot, 0, 2);
      if (units === 1) seg.ending = 'half';
    } else if (part === 'pre') {
      // A song builds: the pre-chorus never drops below its verse. Four bars take the progression's second half.
      seg.role = 'pre';
      seg.energy = Math.max(verse, shade(2, slot, 1, 3));
      if (units === 1) seg.from = 4;
    } else if (part === 'bridge') {
      seg.role = 'bridge';
      seg.energy = shade(2, slot, 1, 3);
      if (units === 1) seg.ending = 'half';
    } else if (part === 'interlude') {
      seg.energy = 1;
      seg.ending = 'half';
    } else if (part === 'quiet') {
      seg.energy = 1;
    } else if (final && n >= 8) {
      // The last chorus carries the climax, a whole tone up in a song long enough to have earned it.
      seg.energy = 4;
      seg.join = false;
      if (n >= 12) seg.shift = 2;
    }
    out.push(seg);
    at += units;
  });
  return out;
}

export const pop: StyleDef = {
  id: 'pop',
  name: L('流行', 'Pop'),
  meter: METERS['4/4'],
  tempo: [60, 76],
  modes: ['major', 'major', 'major', 'minor'],
  swing: 0,
  humanize: 0.012,
  phrase: 8,
  characters: CHARACTERS,
  choose: (t) => (t.temper === 'still' || t.temper === 'prose' ? 'ballad' : t.temper === 'dense' ? 'dance' : 'groove'),
  // The chorus hook, instrumental: four bars, two in a short song, one in the shortest.
  opening: (info) => ({ bars: Math.min(info.traits.sizeClass ? 4 : 2, Math.max(1, info.cap)), from: 0, tune: true }),
  unit: 4,
  form: song,
  closing: (info) => (info.character === 'dance'
    ? { restate: 2, cadence: ['IV V'], last: 'I' }
    : info.character === 'groove'
      ? { restate: 2, cadence: ['IV', 'V'], last: 'I', slow: [1, 0.2] }
      : info.totalBars < 24
        ? { restate: 2, cadence: ['IV V'], last: 'I', slow: [1, 0.35] }
        : { restate: 2, cadence: ['IV', 'Vsus4 V'], last: 'I', slow: [2, 0.35] }),
  song: true,
  counter: { low: 50, high: 72, suspensions: true },
  elaborate: 1,
  progressions,
  melody: {
    kind: 'tonal',
    range: RANGE,
    rhythms: [
      [[0, 2], [2, 2], [4, 2], [6, 2], [8, 4], [12, 4]],
      [[2, 2], [4, 2], [6, 2], [8, 6], [14, 2]],
      [[0, 3], [3, 3], [6, 2], [8, 8]],
      [[0, 2], [2, 2], [4, 4], [10, 2], [12, 4]],
      [[2, 2], [4, 4], [8, 2], [10, 6]],
    ],
    hooks: [
      [[0, 4], [4, 2], [6, 6], [12, 4]],
      [[0, 3], [3, 3], [6, 4], [10, 6]],
      [[0, 2], [2, 2], [4, 2], [6, 4], [10, 6]],
      [[0, 6], [6, 2], [8, 4], [12, 4]],
      [[2, 2], [4, 2], [6, 4], [10, 2], [12, 4]],
    ],
  },
  reverb: { size: 0.7, damp: 0.45 },
  echo: { beats: 0.75, feedback: 0.18 },
  master: {},
  layers: [PIANO_LAYER, MELODY_LAYER, BASS_LAYER, DRUM_LAYER, STRING_LAYER, CELLO_LAYER],
};
