/**
 * The contract between FileArt and its authors.
 *
 * The framework reads a file once into a FileProfile. An author turns the bytes and the
 * profile into three intermediate works: a Score, an Artwork and a TextPiece. The framework
 * renders and exports them. A reader must be a pure function of its input, so the same file,
 * author version and style always give the same work.
 */

export type Medium = 'music' | 'image' | 'text';

/** Languages of the interface and of written works. */
export type Lang = 'zh' | 'en';

/** A display string in every language. */
export type Localized = Readonly<Record<Lang, string>>;

export type Family =
  | 'empty' | 'text' | 'archive' | 'image' | 'audio' | 'video' | 'document' | 'executable' | 'data';

/** How a stretch of bytes reads: empty fill, mostly empty, text, regular binary, or noise-like. */
export type Texture = 'void' | 'sparse' | 'text' | 'structured' | 'dense';

export interface FormatInfo {
  family: Family;
  /** Display name, e.g. "ZIP archive". */
  name: Localized;
  /** Conventional extension without the dot, or "" when unknown. */
  ext: string;
}

/** Statistics of one fixed slice of the file. A profile has at most 256 windows. */
export interface Window {
  start: number;
  end: number;
  texture: Texture;
  /** Byte variety relative to random data of the same length, 0..1. */
  density: number;
  /** Share of bytes that belong to printable ASCII or valid UTF-8. */
  text: number;
  /** Share of 0x00 bytes. */
  zero: number;
  /** Most common byte value and its share. */
  mode: number;
  modeShare: number;
}

/** A run of consecutive windows with the same texture. */
export interface Section {
  start: number;
  end: number;
  texture: Texture;
  /** Sections with the same motif read alike; ids count up from 0 in order of appearance. */
  motif: number;
  density: number;
  text: number;
  zero: number;
  /** Window index range [first, last). */
  windows: [number, number];
}

export interface ArchiveEntry {
  name: string;
  size: number;
  packed: number;
  dir: boolean;
}

export interface Run {
  byte: number;
  start: number;
  length: number;
}

export interface FileProfile {
  size: number;
  format: FormatInfo;
  histogram: Uint32Array;
  /** Number of distinct byte values. */
  distinct: number;
  /** Most common byte value (lowest on ties). */
  dominant: number;
  density: number;
  text: number;
  zero: number;
  longestRun: Run;
  windows: Window[];
  sections: Section[];
  /** Entries listed in a ZIP central directory, or null. */
  entries: ArchiveEntry[] | null;
  /** Line count and CJK share for text files, or null. */
  textInfo: { lines: number; cjk: number } | null;
}

export interface Style {
  id: string;
  name: Localized;
  /** Set when the style writes in one language only. */
  lang?: Lang;
  /** The project or technique a style comes from, shown beside it. */
  credit?: Credit;
}

/** Where a style comes from, when someone else made it. */
export interface Credit {
  /** Project, author or technique, e.g. "Jdenticon, by Daniel Mester Pirttijärvi". */
  name: string;
  url: string;
  /** SPDX id of the code ported, such as "MIT"; empty when only the idea was borrowed. */
  license: string;
}

export interface ReadInput {
  bytes: Uint8Array;
  profile: FileProfile;
  style: string;
}

export interface Reader<T> {
  readonly styles: readonly Style[];
  /** Load whatever a style needs before `read` (a WebAssembly module, say). Called in the worker. */
  prepare?(style: string): Promise<void>;
  read(input: ReadInput): T;
}

/**
 * Who made a set of styles. FileArt's own themes are `builtin`; ports of open-source projects are
 * `project`; a `model` author is one AI model's own aesthetic, one style per medium, named after it.
 */
export interface Author {
  id: string;
  kind: 'builtin' | 'project' | 'model';
  /** "FileArt", a group name, or the model's name such as "Claude Opus 5.5". */
  name: string;
  /** Semantic version. Any change to a reader's output must bump it. */
  version: string;
  music?: Reader<Score>;
  image?: Reader<Artwork>;
  text?: TextReader;
}

/* ------------------------------------------------------------------ music */

export type Wave =
  | 'sine' | 'triangle' | 'saw' | 'pulse' | 'supersaw' | 'fm' | 'pluck' | 'piano' | 'kit'
  | 'modal' | 'organ' | 'flute' | 'epiano';

/** Drum kits. `brush` is soft jazz brushes; `gated` has an 80s gated-reverb snare. */
export type Kit = 'chip' | 'soft' | 'electro' | 'brush' | 'gated';

