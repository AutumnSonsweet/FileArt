/**
 * Blues: twelve-bar choruses, laid out the way a verse is sung. The lead states a two-bar line
 * over the I chord, another instrument answers it in the two bars left open, the line comes back
 * over the IV chord and is answered again, and a different line over V and IV brings it home to
 * the tonic: AAB, call and response. Bars eleven and twelve are the turnaround. Minor thirds
 * are bent toward the major third over the I chord and left flat over the IV, where they are
 * its seventh.
 *
 * The lines are stock phrases of the idiom, written out below; the file's first bytes choose
 * which, and each bar's own bytes bend, nudge or double a note in that bar only. The guitar
 * leads, the piano (or the organ, or in the smallest pieces the guitar's own low strings)
 * answers.
 *
 * The form is a string of choruses, as on a bandstand: the head, the guitar's choruses, a
 * chorus handed to the keys while the guitar answers, a stop-time chorus (one hit a bar under
 * the returning guitar), and the last chorus. Left to itself the band takes these in turn;
 * where the file moves into another section, what it finds there decides: stop-time for a
 * quiet stretch, the keys for text, the guitar for anything busier.
 *
 * The kind of file picks the tempo and feel: a slow blues in triplets, a medium shuffle, or a
 * jump blues over a walking bass. A piece starts "from the five", on the last four bars of the
 * form with the answer line and the turnaround, and ends on the stock ending: the walk-down,
 * the chord a half step above, and the tonic ninth.
 */

import { Rng, mix } from '../../../../core/rng.ts';
import { L } from '../../../../core/lang.ts';
import type { BarContext, Character, FormInput, PhraseInput, Role, Segment, StyleDef } from '../compose.ts';
import { arcEnergy, level, turns } from '../form.ts';
import type { MelodyNote } from '../melody.ts';
import { type Hit, comp, drums, root, walk } from '../parts.ts';
import { type Key, METERS, mod } from '../theory.ts';

/**
 * A phrase: [step, length, semitones above the tonic, bend]. Steps are sixteenths; under the
 * shuffle the first three of each beat fall on its triplet, so `0 1 2` is a triplet. A negative
 * bend starts the note that many semitones flat and pushes it up to pitch; the lines never bend
 * downward.
 */
type Lick = ReadonlyArray<readonly [step: number, len: number, semi: number, bend?: number]>;

/** The call: two bars, done by the third beat of the second so the answer has room. */
const CALLS: readonly Lick[] = [
  [[0, 2, 12], [2, 2, 15, -1], [4, 4, 12], [10, 2, 10], [12, 8, 12]],
  [[2, 2, 12], [4, 2, 10], [6, 2, 7], [8, 1, 7], [9, 1, 6], [10, 2, 5], [12, 2, 3], [14, 2, 0], [16, 6, 3]],
  [[0, 2, 0], [2, 2, 3], [4, 2, 5], [6, 2, 7, -1], [8, 4, 7], [12, 2, 10], [14, 8, 12]],
  [[0, 2, 7], [2, 2, 7], [4, 2, 10], [6, 4, 7], [12, 2, 5], [14, 2, 3], [16, 6, 7]],
  [[0, 1, 7], [1, 1, 10], [2, 2, 12], [4, 4, 10], [8, 1, 7], [9, 1, 5], [10, 2, 3], [12, 4, 5], [18, 2, 3], [20, 4, 0]],
  [[2, 2, 4], [4, 2, 7], [6, 2, 9], [8, 6, 12], [14, 2, 9], [16, 2, 7], [18, 6, 4]],
  [[0, 3, 0], [3, 1, -2], [4, 2, 0], [6, 2, 3], [8, 4, 0], [14, 2, -2], [16, 2, -5], [18, 6, 0]],
  [[2, 2, 10], [4, 2, 12], [6, 4, 15, -2], [10, 2, 12], [12, 2, 10], [14, 4, 12], [20, 4, 7]],
];

