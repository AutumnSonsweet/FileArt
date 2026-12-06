/**
 * A reversible writer. The file's bits choose every sentence pattern and every word of the
 * article, so the article parses back into the file, bit for bit.
 *
 * What the article spells out is the carrier (see carrier.ts): the file's length, then the
 * file in 16 KB sections, each compressed when that helps. The length's bytes are keyed by the
 * title, so articles of different lengths open differently. Each paragraph carries one block
 * of the carrier, on its own, so an edit to the file stays in its paragraph.
 *
 * The choices are not equally likely: shorter patterns and words come up more often, and an
 * arithmetic coder (see arith.ts) spends fewer of the file's bits on a likelier choice, so
 * every character carries close to as much of the file as the grammar allows. A paragraph is
 * written until its choices pin down every bit of its block. What remains of its last sentence
 * carries nothing, so there the writer takes short options and the reader accepts any.
 *
 * Parsing needs no lookahead: every word list is prefix-free, and sentence patterns begin with
 * pairwise prefix-free heads, so at each point at most one choice can match.
 */

import { L } from '../../../core/lang.ts';
import { Rng, hashRange, hashString, mix } from '../../../core/rng.ts';
import type { Lang, Localized } from '../../../core/types.ts';
import { Chooser, Recorder, Subset, type Tables, tables } from './arith.ts';
import { Unbuilder, build } from './carrier.ts';

/**
 * How strongly shorter wording is preferred, from 0, where every option of a choice is as
 * likely as any other, to 1, the shortest articles a grammar can give, which use its densest
 * few patterns and shortest words again and again. Half way takes most of the saving and
 * leaves the prose its variety. A grammar may set its own.
 */
export const LEAN = 0.5;

/**
 * A ceiling that keeps the favourite sentence patterns from crowding out the rest: none comes
 * up more than this many times as often as with even odds. Of 64 patterns, none opens more
 * than one sentence in eight. A grammar may set its own.
 */
export const MOST = 8;

/** The same for the words of a list, which wear thin sooner. */
const MOST_WORD = 3;

export interface Grammar {
  lang: Lang;
  /** Carrier bytes in each paragraph, at least 4. A section's first paragraph may carry up to half as many more. */
  block: number;
  /** This grammar's own LEAN. */
  lean?: number;
  /** This grammar's own MOST. */
  most?: number;
  /**
   * Title patterns. The file length alone picks one and fills its words, so editing bytes never
   * changes the title. `{name}` draws from `words[name]`, `{a}` is "a" or "an", `{#}` is a
   * number from 1 to 52.
   */
  titles: readonly string[];
  /** A paragraph after the title that carries no data, e.g. a salutation. */
  intro?: string;
  /** Closing paragraphs; the file length picks one. They carry no data. */
  outros?: readonly string[];
  /** Sentence patterns, two or more. `{name}` draws from `words[name]`; `{a}` is "a" or "an". */
  sentences: readonly string[];
  /**
   * A pattern that opens every paragraph that carries data, before its sentences: a diary's
   * date line, say. Its `{name}` slots draw from `words` and carry data as a sentence's do;
   * `{day}` is the paragraph's entry in `days`.
   */
  opener?: string;
  /**
   * What `{day}` writes: one entry after another, paragraph by paragraph through the whole
   * article, round and round, so the days of a diary come in order. They carry no data. Where
   * an article starts in the list depends on its title. An edit that changes how many
   * paragraphs a compressed section takes moves the days of the paragraphs after it.
   */
  days?: readonly string[];
  /**
   * Keeps a paragraph from saying a thing twice. When given, a paragraph uses no sentence
   * pattern more than once, and no more than one pattern of each group listed here: patterns
   * that say the same kind of thing, each written as it is in `sentences`. Nor does a sentence
   * take the same word twice from one list. What has been used is left out of the odds of the
   * next choice; the reader keeps the same count, so the article reads back all the same. A
   * paragraph that has used every pattern starts over, and so does a sentence with a list.
   */
  once?: readonly (readonly string[])[];
  /** Word lists, each prefix-free. Short options are worth more than long ones: they come up more often. */
  words: Readonly<Record<string, readonly string[]>>;
  /**
   * Who the article is about, when that should hold still for the whole article: the file
   * length picks one entry, and `{name}` takes its value everywhere, title, intro, sentences and
   * outros alike (say `{idol}` is 哥哥 and `{ta}` is 他 in one article, 姐姐 and 她 in another).
   * Entries share their names, and carry no data.
   */
  cast?: readonly Readonly<Record<string, string>>[];
}

