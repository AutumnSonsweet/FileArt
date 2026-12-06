import { describe, expect, it } from 'vitest';
import { MAX_RESTORE_BYTES, MAX_TEXT_BYTES } from '../src/app/protocol.ts';
import { Chooser, Recorder, type Shape, Subset, TOTAL, tables } from '../src/authors/fileart/text/arith.ts';
import { type Grammar, LEAN, compile, decode, encode, odds, problems } from '../src/authors/fileart/text/codec.ts';
import { GENRES, text } from '../src/authors/fileart/text/index.ts';
import { profileFile } from '../src/core/profile.ts';
import { Rng, mix } from '../src/core/rng.ts';
import { plainText } from '../src/render/text.ts';
import { noise } from '../src/samples.ts';
import { SECTION, build } from '../src/authors/fileart/text/carrier.ts';
import { CASES } from './fixtures.ts';

const ids = GENRES.map((g) => g.id);
const write = (bytes: Uint8Array, style: string) => plainText(text.read({ bytes, profile: profileFile(bytes), style }));

describe.each(ids)('%s', (style) => {
  const genre = GENRES.find((g) => g.id === style)!;

  it('is a sound grammar', () => {
    expect(problems(genre.grammar)).toEqual([]);
  });

  it.each(CASES)('decodes back to %s', (_, make) => {
    const bytes = make();
    const back = text.decode!(write(bytes, style));
    expect(back?.style).toBe(style);
    expect(back?.bytes).toEqual(bytes);
  });

  it('survives retyped line endings and spacing', () => {
    const bytes = noise(300, 9);
    const plain = write(bytes, style)
      .replace(/\n/g, '\r\n')
      .replace(/\r\n\r\n/g, '\r\n  \r\n');
    expect(text.decode!(plain)?.bytes).toEqual(bytes);
  });

  it('one changed byte rewrites one paragraph where the file does not compress', () => {
    const before = noise(3 * SECTION, 7);
    const after = before.slice();
    after[SECTION + 1234] ^= 0x40;
    const a = text.read({ bytes: before, profile: profileFile(before), style });
    const b = text.read({ bytes: after, profile: profileFile(after), style });
    expect(b.title).toBe(a.title);
    expect(b.paragraphs.length).toBe(a.paragraphs.length);
    const changed = b.paragraphs.filter((p, i) => p !== a.paragraphs[i]);
    expect(changed.length).toBe(1);
  });

  it('an edit to a file that compresses stays inside its section', () => {
    const words = 'the quick brown fox jumps over the lazy dog while 春眠不觉晓 处处闻啼鸟 ';
    const before = new TextEncoder().encode(Array.from({ length: 800 }, (_, i) => `${i}: ${words}`).join('\n'));
    expect(before.length).toBeGreaterThan(3 * SECTION);
    const after = before.slice();
    after[SECTION + 1234] ^= 0x01;
    const a = text.read({ bytes: before, profile: profileFile(before), style }).paragraphs;
    const b = text.read({ bytes: after, profile: profileFile(after), style }).paragraphs;
    let head = 0;
    while (head < a.length && a[head] === b[head]) head++;
    let tail = 0;
    while (tail < a.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
    // The first section and the last ones are untouched; what changed is the edited section's own paragraphs, no more.
    expect(head).toBeGreaterThan(0);
    expect(tail).toBeGreaterThan(1);
    const own = (file: Uint8Array) => {
      const { cuts, starts } = build(file, genre.grammar.block, 0);
      return cuts.filter((c) => c >= starts[1] && c < starts[2]).length;
    };
    expect(a.length - head - tail).toBeLessThanOrEqual(own(before));
    expect(b.length - head - tail).toBeLessThanOrEqual(own(after));
    expect(own(after)).toBeLessThan(b.length / 3);
    expect(text.decode!(write(after, style))?.bytes).toEqual(after);
  });

  it('compresses files that compress', () => {
    const plain = new TextEncoder().encode('All work and no play makes Jack a dull boy. '.repeat(300));
    expect(write(plain, style).length).toBeLessThan(write(noise(plain.length, 3), style).length / 4);
  });

  it('never quotes the file', () => {
    const words = ['床前明月光', '疑是地上霜', 'quick brown', 'lazy dog', 'password=hunter2'];
    const bytes = new TextEncoder().encode(`${words.join('\n')}\n`.repeat(20));
    const plain = write(bytes, style);
    for (const w of words) expect(plain).not.toContain(w);
  });

  it('rejects edited articles', () => {
    const bytes = noise(200, 4);
    const plain = write(bytes, style);
    const paragraphs = plain.trim().split('\n\n');
    // A paragraph dropped, a word swapped, junk appended.
    const dropped = [...paragraphs.slice(0, 2), ...paragraphs.slice(3)].join('\n\n');
    const junk = `${plain.trim()}\n\n${paragraphs[2]}`;
    for (const broken of [dropped, junk]) expect(text.decode!(broken)?.bytes ?? null).not.toEqual(bytes);
    // Any single-character change either fails to parse or gives other bytes, never silently the same file.
    const rng = new Rng(1);
    for (let k = 0; k < 20; k++) {
      const at = paragraphs[0].length + 2 + rng.int(plain.length - paragraphs[0].length - 2);
      if (/\s/.test(plain[at])) continue;
      const edited = plain.slice(0, at) + (plain[at] === 'x' ? 'y' : 'x') + plain.slice(at + 1);
      const back = text.decode!(edited);
      if (back) expect(back.bytes).not.toEqual(bytes);
    }
  });
});

describe('text', () => {
  it('only the right genre reads an article', () => {
    const bytes = noise(64, 2);
    for (const g of GENRES) {
      const article = encode(g.grammar, bytes);
      const plain = plainText({ ...article, lang: g.grammar.lang });
      const readers = GENRES.filter((o) => decode(o.grammar, plain) !== null).map((o) => o.id);
      expect(readers).toEqual([g.id]);
    }
  });

  it('turns down anything that is not an article', () => {
    for (const s of ['', 'hello', '标题\n\n正文', 'Title\n\nBody text.\n', new TextDecoder().decode(noise(500))]) {
      expect(text.decode!(s)).toBeNull();
    }
  });

  it('uses "a" and "an" by sound', () => {
    for (const g of GENRES.filter((x) => x.grammar.lang === 'en')) {
      for (let seed = 1; seed <= 6; seed++) {
        const plain = write(noise(400, seed), g.id);
        expect(plain).not.toMatch(/\ba [aeio]/i);
        expect(plain).not.toMatch(/\ban [bcdfgjklmnpqrstvwxz]/i);
      }
    }
  });

  it('title-cases words placed in English titles', () => {
    const tiny: Grammar = { lang: 'en', block: 4, titles: ['Notes on {w}'], sentences: ['Yes.', 'No.'], words: { w: ['big idea', 'small thing'] } };
    const titles = new Set(Array.from({ length: 20 }, (_, n) => encode(tiny, noise(n)).title));
    expect([...titles].sort()).toEqual(['Notes on Big Idea', 'Notes on Small Thing']);
    const back = decode(tiny, plainText({ ...encode(tiny, noise(9)), lang: 'en' }));
    expect(back).toEqual(noise(9));
  });

  it('opens differently for files of different lengths', () => {
    // The article opens with the length, keyed by the title, so files of different lengths start apart.
    const words = { w: ['ants', 'bees', 'cats', 'dogs', 'eels', 'foxes', 'goats', 'hens'] };
    const tiny: Grammar = { lang: 'en', block: 4, titles: ['Notes on {w}'], sentences: ['One.', 'Two.', 'Three.', 'Four.'], words };
    const opening = (n: number) => encode(tiny, noise(n)).paragraphs[0].split(' ').slice(0, 3).join(' ');
    expect(new Set(Array.from({ length: 30 }, (_, n) => opening(n + 1))).size).toBeGreaterThan(3);
    expect(decode(tiny, plainText({ ...encode(tiny, noise(7)), lang: 'en' }))).toEqual(noise(7));
  });

  it('keeps one cast through an article', () => {
    const tiny: Grammar = {
      lang: 'zh',
      block: 4,
      titles: ['写给{idol}'],
      intro: '{idol}看这里。',
      sentences: ['我觉得{ta}真好看。', '今天{ta}在{w}。'],
      words: { w: ['唱歌', '跳舞'] },
      cast: [
        { idol: '哥哥', ta: '他' },
        { idol: '姐姐', ta: '她' },
      ],
    };
    expect(problems(tiny)).toEqual([]);
    const seen = new Set<string>();
    for (let n = 1; n <= 24; n++) {
      const article = encode(tiny, noise(n, n));
      const plain = plainText({ ...article, lang: 'zh' });
      const him = /哥哥|他/.test(plain);
      const her = /姐姐|她/.test(plain);
      expect(him !== her, plain).toBe(true);
      seen.add(him ? 'him' : 'her');
      expect(decode(tiny, plain)).toEqual(noise(n, n));
      // Swapping the cast mid-article is an edit, and is turned down.
      const swapped = him ? plain.replace('他', '她') : plain.replace('她', '他');
      expect(decode(tiny, swapped)).toBeNull();
    }
    expect(seen.size).toBe(2);
  });

  it('opens every paragraph with the next day', () => {
    const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const diary: Grammar = {
      lang: 'zh',
      block: 5,
      titles: ['流水账', '又一本流水账'],
      opener: '{day}，{sky}。',
      days,
      sentences: ['吃了{w}。', '没吃{w}。', '睡了。', '还是睡了。'],
      words: { w: ['面', '饭', '粥', '饼'], sky: ['晴', '阴', '雨'] },
    };
    expect(problems(diary)).toEqual([]);
    const day = (paragraph: string) => days.indexOf(paragraph.slice(0, 2));
    // Three sections that compress, each to a different number of paragraphs.
    const prose = new TextEncoder().encode(Array.from({ length: 900 }, (_, i) => `${i * i} bottles of beer on the wall, ${i} to go`).join('\n'));
    expect(prose.length).toBeGreaterThan(2 * SECTION);
    for (const bytes of [noise(1, 1), noise(60, 2), noise(SECTION + 40, 3), prose]) {
      const article = encode(diary, bytes);
      const plain = plainText({ ...article, lang: 'zh' });
      expect(decode(diary, plain)).toEqual(bytes);
      // The days run on in order through the whole article, across sections of any size.
      const { cuts, starts } = build(bytes, diary.block, 0);
      expect(article.paragraphs.length).toBe(cuts.length - 1);
      expect(starts.length).toBe(Math.max(1, Math.ceil(bytes.length / SECTION)));
      const first = day(article.paragraphs[0]);
      expect(first).toBeGreaterThanOrEqual(0);
      for (let i = 0; i + 1 < cuts.length; i++) {
        expect(article.paragraphs[i].startsWith(`${days[(first + i) % 7]}，`), `paragraph ${i}`).toBe(true);
      }
      // A day moved is an edit.
      const other = days[(first + 3) % 7];
      expect(decode(diary, plain.replace(`\n\n${days[first]}，`, `\n\n${other}，`))).toBeNull();
    }
    // The same file under another title starts on another day, sooner or later.
    const firsts = new Set(Array.from({ length: 12 }, (_, n) => day(encode(diary, noise(20 + n, n)).paragraphs[0])));
    expect(firsts.size).toBeGreaterThan(1);
    // Where the file does not compress, an edit moves no day.
    const before = noise(3 * SECTION, 5);
    const after = before.slice();
    after[SECTION + 99] ^= 1;
    const [a, b] = [encode(diary, before).paragraphs, encode(diary, after).paragraphs];
    expect(b.filter((p, i) => p !== a[i]).length).toBe(1);
  });

  it('turns down an opener it cannot read back', () => {
    const base: Grammar = {
      lang: 'zh',
      block: 5,
      titles: ['流水账'],
      opener: '{day}，{sky}。',
      days: ['周一', '周二'],
      sentences: ['吃了{w}。', '睡了。'],
      words: { w: ['面', '饭'], sky: ['晴', '阴'] },
    };
    expect(problems(base)).toEqual([]);
    expect(problems({ ...base, opener: '' })).not.toEqual([]);
    expect(problems({ ...base, opener: '{day}，{nothing}。' })).not.toEqual([]);
    expect(problems({ ...base, days: [] })).not.toEqual([]);
    expect(problems({ ...base, days: ['周一', '{w}'] })).not.toEqual([]);
    expect(problems({ ...base, opener: '{sky}。' })).not.toEqual([]);
    expect(problems({ ...base, days: undefined })).not.toEqual([]);
    expect(problems({ ...base, words: { ...base.words, day: ['今天', '昨天'] } })).not.toEqual([]);
    // An opener without days is only words.
    const plainOpener: Grammar = { ...base, opener: '{sky}。', days: undefined };
    expect(problems(plainOpener)).toEqual([]);
    expect(decode(plainOpener, plainText({ ...encode(plainOpener, noise(33, 1)), lang: 'zh' }))).toEqual(noise(33, 1));
  });

  it('says nothing twice in a paragraph when asked not to', () => {
    const base: Grammar = {
      lang: 'en',
      block: 6,
      titles: ['Log'],
      sentences: ['Ate {n}.', 'Then ate {n}.', 'Slept {n}.', 'Fine.', 'Both {w} and {w}.', 'Up at {n}.', 'Out.', 'Home by {n}.'],
      words: { n: Array.from({ length: 40 }, (_, i) => String(10 + i)), w: ['red', 'blue', 'green'] },
    };
    const once: Grammar = { ...base, once: [['Ate {n}.', 'Then ate {n}.'], ['Up at {n}.', 'Home by {n}.', 'Out.']] };
    expect(problems(once)).toEqual([]);
    expect(problems({ ...base, once: [['Ate {n}.', 'Ate out {n}.']] })).not.toEqual([]);
    const kinds = ['Ate', 'Slept', 'Fine', 'Both', 'Up', 'Out', 'Home'];
    const kindsOf = (paragraph: string) => paragraph.split(/(?<=\.) /).map((s) => kinds.find((k) => s.replace('Then ate', 'Ate').startsWith(k))!);
    let repeats = 0;
    for (let n = 0; n <= 60; n++) {
      const bytes = noise(n, n + 3);
      const article = encode(once, bytes);
      const plain = plainText({ ...article, lang: 'en' });
      expect(decode(once, plain), `${n} bytes`).toEqual(bytes);
      for (const paragraph of article.paragraphs) {
        const seen = kindsOf(paragraph);
        // Five kinds are left once each group counts as one; only a paragraph longer than that starts over.
        const firstRound = seen.slice(0, 5);
        expect(new Set(firstRound).size, paragraph).toBe(firstRound.length);
        expect(firstRound.filter((k) => k === 'Up' || k === 'Out' || k === 'Home').length, paragraph).toBeLessThanOrEqual(1);
        // A sentence takes no word twice from one list.
        expect(paragraph).not.toMatch(/Both (\w+) and \1\./);
      }
      // Without the option the same file repeats itself, here and there.
      for (const paragraph of encode(base, bytes).paragraphs) {
        const seen = kindsOf(paragraph).slice(0, 5);
        if (new Set(seen).size < seen.length || /Both (\w+) and \1\./.test(paragraph)) repeats++;
      }
    }
    expect(repeats).toBeGreaterThan(20);
    // A repeat is an edit: neither grammar reads the other's articles as its own file.
    const bytes = noise(40, 8);
    const plain = plainText({ ...encode(base, bytes), lang: 'en' });
    expect(decode(once, plain) ?? new Uint8Array(0)).not.toEqual(bytes);
    const own = encode(once, bytes);
    const opening = own.paragraphs[0].slice(0, own.paragraphs[0].indexOf('. ') + 2);
    expect(opening.length).toBeGreaterThan(2);
    expect(decode(once, plainText({ ...own, lang: 'en' }))).toEqual(bytes);
    expect(decode(once, plainText({ ...own, lang: 'en' }).replace(opening, opening + opening))).toBeNull();
    // A grammar of one pattern, and a list of one word, start over at once.
    const tiny: Grammar = { lang: 'en', block: 4, titles: ['Log'], sentences: ['Saw {w} and {w}.', 'Met {v}, then {v}.'], words: { w: ['a cat', 'two cats'], v: ['it'] }, once: [] };
    expect(problems(tiny)).toEqual([]);
    for (let n = 0; n <= 20; n++) {
      const plain = plainText({ ...encode(tiny, noise(n, n)), lang: 'en' });
      expect(plain).not.toMatch(/Saw (.+) and \1\./);
      expect(decode(tiny, plain), `${n} bytes`).toEqual(noise(n, n));
    }
  });

  it('keeps the genres that ask from repeating themselves', () => {
    const asked = GENRES.filter((g) => g.grammar.once);
    expect(asked.map((g) => g.id).sort()).toEqual(['fivestar', 'simp', 'yearend']);
    for (const { id, grammar } of asked) {
      const fixed = new Set(grammar.sentences.filter((s) => !s.includes('{')));
      expect(fixed.size, id).toBeGreaterThan(10);
      for (const paragraph of encode(grammar, noise(3000, 11)).paragraphs) {
        const said = grammar.lang === 'zh' ? (paragraph.match(/[^。！？]*[。！？]”?/g) ?? []) : paragraph.split(/(?<=[.!?]) /);
        const lines = said.filter((s) => fixed.has(s));
        expect(new Set(lines).size, `${id}: ${paragraph}`).toBe(lines.length);
      }
    }
  });

  it('names no file types', () => {
    const words = /文件|文本|音频|视频|压缩包|字节|\bfiles?\b|\bbytes?\b|\barchive\b/i;
    for (const g of GENRES) {
      const cast = (g.grammar.cast ?? []).flatMap((c) => Object.values(c));
      const { titles, sentences, intro = '', outros = [], opener = '', days = [], words: lists } = g.grammar;
      const all = [...titles, ...sentences, intro, ...outros, opener, ...days, ...Object.values(lists).flat(), ...cast];
      expect(all.filter((s) => words.test(s)), g.id).toEqual([]);
    }
  });

  it('writes articles of the largest file small enough to restore', () => {
    const bytes = noise(1 << 14, 5);
    for (const g of GENRES) {
      const size = new TextEncoder().encode(write(bytes, g.id)).length;
      // A quarter to spare for unlucky files and editors that add a byte here and there.
      expect((size / bytes.length) * MAX_TEXT_BYTES * 1.25, g.id).toBeLessThan(MAX_RESTORE_BYTES);
    }
  });

  it('gets longer with the file', () => {
    for (const style of ids) {
      const short = write(noise(100), style).length;
      const long = write(noise(1000), style).length;
      expect(long).toBeGreaterThan(short * 5);
    }
  });

  it('reads back the largest file', () => {
    const bytes = noise(MAX_TEXT_BYTES, 21);
    // Half of it compresses, half does not.
    const line = new TextEncoder().encode('The quick brown fox jumps over the lazy dog. 床前明月光，疑是地上霜。\n');
    for (let i = 0; i < bytes.length >> 1; i++) bytes[i] = line[i % line.length];
    for (const style of ['wenyan', 'memo']) expect(text.decode!(write(bytes, style))?.bytes).toEqual(bytes);
  }, 60_000);
});

describe('odds', () => {
  /** Lists of 2 to 5 options and three patterns: nothing here is a power of two. */
  const odd: Grammar = {
    lang: 'en',
    block: 5,
    titles: ['On {animal}'],
    sentences: ['The {animal} {did}.', 'Then {a} {size} {animal} {did} the {animal}!', 'No.'],
    words: {
      animal: ['ox', 'owl', 'ibis', 'heron', 'elephant'],
      did: ['sat', 'slept', 'wandered off'],
      size: ['big', 'unremarkable'],
    },
  };

  it('take lists and patterns of any number', () => {
    expect(problems(odd)).toEqual([]);
    for (const lean of [0, 0.3, LEAN, 1]) {
      for (let n = 0; n <= 80; n++) {
        const g = { ...odd, lean, block: 4 + (n % 5) };
        const bytes = noise(n, n + 1);
        expect(decode(g, plainText({ ...encode(g, bytes), lang: 'en' })), `lean ${lean}, ${n} bytes`).toEqual(bytes);
      }
    }
  });

  it('turn down grammars the coder cannot hold', () => {
    const many = Array.from({ length: 20000 }, (_, i) => `w${i}.`);
    expect(problems({ ...odd, words: { ...odd.words, did: many } })).not.toEqual([]);
    expect(problems({ ...odd, sentences: ['No.'] })).not.toEqual([]);
    expect(problems({ ...odd, lean: 1.5 })).not.toEqual([]);
    expect(problems({ ...odd, most: 0.5 })).not.toEqual([]);
    expect(problems({ ...odd, block: 4.5 })).not.toEqual([]);
    expect(problems({ ...odd, words: { ...odd.words, did: ['sat', 'sat down'] } })).not.toEqual([]);
  });

  const shares = (cum: Uint32Array) => Array.from({ length: cum.length - 1 }, (_, i) => cum[i + 1] - cum[i]);

  it('are even without lean, and favour the short with it', () => {
    const even = odds(compile({ ...odd, lean: 0 }));
    for (const cum of [even.patterns, ...even.lists]) {
      const s = shares(cum);
      expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
    }
    const lean = odds(compile({ ...odd, lean: 1 }));
    const animals = shares(lean.lists[0]);
    for (let i = 1; i < animals.length; i++) expect(animals[i]).toBeLessThanOrEqual(animals[i - 1]);
    // Shorter on the page as well.
    const bytes = noise(4000, 3);
    for (const style of ['weekly', 'memo']) {
      const g = GENRES.find((x) => x.id === style)!.grammar;
      const size = (lean: number) => encode({ ...g, lean }, bytes).paragraphs.join('').length;
      expect(size(LEAN)).toBeLessThan(size(0) * 0.9);
    }
  });

  it('let no option crowd out the rest', () => {
    for (const g of GENRES) {
      const t = odds(compile(g.grammar));
      const n = g.grammar.sentences.length;
      expect(Math.max(...shares(t.patterns)) / TOTAL, g.id).toBeLessThanOrEqual(8 / n + 1e-6);
      for (const cum of t.lists) {
        const s = shares(cum);
        expect(s.reduce((a, b) => a + b, 0)).toBe(TOTAL);
        expect(Math.min(...s)).toBeGreaterThan(0);
        expect(Math.max(...s) / TOTAL, g.id).toBeLessThanOrEqual(Math.min(1, 3 / s.length) + 1 / TOTAL + 1e-9);
      }
    }
  });

  function shape(): Shape {
    const rng = new Rng(7);
    const lists = [3, 8, 31, 64, 200, 1000, 8192].map((n) => Array.from({ length: n }, () => 1 + rng.int(n > 500 ? 5 : 24)));
    const patterns = Array.from({ length: 37 }, () => ({ fixed: 2 + rng.int(40), slots: Array.from({ length: rng.int(6) }, () => rng.int(lists.length)) }));
    return { lists, patterns };
  }

  it('come out the same on every engine', () => {
    const print = (lean: number, most: number, mostWord: number) => {
      const t = tables(shape(), lean, most, mostWord);
      let h = 0;
      for (const cum of [t.patterns, ...t.lists]) for (const v of cum) h = mix(h, v);
      return h;
    };
    // Whole-number arithmetic only: these fingerprints hold in any engine. Change them only on purpose.
    expect([print(0, 8, 3), print(0.5, 8, 3), print(0.7, 4, 2), print(1, 64, 64)]).toMatchInlineSnapshot(`
      [
        2693236205,
        2618363751,
        370283216,
        1279580295,
      ]
    `);
  });

  it('share a table among the options left in', () => {
    const whole = tables(shape(), 0.5, 8, 3).patterns;
    const n = whole.length - 1;
    const subset = new Subset(whole);
    // With every option in, the table is the whole one.
    expect([...subset.table()]).toEqual([...whole]);
    const rng = new Rng(3);
    const out = new Set<number>();
    while (out.size < n - 1) {
      const i = rng.int(n);
      out.add(i);
      subset.drop(i);
      subset.drop(i);
      const cum = subset.table();
      expect(subset.size).toBe(n - out.size);
      expect(cum.length).toBe(subset.size + 1);
      expect(cum[0]).toBe(0);
      expect(cum[subset.size]).toBe(TOTAL);
      for (let j = 0; j < subset.size; j++) {
        const id = subset.ids[j];
        expect(out.has(id)).toBe(false);
        expect(subset.place(id)).toBe(j);
        if (j) expect(id).toBeGreaterThan(subset.ids[j - 1]);
        // No share shrinks, and each keeps its proportion to within one part in TOTAL.
        const share = cum[j + 1] - cum[j];
        const was = whole[id + 1] - whole[id];
        expect(share).toBeGreaterThanOrEqual(was);
        const first = subset.ids[0];
        const firstShare = cum[1];
        const firstWas = whole[first + 1] - whole[first];
        expect(Math.abs(share * firstWas - firstShare * was)).toBeLessThanOrEqual(Math.max(was, firstWas) * 2);
      }
      for (const i of out) expect(subset.place(i)).toBe(-1);
    }
    subset.reset();
    expect([...subset.table()]).toEqual([...whole]);
    // The coder takes such a table like any other.
    const stream = noise(48, 5);
    const chooser = new Chooser(stream, 0, 48);
    const recorder = new Recorder(48);
    recorder.begin();
    const [a, b] = [new Subset(whole), new Subset(whole)];
    while (chooser.settled < 8 * 48) {
      const j = chooser.choose(a.table(), (from) => from);
      const id = a.ids[j];
      recorder.record(b.table(), b.place(id));
      for (const s of [a, b]) {
        s.drop(id);
        if (s.size < 3) s.reset();
      }
    }
    expect(recorder.bytes).toEqual(stream);
  });

  it('turn any bits into choices and the choices back into the same bits', () => {
    const t = tables(shape(), 0.5, 8, 3);
    const all = [t.patterns, ...t.lists, Uint32Array.of(0, TOTAL), Uint32Array.of(0, 1, TOTAL), Uint32Array.of(0, TOTAL - 1, TOTAL)];
    const streams = [new Uint8Array(64), new Uint8Array(64).fill(0xff), new Uint8Array(64).fill(0x55), new Uint8Array(64).fill(0x80), ...Array.from({ length: 60 }, (_, i) => noise(64, i + 1))];
    streams.forEach((stream, k) => {
      // Streams of every length, to the byte, from anywhere in an array.
      const size = k < 4 ? 64 : 64 - (k % 40);
      const bits = 8 * size;
      const rng = new Rng(k);
      const chooser = new Chooser(Uint8Array.of(1, 2, 3, ...stream.subarray(0, size), 4, 5), 3, 3 + size);
      const recorder = new Recorder(64);
      recorder.begin();
      let choices = 0;
      while (chooser.settled < bits) {
        const cum = all[rng.int(all.length)];
        // Where the bits leave the choice open, any option in the run will do.
        const i = chooser.choose(cum, (from, to) => from + rng.int(to - from + 1));
        expect(cum[i + 1]).toBeGreaterThan(cum[i]);
        recorder.record(cum, i);
        // The reader is never ahead of the writer, nor behind.
        expect(recorder.settled).toBe(chooser.settled);
        expect(++choices).toBeLessThan(2000);
      }
      const got = recorder.bytes.slice();
      // Bits past the stream's end are the writer's own.
      for (let j = bits; j < 512; j++) got[j >> 3] &= ~(0x80 >> (j & 7));
      const want = stream.slice();
      for (let j = bits; j < 512; j++) want[j >> 3] &= ~(0x80 >> (j & 7));
      expect(got).toEqual(want);
    });
  });
});