/**
 * Recorded instruments; see Patch.sampled. `strings` is a section (violins, violas and cellos
 * by register), `violin` and `contrabass` are solo, `viola` and `cello` are sections, `guitar`
 * is nylon-strung. `horn`, `celesta` and `choir` have no recordings yet and always play their
 * synthesizer patches.
 */
export type Instrument =
  | 'piano' | 'violin' | 'viola' | 'cello' | 'contrabass' | 'strings' | 'harpsichord' | 'harp'
  | 'guitar' | 'flute' | 'clarinet' | 'oboe' | 'horn' | 'marimba' | 'celesta' | 'choir';

/** A declarative instrument for the built-in synthesizer. Times are in seconds. */
export interface Patch {
  wave: Wave;
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  /** Pulse width, 0..1. */
  duty?: number;
  /** Supersaw spread in cents. */
  detune?: number;
  /** FM modulator ratio, peak index and index decay time. */
  ratio?: number;
  index?: number;
  indexDecay?: number;
  /** Low-pass cutoff in Hz, with an optional envelope that opens it by `filterEnv` times. */
  cutoff?: number;
  resonance?: number;
  filterEnv?: number;
  filterDecay?: number;
  /** Vibrato depth in semitones, rate in Hz, onset delay in seconds. */
  vibrato?: number;
  vibratoRate?: number;
  vibratoDelay?: number;
  /** Pluck, piano, modal and e-piano tone colour, 0..1. */
  brightness?: number;
  /** Modal voice: partials as [frequency ratio, level, decay factor]; decay is `decay` / factor. */
  partials?: ReadonlyArray<readonly [ratio: number, level: number, decay: number]>;
  /** Modal voice: level of the mallet or pluck noise at the onset, 0..1. */
  click?: number;
  /** Organ drawbars at 16', 8', 5 1/3', 4', 2 2/3', 2', 1 3/5', 1 1/3', 1', each 0..8. */
  drawbars?: readonly number[];
  /** Flute breath noise, 0..1. */
  breath?: number;
  /** Step the envelope in 16 levels like an old sound chip. */
  chip?: boolean;
  /** Drum kit; notes then use General MIDI percussion numbers. */
  kit?: Kit;
  /**
   * Play recorded samples of this instrument when the page has them; `wave` and the other
   * synthesis fields remain the fallback (tests, or samples not loaded).
   */
  sampled?: Instrument;
  /** General MIDI program for MIDI export, 0-based. */
  gm?: number;
}

export interface Note {
  /** Onset and length in beats. */
  time: number;
  dur: number;
  /** MIDI note number. */
  pitch: number;
  /** 0..1 */
  vel: number;
  /** Start this many semitones away and glide to the pitch, like a bend or a slide on a string. */
  slide?: number;
}

export interface Track {
  name: Localized;
  patch: Patch;
  notes: Note[];
  gain: number;
  /** -1 left .. 1 right */
  pan: number;
  /** Send levels, 0..1. */
  reverb: number;
  echo: number;
}

export interface Score {
  bpm: number;
  /** Length in beats up to the last note-off. */
  beats: number;
  tracks: Track[];
  /** Display name of the key, e.g. "D Dorian". */
  key: Localized;
  /** Time signature, e.g. [3, 4]. Beats are always quarter notes. */
  meter: readonly [number, number];
  reverb: { size: number; damp: number };
  echo: { beats: number; feedback: number };
  /** Bus effects: low-pass in Hz, vinyl crackle and tape wobble 0..1, warm saturation 0..1. */
  master: { lowpass?: number; crackle?: number; wobble?: number; drive?: number };
  /** Piecewise-linear map from beat to file offset, sorted by beat. */
  map: Array<[beat: number, offset: number]>;
  /** Form labels at their starting beat. */
  parts: Array<{ beat: number; label: Localized }>;
  /** Sound made directly rather than from notes, mixed in from beat 0 (mono, -1..1). */
  audio?: { rate: number; samples: Float32Array };
}

/* ------------------------------------------------------------------ image */

export type Artwork =
  | { kind: 'svg'; width: number; height: number; svg: string }
  | { kind: 'raster'; width: number; height: number; scale: number; pixels: Uint8ClampedArray };

/* ------------------------------------------------------------------- text */

/** A written work. Its plain form is the title, then each paragraph, separated by blank lines. */
export interface TextPiece {
  title: string;
  paragraphs: string[];
  lang: Lang;
}

/** A text reader may also read its own pieces back into the file they were written from. */
export interface TextReader extends Reader<TextPiece> {
  /** The file and style behind a piece this reader wrote, or null when the text is not one. */
  decode?(text: string): { bytes: Uint8Array; style: string } | null;
}
