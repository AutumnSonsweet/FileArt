import { describe, expect, it } from 'vitest';
import { MAX_SECONDS, type Temper, type Traits, characterOf, traitsOf } from '../src/authors/fileart/music/compose.ts';
import { STYLES, music } from '../src/authors/fileart/music/index.ts';
import { profileFile } from '../src/core/profile.ts';
import type { Family, Score } from '../src/core/types.ts';
import { SAMPLES, noise, piText, zeros } from '../src/samples.ts';

const read = (style: string, bytes: Uint8Array): Score => music.read({ bytes, profile: profileFile(bytes), style });
const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.bytes();
const def = (id: string) => STYLES.find((s) => s.id === id)!;
const character = (style: string, bytes: Uint8Array) => characterOf(def(style), traitsOf(profileFile(bytes))).id;
const barBeats = (s: Score) => (s.meter[0] * 4) / s.meter[1];
const track = (s: Score, en: string) => s.tracks.find((t) => t.name.en === en);
/** Beats of intro: zero when the piece starts on its first section. Styles may name their opening themselves. */
const introBeats = (s: Score) => s.map[1][0];
/** The labels of the body's sections, without the opening and the ending. */
const sections = (s: Score) => s.parts.filter((p) => p.beat >= s.map[1][0] - 0.01 && p.beat < s.map[2][0] - 0.01).map((p) => p.label.en);
const inBars = (s: Score, en: string, from: number, to: number) =>
  (track(s, en)?.notes ?? []).filter((n) => n.time >= from * barBeats(s) - 0.01 && n.time < to * barBeats(s) - 0.01);
const ids = STYLES.map((s) => s.id);

const english = (n: number) => new TextEncoder().encode('It was the best of times, it was the worst of times; we had everything before us.\n'.repeat(n));
const FILES: ReadonlyArray<readonly [string, Uint8Array]> = [
  ['poem', sample('poem')], ['sonnet', sample('sonnet')], ['pi', piText()], ['bitmap', sample('mandelbrot')], ['zip', sample('zip')],
  ['zeros', zeros()], ['noise', noise(4096, 1)], ['noise 64 KB', noise(65536, 4)],
];

describe('intros', () => {
  it.each(ids)('%s: the intro stays under a tenth of the piece and is never a bare bass', (id) => {
    for (const [, bytes] of FILES) {
      const s = read(id, bytes);
      const intro = introBeats(s);
      expect(intro / s.beats).toBeLessThan(0.1);
      if (!intro) continue;
      expect(s.map[1][0]).toBe(intro);
      const sounding = s.tracks.filter((t) => t.notes.some((n) => n.time < intro - 0.01));
      expect(sounding.length).toBeGreaterThan(0);
      if (sounding.length === 1) expect(sounding[0].name.en).not.toMatch(/bass/i);
    }
  });

  it('are not one recipe: lengths and scoring differ from style to style', () => {
    const bytes = noise(65536, 4);
    const shapes = ids.map((id) => {
      const s = read(id, bytes);
      const intro = introBeats(s);
      return `${intro / barBeats(s)} bars: ${s.tracks.filter((t) => t.notes.some((n) => n.time < intro - 0.01)).length} tracks`;
    });
    expect(new Set(shapes).size).toBeGreaterThanOrEqual(5);
  });

  it('a music box starts on its tune', () => {
    for (const [, bytes] of FILES) {
      const s = read('musicbox', bytes);
      expect(introBeats(s)).toBe(0);
      expect(s.parts[0].label.en).toBe('Turn 1');
      expect(track(s, 'Melody')!.notes[0].time).toBeLessThan(barBeats(s));
    }
  });

  it('8-bit goes straight in, or takes one bar of run-up', () => {
    for (const [, bytes] of FILES) {
      const s = read('chip', bytes);
      expect(introBeats(s)).toBeLessThanOrEqual(barBeats(s));
    }
  });

  it('pop opens with its chorus hook on the piano', () => {
    const s = read('pop', zeros(1 << 18));
    const chorus = s.parts.find((p) => p.label.en === 'Chorus')!.beat;
    const sung = track(s, 'Melody')!.notes.filter((n) => n.time >= chorus - 0.01 && n.time < chorus + 8).map((n) => `${Math.round((n.time - chorus) * 4)}:${n.pitch}`);
    const played = new Set(track(s, 'Piano')!.notes.filter((n) => n.time < 8).map((n) => `${Math.round(n.time * 4)}:${n.pitch}`));
    expect(sung.length).toBeGreaterThan(3);
    for (const note of sung) expect(played.has(note)).toBe(true);
    expect(track(s, 'Melody')!.notes[0].time).toBeGreaterThanOrEqual(introBeats(s) - 0.01);
  });

  it('the blues comes in from the five with the guitar in front', () => {
    const s = read('blues', noise(65536, 4));
    expect(introBeats(s)).toBe(16);
    expect(inBars(s, 'Guitar', 0, 4).length).toBeGreaterThan(12);
    // The last intro bar ends on the V chord: root, third and fifth struck together.
    const last = inBars(s, 'Guitar', 3, 4);
    const top = last.filter((n) => Math.abs(n.time - last[last.length - 1].time) < 0.05).map((n) => n.pitch).sort((a, b) => a - b);
    expect(top.map((p) => p - top[0])).toEqual([0, 4, 7]);
  });

  it('the guzheng opens in free time, on its five notes', () => {
    const s = read('guzheng', noise(65536, 4));
    const intro = introBeats(s);
    const right = track(s, 'Guzheng, right hand')!.notes.filter((n) => n.time < intro - 0.5);
    const offGrid = right.filter((n) => Math.abs(n.time * 4 - Math.round(n.time * 4)) > 0.1).length;
    expect(right.length).toBeGreaterThan(20);
    expect(offGrid / right.length).toBeGreaterThan(0.5);
  });

  it('minimalism starts with one marimba, building its pattern note by note', () => {
    const s = read('minimal', noise(65536, 4));
    const bars = introBeats(s) / barBeats(s);
    expect(bars).toBeGreaterThanOrEqual(3);
    const counts = Array.from({ length: bars }, (_, b) => inBars(s, 'Marimba 1', b, b + 1).length);
    for (let b = 1; b < bars; b++) expect(counts[b]).toBeGreaterThanOrEqual(counts[b - 1]);
    expect(counts[bars - 1]).toBeGreaterThan(counts[0]);
    expect(inBars(s, 'Marimba 2', 0, bars - 1).length).toBe(0);
  });

  it('synthwave and ambient rise out of silence', () => {
    for (const id of ['synthwave', 'ambient']) {
      const s = read(id, noise(65536, 4));
      const intro = introBeats(s);
      const level = (from: number, to: number) => {
        const ns = s.tracks.filter((t) => t.patch.wave !== 'kit').flatMap((t) => t.notes.filter((n) => n.time >= from && n.time < to));
        return ns.reduce((a, n) => a + n.vel, 0) / Math.max(1, ns.length);
      };
      // The ambient fade-in is two bars of long notes, too few to fill every quarter: compare its halves.
      if (id === 'ambient') expect(level(0, intro / 2)).toBeLessThan(level(intro / 2, intro));
      else expect(level(0, intro / 4)).toBeLessThan(level((3 * intro) / 4, intro));
    }
    // Ambient fades in over a few seconds, not a third of a minute.
    for (const [, bytes] of FILES) {
      const s = read('ambient', bytes);
      expect((introBeats(s) * 60) / s.bpm).toBeLessThan(10);
    }
  });
});