/** The third line, over V then IV, landing on the tonic at the start of bar eleven (step 32). */
const ANSWERS: readonly Lick[] = [
  [[0, 2, 12], [2, 2, 10], [4, 2, 7], [6, 2, 5], [8, 6, 7], [16, 2, 10], [18, 2, 7], [20, 2, 5], [22, 2, 3], [24, 4, 0], [30, 2, -2], [32, 4, 0]],
  [[2, 2, 7], [4, 2, 10], [6, 6, 12, -2], [12, 2, 10], [14, 2, 7], [16, 4, 5], [20, 1, 7], [21, 1, 5], [22, 2, 3], [24, 2, 0], [26, 2, 3], [28, 4, 5], [32, 4, 0]],
  [[0, 4, 7], [4, 2, 9], [6, 2, 7], [8, 6, 5], [16, 2, 9], [18, 2, 7], [20, 2, 5], [22, 2, 3], [24, 6, 0], [30, 2, -3], [32, 4, 0]],
  [[0, 6, 14, -2], [6, 2, 12], [8, 2, 10], [10, 2, 12], [12, 4, 7], [16, 6, 10, -1], [22, 2, 7], [24, 2, 5], [26, 2, 3], [28, 2, 0], [30, 2, -2], [32, 4, 0]],
  [[0, 2, 2], [2, 2, 5], [4, 2, 7], [6, 2, 6], [8, 4, 7], [12, 2, 10], [14, 2, 7], [16, 2, 5], [18, 2, 3], [20, 4, 5], [24, 2, 3], [26, 2, 0], [28, 4, -2], [32, 4, 0]],
];

/** What the other instrument says in the bars the line leaves open. */
const REPLIES: readonly Lick[] = [
  [[4, 1, 12], [5, 1, 15], [6, 2, 12], [8, 1, 10], [9, 1, 12], [10, 2, 10], [12, 6, 7]],
  [[2, 2, 7], [4, 2, 10], [6, 2, 12], [8, 6, 10], [14, 2, 7], [16, 6, 4, -1]],
  [[0, 1, 15], [1, 1, 12], [2, 2, 10], [4, 1, 12], [5, 1, 10], [6, 2, 7], [8, 4, 5], [12, 2, 3], [14, 6, 0]],
  [[4, 2, 12], [6, 2, 12], [10, 2, 10], [12, 8, 12]],
  [[2, 2, 0], [4, 2, 3], [6, 2, 5], [8, 2, 7], [10, 4, 10], [14, 2, 7], [16, 6, 12]],
  [[6, 2, 10], [8, 1, 12], [9, 1, 10], [10, 2, 7], [12, 2, 10], [14, 8, 7]],
];

/**
 * The turnaround, from the second beat of bar eleven: a line that falls by half steps from the
 * flat seventh to the fifth under a repeated tonic, in triplets, then a walk up to the V chord.
 */
const TURNAROUND: Lick = [
  [4, 1, 10], [5, 1, 12], [6, 2, 10], [8, 1, 9], [9, 1, 12], [10, 2, 9], [12, 1, 8], [13, 1, 12], [14, 2, 8],
  [16, 4, 7], [20, 1, 5], [21, 1, 6], [22, 2, 7], [24, 6, 7], [24, 6, 11], [24, 6, 14],
];

/** The ending: the same walk-down, the ninth chord a half step above the tonic, and the same shape a fret lower, home. */
const ENDING: Lick = [
  [0, 3, 12], [4, 1, 10], [5, 1, 12], [6, 2, 10], [8, 1, 9], [9, 1, 12], [10, 2, 9], [12, 1, 8], [13, 1, 12], [14, 2, 8],
  [16, 6, 7], [24, 7, 11], [24, 7, 15], [24, 7, 17],
  [32, 16, 0], [32, 16, 10], [32, 16, 14], [32, 16, 16],
];

const SCALE = [0, 3, 5, 6, 7, 10];

/** The next note of the blues scale above or below. */
function neighbour(semi: number, dir: number): number {
  for (let p = semi + dir; ; p += dir) if (SCALE.includes(mod(p, 12))) return p;
}

