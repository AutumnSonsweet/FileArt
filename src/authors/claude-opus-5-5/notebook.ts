/**
 * A reversible notebook. The file's bits choose every sentence pattern and every word, so the
 * notebook reads back into the file, bit for bit.
 *
 * The stream is the file's length (4 bytes) and then the file, each byte XORed with a key from
 * its position (and, for the file's bytes, the length), so runs of zeros still read as varied
 * prose. Each entry carries one block of the stream, so a one-byte edit rewrites one entry and
 * nothing else; there is no compression to spread an edit further. An entry is written in a
 * fixed order of sentence kinds: where the sample came from, what the shell looks like, then a
 * cycle of light, structure, likeness, handling and thought for as long as the block lasts, and
 * a closing line. When the block runs out mid-sentence, the sentence is finished with filler
 * choices the reader ignores.
 *
 * Reading needs no lookahead. Every word list is prefix-free (in English, no option is another
 * followed by the end of a word), and the patterns of each kind begin with prefix-free text, so
 * at each point at most one choice can match.
 */

import { Rng, fmix32, hashRange, mix } from '../../core/rng.ts';
import type { Lang } from '../../core/types.ts';

export interface Notebook {
  lang: Lang;
  /** Stream bytes per entry, at least 4. */
  block: number;
  /** Title, opening note and closing note; the file's length picks one of each. They carry no data. */
  titles: readonly string[];
  prefaces: readonly string[];
  closings: readonly string[];
  /** The heading of entry n, counted from 1. */
  heading(n: number): string;
  /** Sentence patterns, each list a power of two long. `{name}` draws from `words[name]`. */
  opening: readonly string[];
  form: readonly string[];
  cycle: readonly (readonly string[])[];
  /** The entry's last sentence; written after the block is spent, so it carries no data. */
  last: readonly string[];
  words: Readonly<Record<string, readonly string[]>>;
}

type Index = Map<string, Array<[form: string, value: number]>>;
type Token = { kind: 'text'; text: string; form: string } | { kind: 'word'; name: string; list: readonly string[]; index: Index };
interface Kind {
  patterns: Token[][];
  bits: number;
  heads: Index;
}
interface Compiled {
  opening: Kind;
  form: Kind;
  cycle: Kind[];
  last: Kind;
}

const log2 = (n: number) => 31 - Math.clz32(n);

/** Matching form: Chinese drops whitespace; English is lower-cased with single spaces. */
export function form(text: string, lang: Lang): string {
  return lang === 'zh' ? text.replace(/\s+/g, '') : text.replace(/\s+/g, ' ').toLowerCase();
}

const WORDY = /[a-z0-9'’-]/;

/** Does `option` (in matching form) stand at `at`? In English it must end where a word ends. */
function standsAt(text: string, at: number, option: string, lang: Lang): boolean {
  if (!text.startsWith(option, at)) return false;
  if (lang === 'zh') return true;
  const next = text[at + option.length];
  return next === undefined || !WORDY.test(next) || !WORDY.test(option[option.length - 1]);
}

function indexOf(options: readonly string[], lang: Lang): Index {
  const index: Index = new Map();
  options.forEach((o, i) => {
    const f = form(o, lang);
    const bucket = index.get(f[0]) ?? [];
    bucket.push([f, i]);
    index.set(f[0], bucket);
  });
  return index;
}

function lookup(index: Index, text: string, at: number, lang: Lang): [string, number] | null {
  for (const entry of index.get(text[at]) ?? []) if (standsAt(text, at, entry[0], lang)) return entry;
  return null;
}

export function pieces(pattern: string): string[] {
  return pattern.split(/(\{[A-Za-z]+\})/).filter(Boolean);
}

function compileKind(patterns: readonly string[], nb: Notebook): Kind {
  const tokens = patterns.map((p) =>
    pieces(p).map((piece): Token => {
      if (!piece.startsWith('{')) return { kind: 'text', text: piece, form: form(piece, nb.lang) };
      const name = piece.slice(1, -1);
      const list = nb.words[name];
      if (!list) throw new Error(`Unknown word list {${name}}`);
      return { kind: 'word', name, list, index: indexOf(list, nb.lang) };
    }),
  );
  return { patterns: tokens, bits: log2(patterns.length), heads: indexOf(patterns.map((p) => pieces(p)[0]), nb.lang) };
}

const compiled = new WeakMap<Notebook, Compiled>();

function compile(nb: Notebook): Compiled {
  let c = compiled.get(nb);
  if (!c) {
    c = { opening: compileKind(nb.opening, nb), form: compileKind(nb.form, nb), cycle: nb.cycle.map((k) => compileKind(k, nb)), last: compileKind(nb.last, nb) };
    compiled.set(nb, c);
  }
  return c;
}

/** The stream's bits, most significant first, then filler bits once the block is spent. */
class Bits {
  private pos: number;
  private readonly end: number;
  private filler: Rng | null = null;
  private readonly bytes: Uint8Array;
  private readonly seed: number;

  constructor(bytes: Uint8Array, start: number, end: number, seed: number) {
    this.bytes = bytes;
    this.pos = start * 8;
    this.end = end * 8;
    this.seed = seed;
  }

  get left(): number {
    return this.end - this.pos;
  }

  read(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i++) {
      let bit: number;
      if (this.pos < this.end) {
        bit = (this.bytes[this.pos >> 3] >> (7 - (this.pos & 7))) & 1;
        this.pos++;
      } else {
        this.filler ??= new Rng(this.seed);
        bit = this.filler.int(2);
      }
      v = (v << 1) | bit;
    }
    return v;
  }
}

