/**
 * Claude's composer. The file is laid out along the timeline: each bar of the body reads its
 * own slice of bytes, so a one-byte edit changes one bar. The header picks the themes and the
 * whole-file statistics pick key, mode and tempo. Size sets the length and how many voices
 * may join; texture sets how each phrase varies and how much energy it carries.
 *
 * A style brings its own meter, phrase length, harmony, melody writer and layers, so styles
 * differ in form and texture, not only in sound. Inside a style the kind of file picks a
 * character (a slow ballad or a dance track, a nocturne or a waltz), and the style writes its
 * own opening and ending.
 *
 * The large shape is the style's too (`StyleDef.form`): a song, a rondo, a head with solos, a
 * loop, a process. The composer tells the style how many units of bars the body has and what
 * the file is like under each; the style answers with its sections. Every bar of the body
 * still reads its own slice of the file whatever the sections are.
 */

import { type Region, head, region, slices } from '../../../core/bytes.ts';
import { clamp, dlog2 } from '../../../core/dmath.ts';
import { L } from '../../../core/lang.ts';
import { Rng, mix } from '../../../core/rng.ts';
import type { Family, FileProfile, Localized, Note, Patch, Score, Texture, Track } from '../../../core/types.ts';
import { type CounterSpec, counterLine } from './counterpoint.ts';
import {
  CADENCES_12, CADENCES_16, CONTOURS, type Cell, type ChordAt, type Ending, type MelodyNote, type Theme, type Variation,
  arcLevel, elaborate, fixTritones, outerParallels, phrase, snapMelody, vary,
} from './melody.ts';
import { type Chord, Key, MODES, type Meter, type Mode, PENTATONIC, half, inMode, mod, progression } from './theory.ts';

/**
 * What a section is to the melody writer: A, B and C are a main tune, its contrast and a second
 * tune; verse, pre-chorus, chorus and bridge make a song. What the section is called, and what
 * the band does in it, is the style's business (`Segment.label`, `Segment.section`).
 */
export type Role = 'intro' | 'A' | 'B' | 'C' | 'verse' | 'pre' | 'chorus' | 'bridge' | 'outro';

/**
 * The themes of a piece. A and C are main tunes, B and D their contrasts (in the other key when
 * the style modulates); a song also has a pre-chorus and a chorus.
 */
export type ThemeId = 'A' | 'B' | 'C' | 'D' | 'pre' | 'chorus';

/** Anything a layer wants to remember from one bar to the next. */
export interface LayerState {
  voicing?: number[];
  [key: string]: unknown;
}

export interface BarContext {
  /** Beat at which this bar starts. */
  time: number;
  meter: Meter;
  /** 16th steps in this bar. */
  steps: number;
  /** Bar index inside its phrase; the ring-out bar at the very end is the outro's last. */
  bar: number;
  /** Bars in this phrase. */
  bars: number;
  /** Body phrase number: -1 in the intro, `count` in the outro. */
  phrase: number;
  /** Phrases in the body. */
  count: number;
  /** The piece's character (see `StyleDef.characters`), or '' when the style has only one. */
  character: string;
  /** The style's own name for this section of its form (see `Segment.section`); '' in the intro and outro. */
  section: string;
  /** How far the form's process has come (see `Segment.stage`). */
  stage: number;
  /** Quarter notes a minute. */
  bpm: number;
  /** Layers this piece may use: a small file has two, a large one all of them. */
  voices: number;
  /** Bar index counted from the start of the piece. */
  index: number;
  /** Bar index inside the body, or -1 in the intro and outro. */
  body: number;
  role: Role;
  energy: number;
  texture: Texture;
  /** Last bar of a phrase that leads into a change. */
  fill: boolean;
  /** The ring-out bar at the very end. */
  final: boolean;
  key: Key;
  /** Chord at a 16th step of this bar. */
  chordAt(step: number): Chord;
  /** First chord of the next bar. */
  next: Chord;
  /** Melody notes of this bar, steps relative to the bar. */
  melody: MelodyNote[];
  /** The first melody note of the next phrase, for pickups and fills that lead into it. */
  ahead: { step: number; pitch: number } | null;
  /** The style's counter line in this bar (see `StyleDef.counter`), steps relative to the bar. */
  counter: MelodyNote[];
  /**
   * The plain melody of the bar `back` bars before this one, before any bar's bytes varied it,
   * in the degrees it was written in: material for rounds and imitation.
   */
  skeleton(back: number): MelodyNote[];
  /** The first 32 bytes, for material a style derives once for the whole piece. */
  seed: Uint8Array;
  /** This bar's slice of the file, or null outside the body. */
  region: Region | null;
  rng: Rng;
  state: LayerState;
  /** MIDI pitch of a scale degree, including any key change. */
  pitch(degree: number, chord?: Chord): number;
  /** Add a note on the 16th grid; swing and humanizing are applied here. */
  emit(step: number, len: number, pitch: number, vel: number, slide?: number): void;
}

export interface Layer {
  name: Localized;
  patch: Patch;
  gain: number;
  pan: number;
  reverb: number;
  echo: number;
  /** Lowest energy level, 0..4, at which the layer plays. */
  from: number;
  play(ctx: BarContext): void;
  /** What the layer plays in the intro; without it the layer waits for the body. */
  intro?(ctx: BarContext): void;
  /** What the layer plays in the outro instead of `play`. */
  outro?(ctx: BarContext): void;
}

/** What a custom melody writer receives for one phrase. */
export interface PhraseInput {
  role: Role;
  bars: number;
  meter: Meter;
  key: Key;
  chordAt: ChordAt;
  ending: Ending;
  seed: Uint8Array;
  /** One slice per bar; null in the intro and outro. */
  regions: ReadonlyArray<Region | null>;
  energy: number;
  shift: number;
  /** Body phrase number: -1 for the intro, `count` for the outro. */
  index: number;
  /** Phrases in the body. */
  count: number;
  /** Every body phrase, for writers whose material depends on where it sits in the piece. */
  plan: ReadonlyArray<{ role: Role; energy: number; texture: Texture; section: string }>;
  /** The style's name for this section of its form; '' in the intro and outro. */
  section: string;
  /** Bars dropped from the start of the outro in a short piece. */
  skip: number;
  character: string;
  /** Layers this piece may use. */
  voices: number;
}