describe('endings', () => {
  it('differ in length from style to style', () => {
    const bars = ids.map((id) => {
      const s = read(id, noise(65536, 4));
      return Math.round((s.map[3][0] - s.map[2][0]) / barBeats(s));
    });
    expect(new Set(bars).size).toBeGreaterThanOrEqual(4);
  });

  it('lo-fi, synthwave and ambient fade out; the dance track stops on a hit', () => {
    for (const id of ['lofi', 'synthwave', 'ambient']) {
      const s = read(id, noise(65536, 4));
      const [from, to] = [s.map[2][0], s.beats];
      const ns = s.tracks.flatMap((t) => t.notes.filter((n) => n.time >= from));
      const mean = (a: number, b: number) => {
        const part = ns.filter((n) => n.time >= a && n.time < b);
        return part.reduce((x, n) => x + n.vel, 0) / Math.max(1, part.length);
      };
      expect(mean(from + (to - from) / 2, to)).toBeLessThan(0.7 * mean(from, from + (to - from) / 4));
    }
    const dance = read('pop', noise(65536, 4));
    const last = dance.tracks.flatMap((t) => t.notes).filter((n) => n.time >= dance.beats - barBeats(dance) - 0.01);
    expect(Math.max(...last.map((n) => n.vel))).toBeGreaterThan(0.5);
  });
});