/** Collects bits into bytes, ignoring any past `limit`. */
class Sink {
  private buf = new Uint8Array(64);
  bits = 0;

  write(value: number, n: number, limit: number): void {
    for (let i = n - 1; i >= 0 && this.bits < limit; i--) {
      if (this.bits >> 3 >= this.buf.length) {
        const grown = new Uint8Array(this.buf.length * 2);
        grown.set(this.buf);
        this.buf = grown;
      }
      if ((value >> i) & 1) this.buf[this.bits >> 3] |= 0x80 >> (this.bits & 7);
      this.bits++;
    }
  }

  bytes(from: number, to: number): Uint8Array {
    return this.buf.slice(from, to);
  }
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function sentence(kind: Kind, read: (n: number) => number, lang: Lang): string {
  const tokens = kind.patterns[read(1 << kind.bits)];
  const s = tokens.map((t) => (t.kind === 'text' ? t.text : t.list[read(t.list.length)])).join('');
  return lang === 'en' ? capitalize(s) : s;
}

const key = (i: number, salt: number) => fmix32(mix(i, salt, 0x0b5e)) & 0xff;
const LENGTH_SALT = 0x1a7e;

function stream(bytes: Uint8Array): Uint8Array {
  const s = new Uint8Array(bytes.length + 4);
  new DataView(s.buffer).setUint32(0, bytes.length);
  s.set(bytes, 4);
  for (let i = 0; i < 4; i++) s[i] ^= key(i, LENGTH_SALT);
  for (let i = 4; i < s.length; i++) s[i] ^= key(i, bytes.length + 1);
  return s;
}

/** The parts that depend on the length alone. */
function frame(nb: Notebook, length: number): { title: string; preface: string; closing: string } {
  const rng = new Rng(mix(length, 0x7e57, nb.lang === 'zh' ? 1 : 2));
  return { title: rng.pick(nb.titles), preface: rng.pick(nb.prefaces), closing: rng.pick(nb.closings) };
}

export function encode(nb: Notebook, bytes: Uint8Array): { title: string; paragraphs: string[] } {
  const c = compile(nb);
  const { title, preface, closing } = frame(nb, bytes.length);
  const s = stream(bytes);
  const join = nb.lang === 'zh' ? '' : ' ';
  const paragraphs = [preface];
  for (let start = 0, n = 1; start < s.length; start += nb.block, n++) {
    const end = Math.min(s.length, start + nb.block);
    const bits = new Bits(s, start, end, hashRange(s, start, end, start));
    const read = (count: number) => bits.read(log2(count));
    const out = [nb.heading(n), sentence(c.opening, read, nb.lang), sentence(c.form, read, nb.lang)];
    for (let k = 0; bits.left > 0; k++) out.push(sentence(c.cycle[k % c.cycle.length], read, nb.lang));
    out.push(sentence(c.last, read, nb.lang));
    paragraphs.push(out.join(join));
  }
  paragraphs.push(closing);
  return { title, paragraphs };
}

/** Split a text into its title and paragraphs. */
function split(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t　]*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Match one sentence at `at`, writing its choices to the sink. Returns the position after it, or -1. */
function parse(kind: Kind, text: string, at: number, sink: Sink, limit: () => number, lang: Lang): number {
  if (lang === 'en' && text[at] === ' ') at++;
  const head = lookup(kind.heads, text, at, lang);
  if (!head) return -1;
  sink.write(head[1], kind.bits, limit());
  for (const t of kind.patterns[head[1]]) {
    if (t.kind === 'text') {
      if (!text.startsWith(t.form, at)) return -1;
      at += t.form.length;
    } else {
      const m = lookup(t.index, text, at, lang);
      if (!m) return -1;
      sink.write(m[1], log2(t.list.length), limit());
      at += m[0].length;
    }
  }
  return at;
}

/** Recover the file from a notebook, or null when the text is not one of this notebook's. */
export function decode(nb: Notebook, text: string): Uint8Array | null {
  const chunks = split(text);
  if (chunks.length < 4) return null;
  const c = compile(nb);
  const lang = nb.lang;
  const body = chunks.slice(2, -1);
  const sink = new Sink();
  const scratch = new Sink();
  let size = -1;
  for (let i = 0; i < body.length; i++) {
    const t = form(body[i], lang);
    const start = i * nb.block;
    if (size >= 0 && start >= size) return null;
    const limit = () => 8 * (size < 0 ? start + nb.block : Math.min(size, start + nb.block));
    const learn = () => {
      if (size < 0 && sink.bits >= 32) {
        const head = sink.bytes(0, 4);
        for (let k = 0; k < 4; k++) head[k] ^= key(k, LENGTH_SALT);
        size = new DataView(head.buffer).getUint32(0) + 4;
      }
    };
    const heading = form(nb.heading(i + 1), lang);
    if (!t.startsWith(heading)) return null;
    let at = heading.length;
    for (const kind of [c.opening, c.form]) {
      at = parse(kind, t, at, sink, limit, lang);
      if (at < 0) return null;
      learn();
    }
    for (let k = 0; sink.bits < limit(); k++) {
      at = parse(c.cycle[k % c.cycle.length], t, at, sink, limit, lang);
      if (at < 0) return null;
      learn();
    }
    at = parse(c.last, t, at, scratch, () => 0, lang);
    if (at !== t.length) return null;
  }
  if (size < 0 || Math.ceil(size / nb.block) !== body.length) return null;
  const s = sink.bytes(0, size);
  const length = size - 4;
  for (let i = 4; i < size; i++) s[i] ^= key(i, length + 1);
  const expected = frame(nb, length);
  const same = (a: string, b: string) => form(a, lang) === form(b, lang);
  if (!same(chunks[0], expected.title) || !same(chunks[1], expected.preface) || !same(chunks[chunks.length - 1], expected.closing)) return null;
  return s.slice(4);
}

/** Everything that would make a notebook ambiguous or lossy; empty when it is sound. */
export function problems(nb: Notebook): string[] {
  const out: string[] = [];
  const pow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;
  const clash = (a: string, b: string, words: boolean) =>
    b.startsWith(a) && (nb.lang === 'zh' || !words || b.length === a.length || !WORDY.test(b[a.length]) || !WORDY.test(a[a.length - 1]));
  const prefixFree = (name: string, list: readonly string[], words: boolean) => {
    const forms = list.map((s) => form(s, nb.lang));
    for (let i = 0; i < forms.length; i++) {
      if (!forms[i]) out.push(`${name}: empty option`);
      for (let j = 0; j < forms.length; j++) {
        if (i !== j && clash(forms[i], forms[j], words)) out.push(`${name}: "${forms[i]}" stands at the start of "${forms[j]}"`);
      }
    }
  };
  const kinds: Array<[string, readonly string[]]> = [['opening', nb.opening], ['form', nb.form], ...nb.cycle.map((k, i) => [`cycle ${i}`, k] as [string, readonly string[]]), ['last', nb.last]];
  for (const [name, patterns] of kinds) {
    if (!pow2(patterns.length)) out.push(`${name}: ${patterns.length} patterns is not a power of two`);
    patterns.forEach((p, i) => {
      const parts = pieces(p);
      if (parts[0].startsWith('{')) out.push(`${name} ${i}: opens with a word`);
      parts.forEach((piece, k) => {
        if (piece.startsWith('{') && !nb.words[piece.slice(1, -1)]) out.push(`${name} ${i}: unknown ${piece}`);
        // In English a word must be followed by something that ends it.
        if (nb.lang === 'en' && piece.startsWith('{') && parts[k + 1] && WORDY.test(parts[k + 1][0].toLowerCase())) out.push(`${name} ${i}: ${piece} runs into "${parts[k + 1]}"`);
        // Chinese lists are prefix-free character by character, so two of them may touch.
        if (nb.lang === 'en' && piece.startsWith('{') && parts[k + 1]?.startsWith('{')) out.push(`${name} ${i}: two words touch`);
      });
    });
    prefixFree(`${name} heads`, patterns.map((p) => pieces(p)[0]), false);
  }
  for (const [name, list] of Object.entries(nb.words)) {
    if (!pow2(list.length)) out.push(`{${name}}: ${list.length} is not a power of two`);
    if (list.length > 256) out.push(`{${name}}: more than 256 options`);
    prefixFree(`{${name}}`, list, true);
  }
  if (nb.block < 5) out.push('block must hold the length and a byte');
  return out;
}