/** How a file reads as a whole. */
export type Temper = 'still' | 'prose' | 'plain' | 'structured' | 'dense' | 'mixed';

/**
 * Whole-file properties a style may choose its character from. All of them are coarse, so one
 * edited byte does not move them.
 */
export interface Traits {
  size: number;
  /** 0 under 1 KB, 1 under 32 KB, 2 under 1 MB, 3 from there on. */
  sizeClass: number;
  family: Family;
  /** How busy the bytes are, 0 (empty fill) to 1 (noise). */
  busy: number;
  /**
   * still: mostly one value or zeros. prose: written language. plain: other text (markup,
   * digits, tables). structured: regular binary. dense: packed or random. mixed: three or more
   * of these side by side.
   */
  temper: Temper;
  /** A text file mostly in Chinese characters. */
  cjk: boolean;
  /** A number in 0..1 in eight steps that files of the same kind share: tempo inside a character's range. */
  dial: number;
  /** A choice among `n` that files of the same kind share. */
  pick(n: number, salt?: number): number;
}

/** What a style is told before it decides its opening and ending. */
export interface FormInfo {
  traits: Traits;
  character: string;
  mode: Mode;
  /** Bars the piece aims for. */
  totalBars: number;
  /** The most bars an intro may take: at most 9% of the piece. */
  cap: number;
  /** Bars in a phrase. */
  phrase: number;
  voices: number;
  seed: Uint8Array;
}

/** What the file is like under one unit of the body. */
export interface Slot {
  texture: Texture;
  /** Stretches of the file with the same motif read alike (see `Section.motif`). */
  motif: number;
  /** Which of the file's sections the unit lies in, counted from 0. */
  span: number;
}

/** What a style is told before it lays out its form. */
export interface FormInput extends FormInfo {
  /** Bars in a unit: a phrase, or four bars in the styles that count in fours. */
  unit: number;
  /** Units the body has. The sections must fill them exactly. */
  units: number;
  /** One per unit, in order. Coarse readings only, so one edited byte does not move a section. */
  slots: readonly Slot[];
}

/** One section of the body, as the style's form lays it out. */
export interface Segment {
  /** A whole phrase, or half of one (four bars of an eight-bar phrase). */
  bars: number;
  role: Role;
  /** Whose chords and tune: by default the role's own (A, B, C; the verse sings A). */
  theme?: ThemeId;
  /** Sing this theme's tune over the section's chords instead: a solo on the changes. */
  tune?: ThemeId;
  /** The theme bar a half phrase starts on. */
  from?: number;
  /** The section's own chords instead of a theme's, one or two per bar. */
  chords?: readonly string[];
  /** The style's name for what happens here; layers read it as `ctx.section`. */
  section?: string;
  /** A number the layers read as `ctx.stage`: a turn of the cylinder, a pass of the loop, a step of a process. */
  stage?: number;
  label: Localized;
  /** Carries on the section before it: no new label on the piano roll. */
  join?: boolean;
  /** 0..4: how many layers play (see `Layer.from`) and how hard. */
  energy: number;
  /** Semitones up: a lifted last chorus. */
  shift?: number;
  /** In the parallel key: major for minor, minor for major. */
  parallel?: boolean;
  ending?: Ending;
  /** Elaboration of the plain tune, 0..3, instead of the piece's arc (see `elaborate`). */
  elaborate?: number;
  /** Where the tune lies in this section, lowest and highest MIDI pitch, instead of the style's range. */
  range?: readonly [number, number];
  /** The tune at half speed: a four-bar phrase sung over eight. */
  augment?: boolean;
  /** No tune is written: the band plays on without it. */
  tacet?: boolean;
}

export interface Opening {
  /** Intro bars; 0 starts on the tune. More than `cap` is cut down to it. */
  bars: number;
  /** The theme bar whose harmony the intro starts on. Default: the theme's last bars, leading into its first. */
  from?: number;
  /** The intro's own chords instead, one or two per bar. */
  chords?: readonly string[];
  /** Hand the layers the theme's tune over those bars (a song's chorus), as `ctx.melody`. */
  tune?: boolean;
  /** What the style calls its opening, instead of "Intro". */
  label?: Localized;
}

export interface Closing {
  /** Bars of the theme's opening played once more; a short piece may drop them. */
  restate: number;
  /** The cadence, one or two chords per bar. */
  cadence: readonly string[];
  /** The final chord. */
  last: string;
  /** Fade out over the outro instead of closing at full voice. */
  fade?: boolean;
  /** Slow down over the last `bars` bars; by the end the notes come `1 + 2 * amount` times as far apart. */
  slow?: readonly [bars: number, amount: number];
  /** What the style calls its ending, instead of "Outro". */
  label?: Localized;
}

/** What a character changes in its style. */
export type Character = Partial<Pick<StyleDef,
  'meter' | 'tempo' | 'modes' | 'swing' | 'humanize' | 'modulation' | 'counter' | 'elaborate' | 'progressions' | 'melody'
  | 'reverb' | 'echo' | 'master' | 'layers'
>> & {
  name: Localized;
  /** The mode, when the character picks it some other way than by how busy the file is. */
  mode?(traits: Traits): Mode;
};

export type MelodySpec =
  | {
    kind: 'tonal';
    rhythms: readonly Cell[];
    cadences?: readonly Cell[];
    /** Range for the melody, MIDI notes. */
    range: readonly [number, number];
    /** Keep the line in the mode's pentatonic subset. */
    pentatonic?: boolean;
    /** Rhythms for a song's chorus, where the hook lives. */
    hooks?: readonly Cell[];
    /** Rhythms for the second pair of themes (C and D), when they move differently. */
    alt?: readonly Cell[];
  }
  | { kind: 'custom'; write(input: PhraseInput): MelodyNote[] }
  | { kind: 'none' };

export interface Progressions {
  main: readonly string[];
  contrast: readonly string[];
  /** A song's pre-chorus and chorus. */
  pre?: readonly string[];
  chorus?: readonly string[];
}