type Cast = Readonly<Record<string, string>>;
const NOBODY: Cast = {};

/** A text style: a grammar with a name. */
export interface Genre {
  id: string;
  name: Localized;
  grammar: Grammar;
}

export const genre = (id: string, zh: string, en: string, grammar: Grammar): Genre => ({ id, name: L(zh, en), grammar });

type Index = Map<string, Array<[form: string, value: number]>>;

/** A word list; `id` is its place among the grammar's lists. */
interface List {
  id: number;
  options: readonly string[];
  /** How long each option is. */
  lengths: number[];
  index: Index;
}

type Token =
  | { kind: 'text'; text: string; form: string }
  | { kind: 'word'; list: List }
  | { kind: 'number' }
  | { kind: 'article' }
  | { kind: 'role'; name: string };

interface Compiled {
  grammar: Grammar;
  lists: Map<string, List>;
  sentences: Token[][];
  opener: Token[] | null;
  /** Each pattern's opening text in matching form. */
  heads: Index;
  titles: Token[][];
  /** How long each pattern is at its shortest, and with only its fixed text. */
  spans: number[];
  fixed: number[];
  /** The odds of every choice in a sentence, worked out on first use. */
  odds: Tables | null;
  /** With `once`: the patterns each pattern rules out for the rest of its paragraph, itself among them. */
  rivals: number[][] | null;
  /** Whether each pattern draws on some list more than once. */
  twice: boolean[];
}

/**
 * The form used for matching: CJK text drops whitespace; Latin text is lower-cased with single
 * spaces. Emoji variation selectors are dropped, since editors add and remove them freely.
 */
export function form(text: string, lang: Lang): string {
  const t = text.replace(/️/g, '');
  return lang === 'zh' ? t.replace(/\s+/g, '') : t.replace(/\s+/g, ' ').toLowerCase();
}

/** Index options by their first character, so a match costs a few comparisons. */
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

/** The option of an index that starts `text` at `at`; lists are prefix-free, so there is at most one. */
function lookup(index: Index, text: string, at: number): [string, number] | null {
  for (const entry of index.get(text[at]) ?? []) if (text.startsWith(entry[0], at)) return entry;
  return null;
}

