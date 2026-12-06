/**
 * Bossa nova: a song in the jazz-standard way, AABA, with functional jazz harmony: ii-V chains,
 * secondary dominants, tritone substitutes (*bII7 for V7, *bIII7 for VI7), the backdoor
 * *bVII9, and a bridge that wanders further before the turnaround home. A nylon guitar whose
 * thumb keeps the bass while the fingers push chords off the beat, a flute melody with a second
 * flute in counterpoint, rim clicks in a clave pattern.
 *
 * The kind of file sets the pace: a slow canção, the classic bossa, or a samba with the surdo
 * and a busier guitar. Every piece opens the way the records do, the guitar alone on a
 * turnaround vamp, and closes on the tag: the turnaround twice more, then the tonic ninth.
 *
 * The form is the one such tunes are played in: the head (the 32-bar song, AABA), then solos
 * over the same chords, then the head again, in full or from the bridge. A solo is a new line
 * on the changes, by the flute, the guitar or the electric piano; the file under each chorus
 * picks the soloist (the guitar where it is quiet, the piano where it is busy, the flute
 * between), and no one solos twice running when someone else is there to take over.
 */

import { L } from '../../../../core/lang.ts';
import type { Localized } from '../../../../core/types.ts';
import type { BarContext, Character, FormInput, Segment, StyleDef } from '../compose.ts';
import { level, shade } from '../form.ts';
import { type Hit, bass, comp, drums, lead, leadIn, lift, root } from '../parts.ts';
import { METERS, type Mode } from '../theory.ts';

/** Two chords a bar. Each A section closes on I; each bridge ends on its dominant. */
const MAJOR = {
  main: [
    'I7 I7 I7 I7 *II9 *II9 *II9 *II9 ii7 ii7 *bII7 *bII7 I7 I7 I7 I7',
    'I7 I7 vi7 vi7 ii7 ii7 V9 V9 iii7 *VI7 ii7 *bII7 I7 I7 I7 I7',
    'ii7 ii7 V9 V9 I7 I7 *VI7 *VI7 ii7 ii7 IV7 *bVII9 I7 I7 I7 I7',
    'I7 I7 *I9 *I9 IV7 IV7 IV7 *bVII9 iii7 *bIII7 ii7 *bII7 I7 I7 I7 I7',
  ],
  contrast: [
    'IV7 IV7 *bVII9 *bVII9 iii7 iii7 *VI7 *VI7 ii7 ii7 *II9 *II9 ii7 ii7 V9 V9',
    'vi7 *II9 ii7 V9 iii7 *bIII7 ii7 *bII7 I7 *VI7 ii7 ii7 *II9 *II9 V9 V9',
    'bVI7 bVI7 *bII7 *bII7 I7 I7 *VI7 *VI7 ii7 ii7 *bIII7 *bIII7 ii7 ii7 V9 V9',
  ],
};
const MINOR = {
  main: [
    'i7 i7 iv7 iv7 ii7 *V7 i7 i7 VI7 VI7 ii7 *V7 i7 i7 i7 i7',
    'iv7 iv7 VII7 VII7 III7 III7 VI7 VI7 ii7 ii7 *V7 *V7 i7 i7 i7 i7',
    'i7 i7 iv7 VII7 III7 VI7 ii7 *V7 i7 i7 VI7 VI7 ii7 *bII7 i7 i7',
  ],
  contrast: [
    'III7 III7 VI7 VI7 ii7 ii7 *V7 *V7 III7 III7 VI7 VI7 iv7 iv7 *V7 *V7',
    'VI7 VI7 *bII7 *bII7 i7 i7 iv7 VII7 III7 III7 VI7 VI7 ii7 ii7 *V7 *V7',
  ],
};
const DORIAN = {
  main: [
    'i7 i7 IV9 IV9 i7 i7 IV9 IV9 VII7 VII7 III7 III7 ii7 *V7 i7 i7',
    'i7 i7 ii7 ii7 i7 i7 IV9 IV9 v7 *I9 IV9 *VII9 i7 i7 i7 i7',
  ],
  contrast: [
    'VII7 VII7 III7 III7 v7 v7 *I9 *I9 IV9 IV9 VII7 VII7 ii7 ii7 *V7 *V7',
  ],
};

/**
 * Two-bar guitar patterns: the fingers land before and after the beat, never on it twice. The
 * canção plays fewer and longer chords; the samba plays the partido alto figure.
 */