export interface StyleDef {
  id: string;
  name: Localized;
  meter: Meter;
  tempo: readonly [number, number];
  /** Four modes from bright to dark, picked by how busy the file is. */
  modes: readonly [Mode, Mode, Mode, Mode];
  /** Name the key as a pentatonic mode. */
  pentatonicKey?: boolean;
  /** Name the mode in the style's own terms instead, e.g. "blues". */
  keyName?: Localized;
  /** 0 = straight; 1 = full triplet swing on 8ths. */
  swing: number;
  /** Random timing spread in beats. */
  humanize: number;
  /** Bars per phrase. */
  phrase: 4 | 8 | 12;
  /**
   * Sub-styles with their own tempo, meter, groove or band, and how the file picks one. Files of
   * the same kind get the same character; layers read it from `ctx.character`.
   */
  characters?: Readonly<Record<string, Character>>;
  choose?(traits: Traits): string;
  /** Whether the piece has an intro, how long, and on which harmony. Layers play it through `intro`. */
  opening(info: FormInfo): Opening;
  /** Bars in a unit of the form, when the style counts in less than whole phrases. */
  unit?: 4;
  /**
   * The large shape of the body: its sections in order, filling `input.units` units exactly.
   * Where the sections fall and what they are should follow `input.slots`, the file's own layout.
   */
  form(input: FormInput): Segment[];
  /** A song: the intro and the ending use the chorus, and the chorus keeps its hook. */
  song?: boolean;
  /** Keep the main theme's progression under every phrase, as a ground bass. */
  ground?: boolean;
  /** B phrases move to the dominant (the relative major in a minor key) and come back, through pivot chords. */
  modulation?: boolean;
  /** Write a counter line under each phrase's plain melody, for layers that read `ctx.counter`. */
  counter?: CounterSpec;
  /** Most elaboration, 0..3, that the plain melody gains toward the climax (see `elaborate`). */
  elaborate?: number;
  /** Chords per phrase: one per bar, two per bar, or fewer that repeat. */
  progressions: Progressions | ((mode: Mode) => Progressions);
  /** How the piece ends. */
  closing: Closing | ((info: FormInfo) => Closing);
  melody: MelodySpec;
  reverb: Score['reverb'];
  echo: Score['echo'];
  master: Score['master'];
  /** In order of priority: smaller files get fewer layers. */
  layers: readonly Layer[];
}

/** How busy each texture is, 0 (empty) to 4 (packed). */
export const TEXTURE_LEVEL: Record<Texture, number> = { void: 0, sparse: 1, text: 2, structured: 3, dense: 4 };
const VARIATION: Record<Texture, Variation> = {
  void: 'plain', sparse: 'sparse', text: 'ornament', structured: 'repeat', dense: 'diminution',
};
const NO_RHYTHMS: readonly Cell[] = [[[0, 4]]];

interface Phrase {
  role: Role;
  theme: Theme;
  energy: number;
  texture: Texture;
  shift: number;
  bars: number;
  /** Bars dropped from the start: a short piece skips the outro's restatement of the theme. */
  skip: number;
  regions: Array<Region | null>;
  ending: Ending;
  key: Key;
  /** Body phrase number: -1 for the intro, the body's count for the outro. */
  index: number;
  /** The next key's dominant seventh, in the second half of the last bar. */
  pivot?: Chord;
  section: string;
  stage: number;
  label: Localized;
  join: boolean;
  /** The theme bar the phrase starts on. */
  from: number;
  /** Its own chords, bar by bar, instead of the theme's. */
  chords?: readonly string[];
  elaborate?: number;
  range?: readonly [number, number];
  augment: boolean;
  tacet: boolean;
}

/** Longest piece, in seconds. */
export const MAX_SECONDS = 480;

/**
 * Piece length in seconds: about 34 s for a tiny file and 3 min 45 s at 1 MiB, growing with the
 * logarithm of the size, a little faster past 1 MiB, to 8 minutes at 10 MiB.
 */
export function targetSeconds(size: number): number {
  const octaves = dlog2(1 + size / 256);
  return Math.min(MAX_SECONDS, 34 + 16 * octaves + 60 * Math.max(0, octaves - 12));
}

/** How many layers a file of this size may use. */
export function voiceBudget(size: number, max: number): number {
  return clamp(2 + Math.floor(dlog2(1 + size / 32) / 3), 2, max);
}

function progressionsOf(style: StyleDef, mode: Mode): Progressions {
  return typeof style.progressions === 'function' ? style.progressions(mode) : style.progressions;
}

type ThemeKind = 'main' | 'contrast' | 'pre' | 'chorus';

function makeTheme(style: StyleDef, mode: Mode, b: Uint8Array, kind: ThemeKind, avoid?: Theme, second = false): Theme {
  const tonal = style.melody.kind === 'tonal' ? style.melody : null;
  const rhythms = (kind === 'chorus' ? tonal?.hooks : second ? tonal?.alt : undefined) ?? tonal?.rhythms ?? NO_RHYTHMS;
  const cadences = tonal?.cadences ?? (style.meter.steps === 16 ? CADENCES_16 : CADENCES_12);
  const contrast = kind === 'contrast';
  let r = b[0] % rhythms.length;
  if (avoid && rhythms.length > 1 && rhythms[r] === avoid.rhythm) r = (r + 1) % rhythms.length;
  const contour = CONTOURS[b[1] % CONTOURS.length].slice();
  if (b[2] & 1) contour[1 + ((b[2] >> 1) % (contour.length - 1))] += b[2] & 0x40 ? 1 : -1;
  const sets = progressionsOf(style, mode);
  const list = kind === 'pre' ? sets.pre ?? sets.contrast : kind === 'chorus' ? sets.chorus ?? sets.main : contrast ? sets.contrast : sets.main;
  const chords = (i: number) => progression(list[i]).map((c) => inMode(c, mode));
  let p = b[3] % list.length;
  if (avoid && kind === 'main' && list.length > 1 && chords(p).every((c, i) => c.root === avoid.progression[i]?.root)) {
    p = (p + 1) % list.length;
  }
  // A chorus sits high and states its hook twice; a pre-chorus starts low and climbs.
  const anchors = { main: [2, 4, 0, 7], contrast: [4, 5, 7, 2], pre: [0, 2, 0, 1], chorus: [4, 7, 5, 4] }[kind];
  const sequence = kind === 'pre' ? [1, 2, 1, 2][b[5] % 4] : [1, -1, 2, -2][b[5] % 4];
  return {
    rhythm: rhythms[r],
    contour: contrast ? contour.map((d) => -d) : contour,
    progression: chords(p),
    anchor: anchors[b[4] % 4],
    sequence,
    form: kind === 'chorus' || kind === 'pre' ? 'sentence' : b[6] & 1 ? 'period' : 'sentence',
    cadence: cadences[b[7] % cadences.length],
  };
}