/** The tonic the lead plays around, between A3 and A♭4. */
function tonicOf(key: Key, shift: number): number {
  const t = key.base + shift;
  return t < 57 ? t + 12 : t;
}

type Who = 'guitar' | 'piano' | 'organ';

interface Chorus {
  solo: Who;
  answer: Who;
  /** The band plays one hit a bar for the first four bars. */
  stop: boolean;
  /** The lead plays the turnaround itself; otherwise whoever answers does. */
  turn: boolean;
}

/** Who answers the guitar: the piano when the band has one, else the organ, else the guitar itself. */
const keysOf = (voices: number): Who => (voices >= 5 ? 'piano' : voices >= 3 ? 'organ' : 'guitar');

/** How a chorus is played, from what the form calls it (see `choruses`). */
function chorusOf(section: string, index: number, voices: number): Chorus {
  const keys = keysOf(voices);
  const handed = section === 'keys' && keys !== 'guitar';
  return { solo: handed ? keys : 'guitar', answer: handed ? 'guitar' : keys, stop: section === 'stop', turn: index % 2 === 0 };
}

/**
 * At a jump tempo three notes inside one beat are a blur: the first two become one, so the line
 * moves in swung eighths.
 */
function thin(lick: Lick): Lick {
  const out: Array<Lick[number]> = [];
  for (let i = 0; i < lick.length; i++) {
    const [step, len, semi, bend] = lick[i];
    const next = lick[i + 1];
    if (len === 1 && step % 4 === 0 && next && next[0] === step + 1 && next[1] === 1) {
      out.push([step, 2, semi, bend]);
      i++;
    } else out.push(lick[i]);
  }
  return out;
}

/** One chorus of the lines, the opening from the five, or the ending. Voice 1 is the answering instrument. */
function bluesLine(input: PhraseInput): MelodyNote[] {
  const { role, seed, regions, key, shift, energy, chordAt, bars } = input;
  const tonic = tonicOf(key, shift);
  const out: MelodyNote[] = [];
  const put = (lick: Lick, at: number, voice: number, { raw = false, lift = 0 } = {}) => {
    lick.forEach(([s, l, semi, bend], i) => {
      const step = at + s;
      if (step < 0 || step >= bars * 16) return;
      const bar = Math.floor(step / 16);
      const chord = chordAt(bar, step % 16).root;
      let p = semi;
      let slide = bend ?? 0;
      let len = l;
      if (!raw) {
        // The blue third: pushed up to the major third over I, left flat over IV.
        if (chord === 0 && mod(p, 12) === 3 && len >= 2 && !slide) [p, slide] = [p + 1, -1];
        else if (chord === 3 && mod(p, 12) === 4) p -= 1;
        // This bar's bytes bend, nudge or double a note; a uniform stretch plays the line as written.
        const reg = regions[bar];
        if (reg && reg.odd > 0) {
          const rng = new Rng(mix(reg.hash, s, voice));
          // One note in three is marked whatever the dice say, so the bar is always heard to differ.
          const roll = rng.float() * ((reg.hash >>> 3) % 3 === i % 3 ? 0.24 : 1);
          const landing = i === lick.length - 1;
          if (roll < 0.12 && !slide) slide = len >= 4 ? -2 : -1;
          else if (roll < 0.18 && !landing && !slide) p = neighbour(p, rng.chance(0.5) ? 1 : -1);
          else if (roll < 0.24 && len >= 4) {
            len = len / 2;
            out.push({ step: step + len, len, degree: 0, pitch: tonic + p + lift, voice: voice || undefined });
          }
        }
      }
      out.push({ step, len, degree: 0, pitch: tonic + p + lift, slide: slide || undefined, voice: voice || undefined });
    });
  };

  if (role === 'outro') {
    put(ENDING, 0, 0, { raw: true });
    return out;
  }
  const offset = role === 'C' ? 16 : role === 'B' ? 8 : 0;
  const eased = (lick: Lick) => (input.character === 'jump' ? thin(lick) : lick);
  const answer = eased(ANSWERS[seed[offset + 1] % ANSWERS.length]);
  const turnaround = eased(TURNAROUND);
  if (role === 'intro') {
    // The last four bars of the form, or as many of them as the intro has.
    const at = (bars - 4) * 16;
    put(answer, at, 0);
    put(turnaround, at + 32, 0, { raw: true });
    return out;
  }
  const call = eased(CALLS[seed[offset] % CALLS.length]);
  const first = seed[offset + 2] % REPLIES.length;
  const second = (first + 1 + (seed[offset + 3] % (REPLIES.length - 1))) % REPLIES.length;
  const chorus = chorusOf(input.section, input.index, input.voices);
  // At the climax a line that sits low is played an octave up, where the instrument allows.
  const top = call.reduce((m, [, , semi]) => Math.max(m, semi), 0);
  const lift = energy >= 4 && chorus.solo === 'guitar' && top <= 12 && tonic + top + 12 <= 86 ? 12 : 0;
  put(call, 0, 0, { lift });
  // Under stop-time the lead carries on alone through the gap.
  put(eased(REPLIES[first]), 32, chorus.stop ? 0 : 1);
  if (energy >= 3) {
    // Two notes of pickup into the repeat of the line.
    const start = call[0][2];
    put([[60 - 64, 2, neighbour(neighbour(start, -1), -1)], [62 - 64, 2, neighbour(start, -1)]], 64, 0, { lift });
  }
  put(call, 64, 0, { lift });
  put(eased(REPLIES[second]), 96, 1);
  put(answer, 128, 0);
  // The last chorus keeps only the walk up to the V chord: the walk-down belongs to the ending.
  const last = input.index === input.count - 1;
  put(last ? turnaround.filter(([s]) => s >= 16) : turnaround, 160, chorus.turn || last ? 0 : 1, { raw: true });
  return out;
}