const FINGERS: Record<string, readonly Hit[][]> = {
  bossa: [
    [[0, 3, 0.8], [6, 3, 0.7], [12, 3, 0.65]],
    [[2, 3, 0.7], [8, 3, 0.75], [14, 2, 0.6]],
  ],
  cancao: [
    [[0, 5, 0.75], [6, 6, 0.65]],
    [[2, 5, 0.65], [10, 5, 0.7]],
  ],
  samba: [
    [[0, 2, 0.8], [3, 2, 0.6], [6, 2, 0.75], [10, 2, 0.65], [12, 2, 0.7]],
    [[2, 2, 0.7], [4, 2, 0.6], [8, 2, 0.78], [11, 2, 0.62], [14, 2, 0.7]],
  ],
};

function guitar(ctx: BarContext): void {
  if (ctx.final) return comp(ctx, [], 52, 69, 0.8, { roll: 0.3 });
  // Thumb: root on one, fifth on three; the samba's thumb also pushes into each of them.
  const r = root(ctx, 0, 40);
  const fifth = root(ctx, 8, 40) === r ? r + 7 : root(ctx, 8, 40);
  ctx.emit(0, 6, r, 0.72);
  ctx.emit(8, 6, fifth, 0.66);
  if (ctx.character === 'samba') {
    ctx.emit(6, 2, r, 0.5);
    ctx.emit(14, 2, fifth, 0.5);
  }
  if (ctx.section === 'solo:guitar') {
    // The guitar's own solo: the line in single notes, an octave under where the flute would sing it.
    for (const n of ctx.melody) ctx.emit(n.step, n.len * 0.95, ctx.pitch(n.degree, ctx.chordAt(n.step)) - 12, n.step % 4 === 0 ? 0.9 : 0.8);
    // With no electric piano behind it, the guitar drops in a soft chord of its own once a bar.
    if (ctx.voices < 5 || ctx.energy < 3) comp(ctx, [ctx.index % 2 ? [10, 3, 0.5] : [2, 3, 0.5]], 53, 67, 0.42, { roll: 0.08 });
    return;
  }
  const fingers = FINGERS[ctx.character] ?? FINGERS.bossa;
  comp(ctx, fingers[ctx.index % 2], 53, 70, 0.62 * lift(ctx), { roll: 0.08 });
}

/** The electric piano: a held chord behind the others, and in its own solo the line over a spare left hand. */
function keys(ctx: BarContext): void {
  if (ctx.section !== 'solo:keys') return comp(ctx, [[0, 14, 0.6]], 60, 76);
  lead(ctx, 1, 0.95);
  comp(ctx, [[0, 5, 0.4], [10, 4, 0.34]], 48, 63);
}

const soloing = (ctx: BarContext) => ctx.section.startsWith('solo');

/** The tag: the same guitar, and in the last bar one rolled chord left to ring. */
function guitarOut(ctx: BarContext): void {
  if (!ctx.final) return guitar(ctx);
  ctx.emit(0, ctx.steps, root(ctx, 0, 40), 0.7);
  comp(ctx, [], 55, 74, 0.8, { roll: 0.5 });
}

type Grid = Record<number, string>;
const BEATS: Record<string, Record<number, Grid>> = {
  bossa: {
    2: { 37: 'x..x..x...x..x..', 70: '-o--o-o--o--o-o-' },
    3: { 36: 'x.......x.......', 37: 'x..x..x...x..x..', 70: '-o-o-o-o-o-o-o-o' },
    4: { 36: 'x..x....x..x....', 37: 'x..x..x...x..x..', 70: 'oooooooooooooooo', 54: '....o.......o...' },
  },
  cancao: {
    2: { 70: '-.o.-.o.-.o.-.o.' },
    3: { 37: 'x.....x...x.....', 70: '-.o.-.o.-.o.-.o.' },
    4: { 36: 'x.......x.......', 37: 'x..x..x...x..x..', 70: '-o-o-o-o-o-o-o-o' },
  },
  // Samba: the surdo on two and four (a low tom), tamborim on the off-beats, shaker throughout.
  samba: {
    2: { 45: '....o.......x...', 70: 'o-oo-oo-o-oo-oo-', 37: 'x..x..x...x.x...' },
    3: { 36: 'x..x....x..x....', 45: '....o.......x...', 70: 'oooooooooooooooo', 37: 'x..x..x...x.x...' },
    4: { 36: 'x..xx..xx..xx..x', 45: '....o.......x...', 70: 'oooooooooooooooo', 37: 'x.x.xx.x.x.xx.x.', 54: '..o...o...o...o.' },
  },
};

function percussion(ctx: BarContext): void {
  const beats = BEATS[ctx.character] ?? BEATS.bossa;
  drums(ctx, beats[Math.min(4, Math.max(2, ctx.energy))], 0.75);
}