/** One chord per bar, two (split at the half bar), or one per beat when there are four times as many. */
function themeChords(theme: Theme, bars: number, meter: Meter): ChordAt {
  const p = theme.progression;
  const mid = half(meter);
  if (p.length >= bars * 4) return (bar, step) => p[(bar % bars) * 4 + Math.min(3, Math.floor((4 * step) / meter.steps))];
  return p.length >= bars * 2 ? (bar, step) => p[(bar % bars) * 2 + (step >= mid ? 1 : 0)] : (bar) => p[bar % p.length];
}

/** Chords written out bar by bar, one or two (split at the half bar) in each. */
function writtenChords(bars: readonly string[], mode: Mode, meter: Meter): ChordAt {
  const parsed = bars.map((text) => progression(text).map((c) => inMode(c, mode)));
  const mid = half(meter);
  return (bar, step) => {
    const chords = parsed[clamp(bar, 0, parsed.length - 1)];
    return chords[chords.length > 1 && step >= mid ? 1 : 0];
  };
}

/** The closing phrase: the theme's opening bars, the style's cadence, then the final chord. */
function outroChords(theme: Theme, style: StyleDef, mode: Mode, closing: Closing): ChordAt {
  const open = themeChords(theme, style.phrase, style.meter);
  const cadence = writtenChords([...closing.cadence, closing.last], mode, style.meter);
  return (bar, step) => (bar < closing.restate ? open(bar, step) : cadence(bar - closing.restate, step));
}

function textureShares(profile: FileProfile): Record<Texture, number> {
  const share: Record<Texture, number> = { void: 0, sparse: 0, text: 0, structured: 0, dense: 0 };
  for (const s of profile.sections) share[s.texture] += (s.end - s.start) / profile.size;
  return share;
}

const FAMILY_TONE: Record<Family, number> = {
  empty: 0, text: 5, archive: 2, image: 7, audio: 9, video: 4, document: 10, executable: 3, data: 0,
};

/** Text that is markup or a script rather than written language. */
const MARKUP = new Set(['json', 'html', 'sh']);

/** The whole-file properties styles choose from. Nothing here moves when one byte changes. */
export function traitsOf(profile: FileProfile): Traits {
  const size = profile.size;
  const shares = textureShares(profile);
  let busy = 0;
  if (size) for (const t of Object.keys(shares) as Texture[]) busy += (shares[t] * TEXTURE_LEVEL[t]) / 4;
  const kinds = (Object.keys(shares) as Texture[]).filter((t) => shares[t] >= 0.15).length;
  const family = profile.format.family;
  let temper: Temper;
  if (!size || shares.void + shares.sparse >= 0.6) temper = 'still';
  else if (kinds >= 3) temper = 'mixed';
  // Written language uses a few dozen byte values; digits and tables far fewer.
  else if (shares.text >= 0.6) temper = family === 'text' && profile.distinct >= 24 && !MARKUP.has(profile.format.ext) ? 'prose' : 'plain';
  else if (shares.dense >= 0.5) temper = 'dense';
  else temper = 'structured';
  const key = mix(profile.dominant, FAMILY_TONE[family], profile.distinct >> 4);
  return {
    size,
    sizeClass: size < 1024 ? 0 : size < 32768 ? 1 : size < 1 << 20 ? 2 : 3,
    family,
    busy,
    temper,
    cjk: (profile.textInfo?.cjk ?? 0) >= 0.3,
    dial: (key % 8) / 7,
    pick: (n, salt = 0) => mix(key, salt) % n,
  };
}

/** The character a file gets in a style, and the style with that character's changes applied. */
export function characterOf(base: StyleDef, traits: Traits): { id: string; style: StyleDef; mode: Mode } {
  const id = (base.characters && base.choose?.(traits)) || '';
  const ch = id ? base.characters?.[id] : undefined;
  if (id && !ch) throw new Error(`Unknown character ${id} in ${base.id}`);
  const style: StyleDef = ch ? { ...base, ...ch, name: base.name } : base;
  // Busy files lean dark; files of one kind sit one step to either side, so not all text is minor.
  const lean = Math.min(3, Math.floor(traits.busy * 4)) + traits.pick(3, 0x40de) - 1;
  const mode = ch?.mode?.(traits) ?? style.modes[clamp(lean, 0, 3)];
  return { id, style, mode };
}

/** The share of the piece an intro may take, in percent; whole bars, with a tenth of a bar's grace. */
const INTRO_SHARE = 9;

const THEME_KIND: Record<ThemeId, ThemeKind> = { A: 'main', B: 'contrast', C: 'main', D: 'contrast', pre: 'pre', chorus: 'chorus' };
/** The theme a section sings when its form names none. */
const ROLE_THEME: Partial<Record<Role, ThemeId>> = { A: 'A', B: 'B', C: 'C', verse: 'A', pre: 'pre', chorus: 'chorus', bridge: 'B' };