describe('characters', () => {
  it('pop is a ballad for words and silence, a dance track for packed bytes, mid-tempo between', () => {
    expect(character('pop', sample('poem'))).toBe('ballad');
    expect(character('pop', sample('sonnet'))).toBe('ballad');
    expect(character('pop', zeros())).toBe('ballad');
    expect(character('pop', piText())).toBe('groove');
    expect(character('pop', sample('mandelbrot'))).toBe('groove');
    expect(character('pop', sample('zip'))).toBe('groove');
    expect(character('pop', noise(4096, 1))).toBe('dance');
    expect(character('pop', sample('a440'))).toBe('dance');
    expect(read('pop', sample('sonnet')).bpm).toBeLessThanOrEqual(76);
    expect(read('pop', piText()).bpm).toBeGreaterThanOrEqual(88);
    expect(read('pop', noise(4096, 1)).bpm).toBeGreaterThanOrEqual(116);
    // The sad one: silence sings in the minor.
    expect(read('pop', zeros()).key.en).toMatch(/minor/);
  });

  it.each(ids.filter((id) => def(id).characters))('%s: different kinds of file get different characters, with their own tempo', (id) => {
    const seen = new Map<string, number[]>();
    for (const [, bytes] of FILES) {
      const c = character(id, bytes);
      seen.set(c, [...(seen.get(c) ?? []), read(id, bytes).bpm]);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
    const all = [...seen.values()].flat();
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThanOrEqual(20);
    // Every character keeps to the tempo range it declares.
    const style = def(id);
    for (const [c, bpms] of seen) {
      const [lo, hi] = style.characters![c].tempo ?? style.tempo;
      for (const bpm of bpms) expect(bpm >= lo && bpm <= hi).toBe(true);
    }
  });

  it('similar files get the same character and tempo in every style', () => {
    const pairs: Array<[Uint8Array, Uint8Array]> = [
      [noise(4096, 1), noise(4096, 2)],
      [english(40), english(55)],
      [zeros(4096), zeros(6000)],
    ];
    for (const id of ids) {
      for (const [a, b] of pairs) {
        expect(character(id, a)).toBe(character(id, b));
        expect(read(id, a).meter).toEqual(read(id, b).meter);
      }
      // The same text a little longer keeps its tempo and key as well.
      expect(read(id, english(40)).bpm).toBe(read(id, english(55)).bpm);
      expect(read(id, english(40)).key).toEqual(read(id, english(55)).key);
    }
  });

  it('one changed byte never changes the character, tempo, meter or key', () => {
    for (const [, bytes] of FILES) {
      const edited = bytes.slice();
      edited[edited.length >> 1] ^= 0x55;
      for (const id of ids) {
        const [a, b] = [read(id, bytes), read(id, edited)];
        expect(character(id, edited)).toBe(character(id, bytes));
        expect([b.bpm, b.meter, b.key, b.parts.length]).toEqual([a.bpm, a.meter, a.key, a.parts.length]);
      }
    }
  });

  it('every kind of file leads to a character the style defines', () => {
    const tempers: Temper[] = ['still', 'prose', 'plain', 'structured', 'dense', 'mixed'];
    const families: Family[] = ['empty', 'text', 'archive', 'image', 'audio', 'video', 'document', 'executable', 'data'];
    for (const style of STYLES) {
      if (!style.characters) continue;
      const reached = new Set<string>();
      for (const temper of tempers) {
        for (const family of families) {
          for (const cjk of [false, true]) {
            const traits: Traits = { size: 5000, sizeClass: 1, family, busy: 0.5, temper, cjk, dial: 0.5, pick: () => 0 };
            const { id } = characterOf(style, traits);
            expect(Object.keys(style.characters)).toContain(id);
            reached.add(id);
          }
        }
      }
      expect(reached.size).toBe(Object.keys(style.characters).length);
    }
  });

  it('piano, music box, 8-bit and minimalism change meter with the file', () => {
    for (const [id, least] of [['piano', 3], ['musicbox', 3], ['chip', 2], ['minimal', 2]] as const) {
      expect(new Set(FILES.map(([, bytes]) => read(id, bytes).meter.join('/'))).size).toBeGreaterThanOrEqual(least);
    }
  });

  it('fast pop is still pop: its own band, not the synthwave or 8-bit one', () => {
    const bytes = noise(65536, 4);
    const sounds = (id: string) => new Set(read(id, bytes).tracks.map((t) => (t.patch.wave === 'kit' ? `kit:${t.patch.kit}` : t.patch.sampled ?? t.patch.wave)));
    const pop = sounds('pop');
    // The dance track keeps pop's piano but gives the tune to an FM lead: no bowed violin over a drum machine.
    expect(pop.has('piano') && pop.has('fm') && !pop.has('violin')).toBe(true);
    expect(new Set(read('pop', sample('sonnet')).tracks.map((t) => t.patch.sampled ?? t.patch.wave)).has('violin')).toBe(true);
    for (const other of ['synthwave', 'chip']) {
      const shared = [...sounds(other)].filter((x) => pop.has(x));
      expect(shared.length).toBeLessThanOrEqual(1);
    }
  });
});

describe('twelve-bar blues', () => {
  // A uniform file plays every line as written: five choruses, six instruments.
  const s = read('blues', zeros(1 << 18));
  const first = Math.round(introBeats(s) / barBeats(s));
  const chorus = (k: number) => first + 12 * k;
  const rhythm = (en: string, from: number) => inBars(s, en, from, from + 2).map((n) => `${Math.round((n.time - from * 4) * 12)}`).join(' ');

  it('has five choruses of twelve bars', () => {
    expect(sections(s)).toEqual(['Head', 'Guitar chorus', 'Piano solo', 'Stop-time', 'Last chorus']);
    expect(s.parts[2].beat - s.parts[1].beat).toBe(48);
  });

  it('states its line, repeats it over the IV chord and answers it: AAB', () => {
    const a = rhythm('Guitar', chorus(0));
    expect(a.length).toBeGreaterThan(5);
    expect(rhythm('Guitar', chorus(0) + 4)).toBe(a);
    expect(rhythm('Guitar', chorus(0) + 8)).not.toBe(a);
    // The third line comes home: the tonic on the downbeat of bar eleven.
    const home = inBars(s, 'Guitar', chorus(0) + 10, chorus(0) + 11)[0];
    const tonic = inBars(s, 'Bass', chorus(0), chorus(0) + 1)[0].pitch;
    expect((home.pitch - tonic) % 12).toBe(0);
  });

  it('leaves bars three and four to the piano, which answers', () => {
    expect(inBars(s, 'Guitar', chorus(0) + 2, chorus(0) + 4).length).toBe(0);
    expect(inBars(s, 'Piano', chorus(0) + 2, chorus(0) + 4).length).toBeGreaterThan(3);
    expect(inBars(s, 'Guitar', chorus(0) + 6, chorus(0) + 8).length).toBe(0);
    expect(inBars(s, 'Piano', chorus(0) + 6, chorus(0) + 8).length).toBeGreaterThan(3);
  });

  it('hands the third chorus to the piano, and the guitar answers', () => {
    expect(inBars(s, 'Guitar', chorus(2), chorus(2) + 2).length).toBe(0);
    expect(rhythm('Piano', chorus(2)).length).toBeGreaterThan(5);
    expect(inBars(s, 'Guitar', chorus(2) + 2, chorus(2) + 4).length).toBeGreaterThan(3);
  });

  it('plays stop-time under the guitar in the fourth chorus', () => {
    for (let b = 0; b < 4; b++) expect(inBars(s, 'Bass', chorus(3) + b, chorus(3) + b + 1).length).toBe(1);
    expect(inBars(s, 'Bass', chorus(3) + 4, chorus(3) + 5).length).toBeGreaterThan(3);
    expect(inBars(s, 'Guitar', chorus(3), chorus(3) + 4).length).toBeGreaterThan(8);
  });

  it('shuffles: off-beat notes fall on the last third of the beat', () => {
    const offs = read('blues', sample('sonnet')).tracks.flatMap((t) => t.notes.map((n) => n.time % 1)).filter((f) => f > 0.45 && f < 0.8);
    offs.sort((a, b) => a - b);
    expect(offs[offs.length >> 1]).toBeGreaterThan(0.62);
  });

  it('ends on the chord a half step above, then the tonic ninth', () => {
    const end = Math.round(s.map[2][0] / barBeats(s));
    const tonic = inBars(s, 'Bass', chorus(0), chorus(0) + 1)[0].pitch % 12;
    const above = inBars(s, 'Guitar', end + 1, end + 2).filter((n) => n.time >= (end + 1) * 4 + 1.9).map((n) => (n.pitch - tonic) % 12);
    expect(above.sort((a, b) => a - b)).toEqual([3, 5, 11]);
    const final = track(s, 'Guitar')!.notes.filter((n) => n.time >= (end + 2) * 4 - 0.01).map((n) => (n.pitch - tonic) % 12);
    expect(final.sort((a, b) => a - b)).toEqual([0, 2, 4, 10]);
  });
});

/* ------------------------------------------------------------------ forms */

interface Sec { en: string; zh: string; bar: number; bars: number }
/** The sections of the body, without the opening and the ending: label, first bar, length in bars. */
const form = (s: Score): Sec[] => {
  const bar = barBeats(s);
  const [from, to] = [s.map[1][0], s.map[2][0]];
  const ps = s.parts.filter((p) => p.beat >= from - 0.01 && p.beat < to - 0.01);
  return ps.map((p, i) => ({ en: p.label.en, zh: p.label.zh, bar: Math.round(p.beat / bar), bars: Math.round(((ps[i + 1]?.beat ?? to) - p.beat) / bar) }));
};
const shape = (s: Score) => form(s).map((x) => `${x.en} ${x.bars}`).join(', ');
/** A label without its number and its key change: the kind of section it is. */
const kind = (en: string) => en.replace(' (key up)', '').replace(/ \d+/, '');
const kinds = (s: Score) => form(s).map((x) => kind(x.en));
const named = (s: Score, en: string) => form(s).filter((x) => kind(x.en) === en);
/** Notes a bar of one track inside a section. */
const rate = (s: Score, en: string, x: Sec) => inBars(s, en, x.bar, x.bar + x.bars).length / x.bars;
/** A track over some bars as "sixteenth:pitch", counted from the first of those bars. */
const tune = (s: Score, en: string, bar: number, bars: number, down = 0) =>
  inBars(s, en, bar, bar + bars).map((n) => `${Math.round((n.time - bar * barBeats(s)) * 4)}:${n.pitch - down}`);
const onsets = (s: Score, en: string, bar: number, bars: number) => tune(s, en, bar, bars).map((x) => x.split(':')[0]);
/** The share of one line's notes that the other has too. */
const alike = (a: string[], b: string[]) => {
  const had = new Set(b);
  return a.filter((x) => had.has(x)).length / Math.max(1, a.length);
};
const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / Math.max(1, xs.length);
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const lines = (line: string, n: number) => new TextEncoder().encode(line.repeat(n));
/** A file with sections of its own: text, silence, packed bytes, text again, packed bytes. */
const MIXED = cat(lines('# Notes\n\nhello world, this is a plain line of text.\n', 120), zeros(6000), noise(9000, 7), lines('second part of the notes, also text\n', 150), noise(6000, 9));
const LAYOUTS: ReadonlyArray<readonly [string, Uint8Array]> = [...FILES, ['mixed', MIXED]];

describe('forms', () => {
  it('every style lays the same file out its own way', () => {
    for (const bytes of [noise(65536, 4), sample('mandelbrot'), MIXED]) {
      const scores = ids.map((id) => read(id, bytes));
      expect(new Set(scores.map(shape)).size).toBe(ids.length);
      // Not one template under eleven sets of names: the kinds of section differ, and so do their proportions.
      expect(new Set(scores.map((s) => [...new Set(kinds(s))].sort().join('/'))).size).toBe(ids.length);
      const proportions = scores.map((s) => {
        const f = form(s);
        const all = f.reduce((n, x) => n + x.bars, 0);
        return f.map((x) => Math.round((100 * x.bars) / all)).join(' ');
      });
      expect(new Set(proportions).size).toBe(ids.length);
    }
  });

  it('names its sections in plain words', () => {
    for (const [, bytes] of LAYOUTS) {
      for (const id of ids) {
        for (const p of read(id, bytes).parts) {
          expect(p.label.en).toMatch(/^[A-Za-z0-9][A-Za-z0-9 ,()-]*$/);
          expect(p.label.zh.trim().length).toBeGreaterThan(0);
          expect(p.label.zh).not.toMatch(/[·•・∙!！~～★☆♪♫]|\p{Extended_Pictographic}/u);
        }
      }
    }
  });

  it.each(ids)('%s: the sections fill the piece at every length', (id) => {
    const line = 'It was the best of times, it was the worst of times; we had everything before us.\n';
    for (const size of [0, 1, 2, 40, 300, 2000, 9000, 40000, 200000, 1 << 20]) {
      for (const bytes of [noise(size, 3), zeros(size), lines(line, Math.ceil(size / line.length)).subarray(0, size)]) {
        // Reading throws when a form does not fill its bars exactly.
        const s = read(id, bytes);
        const f = form(s);
        expect(f.length).toBeGreaterThan(0);
        for (const x of f) expect(x.bars).toBeGreaterThan(0);
        expect(f.reduce((n, x) => n + x.bars, 0) * barBeats(s)).toBeCloseTo(s.map[2][0] - s.map[1][0], 6);
        for (let i = 1; i < s.parts.length; i++) expect(s.parts[i].beat).toBeGreaterThan(s.parts[i - 1].beat);
        expect(s.parts[0].beat).toBe(0);
        expect((s.beats * 60) / s.bpm).toBeLessThanOrEqual(MAX_SECONDS + 1e-6);
      }
    }
  });

  it('no piece runs past the longest length, slowing and last chord included', () => {
    for (const bytes of [zeros(10 << 20), noise(10 << 20, 3)]) {
      const profile = profileFile(bytes);
      for (const id of ids) {
        const s = music.read({ bytes, profile, style: id });
        const seconds = (s.beats * 60) / s.bpm;
        expect(seconds).toBeLessThanOrEqual(MAX_SECONDS + 1e-6);
        expect(seconds).toBeGreaterThan(MAX_SECONDS - 45);
        expect(form(s).length).toBeGreaterThan(0);
      }
    }
  });

  it('lays out the same amount of different data differently', () => {
    const n = MIXED.length;
    const files = [MIXED, noise(n, 5), zeros(n), lines('It was the best of times, it was the worst of times.\n', 700).subarray(0, n)];
    for (const id of ids) {
      const shapes = new Set(files.map((bytes) => shape(read(id, bytes))));
      // Ambient has no sections to move: there the file moves each voice's swell instead.
      expect(shapes.size).toBeGreaterThanOrEqual(id === 'ambient' ? 1 : 3);
    }
  });

  it('puts its joints where the file changes', () => {
    // The same two halves, text and packed bytes, with the change a third of the way in or two thirds.
    const [text, packed] = [lines('plain words, one line after another, and so on\n', 900), noise(40000, 11)];
    const early = cat(text.subarray(0, 14000), packed.subarray(0, 28000));
    const late = cat(text.subarray(0, 28000), packed.subarray(0, 14000));
    let moved = 0;
    for (const id of ids) {
      const [a, b] = [read(id, early), read(id, late)];
      if (shape(a) !== shape(b)) moved++;
    }
    expect(moved).toBeGreaterThanOrEqual(8);
    // 8-bit starts its next stage at the change itself, to the nearest phrase.
    for (const [bytes, at] of [[early, 14000 / 42000], [late, 28000 / 42000]] as const) {
      const s = read('chip', bytes);
      const next = s.parts.find((p) => p.label.en.startsWith('Next stage'))!;
      const body = s.map[2][0] - s.map[1][0];
      expect(Math.abs(next.beat - (s.map[1][0] + at * body))).toBeLessThanOrEqual(8 * barBeats(s));
    }
  });

  it('one changed byte moves no section', () => {
    for (const [, bytes] of LAYOUTS) {
      for (const at of [bytes.length >> 2, bytes.length >> 1, (3 * bytes.length) >> 2]) {
        const edited = bytes.slice();
        edited[at] ^= 0x55;
        for (const id of ids) expect(shape(read(id, edited))).toBe(shape(read(id, bytes)));
      }
    }
  });
});

describe('piano forms', () => {
  it('a nocturne is ternary, a waltz a rondo, a song a theme and variations', () => {
    const seen = new Set<string>();
    for (const [, bytes] of LAYOUTS) {
      const c = character('piano', bytes);
      const k = kinds(read('piano', bytes));
      seen.add(c);
      if (c === 'nocturne') expect(['Theme', 'Theme Reprise', 'Theme Middle section Reprise']).toContain(k.join(' '));
      else if (c === 'waltz') k.forEach((x, i) => expect(x).toBe(i % 2 ? 'Episode' : 'Refrain'));
      else k.forEach((x, i) => expect(x).toMatch(i ? /^(Variation|Variation, major|Variation, minor|Theme again)$/ : /^Theme$/));
      if (c === 'waltz') expect(k[k.length - 1]).toBe('Refrain');
    }
    expect([...seen].sort()).toEqual(['nocturne', 'song', 'waltz']);
  });

  it('the middle of a nocturne goes to another key and the reprise comes home', () => {
    const s = read('piano', zeros(1 << 18));
    const [theme, middle, reprise] = form(s);
    const notes = (x: Sec) => [...new Set(inBars(s, 'Left hand', x.bar, x.bar + x.bars).map((n) => n.pitch % 12))].sort((a, b) => a - b).join(' ');
    expect(notes(middle)).not.toBe(notes(theme));
    expect(notes(reprise)).toBe(notes(theme));
    const first = tune(s, 'Right hand', theme.bar, 8);
    expect(alike(first, tune(s, 'Right hand', reprise.bar, 8))).toBeGreaterThan(0.9);
    expect(alike(first, tune(s, 'Right hand', middle.bar, 8))).toBeLessThan(0.5);
  });

  it('the refrain of a waltz comes back between episodes that are not it', () => {
    const s = read('piano', piText());
    const f = form(s);
    expect(f.length).toBeGreaterThanOrEqual(5);
    const first = tune(s, 'Right hand', f[0].bar, 8);
    f.forEach((x, i) => {
      const share = alike(first, tune(s, 'Right hand', x.bar, 8));
      if (x.en !== 'Refrain') expect(share).toBeLessThan(0.5);
      // The last refrain is played out a third higher; the ones before it are the tune as it was.
      else if (i < f.length - 1) expect(share).toBeGreaterThan(0.8);
      else expect(alike(onsets(s, 'Right hand', f[0].bar, 8), onsets(s, 'Right hand', x.bar, 8))).toBeGreaterThan(0.8);
    });
    expect(new Set(f.filter((x) => x.en !== 'Refrain').map((x) => x.en)).size).toBe(f.length >> 1);
  });

  it('variations keep the bass of the theme and dress the tune', () => {
    const s = read('piano', noise(65536, 4));
    const f = form(s);
    const bass = (x: Sec) => Array.from({ length: 8 }, (_, b) => inBars(s, 'Left hand', x.bar + b, x.bar + b + 1)[0].pitch % 12).join(' ');
    const count = (x: Sec) => inBars(s, 'Right hand', x.bar, x.bar + 8).length;
    const numbers = f.filter((x) => x.en.startsWith('Variation')).map((x) => Number(x.en.match(/\d+/)![0]));
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    expect(numbers.length).toBeGreaterThanOrEqual(4);
    for (const x of f.slice(1)) {
      if (/major|minor/.test(x.en)) expect(bass(x)).not.toBe(bass(f[0]));
      else expect(bass(x)).toBe(bass(f[0]));
      expect(count(x)).toBeGreaterThanOrEqual(count(f[0]));
    }
    expect(Math.max(...f.map(count))).toBeGreaterThan(1.4 * count(f[0]));
    // The plain theme again at the end, as it was at the start.
    const last = f[f.length - 1];
    expect(last.en).toBe('Theme again');
    expect(alike(tune(s, 'Right hand', f[0].bar, 8), tune(s, 'Right hand', last.bar, 8))).toBeGreaterThan(0.8);
  });

  it('a waltz is not hurried', () => {
    for (const [, bytes] of LAYOUTS) if (character('piano', bytes) === 'waltz') expect(read('piano', bytes).bpm).toBeLessThanOrEqual(132);
  });
});

describe('song forms', () => {
  it('pop: verse, pre-chorus and chorus in rounds, a bridge, and the last chorus lifted', () => {
    for (const [, bytes] of LAYOUTS) {
      const s = read('pop', bytes);
      const k = kinds(s);
      for (const x of form(s)) expect(x.bars % 4).toBe(0);
      expect(k[k.length - 1]).toBe('Chorus');
      k.forEach((x, i) => {
        if (x === 'Pre-chorus') expect(k[i + 1]).toBe('Chorus');
        if (x === 'Bridge') expect(k[i + 1]).toMatch(/horus$/);
        if (x === 'Quiet chorus') expect(k[i + 1]).toBe('Chorus');
        if (x === 'Interlude') expect(k[i + 1]).toBe('Verse');
      });
    }
    const s = read('pop', noise(65536, 4));
    const f = form(s);
    for (const x of ['Verse', 'Pre-chorus', 'Chorus', 'Bridge']) expect(kinds(s)).toContain(x);
    const [first, last] = [named(s, 'Chorus')[0], f[f.length - 1]];
    expect(last.en).toBe('Chorus (key up)');
    expect(kind(f[f.length - 2].en)).toBe('Bridge');
    // The same hook, a whole tone up.
    expect(alike(tune(s, 'Melody', first.bar, 8), tune(s, 'Melody', last.bar, 8, 2))).toBeGreaterThan(0.8);
    expect(alike(tune(s, 'Melody', first.bar, 8), tune(s, 'Melody', last.bar, 8))).toBeLessThan(0.5);
    // The singer rests in the interlude; the verse is not the chorus.
    for (const x of named(s, 'Interlude')) expect(rate(s, 'Melody', x)).toBe(0);
    expect(alike(tune(s, 'Melody', first.bar, 8), tune(s, 'Melody', f[0].bar, 8))).toBeLessThan(0.5);
    for (const x of named(s, 'Verse')) expect(rate(s, 'Drums', x)).toBeLessThan(rate(s, 'Drums', first));
  });

  it('pop: the chorus before the last may be sung quietly, without the drums', () => {
    const s = read('pop', sample('mandelbrot'));
    const quiet = named(s, 'Quiet chorus')[0];
    expect(rate(s, 'Drums', quiet)).toBe(0);
    expect(alike(tune(s, 'Melody', named(s, 'Chorus')[0].bar, 8), tune(s, 'Melody', quiet.bar, 8))).toBeGreaterThan(0.8);
  });

  it('synthwave: every drop is built up to, and the breakdown has no drums', () => {
    for (const [, bytes] of LAYOUTS) {
      const s = read('synthwave', bytes);
      const k = kinds(s);
      for (const x of form(s)) expect(x.bars % 4).toBe(0);
      expect(k[k.length - 1]).toBe('Drop');
      k.forEach((x, i) => {
        if (x === 'Build') expect(k[i + 1]).toBe('Drop');
        if (x === 'Breakdown') expect(k[i + 1]).toBe('Build');
        if (x === 'Groove') expect(k[i + 1]).toBe('Theme');
        if (x === 'Drop' && i && k.length > 2) expect(['Build', 'Drop']).toContain(k[i - 1]);
      });
    }
    const s = read('synthwave', sample('mandelbrot'));
    const [breakdown, build, drop] = [named(s, 'Breakdown')[0], named(s, 'Build')[0], named(s, 'Drop')[0]];
    expect(rate(s, 'Drum machine', breakdown)).toBe(0);
    expect(rate(s, 'Synth bass', breakdown)).toBeLessThanOrEqual(1);
    expect(rate(s, 'Drum machine', drop)).toBeGreaterThan(2 * rate(s, 'Drum machine', build));
    // The build ends in a drum roll.
    const hits = (bar: number) => inBars(s, 'Drum machine', bar, bar + 1).length;
    expect(hits(build.bar + build.bars - 1)).toBeGreaterThan(hits(build.bar));
    // The lead waits out the groove and plays the theme after it.
    for (const x of named(s, 'Groove')) expect(rate(s, 'Lead', x)).toBe(0);
    expect(form(s)[form(s).length - 1].en).toBe('Drop (key up)');
  });

  it('lo-fi: one loop that keeps going while parts drop out and come back', () => {
    for (const [, bytes] of LAYOUTS) {
      const s = read('lofi', bytes);
      const f = form(s);
      for (const x of f) expect(['Tune', 'Beat', 'Drop-out']).toContain(x.en);
      expect(f[0].en).toBe('Tune');
      expect(f[f.length - 1].en).toBe('Tune');
      for (const x of f) if (x.en !== 'Tune') expect(x.bars).toBe(4);
    }
    const s = read('lofi', noise(65536, 4));
    const [beats, drops] = [named(s, 'Beat'), named(s, 'Drop-out')];
    expect(beats.length).toBeGreaterThan(0);
    expect(drops.length).toBeGreaterThan(0);
    for (const x of [...beats, ...drops]) expect(rate(s, 'Flute', x)).toBe(0);
    for (const x of beats) expect(rate(s, 'Drums', x)).toBeGreaterThan(8);
    for (const x of drops) {
      // No beat until the fill that brings it back; the bass waits two bars.
      expect(inBars(s, 'Drums', x.bar, x.bar + 3).length).toBe(0);
      expect(inBars(s, 'Drums', x.bar + 3, x.bar + 4).length).toBeGreaterThan(0);
      expect(inBars(s, 'Bass', x.bar, x.bar + 2).length).toBe(0);
      expect(rate(s, 'Electric piano', x)).toBeGreaterThan(0);
    }
  });
});

describe('8-bit and music box forms', () => {
  it('8-bit: the tunes of a level in order, and the first one again at the loop point', () => {
    const s = read('chip', zeros(1 << 20));
    const f = form(s);
    expect(character('chip', zeros(1 << 20))).toBe('overworld');
    expect(kinds(s).slice(0, 7).join(' ')).toBe('A B C Loop, A B C Loop, A');
    const first = tune(s, 'Lead', f[0].bar, 8);
    const loops = f.filter((x) => x.en === 'Loop, A');
    expect(loops.length).toBeGreaterThanOrEqual(2);
    expect(alike(first, tune(s, 'Lead', loops[0].bar, 8))).toBeGreaterThan(0.9);
    for (const letter of ['B', 'C']) expect(alike(first, tune(s, 'Lead', named(s, letter)[0].bar, 8))).toBeLessThan(0.5);
    // Late in a long level the loop comes round a whole tone up, once.
    const up = f.filter((x) => x.en.endsWith('(key up)'));
    expect(up.length).toBe(1);
    expect(up[0].en).toBe('Loop, A (key up)');
    const low = (x: Sec) => inBars(s, 'Bass', x.bar, x.bar + 1)[0].pitch % 12;
    expect((low(up[0]) - low(f[0]) + 12) % 12).toBe(2);
  });

  it('8-bit: a town, an overworld and a battle order their tunes differently, and a second stage has tunes of its own', () => {
    const letters = (bytes: Uint8Array) => kinds(read('chip', bytes)).join(' ').split(' Loop')[0];
    expect([character('chip', piText()), letters(piText())]).toEqual(['town', 'A B A C']);
    expect([character('chip', zeros(1 << 18)), letters(zeros(1 << 18))]).toEqual(['overworld', 'A B C']);
    expect([character('chip', noise(65536, 4)), letters(noise(65536, 4))]).toEqual(['battle', 'A B']);
    // Text, then silence and packed bytes, then text again: the first stage, the second, the first.
    const s = read('chip', MIXED);
    expect(kinds(s)[0]).toBe('A');
    expect(kinds(s).filter((x) => x.startsWith('Next stage'))).toEqual(['Next stage, C', 'Next stage, A']);
    const [first, second] = [form(s)[0], form(s)[1]];
    expect(alike(tune(s, 'Lead', first.bar, 8), tune(s, 'Lead', second.bar, 8))).toBeLessThan(0.5);
  });

  it('music box: the tune goes round, and the last turn winds down', () => {
    for (const [, bytes] of LAYOUTS) {
      const s = read('musicbox', bytes);
      const f = form(s);
      const turns = f.slice(0, -1).map((x) => Number(x.en.match(/^Turn (\d+)/)![1]));
      expect(turns).toEqual(turns.map((_, i) => i + 1));
      expect(f[f.length - 1].en).toBe('Winding down');
    }
    for (const bytes of [zeros(1 << 18), noise(65536, 4), sample('mandelbrot')]) {
      const s = read('musicbox', bytes);
      const f = form(s);
      const [first, last] = [f[0], f[f.length - 1]];
      const end = last.bar + last.bars;
      // The winding down is the first tune again, thinning out: at the end only the tune and one tine under it.
      expect(alike(tune(s, 'Melody', first.bar, 4), tune(s, 'Melody', last.bar, 4))).toBeGreaterThan(0.75);
      expect(s.tracks.filter((t) => inBars(s, t.name.en, end - 4, end).length).length).toBeLessThanOrEqual(2);
      expect(inBars(s, 'Melody', end - 4, end).length).toBeLessThan(4 * rate(s, 'Melody', first));
      const full = f[f.length - 2];
      const all = (from: number, to: number) => s.tracks.reduce((n, t) => n + inBars(s, t.name.en, from, to).length, 0);
      expect(all(end - 4, end)).toBeLessThan(0.6 * all(full.bar, full.bar + 4));
    }
  });

  it('music box: a second tune comes round on the cylinder of a long piece', () => {
    const s = read('musicbox', zeros(1 << 20));
    const second = form(s).filter((x) => x.en.endsWith('second tune'));
    expect(second.length).toBeGreaterThanOrEqual(1);
    const first = form(s)[0];
    expect(alike(tune(s, 'Melody', first.bar, 8), tune(s, 'Melody', second[0].bar, 8))).toBeLessThan(0.75);
    expect(alike(tune(s, 'Melody', first.bar, 8), tune(s, 'Melody', form(s)[1].bar, 8))).toBeGreaterThan(0.9);
  });
});

describe('bossa nova and blues forms', () => {
  it('bossa nova: the head, solos over its changes, and the head out', () => {
    for (const [, bytes] of LAYOUTS) {
      const k = kinds(read('bossa', bytes));
      expect(k[0]).toBe('Head');
      if (k.length === 1) continue;
      expect(k[k.length - 1]).toBe('Head out');
      for (const x of k.slice(1, -1)) expect(x).toMatch(/^(Flute|Guitar|Electric piano) solo$/);
    }
    const s = read('bossa', noise(65536, 4));
    const f = form(s);
    const [head, out] = [f[0], f[f.length - 1]];
    expect(head.bars).toBe(32);
    const solos = f.slice(1, -1);
    expect(solos.length).toBeGreaterThanOrEqual(2);
    const player: Record<string, string> = { 'Guitar solo': 'Nylon guitar', 'Electric piano solo': 'Electric piano', 'Flute solo': 'Flute' };
    for (const x of solos) {
      // The flute lays out while another instrument solos, and the soloist does not play the head.
      if (x.en !== 'Flute solo') expect(rate(s, 'Flute', x)).toBe(0);
      expect(alike(tune(s, 'Flute', head.bar, 8), tune(s, player[x.en], x.bar, 8))).toBeLessThan(0.3);
    }
    const keys = solos.find((x) => x.en === 'Electric piano solo')!;
    expect(rate(s, 'Electric piano', keys)).toBeGreaterThan(2 * rate(s, 'Electric piano', head));
    const guitar = solos.find((x) => x.en === 'Guitar solo')!;
    expect(rate(s, 'Nylon guitar', guitar)).toBeLessThan(0.7 * rate(s, 'Nylon guitar', head));
    // The head out ends on the last eight bars of the tune, which are its first eight again.
    expect(alike(tune(s, 'Flute', head.bar, 8), tune(s, 'Flute', out.bar + out.bars - 8, 8))).toBeGreaterThan(0.75);
    expect(alike(tune(s, 'Flute', head.bar, 8), tune(s, 'Flute', head.bar + 24, 8))).toBeGreaterThan(0.75);
  });

  it('blues: choruses of twelve bars, the head first and a last chorus to go out on', () => {
    const seen = new Set<string>();
    for (const [, bytes] of LAYOUTS) {
      const s = read('blues', bytes);
      const f = form(s);
      for (const x of f) {
        expect(x.bars % 12).toBe(0);
        expect(x.en).toMatch(/^(Head|Guitar chorus|Piano solo|Organ solo|Stop-time|Last chorus)$/);
        seen.add(x.en);
      }
      expect(f[0].en).toBe('Head');
      if (f.length > 1) expect(f[f.length - 1].en).toBe('Last chorus');
    }
    expect(seen.size).toBeGreaterThanOrEqual(5);
  });
});

describe('guzheng form', () => {
  const PARTS = ['Manban, slow', 'Zhongban, moderate', 'Kuaiban, fast'];
  /** How often the tune moves to another note, a bar: a tremolo is one held note. */
  const moves = (s: Score, x: Sec) => {
    const ns = inBars(s, 'Guzheng, right hand', x.bar, x.bar + x.bars);
    return ns.filter((n, i) => i === 0 || n.pitch !== ns[i - 1].pitch).length / x.bars;
  };
  const pieces: ReadonlyArray<readonly [string, Uint8Array]> = [
    ['zip', sample('zip')], ['pi', piText()], ['bitmap', sample('mandelbrot')], ['mixed', MIXED], ['noise', noise(65536, 4)], ['zeros', zeros(1 << 18)],
  ];

  it.each(pieces)('%s: free, then slow, moderate and fast, and never back', (_, bytes) => {
    const s = read('guzheng', bytes);
    expect(s.parts[0].label.en).toBe('Sanban, free');
    expect(form(s).map((x) => x.en)).toEqual(PARTS);
    const [man, zhong, kuai] = form(s);
    // One count throughout (a score has one tempo): the quickening is written into the notes.
    // The tune moves about twice as often in each part as in the one before.
    expect(moves(s, zhong)).toBeGreaterThan(1.4 * moves(s, man));
    expect(moves(s, kuai)).toBeGreaterThan(1.3 * moves(s, zhong));
    // The left hand: a note a beat, then eighths, then sixteenths.
    expect(rate(s, 'Guzheng, left hand', man)).toBeLessThanOrEqual(5);
    expect(rate(s, 'Guzheng, left hand', zhong)).toBeGreaterThan(1.7 * rate(s, 'Guzheng, left hand', man));
    expect(rate(s, 'Guzheng, left hand', kuai)).toBeGreaterThan(1.7 * rate(s, 'Guzheng, left hand', zhong));
    // The slow part lies low on the instrument.
    const height = (x: Sec) => mean(inBars(s, 'Guzheng, right hand', x.bar, x.bar + x.bars).map((n) => n.pitch));
    expect(height(man)).toBeLessThan(height(zhong) - 4);
    // The dizi waits out the manban; wood block and drum come later still and are busiest at the end.
    expect(rate(s, 'Dizi', man)).toBe(0);
    expect(rate(s, 'Dizi', zhong)).toBeGreaterThan(0);
    if (track(s, 'Wood block and drum')) {
      expect(rate(s, 'Wood block and drum', man)).toBe(0);
      expect(rate(s, 'Wood block and drum', kuai)).toBeGreaterThan(rate(s, 'Wood block and drum', zhong));
    }
    // All in all each part is busier than the last.
    const all = (x: Sec) => s.tracks.reduce((n, t) => n + rate(s, t.name.en, x), 0);
    expect(all(zhong)).toBeGreaterThan(all(man));
    expect(all(kuai)).toBeGreaterThan(all(zhong));
  });

  it('a quiet file dwells in the manban, a busy one hurries to the kuaiban', () => {
    const share = (bytes: Uint8Array) => {
      const f = form(read('guzheng', bytes));
      const all = f.reduce((n, x) => n + x.bars, 0);
      return f.map((x) => x.bars / all);
    };
    const [quiet, busy] = [share(zeros(1 << 18)), share(noise(1 << 18, 2))];
    expect(quiet[0]).toBeGreaterThan(quiet[2]);
    expect(busy[2]).toBeGreaterThan(busy[0]);
    expect(busy[2]).toBeGreaterThan(quiet[2]);
  });

  it('a short piece still quickens', () => {
    expect(form(read('guzheng', sample('poem'))).map((x) => x.en)).toEqual([PARTS[0], PARTS[2]]);
    expect(form(read('guzheng', new Uint8Array(0))).map((x) => x.en)).toEqual([PARTS[1]]);
  });

  it('the free opening is not hurried at a fast count', () => {
    const [fast, slow] = [read('guzheng', noise(65536, 4)), read('guzheng', zeros(1 << 18))];
    expect(fast.bpm).toBeGreaterThanOrEqual(110);
    expect(slow.bpm).toBeLessThan(96);
    const opening = (s: Score) => track(s, 'Guzheng, right hand')!.notes.filter((n) => n.time < introBeats(s) - 0.5);
    const perSecond = (s: Score) => opening(s).length / ((introBeats(s) * 60) / s.bpm);
    // Free time keeps its own speed: the same four bars hold fewer gestures at a faster count.
    expect(introBeats(fast)).toBe(introBeats(slow));
    expect(opening(fast).length).toBeLessThan(opening(slow).length);
    expect(perSecond(fast)).toBeLessThan(1.3 * perSecond(slow));
    // Wherever the opening has two bars or more, it never comes to seven notes a second.
    for (const [, bytes] of LAYOUTS) {
      const s = read('guzheng', bytes);
      if (introBeats(s) >= 2 * barBeats(s)) expect(perSecond(s)).toBeLessThan(7);
    }
  });
});

describe('forms without sections', () => {
  it('minimalism: a process that goes one way and never comes back', () => {
    for (const [, bytes] of [...LAYOUTS, ['zeros 1 MB', zeros(1 << 20)] as const]) {
      const s = read('minimal', bytes);
      const f = form(s);
      expect(f.map((x) => x.en)).toEqual(f.map((_, i) => `Step ${i + 1}`));
      // No step is an earlier one again: what the first marimba, the chords and the bass play at its start is new.
      const start = (x: Sec) => s.tracks.filter((t) => t.name.en !== 'Marimba 2').map((t) => tune(s, t.name.en, x.bar, 4).join(' ')).join(' | ');
      expect(new Set(f.map(start)).size).toBe(f.length);
      // Instruments only ever join.
      const sounding = f.map((x) => s.tracks.filter((t) => rate(s, t.name.en, x) > 0).length);
      for (let i = 1; i < f.length; i++) expect(sounding[i]).toBeGreaterThanOrEqual(sounding[i - 1]);
    }
  });

  it('minimalism: the harmony never returns to a pair of chords it has left', () => {
    // A uniform file: nothing but the process itself changes the notes.
    for (const bytes of [zeros(1 << 20), zeros(1 << 16), zeros(3000)]) {
      const s = read('minimal', bytes);
      const body = form(s);
      const [from, to] = [body[0].bar, body[body.length - 1].bar + body[body.length - 1].bars];
      const chords: string[] = [];
      // Each eight bars rock between two chords, two bars each.
      for (let bar = from; bar < to; bar += 8) {
        chords.push(s.tracks.filter((t) => t.name.en !== 'Marimba 2').map((t) => [...new Set(inBars(s, t.name.en, bar, bar + 4).map((n) => n.pitch))].sort((a, b) => a - b).join(' ')).join(' | '));
      }
      const runs = chords.filter((x, i) => i === 0 || x !== chords[i - 1]);
      expect(new Set(runs).size).toBe(runs.length);
      expect(runs.length).toBeGreaterThanOrEqual(Math.min(4, chords.length));
      // Notes are only ever added to the pattern.
      const filled = body.map((x) => rate(s, 'Marimba 1', x));
      for (let i = 1; i < filled.length; i++) expect(filled[i]).toBeGreaterThanOrEqual(filled[i - 1]);
    }
  });

  it('minimalism: each time the file moves on, a note of the pattern is exchanged', () => {
    const s = read('minimal', sample('mandelbrot'));
    const f = form(s);
    const cells = f.map((x) => inBars(s, 'Marimba 1', x.bar, x.bar + 1).map((n) => n.pitch - inBars(s, 'Marimba 1', x.bar, x.bar + 1)[0].pitch).join(' '));
    expect(new Set(cells).size).toBeGreaterThanOrEqual(3);
  });

  it('ambient: no sections, only voices that swell and sink each in its own time', () => {
    for (const [, bytes] of LAYOUTS) {
      const s = read('ambient', bytes);
      expect(s.parts.map((p) => p.label.en)).toEqual(['Fade in', 'Drift', 'Fade out']);
    }
    const s = read('ambient', noise(1 << 20, 4));
    const [drift] = form(s);
    const heard = (en: string) => Array.from({ length: drift.bars }, (_, b) => (inBars(s, en, drift.bar + b, drift.bar + b + 1).length ? 'x' : '.')).join('');
    const waves = ['Bell loops', 'Voice loops', 'Shimmer'].map(heard);
    for (const wave of waves) {
      expect(wave).toContain('x');
      expect(wave).toContain('..');
    }
    // No two voices come and go together.
    expect(new Set(waves).size).toBe(3);
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(alike([...waves[i]].map((c, b) => `${b}${c}`), [...waves[j]].map((c, b) => `${b}${c}`))).toBeLessThan(0.9);
  });
});