/* ------------------------------------------------------------------ band */

const inBody = (ctx: BarContext) => ctx.body >= 0;
const chorus = (ctx: BarContext): Chorus => (inBody(ctx)
  ? chorusOf(ctx.section, ctx.phrase, ctx.voices)
  : { solo: 'guitar', answer: 'guitar', stop: false, turn: true });
const stopped = (ctx: BarContext) => inBody(ctx) && ctx.bar < 4 && chorus(ctx).stop;

/**
 * Play the notes of this bar that fall to `who`: the lead's when it solos, the replies when it
 * answers. Returns whether it played anything. Only strings bend; the keys crush a grace note.
 */
function lines(ctx: BarContext, who: Who, vel: number): boolean {
  const c = chorus(ctx);
  let played = false;
  for (const n of ctx.melody) {
    if (n.pitch === undefined) continue;
    const reply = !!n.voice;
    if ((reply ? c.answer : c.solo) !== who) continue;
    // Answering itself, the guitar drops to its low strings; the piano answers an octave up.
    const octave = who === 'piano' ? 12 : reply && c.solo === 'guitar' && c.answer === 'guitar' ? -12 : 0;
    const pitch = n.pitch + octave;
    const loud = vel * (reply ? 0.85 : 1) * (n.step % 4 === 0 ? 1 : 0.88);
    if (who === 'guitar') ctx.emit(n.step, n.len * 0.95, pitch, loud, n.slide);
    else {
      if (n.slide && who === 'piano' && n.step >= 0.4) ctx.emit(n.step - 0.35, 0.5, pitch + Math.sign(n.slide), loud * 0.6);
      ctx.emit(n.step, n.len * (who === 'organ' ? 1 : 0.95), pitch, loud);
    }
    played = true;
  }
  return played;
}

/** One short hit on the downbeat: the band under stop-time. */
function hit(ctx: BarContext, low: number, high: number): void {
  comp(ctx, [[0, 2, 0.8]], low, high, 0.9);
}

/** Boogie-woogie bass in eighths: root, third, fifth, sixth, flat seventh and back. */
function boogie(ctx: BarContext): void {
  const r = root(ctx, 0, 33);
  const line = [0, 4, 7, 9, 10, 9, 7, 4];
  line.forEach((d, i) => ctx.emit(i * 2, 1.9, r + d, i % 2 ? 0.7 : 0.85));
}