function plan(bytes: Uint8Array, profile: FileProfile, style: StyleDef, home: Key, bpm: number, traits: Traits, character: string, voices: number) {
  const size = profile.size;
  const P = style.phrase;
  const U = style.unit ?? P;
  const mode = home.mode;
  const header = head(bytes, 32);
  // Contrasting themes may move away: to the dominant, or from a minor key to its relative major.
  const minor = mode === 'minor' || mode === 'dorian';
  const away = style.modulation ? (minor ? new Key((home.tonic + 3) % 12, 'major') : new Key((home.tonic + 7) % 12, mode)) : home;
  const parallel = mode === 'major' ? new Key(home.tonic, 'minor') : mode === 'minor' ? new Key(home.tonic, 'major') : home;
  const second = profile.sections.find((s) => s.motif === 1);
  const source: Record<ThemeId, Uint8Array> = {
    A: header.subarray(0, 8), B: header.subarray(8, 16), C: second ? head(bytes.subarray(second.start), 8) : header.subarray(16, 24),
    D: header.subarray(20, 28), pre: header.subarray(12, 20), chorus: header.subarray(24, 32),
  };
  // Themes are written when a section first asks for them, in the mode of the key it is in.
  const made = new Map<string, Theme>();
  const themeOf = (id: ThemeId, m: Mode): Theme => {
    let theme = made.get(id + m);
    if (!theme) {
      const main = id === 'A' ? undefined : themeOf('A', m);
      theme = makeTheme(style, m, source[id], THEME_KIND[id], main, id === 'C' || id === 'D');
      if (main && style.ground) theme = { ...theme, progression: main.progression };
      made.set(id + m, theme);
    }
    return theme;
  };

  const barBeats = style.meter.steps / 4;
  const totalBars = Math.round((targetSeconds(size) * bpm) / 60 / barBeats);
  const short = totalBars < 24;
  // The style decides its own opening and ending; the intro stays a small share of the piece.
  const info: FormInfo = { traits, character, mode, totalBars, cap: Math.floor((totalBars * INTRO_SHARE + 10) / 100), phrase: P, voices, seed: header };
  const opening = style.opening(info);
  const introBars = clamp(Math.floor(opening.bars), 0, Math.min(info.cap, opening.chords?.length ?? P));
  const closing = typeof style.closing === 'function' ? style.closing(info) : style.closing;
  const tail = closing.cadence.length + 1;
  const outroBars = closing.restate + tail;
  // Whole units only; a short piece may also drop the outro's restated bars, whichever lands
  // nearer the target (the longer on a tie), and always drops them when the ending would
  // otherwise be more than a fifth of the piece.
  // Rounding to whole units may not carry a long piece past the longest length, and neither may
  // the slowing at its end.
  const limit = Math.floor((MAX_SECONDS * bpm) / 60 / barBeats - (closing.slow ? closing.slow[0] * closing.slow[1] : 0));
  let count = Math.max(1, Math.min(Math.round((totalBars - introBars - outroBars) / U), Math.floor((limit - introBars - outroBars) / U)));
  let skip = 0;
  if (short) {
    let best = Infinity;
    const c0 = Math.max(1, Math.floor((totalBars - introBars - tail) / U));
    for (const c of [c0, c0 + 1]) {
      for (const s of !closing.restate ? [0] : outroBars > totalBars * 0.2 ? [closing.restate] : [0, closing.restate]) {
        const miss = Math.abs(introBars + c * U + outroBars - s - totalBars) - (c * U - s) / 1000;
        if (miss < best) [best, count, skip] = [miss, c, s];
      }
    }
  }
  const bodyBars = count * U;
  const barSlices = slices(size, bodyBars);

  // What the file is like under each unit: the section its middle falls in.
  const slots: Slot[] = [];
  for (let k = 0; k < count; k++) {
    const offset = Math.floor(((k + 0.5) * size) / count);
    const at = size ? profile.sections.findIndex((s) => offset < s.end) : -1;
    const span = at < 0 ? profile.sections.length - 1 : at;
    const section = profile.sections[span];
    slots.push({ texture: section?.texture ?? 'void', motif: section?.motif ?? 0, span: Math.max(0, span) });
  }
  const segments = style.form({ ...info, unit: U, units: count, slots });
  const filled = segments.reduce((n, seg) => n + seg.bars, 0);
  if (filled !== bodyBars) throw new Error(`${style.id}: the form fills ${filled} bars of ${bodyBars}`);

  const phrases: Phrase[] = [];
  let start = 0;
  segments.forEach((seg, i) => {
    if (seg.bars !== P && !(P === 8 && seg.bars === 4)) throw new Error(`${style.id}: a section of ${seg.bars} bars`);
    const id = seg.theme ?? ROLE_THEME[seg.role] ?? 'A';
    const key = seg.parallel ? parallel : id === 'B' || id === 'D' ? away : home;
    let theme = themeOf(id, key.mode);
    if (seg.tune) theme = { ...themeOf(seg.tune, key.mode), progression: theme.progression };
    phrases.push({
      role: seg.role,
      theme,
      energy: clamp(Math.round(seg.energy), 0, 4),
      texture: slots[Math.min(count - 1, Math.floor((start + (seg.bars - 1) / 2) / U))].texture,
      shift: seg.shift ?? 0,
      bars: seg.bars,
      skip: 0,
      regions: barSlices.slice(start, start + seg.bars).map(([s, e]) => (size ? region(bytes, s, e) : null)),
      ending: seg.ending ?? ((seg.role === 'B' && !style.modulation) || seg.role === 'pre' ? 'half' : 'full'),
      key,
      index: i,
      section: seg.section ?? '',
      stage: seg.stage ?? 0,
      label: seg.label,
      join: !!seg.join,
      from: seg.from ?? 0,
      chords: seg.chords,
      elaborate: seg.elaborate,
      range: seg.range,
      augment: !!seg.augment && seg.bars === 8,
      tacet: !!seg.tacet,
    });
    start += seg.bars;
  });

  const edge = { skip: 0, key: home, section: '', stage: 0, join: false, from: 0, augment: false, tacet: false, texture: 'void', regions: [] } satisfies Partial<Phrase>;
  const lead = themeOf(style.song ? 'chorus' : 'A', mode);
  const intro: Phrase = { ...edge, role: 'intro', theme: lead, energy: 1, shift: 0, bars: introBars, ending: 'full', index: -1, label: opening.label ?? LABELS.intro };
  const outro: Phrase = {
    ...edge, role: 'outro', theme: lead, energy: 2, shift: phrases[phrases.length - 1].shift, bars: outroBars, skip, ending: 'hold',
    index: phrases.length, label: closing.label ?? LABELS.outro,
  };
  const all = introBars ? [intro, ...phrases, outro] : [...phrases, outro];
  // Leave for a new key through its dominant seventh, written in this key's degrees.
  for (let i = 0; i + 1 < all.length; i++) {
    const [ph, next] = [all[i], all[i + 1]];
    const interval = mod(next.key.tonic + next.shift - ph.key.tonic - ph.shift, 12);
    if (!interval || ph.role === 'intro') continue;
    const target = (MODES[ph.key.mode] as readonly number[]).indexOf(interval);
    const pivot: Chord = { root: mod(target + 4, 7), size: 4, sus: 0, raise: false, dom: true };
    // Only where the new tonic's dominant is a degree of this key.
    if (target < 0 || mod(ph.key.pitch(pivot.root) - ph.key.tonic - interval - 7, 12)) continue;
    ph.pivot = pivot;
    if (next.key !== home) ph.ending = 'half';
  }
  const plan = phrases.map(({ role, energy, texture, section }) => ({ role, energy, texture, section }));
  return { phrases: all, introBars, bodyBars, header, plan, opening, closing };
}