/** Split a pattern into fixed text and `{name}` placeholders. */
export function pieces(pattern: string): string[] {
  return pattern.split(/(\{(?:[A-Za-z]+|#)\})/).filter(Boolean);
}

/** The name `{day}` goes by in an opener; it is filled like one of the cast, afresh for each paragraph. */
const DAY = 'day';

function tokenize(pattern: string, g: Grammar, lists: Map<string, List>, opener = false): Token[] {
  return pieces(pattern).map((piece): Token => {
    if (!piece.startsWith('{')) return { kind: 'text', text: piece, form: form(piece, g.lang) };
    const name = piece.slice(1, -1);
    if (name === '#') return { kind: 'number' };
    if (name === 'a') return { kind: 'article' };
    if (g.cast?.[0]?.[name] !== undefined || (opener && name === DAY && g.days)) return { kind: 'role', name };
    const list = lists.get(name);
    if (!list) throw new Error(`Unknown word list {${name}}`);
    return { kind: 'word', list };
  });
}

const compiled = new WeakMap<Grammar, Compiled>();

export function compile(grammar: Grammar): Compiled {
  let c = compiled.get(grammar);
  if (!c) {
    const lists = new Map(
      Object.entries(grammar.words).map(([name, options], id) => [name, { id, options, lengths: options.map((o) => o.length), index: indexOf(options, grammar.lang) }]),
    );
    const sentences = grammar.sentences.map((s) => tokenize(s, grammar, lists));
    const heads = indexOf(sentences.map((t) => (t[0].kind === 'text' ? t[0].text : '')), grammar.lang);
    const titles = grammar.titles.map((s) => tokenize(s, grammar, lists));
    const own = (t: Token) => (t.kind === 'text' ? t.text.length : t.kind === 'role' ? grammar.cast![0][t.name].length : t.kind === 'article' ? 1 : 0);
    // English sentences are a space apart.
    const fixed = sentences.map((tokens) => tokens.reduce((n, t) => n + own(t), grammar.lang === 'en' ? 1 : 0));
    const spans = sentences.map((tokens, i) => tokens.reduce((n, t) => n + (t.kind === 'word' ? Math.min(...t.list.lengths) : 0), fixed[i]));
    const opener = grammar.opener ? tokenize(grammar.opener, grammar, lists, true) : null;
    const twice = sentences.map((tokens) => {
      const ids = tokens.flatMap((t) => (t.kind === 'word' ? [t.list.id] : []));
      return new Set(ids).size < ids.length;
    });
    c = { grammar, lists, sentences, opener, heads, titles, spans, fixed, odds: null, rivals: rivalsOf(grammar), twice };
    compiled.set(grammar, c);
  }
  return c;
}

function rivalsOf(g: Grammar): number[][] | null {
  if (!g.once) return null;
  const sets = g.sentences.map((_, i) => new Set([i]));
  for (const group of g.once) {
    const members = group.map((s) => g.sentences.indexOf(s)).filter((i) => i >= 0);
    for (const i of members) for (const j of members) sets[i].add(j);
  }
  return sets.map((set) => [...set]);
}

/**
 * The odds of a grammar's choices. A choice is weighed by the characters it puts on the page;
 * a pattern counts its fixed text and every way of filling its slots.
 */
export function odds(c: Compiled): Tables {
  c.odds ??= tables(
    {
      lists: [...c.lists.values()].map((list) => list.lengths),
      patterns: c.sentences.map((tokens, i) => ({ fixed: c.fixed[i], slots: tokens.flatMap((t) => (t.kind === 'word' ? [t.list.id] : [])) })),
    },
    c.grammar.lean ?? LEAN,
    c.grammar.most ?? MOST,
    MOST_WORD,
  );
  return c.odds;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Upper-case the first letter of every word, for English titles. */
const titleCase = (s: string) => s.replace(/(^|[\s-])([a-z])/g, (_, p: string, ch: string) => p + ch.toUpperCase());
/** Words that take "an": vowel sounds, not vowel letters ("a unified", "an hour"). */
const AN = /^(?:[aei]|o(?!ne\b|nce)|u(?!n[iy]|s[aeiu]|r[aeiou]|t[ie]|biq)|hour|honest|heir)/i;

/**
 * Where a paragraph's bits leave the choice open, the writer looks at this many options picked
 * at random and takes the shortest: endings stay brief without all being the same.
 */
const LOOKS = 3;

/** Write out a pattern; `pick` chooses a word from a list, or a number below 52 when given none. */
function fill(tokens: readonly Token[], pick: (list: List | null) => number, lang: Lang, title: boolean, cast: Cast): string {
  const parts: string[] = [];
  let articles = false;
  for (const t of tokens) {
    if (t.kind === 'text') parts.push(t.text);
    else if (t.kind === 'number') parts.push(String(1 + pick(null)));
    else if (t.kind === 'article') {
      parts.push('');
      articles = true;
    } else {
      const word = t.kind === 'role' ? cast[t.name] : t.list.options[pick(t.list)];
      parts.push(title && lang === 'en' ? titleCase(word) : word);
    }
  }
  if (articles) {
    tokens.forEach((t, i) => {
      if (t.kind !== 'article') return;
      const an = AN.test(parts.slice(i + 1).join('').trimStart());
      parts[i] = title ? (an ? 'An' : 'A') : an ? 'an' : 'a';
    });
  }
  const s = parts.join('');
  if (lang !== 'en' || title) return s;
  // English sentences start with a capital, and so does a clause after "?" or "!".
  const first = capitalize(s);
  return CLAUSE.test(first) ? first.replace(/([?!] )([a-z])/g, (_, p: string, ch: string) => p + ch.toUpperCase()) : first;
}

const CLAUSE = /[?!] [a-z]/;

/** Salt for the length's own bytes: the title as the reader will see it. */
const titleSalt = (title: string, lang: Lang) => hashString(form(title, lang));

export interface Article {
  title: string;
  paragraphs: string[];
}

/** Write the article for a file. */
export function encode(g: Grammar, bytes: Uint8Array): Article {
  const c = compile(g);
  // Title and closing depend on the length only, so edits leave them alone.
  const rng = new Rng(mix(bytes.length, 0x7e57));
  const any = (n: number) => rng.int(n);
  const cast = g.cast ? g.cast[any(g.cast.length)] : NOBODY;
  const title = fill(c.titles[any(c.titles.length)], (list) => any(list ? list.options.length : 52), g.lang, true, cast);
  const { bytes: s, cuts, starts } = build(bytes, g.block, titleSalt(title, g.lang));
  const table = odds(c);
  const paragraphs: string[] = [];
  if (g.intro) paragraphs.push(cue(g.intro, cast));
  const join = g.lang === 'zh' ? '' : ' ';
  // What a paragraph's bits leave open is settled by the paragraph and its place in its section, not by earlier sections.
  let seed = 0;
  let filler: Rng | null = null;
  const shortest = (length: (i: number) => number) => (from: number, to: number) => {
    filler ??= new Rng(seed);
    let best = from + filler.int(to - from + 1);
    for (let look = 1; look < LOOKS; look++) {
      const i = from + filler.int(to - from + 1);
      if (length(i) < length(best)) best = i;
    }
    return best;
  };
  const amongPatterns = shortest((i) => c.spans[i]);
  const amongWords = [...c.lists.values()].map((list) => shortest((i) => list.lengths[i]));
  let chooser: Chooser;
  // With `once`, the patterns the paragraph may still use, and the words its sentence has drawn.
  const fresh = c.rivals ? new Subset(table.patterns) : null;
  const drawn = c.rivals ? new Drawn(table) : null;
  const pick = (list: List | null) => {
    const left = drawn?.left(list!);
    const option = left ? left.ids[chooser.choose(left.table(), shortest((j) => list!.lengths[left.ids[j]]))] : chooser.choose(table.lists[list!.id], amongWords[list!.id]);
    drawn?.take(list!, option);
    return option;
  };
  const amongFresh = shortest((j) => c.spans[fresh!.ids[j]]);
  const pattern = () => {
    if (!fresh) return chooser.choose(table.patterns, amongPatterns);
    const i = fresh.ids[chooser.choose(fresh.table(), amongFresh)];
    used(fresh, c.rivals![i]);
    drawn!.begin(c.twice[i]);
    return i;
  };
  const dated = dater(g, title, cast);
  let k = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const start = cuts[i];
    const end = cuts[i + 1];
    while (k + 1 < starts.length && starts[k + 1] <= start) k++;
    chooser = new Chooser(s, start, end);
    seed = hashRange(s, start, end, mix(k, start - starts[k]));
    filler = null;
    fresh?.reset();
    drawn?.begin(false);
    const out: string[] = [];
    if (c.opener) out.push(fill(c.opener, pick, g.lang, false, dated(i)));
    // Until the choices pin down every bit of the block; the rest of the last sentence is free.
    while (chooser.settled < 8 * (end - start)) out.push(fill(c.sentences[pattern()], pick, g.lang, false, cast));
    paragraphs.push(out.join(join));
  }
  if (g.outros?.length) paragraphs.push(cue(g.outros[any(g.outros.length)], cast));
  return { title, paragraphs };
}

/** A paragraph has used a pattern: it and its rivals are out, and when none is left all are back in. */
function used(fresh: Subset, rivals: readonly number[]): void {
  for (const i of rivals) fresh.drop(i);
  if (!fresh.size) fresh.reset();
}

/**
 * With `once`: the words a sentence has drawn from the lists it draws on twice, so that the
 * second draw can leave the first one's word out.
 */
class Drawn {
  private readonly tables: Tables;
  /** By list: its table with words left out, made when first wanted. */
  private readonly subsets: (Subset | null)[];
  /** By list: the words the sentence has drawn from it. */
  private readonly taken: number[][];
  /** Whether the sentence draws on a list more than once, and whether it has drawn yet. */
  private twice = false;
  private any = false;

  constructor(tables: Tables) {
    this.tables = tables;
    this.subsets = tables.lists.map(() => null);
    this.taken = tables.lists.map(() => []);
  }

  /** Start a sentence. */
  begin(twice: boolean): void {
    if (this.any) for (const words of this.taken) words.length = 0;
    this.any = false;
    this.twice = twice;
  }

  /** The options of a list the sentence has not taken, or null when it has taken none. */
  left(list: List): Subset | null {
    if (!this.any) return null;
    const before = this.taken[list.id];
    if (!before.length) return null;
    const subset = (this.subsets[list.id] ??= new Subset(this.tables.lists[list.id]));
    subset.reset();
    used(subset, before);
    return subset;
  }

  /** Note a word the sentence has drawn. */
  take(list: List, option: number): void {
    if (!this.twice) return;
    this.taken[list.id].push(option);
    this.any = true;
  }
}

/**
 * The cast for each paragraph's opener: the article's own, and the day. The days run on from
 * the article's first, one to each paragraph that carries data.
 */
function dater(g: Grammar, title: string, cast: Cast): (paragraph: number) => Cast {
  const days = g.days;
  if (!g.opener || !days?.length) return () => cast;
  const first = titleSalt(title, g.lang) % days.length;
  return (paragraph) => ({ ...cast, [DAY]: days[(first + paragraph) % days.length] });
}

/** Put the cast into a fixed paragraph. */
const cue = (fixed: string, cast: Cast) => fixed.replace(/\{([A-Za-z]+)\}/g, (_, name: string) => cast[name]);

/** Split an article into its title and paragraphs. */
export function split(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t　]*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Match tokens against `text` from `at`, passing each word chosen to `chose` when there is one.
 * Returns the position after the match, or -1.
 */
function walk(tokens: readonly Token[], text: string, at: number, chose: ((list: List, option: number) => void) | null, cast: Cast, lang: Lang): number {
  for (const t of tokens) {
    if (t.kind === 'text' || t.kind === 'role') {
      const f = t.kind === 'text' ? t.form : form(cast[t.name], lang);
      if (!text.startsWith(f, at)) return -1;
      at += f.length;
    } else if (t.kind === 'word') {
      const m = lookup(t.list.index, text, at);
      if (!m) return -1;
      chose?.(t.list, m[1]);
      at += m[0].length;
    } else if (t.kind === 'number') {
      const digits = /^\d+/.exec(text.slice(at, at + 4));
      if (!digits) return -1;
      at += digits[0].length;
    } else if (text.startsWith('an', at) && !/[a-z]/.test(text[at + 2] ?? '')) {
      at += 2;
    } else if (text[at] === 'a' && !/[a-z]/.test(text[at + 1] ?? '')) {
      at += 1;
    } else {
      return -1;
    }
  }
  return at;
}

/** Recover the file from an article, or null when it is not this grammar's article. */
export function decode(g: Grammar, text: string): Uint8Array | null {
  const chunks = split(text);
  if (chunks.length < 2) return null;
  const c = compile(g);
  // The cast holds still through an article, so try each in turn; a wrong one fails early.
  const casts = g.cast ?? [NOBODY];
  for (let k = 0; k < casts.length; k++) {
    const bytes = decodeAs(g, c, chunks, casts[k]);
    // The file length picks the cast, as it does when writing.
    if (bytes && (!g.cast || new Rng(mix(bytes.length, 0x7e57)).int(g.cast.length) === k)) return bytes;
  }
  return null;
}

function decodeAs(g: Grammar, c: Compiled, chunks: readonly string[], cast: Cast): Uint8Array | null {
  const title = form(chunks[0], g.lang);
  if (!c.titles.some((t) => walk(t, title, 0, null, cast, g.lang) === title.length)) return null;
  const salt = titleSalt(title, g.lang);
  const same = (a: string, b: string) => form(a, g.lang) === form(cue(b, cast), g.lang);
  let body = chunks.slice(1);
  if (g.intro) {
    if (!same(body[0], g.intro)) return null;
    body = body.slice(1);
  }
  if (g.outros?.length && body.length > 1 && g.outros.some((o) => same(body[body.length - 1], o))) {
    body = body.slice(0, -1);
  }
  const table = odds(c);
  const carrier = new Unbuilder(g.block, salt, body.length);
  // Room for the longest paragraph, a section's first.
  const recorder = new Recorder(2 * g.block + 8);
  const fresh = c.rivals ? new Subset(table.patterns) : null;
  const drawn = c.rivals ? new Drawn(table) : null;
  // Whether the sentence repeats a word the writer would have left out.
  let repeated = false;
  const chose = (list: List, option: number) => {
    const left = drawn?.left(list);
    if (left) {
      const j = left.place(option);
      if (j < 0) repeated = true;
      else recorder.record(left.table(), j);
    } else {
      recorder.record(table.lists[list.id], option);
    }
    drawn?.take(list, option);
  };
  const dated = dater(g, chunks[0], cast);
  for (const [nth, paragraph] of body.entries()) {
    const text = form(paragraph, g.lang);
    recorder.begin();
    fresh?.reset();
    drawn?.begin(false);
    let at = 0;
    if (c.opener) {
      at = walk(c.opener, text, 0, chose, dated(nth), g.lang);
      if (at < 0) return null;
    }
    // How much the paragraph carries shows in its first bytes, so until those are read it is a guess.
    let size = carrier.size(recorder.bytes, 0);
    for (;;) {
      if (!size) return null;
      if (recorder.settled >= 8 * size[0]) {
        if (size[1]) break;
        size = carrier.size(recorder.bytes, recorder.settled >> 3);
        continue;
      }
      if (at > 0 && g.lang === 'en' && text[at] === ' ') at++;
      const head = at < text.length ? lookup(c.heads, text, at) : null;
      if (!head) return null;
      if (fresh) {
        // A pattern the paragraph has used already is not one the writer could have chosen.
        const j = fresh.place(head[1]);
        if (j < 0) return null;
        recorder.record(fresh.table(), j);
        used(fresh, c.rivals![head[1]]);
        drawn!.begin(c.twice[head[1]]);
      } else {
        recorder.record(table.patterns, head[1]);
      }
      at = walk(c.sentences[head[1]], text, at, chose, cast, g.lang);
      if (at < 0 || repeated) return null;
    }
    if (at !== text.length || !carrier.take(recorder.bytes.subarray(0, size[0]))) return null;
  }
  return carrier.result();
}

/** Everything that would make a grammar ambiguous or lossy; empty when it is sound. */
export function problems(g: Grammar): string[] {
  const out: string[] = [];
  // More options than this would leave the rarest too small a share of a table.
  const most = 16384;
  const prefixFree = (name: string, list: readonly string[], padded = true) => {
    const forms = list.map((s) => form(s, g.lang));
    const sorted = [...forms].sort();
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].startsWith(sorted[i - 1])) out.push(`${name}: "${sorted[i - 1]}" is a prefix of "${sorted[i]}"`);
    }
    if (forms.some((f) => !f || (padded && f !== f.trim()))) out.push(`${name}: an option is empty or padded with spaces`);
  };
  const roles = Object.keys(g.cast?.[0] ?? {});
  const placeholders = (where: string, pattern: string, allowed: readonly string[]) => {
    for (const m of pattern.matchAll(/\{([^}]*)\}/g)) {
      if (!allowed.includes(m[1]) && !roles.includes(m[1]) && !g.words[m[1]]) out.push(`${where}: unknown {${m[1]}}`);
    }
  };
  for (const [i, entry] of (g.cast ?? []).entries()) {
    const names = Object.keys(entry);
    if (names.length !== roles.length || names.some((n) => !roles.includes(n))) out.push(`cast ${i}: names differ from cast 0`);
    for (const [name, value] of Object.entries(entry)) {
      if (!/^[A-Za-z]+$/.test(name) || g.words[name] || name === 'a') out.push(`cast ${i}: {${name}} must be letters and not a word list`);
      if (!value || value.includes('{')) out.push(`cast ${i}: {${name}} is empty or has a placeholder`);
    }
  }
  if (g.sentences.length < 2 || g.sentences.length > most) out.push(`sentences: ${g.sentences.length} is not between 2 and ${most}`);
  for (const [name, list] of Object.entries(g.words)) {
    if (!/^[A-Za-z]+$/.test(name)) out.push(`{${name}}: list names are letters only`);
    if (!list.length || list.length > most) out.push(`{${name}}: ${list.length} options is not between 1 and ${most}`);
    prefixFree(`{${name}}`, list);
  }
  g.sentences.forEach((s, i) => {
    if (s.startsWith('{')) out.push(`sentence ${i} opens with a placeholder`);
    placeholders(`sentence ${i}`, s, ['a']);
  });
  if (g.opener !== undefined) {
    if (!g.opener) out.push('opener is empty');
    placeholders('opener', g.opener, g.days ? ['a', DAY] : ['a']);
  }
  if (g.days !== undefined) {
    if (!g.days.length || g.days.some((d) => !form(d, g.lang) || d.includes('{'))) out.push('days: none, or one is empty or has a placeholder');
    if (!g.opener?.includes(`{${DAY}}`)) out.push('days without {day} in the opener');
    if (g.words[DAY] || roles.includes(DAY)) out.push('{day} cannot also be a word list or one of the cast');
  }
  for (const [i, group] of (g.once ?? []).entries()) {
    for (const s of group) if (!g.sentences.includes(s)) out.push(`once ${i}: "${s}" is not one of the sentences`);
  }
  if (!g.titles.length) out.push('no titles');
  g.titles.forEach((s, i) => placeholders(`title ${i}`, s, ['a', '#']));
  for (const fixed of [g.intro ?? '', ...(g.outros ?? [])]) {
    for (const m of fixed.matchAll(/\{([^}]*)\}/g)) if (!roles.includes(m[1])) out.push(`"${fixed}" has a placeholder other than the cast`);
  }
  prefixFree('sentence heads', g.sentences.map((s) => pieces(s)[0]), false);
  if (!Number.isInteger(g.block) || g.block < 4) out.push('block must be a whole number, 4 or more');
  if (g.lean !== undefined && !(g.lean >= 0 && g.lean <= 1)) out.push('lean must be between 0 and 1');
  if (g.most !== undefined && !(g.most >= 1)) out.push('most must be 1 or more');
  return out;
}