/** The slow blues bass: a note a beat, up through the chord one bar and down the next, each leaning into the next. */
function slowBass(ctx: BarContext): void {
  const r = root(ctx, 0, 33);
  const line = ctx.bar % 2 ? [12, 10, 9, 7] : [0, 4, 7, 9];
  line.forEach((d, beat) => {
    ctx.emit(beat * 4, 2.2, r + d, beat % 2 ? 0.72 : 0.86);
    ctx.emit(beat * 4 + 2, 1.8, r + d, 0.5);
  });
}

function bassLine(ctx: BarContext): void {
  const r = root(ctx, 0, 33);
  if (ctx.final) return ctx.emit(0, 16, r, 0.85);
  if (stopped(ctx)) return ctx.emit(0, 2.5, r, 0.9);
  if (ctx.character === 'slow') return slowBass(ctx);
  if (ctx.character === 'jump' || ctx.energy >= 3) return walk(ctx, 31, 0.85);
  boogie(ctx);
}

/** Organ: a held chord when calm, stabs off the beat as the band heats up. */
const STABS: Record<number, Hit[]> = {
  0: [[0, 15, 0.6]],
  1: [[0, 15, 0.6]],
  2: [[6, 2, 0.7], [14, 2, 0.7]],
  3: [[0, 2, 0.6], [6, 2, 0.75], [14, 2, 0.75]],
  4: [[0, 2, 0.7], [6, 2, 0.8], [10, 2, 0.6], [14, 2, 0.8]],
};

function organ(ctx: BarContext): void {
  if (ctx.final) return comp(ctx, [], 55, 72, 0.85);
  if (stopped(ctx)) {
    lines(ctx, 'organ', 0.8);
    return hit(ctx, 55, 72);
  }
  if (lines(ctx, 'organ', 0.8)) return;
  // The slow blues holds its chords longer.
  comp(ctx, ctx.character === 'slow' && ctx.energy <= 3 ? [[0, 15, 0.6]] : STABS[ctx.energy], 55, 72, 0.85);
}

/** Piano: its lines when it has them; otherwise, once the band is loud, chords in triplets or off the beat. */
function piano(ctx: BarContext): void {
  if (ctx.final) return comp(ctx, [], 60, 79, 0.7, { roll: 0.2 });
  const played = lines(ctx, 'piano', 0.78);
  if (stopped(ctx)) return hit(ctx, 60, 79);
  if (played || ctx.energy < 3) return;
  if (ctx.character === 'jump') return comp(ctx, [[2, 1.5, 0.5], [6, 1.5, 0.55], [10, 1.5, 0.5], [14, 1.5, 0.55]], 60, 79);
  const hits: Hit[] = [];
  for (let beat = ctx.energy >= 4 ? 0 : 1; beat < 4; beat += ctx.energy >= 4 ? 1 : 2) for (let k = 0; k < 3; k++) hits.push([beat * 4 + k, 0.9, k ? 0.38 : 0.5]);
  comp(ctx, hits, 64, 81);
}

/** The rhythm guitar's shuffle: root and fifth, root and sixth, two eighths each. */
function rhythm(ctx: BarContext): void {
  const r = root(ctx, 0, 40);
  if (ctx.final) return;
  if (stopped(ctx)) {
    ctx.emit(0, 2, r, 0.7);
    ctx.emit(0, 2, r + 7, 0.6);
    return;
  }
  for (let i = 0; i < 8; i++) {
    const top = i % 4 < 2 ? 7 : 9;
    ctx.emit(i * 2, 1.7, r, i % 2 ? 0.4 : 0.52);
    ctx.emit(i * 2, 1.7, r + top, i % 2 ? 0.42 : 0.55);
  }
}