const LABELS = { intro: L('引子', 'Intro'), outro: L('尾声', 'Outro') };

/** Octaves that move a phrase inside the instrument's range. */
function octavesToFit(notes: MelodyNote[], key: Key, shift: number, [lo, hi]: readonly [number, number]): number {
  if (!notes.length) return 0;
  let min = Infinity;
  let max = -Infinity;
  for (const n of notes) {
    const p = key.pitch(n.degree) + shift;
    min = Math.min(min, p);
    max = Math.max(max, p);
  }
  let octaves = 0;
  while (min + 12 * octaves < lo) octaves++;
  while (max + 12 * octaves > hi && min + 12 * (octaves - 1) >= lo - 3) octaves--;
  return octaves;
}

interface Written {
  notes: MelodyNote[];
  plain: MelodyNote[];
}

/**
 * One audible mark in a bar of the plain theme, for a byte that differs from its neighbours: an
 * ornament where one fits, otherwise the bar's longest note struck twice.
 */
function mark(notes: MelodyNote[], bar: number, meter: Meter, rng: Rng): MelodyNote[] {
  const varied = vary(notes, bar, meter, 'ornament', 1, rng, true);
  if (varied.length !== notes.length) return varied;
  const lo = bar * meter.steps;
  let at = -1;
  notes.forEach((n, i) => {
    if (n.step >= lo && n.step < lo + meter.steps && n.len >= 2 && (at < 0 || n.len > notes[at].len)) at = i;
  });
  if (at < 0) return notes;
  const n = notes[at];
  const half = n.len >> 1;
  return [...notes.slice(0, at), { ...n, len: half }, { ...n, step: n.step + half, len: n.len - half }, ...notes.slice(at + 1)];
}

/**
 * The melody of one phrase, before it is cut into bars, and its plain form: the same line before
 * any bar's bytes varied it.
 */
function writeMelody(style: StyleDef, ph: Phrase, chordAt: ChordAt, header: Uint8Array, plan: PhraseInput['plan'], character: string, voices: number): Written {
  const spec = style.melody;
  const key = ph.key;
  if (spec.kind === 'none') return { notes: [], plain: [] };
  const meter = style.meter;
  if (spec.kind === 'custom') {
    const notes = spec.write({
      role: ph.role, bars: ph.bars, meter, key, chordAt, ending: ph.ending, seed: header,
      regions: ph.regions, energy: ph.energy, shift: ph.shift, index: ph.index, count: plan.length, plan,
      skip: ph.skip, character, voices, section: ph.section,
    });
    return { notes, plain: notes };
  }
  if (ph.role === 'intro' || ph.tacet) return { notes: [], plain: [] };
  const pitchOf = (d: number, c: Chord) => key.pitch(d, c);
  // At full energy the main theme climbs a third; a chorus keeps its hook where it was.
  const lift = ph.energy >= 4 && (ph.role === 'A' || ph.role === 'C') ? 2 : 0;
  let melody: MelodyNote[];
  if (ph.augment) {
    // Half speed: each written bar is sung over two, on the chords that pass under it.
    const slow: ChordAt = (bar, step) => chordAt(2 * bar + (2 * step >= meter.steps ? 1 : 0), (2 * step) % meter.steps);
    melody = phrase(ph.theme, meter, slow, ph.ending, lift).map((n) => ({ ...n, step: n.step * 2, len: n.len * 2 }));
  } else if (ph.bars === 8 && ph.role !== 'outro') {
    // A period: the antecedent ends open, the consequent closes.
    // A pre-chorus repeats its first half a step higher, building toward the chorus.
    const climb = ph.role === 'pre' ? 1 : 0;
    const first = phrase(ph.theme, meter, chordAt, 'half', lift);
    const second = phrase(ph.theme, meter, (bar, step) => chordAt(bar + 4, step), ph.ending, lift + climb);
    // Otherwise the consequent starts in the octave nearest where the antecedent stopped.
    const gap = first.length && second.length ? second[0].degree - first[first.length - 1].degree : 0;
    const octave = climb ? 0 : gap > 7 ? -7 : gap < -7 ? 7 : 0;
    melody = [...first, ...second.map((n) => ({ ...n, step: n.step + 4 * meter.steps, degree: n.degree + octave }))];
  } else {
    melody = phrase(ph.theme, meter, chordAt, ph.ending, lift);
  }
  // The piece's arc, unless the form says how far to dress this section: plain at first, most
  // elaborate toward the climax. A chorus keeps its hook.
  if (ph.role !== 'outro') {
    const level = ph.elaborate ?? (ph.role === 'chorus' ? 0 : arcLevel(ph.index, plan.length, style.elaborate ?? 0));
    if (level > 0) melody = elaborate(melody, meter, level, new Rng(mix(header[0] | (header[1] << 8), ph.index, 0xe1ab)));
  }
  if (spec.pentatonic) melody = snapMelody(melody, PENTATONIC[key.mode]);
  else {
    // The halves of a period and the added notes were written apart: check where they meet.
    outerParallels(melody, { meter, chordAt });
    melody = fixTritones(melody, meter, chordAt, pitchOf);
  }
  const plain = melody;
  // Fit the plain phrase to the range first, so a variation in one bar never moves the others.
  // A chorus sits higher than the verse and pre-chorus that lead to it.
  const [lo, hi] = spec.range;
  const octaves = octavesToFit(melody, key, ph.shift, ph.range ?? (ph.role === 'chorus' ? [lo + 5, hi + 2] : ph.role === 'verse' || ph.role === 'pre' ? [lo - 2, hi - 6] : spec.range));
  ph.regions.forEach((reg, bar) => {
    if (!reg || bar % 4 === 3) return;
    const rng = new Rng(reg.hash);
    // A chorus keeps its hook recognisable: the bytes only add a passing note here and there.
    const hook = ph.role === 'chorus';
    const kind = hook && VARIATION[ph.texture] !== 'plain' ? 'ornament' : VARIATION[ph.texture];
    if (kind !== 'plain') melody = vary(melody, bar, meter, kind, hook ? 1 : 1 + Math.floor(reg.density * 2), rng);
    // A uniform stretch plays the plain theme; any odd byte in it leaves one audible mark.
    else if (reg.odd > 0) melody = mark(melody, bar, meter, rng);
    if (!spec.pentatonic && melody !== plain) melody = fixTritones(melody, meter, chordAt, pitchOf, bar);
  });
  if (spec.pentatonic) melody = snapMelody(melody, PENTATONIC[key.mode]);
  const up = (notes: MelodyNote[]) => (octaves ? notes.map((n) => ({ ...n, degree: n.degree + 7 * octaves })) : notes);
  return { notes: up(melody), plain: up(plain) };
}