/** The flute breathes in over the vamp's last bar: three notes up to where the tune begins. */
function pickup(ctx: BarContext): void {
  if (!ctx.ahead || ctx.bars < 2) return;
  // Over the dominant the scale's flat seventh would rub against its third: leave it out.
  const flat7 = (ctx.pitch(0) + 10) % 12;
  const notes = leadIn(ctx, ctx.ahead.pitch, 3).filter((p) => p % 12 !== flat7);
  notes.forEach((p, i) => ctx.emit(16 - 2 * (notes.length - i), 2, p, 0.5 + 0.06 * i));
}

const CHARACTERS: Record<string, Character> = {
  cancao: { name: L('慢板', 'Canção'), tempo: [96, 112], elaborate: 1 },
  bossa: { name: L('波萨诺瓦', 'Bossa'), tempo: [120, 138] },
  samba: { name: L('桑巴', 'Samba'), tempo: [150, 168], humanize: 0.006 },
};

/* ------------------------------------------------------------------ form */

type Who = 'flute' | 'guitar' | 'keys';
const SOLO: Record<Who, Localized> = { flute: L('长笛独奏', 'Flute solo'), guitar: L('吉他独奏', 'Guitar solo'), keys: L('电钢琴独奏', 'Electric piano solo') };
const HEAD = L('主题', 'Head');

function standard({ units: n, slots, voices }: FormInput): Segment[] {
  const out: Segment[] = [];
  // The head: A A B A, or as much of it as a short piece has room for.
  const head = n >= 4 ? [0, 1, 2, 3] : n === 3 ? [0, 2, 3] : n === 2 ? [0, 1] : [0];
  head.forEach((pos, i) => out.push({ bars: 8, role: pos === 2 ? 'B' : 'A', section: 'head', label: HEAD, join: i > 0, energy: shade(i ? 2 : 1, slots[i], 1, 3), elaborate: pos === 1 ? 1 : 0 }));
  const rest = n - head.length;
  // The head comes back whole after a full chorus of solos, from the bridge after less, and for
  // its last eight bars in the shortest pieces.
  const back = rest >= 8 ? 4 : rest >= 4 ? 2 : Math.min(rest, 1);
  const solos = rest - back;
  // Who is there to solo: the guitar needs the bass under it, the electric piano has to be in the band.
  const band: Who[] = voices >= 5 ? ['flute', 'keys', 'guitar'] : voices >= 3 ? ['flute', 'guitar'] : ['flute'];
  let who: Who = band[band.length - 1];
  for (let j = 0; j < rest; j++) {
    const slot = slots[head.length + j];
    // The chords keep going round the 32 bars, so that the piece ends on a last A.
    const pos = (4 - (rest % 4) + j) % 4;
    const role = pos === 2 ? 'B' : 'A';
    if (j < solos) {
      const starts = j === 0 || pos === 0;
      if (starts) {
        const wanted: Who = level(slot) <= 1 ? 'guitar' : level(slot) >= 3 ? 'keys' : 'flute';
        who = band.includes(wanted) && (wanted !== who || j === 0) ? wanted : band[(band.indexOf(who) + 1) % band.length];
      }
      out.push({
        bars: 8, role, tune: pos === 2 ? 'D' : 'C', section: `solo:${who}`, label: SOLO[who], join: !starts,
        energy: Math.max(who === 'keys' ? 3 : 2, shade(3, slot, 2, 4)), elaborate: level(slot) >= 3 ? 3 : 2,
      });
    } else {
      const last = j === rest - 1;
      out.push({ bars: 8, role, section: 'out', label: L('主题再现', 'Head out'), join: j > solos, energy: shade(last && back > 1 ? 2 : 3, slot, 2, 4), elaborate: 1 });
    }
  }
  return out;
}