type Grid = Record<number, string>;
/** Beats by energy, 2 to 4. Under the shuffle `x-o.` is a triplet. */
const BEATS: Record<string, Record<number, Grid>> = {
  shuffle: {
    2: { 51: 'o.o.o.o.o.o.o.o.', 38: '....o.......o...' },
    3: { 36: 'o.......o.......', 51: 'o.-.o.-.o.-.o.-.', 38: '....x.......x...' },
    4: { 36: 'o.......o.....o.', 51: 'x.o.x.o.x.o.x.o.', 38: '....x.......x...', 44: '....o.......o...' },
  },
  slow: {
    2: { 51: 'x-o.x-o.x-o.x-o.', 37: '....o.......o...' },
    3: { 36: 'o.......o.o.....', 51: 'x-o.x-o.x-o.x-o.', 38: '....x.......x...' },
    4: { 36: 'o.....o.o.o.....', 51: 'xoo.xoo.xoo.xoo.', 38: '....x.......x.-o', 44: '....o.......o...' },
  },
  jump: {
    2: { 51: 'x.o.x.o.x.o.x.o.', 44: '....o.......o...', 38: '....o.......o...' },
    3: { 36: 'o...o...o...o...', 51: 'x.o.x.o.x.o.x.o.', 38: '....x.......x...', 44: '....o.......o...' },
    4: { 36: 'x...x...x...x...', 51: 'x.oxx.oxx.oxx.ox', 38: '....x.....-.x...', 44: '....o.......o...' },
  },
};

function kit(ctx: BarContext): void {
  if (ctx.final) return drums(ctx, {}, 0.75);
  if (stopped(ctx)) return drums(ctx, { 36: 'x...............', 38: 'x...............' }, 0.8);
  const beats = BEATS[ctx.character] ?? BEATS.shuffle;
  const grid = beats[Math.min(4, Math.max(2, ctx.energy))];
  // A triplet on the snare closes every chorus, and the bars before stop-time lets go.
  const turn = ctx.bar === ctx.bars - 1 && ctx.role !== 'outro';
  drums(ctx, turn ? { ...grid, 38: '....x.......xoo.' } : grid, 0.75);
}

const CHARACTERS: Record<string, Character> = {
  slow: { name: L('慢板布鲁斯', 'Slow blues'), tempo: [70, 84], echo: { beats: 0.75, feedback: 0.2 } },
  shuffle: { name: L('摇摆', 'Shuffle'), tempo: [96, 120] },
  jump: { name: L('跳跃布鲁斯', 'Jump blues'), tempo: [132, 152], swing: 0.85, humanize: 0.008 },
};

/* ------------------------------------------------------------------ form */

type Kind = 'head' | 'guitar' | 'keys' | 'stop' | 'out';
/** The order the band takes its choruses in when the file gives it no reason to do otherwise. */
const ROTA: readonly Kind[] = ['guitar', 'guitar', 'keys', 'stop'];

function choruses({ units: n, slots, voices }: FormInput): Segment[] {
  const keys = keysOf(voices);
  const names: Record<Kind, ReturnType<typeof L>> = {
    head: L('主题', 'Head'), guitar: L('吉他段', 'Guitar chorus'), keys: keys === 'piano' ? L('钢琴独奏', 'Piano solo') : L('风琴独奏', 'Organ solo'),
    stop: L('停顿段', 'Stop-time'), out: L('最后一段', 'Last chorus'),
  };
  const out: Segment[] = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    const slot = slots[i];
    // The lines themselves follow the file: a second set for its second texture, and a third
    // (over the quick-change chords) for the third chorus of any stretch.
    run = i > 0 && slot.motif === slots[i - 1].motif ? run + 1 : 0;
    const role: Role = run % 4 === 2 ? 'B' : slot.motif % 2 ? 'C' : 'A';
    let kind = ROTA[i % 4];
    if (turns(slots, i)) kind = level(slot) <= 1 ? 'stop' : level(slot) === 2 ? 'keys' : 'guitar';
    if (kind === 'keys' && keys === 'guitar') kind = 'guitar';
    if (kind === 'stop' && out[i - 1].section === 'stop') kind = 'guitar';
    if (i === 0) kind = 'head';
    else if (i === n - 1) kind = 'out';
    out.push({ bars: 12, role, section: kind, label: names[kind], join: kind === 'guitar' && out[i - 1].section === 'guitar', energy: arcEnergy((i + 0.5) / n, slot) });
  }
  return out;
}