/** Map an onset inside a beat through swing: the off-beat 8th moves later. */
function swingBeat(t: number, amount: number): number {
  if (!amount) return t;
  const beat = Math.floor(t);
  const f = t - beat;
  const mid = 0.5 + amount / 6;
  return beat + (f < 0.5 ? f * (mid / 0.5) : mid + (f - 0.5) * ((1 - mid) / 0.5));
}

export function compose(bytes: Uint8Array, profile: FileProfile, base: StyleDef): Score {
  // Whole-file statistics only, so a single edited byte never retunes the piece.
  const traits = traitsOf(profile);
  const { id: character, style, mode } = characterOf(base, traits);
  const tonic = (profile.dominant * 7 + FAMILY_TONE[profile.format.family]) % 12;
  const key = new Key(tonic, mode);
  const bpm = Math.round(style.tempo[0] + (style.tempo[1] - style.tempo[0]) * traits.dial);
  const budget = voiceBudget(profile.size, style.layers.length);
  const { phrases, introBars, bodyBars, header, plan: layout, opening, closing } = plan(bytes, profile, style, key, bpm, traits, character, budget);
  const meter = style.meter;
  const steps = meter.steps;
  const barBeats = steps / 4;

  const layers = style.layers.slice(0, budget);
  const tracks: Track[] = layers.map((l) => ({
    name: l.name, patch: l.patch, notes: [], gain: l.gain, pan: l.pan, reverb: l.reverb, echo: l.echo,
  }));
  const states: LayerState[] = layers.map(() => ({}));
  const parts: Score['parts'] = [];
  const skeletons: MelodyNote[][] = [];
  const mid = half(meter);
  const P = style.phrase;
  // The intro's harmony: its own chords, or a stretch of the theme (by default the bars that
  // lead into its first).
  const introFrom = opening.chords ? 0 : clamp(opening.from ?? P - introBars, 0, P - introBars);
  const chordsOf = (ph: Phrase): ChordAt => {
    if (ph.role === 'intro') {
      if (opening.chords) return writtenChords(opening.chords.slice(-ph.bars), mode, meter);
      const theme = themeChords(ph.theme, P, meter);
      return (bar, step) => theme(bar + introFrom, step);
    }
    const whole = ph.role === 'outro' ? outroChords(ph.theme, style, mode, closing) : ph.chords ? writtenChords(ph.chords, ph.key.mode, meter) : themeChords(ph.theme, P, meter);
    const from = ph.chords ? 0 : ph.from;
    const base: ChordAt = from ? (bar, step) => whole(bar + from, step) : whole;
    const pivot = ph.pivot;
    return pivot ? (bar, step) => (bar === ph.bars - 1 && step >= mid ? pivot : base(bar, step)) : base;
  };

  // Every phrase's melody first, so a bar may lead into the phrase after it.
  const written: Written[] = phrases.map((ph) => {
    const chordAt = chordsOf(ph);
    if (ph.role === 'outro' && style.melody.kind === 'tonal') {
      // The closing phrase is four bars that end on the bar before the last, whose note rings on.
      const lead = ph.bars - 5;
      const w = writeMelody(style, ph, (bar, step) => chordAt(clamp(bar + lead, 0, ph.bars - 2), step), header, layout, character, budget);
      const move = (notes: MelodyNote[]) => notes.map((n) => ({ ...n, step: n.step + lead * steps })).filter((n) => n.step >= 0);
      return { notes: move(w.notes), plain: move(w.plain) };
    }
    if (ph.role === 'intro' && style.melody.kind === 'tonal') {
      if (!opening.tune || opening.chords) return { notes: [], plain: [] };
      // The theme as the body will first play it, plain, cut to the intro's bars.
      const whole: Phrase = { ...ph, role: style.song ? 'chorus' : 'A', bars: P, regions: [], index: 0, energy: style.song ? 3 : 1, elaborate: 0 };
      const w = writeMelody(style, whole, themeChords(ph.theme, P, meter), header, layout, character, budget);
      const [from, to] = [introFrom * steps, (introFrom + ph.bars) * steps];
      const cut = w.plain.filter((n) => n.step >= from && n.step < to).map((n) => ({ ...n, step: n.step - from, len: Math.min(n.len, to - n.step) }));
      return { notes: cut, plain: cut };
    }
    return writeMelody(style, ph, chordAt, header, layout, character, budget);
  });
  const firstNote = (pi: number): BarContext['ahead'] => {
    const ph = phrases[pi];
    const notes = written[pi]?.notes;
    if (!ph || !notes) return null;
    const from = ph.skip * steps;
    const live = notes.filter((n) => n.step >= from && !n.voice);
    if (!live.length) return null;
    const n = live.reduce((a, b) => (b.step < a.step ? b : a));
    if (n.step >= from + steps) return null;
    return { step: n.step - from, pitch: n.pitch ?? ph.key.pitch(n.degree, chordsOf(ph)(ph.skip, n.step - from)) + ph.shift };
  };

  let time = 0;
  let index = 0;
  let bodyIndex = 0;
  let outroStart = 0;
  phrases.forEach((ph, pi) => {
    const isIntro = ph.role === 'intro';
    const isOutro = ph.role === 'outro';
    const chordAt = chordsOf(ph);
    const label = ph.label;
    const lifted = ph.shift && !phrases[pi - 1]?.shift && !isOutro;
    if (!ph.join || lifted || !parts.length) parts.push({ beat: time, label: lifted ? L(`${label.zh}（升调）`, `${label.en} (key up)`) : label });
    if (isOutro) outroStart = time;
    const outroBeats = (ph.bars - ph.skip) * barBeats;

    const { notes: melody, plain } = written[pi];
    const key = ph.key;
    const counter = style.counter && !isIntro ? counterLine(plain, chordAt, ph.bars, meter, key, ph.shift, style.counter) : [];
    const next = phrases[pi + 1];
    const ahead = firstNote(pi + 1);
    for (let bar = ph.skip; bar < ph.bars; bar++) {
      const final = isOutro && bar === ph.bars - 1;
      const reg = ph.regions[bar] ?? null;
      const barChord = (step: number) => chordAt(bar, step);
      // Across a key change the next chord is the new tonic, named in this key.
      const arrival = ph.pivot && { ...ph.pivot, root: mod(ph.pivot.root - 4, 7), size: 3 as const, dom: false };
      const nextChord = bar + 1 < ph.bars ? chordAt(bar + 1, 0) : arrival || (next ? chordsOf(next)(next.skip, 0) : barChord(steps - 1));
      const energy = isOutro ? (bar >= ph.bars - 2 ? 1 : 2) : ph.energy;
      const fill = bar === ph.bars - 1 && !!next && (next.role !== ph.role || next.section !== ph.section || next.energy > ph.energy);
      const lo = bar * steps;
      const inBar = (line: MelodyNote[]) => line.filter((n) => n.step >= lo && n.step < lo + steps).map((n) => ({ ...n, step: n.step - lo }));
      const notes = inBar(melody);
      const barCounter = inBar(counter);
      skeletons[index] = inBar(plain);
      const here = index;
      const barRng = new Rng(mix(reg?.hash ?? 0, pi, bar));
      const t0 = time + (bar - ph.skip) * barBeats;

      layers.forEach((layer, li) => {
        const own = isIntro ? layer.intro : isOutro ? layer.outro : undefined;
        if (isIntro && !own) return;
        if (!own && (final ? layer.from > 2 : layer.from > energy)) return;
        const out = tracks[li].notes;
        const rng = barRng.fork(li);
        (own ?? layer.play)({
          time: t0, meter, steps, bar, bars: ph.bars, index, body: isIntro || isOutro ? -1 : bodyIndex, role: ph.role, energy,
          phrase: ph.index, count: layout.length, character, voices: budget, section: ph.section, stage: ph.stage, bpm,
          texture: ph.texture, fill, final, key, chordAt: barChord, next: nextChord, melody: notes, seed: header,
          ahead: bar === ph.bars - 1 ? ahead : null,
          counter: barCounter, skeleton: (back) => skeletons[here - back] ?? [],
          region: reg, rng, state: states[li],
          pitch: (d, c) => key.pitch(d, c) + ph.shift,
          emit(step, len, pitch, vel, slide) {
            const jitter = style.humanize ? (rng.float() - 0.5) * style.humanize : 0;
            const on = Math.max(0, t0 + swingBeat(step / 4, style.swing) + (step === 0 ? 0 : jitter));
            const off = t0 + swingBeat((step + len) / 4, style.swing);
            // A fading outro falls to a fifth of its level by the last bar.
            const fade = isOutro && closing.fade ? 1 - 0.8 * clamp((on - outroStart) / Math.max(1, outroBeats - barBeats), 0, 1) : 1;
            const note: Note = {
              time: on, dur: Math.max(0.05, off - on), pitch: Math.round(clamp(pitch, 12, 120)),
              vel: clamp(vel * fade * (1 + (rng.float() - 0.5) * style.humanize * 4), 0.05, 1),
            };
            if (slide) note.slide = slide;
            out.push(note);
          },
        });
      });
      index++;
      if (!isIntro && !isOutro) bodyIndex++;
    }
    time += (ph.bars - ph.skip) * barBeats;
  });

  if (closing.slow) {
    const last = phrases[phrases.length - 1];
    const span = Math.min(closing.slow[0], last.bars - last.skip) * barBeats;
    ritardando(tracks, time - span, span, closing.slow[1]);
  }
  // Nothing is held past the longest length either: the last notes of a piece that long end there.
  const longest = (MAX_SECONDS * bpm) / 60;
  for (const t of tracks) {
    for (const n of t.notes) if (n.time + n.dur > longest) n.dur = Math.max(0, longest - n.time);
    if (t.notes.some((n) => n.dur <= 0)) t.notes = t.notes.filter((n) => n.dur > 0);
  }
  const bodyStart = introBars * barBeats;
  const bodyEnd = bodyStart + bodyBars * barBeats;
  const beats = tracks.reduce((m, t) => t.notes.reduce((mm, n) => Math.max(mm, n.time + n.dur), m), Math.min(time, longest));
  return {
    bpm,
    beats,
    tracks: tracks.filter((t) => t.notes.length).map((t) => ({ ...t, notes: t.notes.sort(byTime) })),
    key: style.keyName ? key.named(style.keyName) : style.pentatonicKey ? key.pentatonicName : key.name,
    meter: meter.signature,
    reverb: style.reverb,
    echo: style.echo,
    master: style.master,
    map: [[0, 0], [bodyStart, 0], [bodyEnd, profile.size], [beats, profile.size]],
    parts,
  };
}

function byTime(a: Note, b: Note): number {
  return a.time - b.time || a.pitch - b.pitch;
}

/**
 * Stretch time after `from`: by the end of the `span` beats the notes come `1 + 2 * amount`
 * times as far apart as they were written.
 */
function ritardando(tracks: Track[], from: number, span: number, amount: number): void {
  const warp = (t: number) => {
    if (t <= from) return t;
    const u = (t - from) / span;
    return from + span * (u + amount * u * u);
  };
  for (const t of tracks) {
    for (const n of t.notes) {
      const end = warp(n.time + n.dur);
      n.time = warp(n.time);
      n.dur = end - n.time;
    }
  }
}