export const bossa: StyleDef = {
  id: 'bossa',
  name: L('波萨诺瓦', 'Bossa nova'),
  meter: METERS['4/4'],
  tempo: [120, 138],
  modes: ['major', 'major', 'dorian', 'minor'],
  swing: 0,
  humanize: 0.01,
  phrase: 8,
  characters: CHARACTERS,
  choose: (t) => (t.temper === 'still' || t.temper === 'plain' ? 'cancao' : t.temper === 'dense' && t.family !== 'data' && t.family !== 'archive' ? 'samba' : 'bossa'),
  // Guitar alone on the turnaround: four bars, two in a short piece.
  opening: (info) => ({ bars: Math.min(info.traits.sizeClass ? 4 : 2, info.cap), chords: ['I7', 'ii7 *bII7', 'I7', 'ii7 *V7'] }),
  form: standard,
  // The tag ending: the turnaround twice (once in a short piece), then the tonic ninth, held back a little.
  closing: (info) => ({
    restate: 0,
    // In the natural minor the chord on ii is diminished: iv is the chord that leads to V there.
    cadence: (info.mode === 'major'
      ? ['iii7 *VI7', 'ii7 *V7', 'iii7 *VI7', 'ii7 *bII7']
      : info.mode === 'minor' ? ['i7 VI7', 'iv7 *V7', 'i7 VI7', 'iv7 *bII7'] : ['i7 VI7', 'ii7 *V7', 'i7 VI7', 'ii7 *bII7']
    ).slice(info.totalBars < 24 ? 2 : 0),
    last: 'I9',
    slow: [1, 0.25],
  }),
  counter: { low: 60, high: 77, suspensions: true },
  elaborate: 2,
  progressions: (mode: Mode) => (mode === 'major' ? MAJOR : mode === 'dorian' ? DORIAN : MINOR),
  melody: {
    kind: 'tonal',
    range: [64, 84],
    rhythms: [
      [[0, 6], [6, 2], [8, 6], [14, 2]],
      [[2, 4], [6, 2], [8, 8]],
      [[0, 3], [3, 3], [6, 4], [10, 6]],
      [[0, 2], [3, 3], [6, 2], [8, 8]],
      [[4, 4], [8, 2], [10, 6]],
      [[0, 4], [6, 4], [10, 2], [12, 4]],
    ],
  },
  reverb: { size: 0.45, damp: 0.55 },
  echo: { beats: 0.75, feedback: 0.15 },
  master: {},
  layers: [
    {
      name: L('尼龙吉他', 'Nylon guitar'), from: 0, gain: 0.5, pan: -0.15, reverb: 0.22, echo: 0,
      patch: { wave: 'pluck', brightness: 0.35, decay: 2.4, release: 0.15, sampled: 'guitar', gm: 24 },
      play: guitar,
      intro: guitar,
      outro: guitarOut,
    },
    {
      name: L('长笛', 'Flute'), from: 1, gain: 0.3, pan: 0.15, reverb: 0.3, echo: 0.12,
      patch: { wave: 'flute', breath: 0.28, attack: 0.04, decay: 0.5, sustain: 0.85, release: 0.15, cutoff: 4200, vibrato: 0.12, vibratoDelay: 0.28, vibratoRate: 5.2, sampled: 'flute', gm: 73 },
      // The flute sings the head, and its own solos; it lays out for the others'.
      play: (ctx) => (!soloing(ctx) || ctx.section === 'solo:flute') && lead(ctx, 0.85 * lift(ctx), 0.92),
      intro: (ctx) => ctx.bar === ctx.bars - 1 && pickup(ctx),
    },
    {
      name: L('低音提琴', 'Double bass'), from: 2, gain: 0.5, pan: 0, reverb: 0.06, echo: 0,
      patch: { wave: 'pluck', brightness: 0.15, decay: 2.8, release: 0.12, gm: 32 },
      play: (ctx) => (ctx.character === 'samba'
        ? bass(ctx, ctx.energy >= 3 ? 'r..fr..a' : 'r..fr..f', 2, 31, 0.82, 4)
        : bass(ctx, ctx.energy >= 3 ? 'r..fr..a' : 'r...f...', 2, 31, 0.8, ctx.energy >= 3 ? 5 : 7)),
    },
    {
      name: L('打击乐', 'Percussion'), from: 2, gain: 0.42, pan: 0.1, reverb: 0.08, echo: 0,
      patch: { wave: 'kit', kit: 'brush' },
      play: percussion,
      // A shaker joins the guitar for the vamp's second half.
      intro: (ctx) => ctx.bars >= 4 && ctx.bar >= 2 && drums(ctx, { 70: '-.o.-.o.-.o.-.o.' }, 0.6),
    },
    {
      name: L('电钢琴', 'Electric piano'), from: 3, gain: 0.2, pan: 0.3, reverb: 0.35, echo: 0,
      patch: { wave: 'epiano', brightness: 0.3, release: 0.4, gm: 4 },
      play: keys,
    },
    {
      name: L('和声长笛', 'Second flute'), from: 4, gain: 0.2, pan: -0.3, reverb: 0.3, echo: 0.1,
      patch: { wave: 'flute', breath: 0.22, attack: 0.05, decay: 0.5, sustain: 0.85, release: 0.15, cutoff: 3600, vibrato: 0.1, vibratoDelay: 0.3, vibratoRate: 5, sampled: 'flute', gm: 73 },
      // The second flute answers the head only; a solo is one voice.
      play: (ctx) => {
        if (!soloing(ctx)) for (const n of ctx.counter) ctx.emit(n.step, n.len, ctx.pitch(n.degree, ctx.chordAt(n.step)), 0.55);
      },
    },
  ],
};