export const blues: StyleDef = {
  id: 'blues',
  name: L('布鲁斯', 'Blues'),
  meter: METERS['4/4'],
  tempo: [96, 120],
  modes: ['mixolydian', 'mixolydian', 'mixolydian', 'dorian'],
  keyName: L('布鲁斯', 'blues'),
  swing: 1,
  humanize: 0.012,
  phrase: 12,
  characters: CHARACTERS,
  // Silence and regular data drag a slow blues, packed bytes jump, words and mixed files shuffle.
  choose: (t) => (t.temper === 'still' || t.temper === 'structured' ? 'slow' : t.temper === 'dense' ? 'jump' : 'shuffle'),
  // From the five: the last four bars of the form; a short piece takes only the turnaround.
  opening: (info) => ({ bars: info.cap >= 4 ? 4 : Math.min(2, info.cap) }),
  form: choruses,
  closing: { restate: 0, cadence: ['*I7 *IV7', '*I7 *bII9'], last: '*I9', slow: [2, 0.3] },
  progressions: {
    main: ['*I7 *I7 *I7 *I7 *IV7 *IV7 *I7 *I7 *V7 *IV7 *I7 *V7', '*I7 *IV7 *I7 *I7 *IV7 *IV7 *I7 *I7 *V7 *IV7 *I7 *V7'],
    contrast: ['*I7 *IV7 *I7 *I7 *IV7 *IV7 *I7 *VI7 *II7 *V7 *I7 *V7'],
  },
  melody: { kind: 'custom', write: bluesLine },
  reverb: { size: 0.5, damp: 0.5 },
  echo: { beats: 0.75, feedback: 0.12 },
  master: { drive: 0.2 },
  layers: [
    {
      name: L('吉他', 'Guitar'), from: 0, gain: 0.46, pan: 0.15, reverb: 0.28, echo: 0.12,
      patch: { wave: 'pluck', brightness: 0.62, decay: 2.6, release: 0.12, sampled: 'guitar', gm: 26 },
      play: (ctx) => lines(ctx, 'guitar', 0.85),
      intro: (ctx) => lines(ctx, 'guitar', 0.85),
    },
    {
      name: L('低音', 'Bass'), from: 0, gain: 0.5, pan: 0, reverb: 0.05, echo: 0,
      patch: { wave: 'pluck', brightness: 0.2, decay: 2.8, release: 0.12, gm: 32 },
      play: bassLine,
      intro: bassLine,
    },
    {
      name: L('风琴', 'Organ'), from: 0, gain: 0.22, pan: -0.2, reverb: 0.3, echo: 0,
      patch: { wave: 'organ', drawbars: [8, 8, 8, 0, 0, 0, 0, 0, 0], click: 0.3, vibrato: 0.08, vibratoDelay: 0, vibratoRate: 6.8, release: 0.06, gm: 16 },
      play: organ,
      intro: (ctx) => comp(ctx, [[0, 15, 0.55]], 55, 72, 0.85),
    },
    {
      name: L('鼓', 'Drums'), from: 2, gain: 0.42, pan: 0, reverb: 0.1, echo: 0,
      patch: { wave: 'kit', kit: 'brush' },
      play: kit,
      intro: kit,
    },
    {
      name: L('钢琴', 'Piano'), from: 0, gain: 0.3, pan: -0.3, reverb: 0.25, echo: 0,
      patch: { wave: 'piano', brightness: 0.6, release: 0.2, sampled: 'piano', gm: 0 },
      play: piano,
    },
    {
      name: L('第二吉他', 'Second guitar'), from: 3, gain: 0.26, pan: -0.1, reverb: 0.3, echo: 0.1,
      patch: { wave: 'pluck', brightness: 0.5, decay: 2.2, release: 0.12, sampled: 'guitar', gm: 26 },
      play: rhythm,
    },
  ],
};
