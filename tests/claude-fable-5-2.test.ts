import { describe, expect, it } from 'vitest';
import { problems } from '../src/authors/fileart/text/codec.ts';
import { MAX_PICKS, draft, pickCount } from '../src/authors/claude-fable-5-2/draft.ts';
import { claudeFable52 } from '../src/authors/claude-fable-5-2/index.ts';
import { DRAFTS } from '../src/authors/claude-fable-5-2/text.ts';
import { profileFile } from '../src/core/profile.ts';
import type { Artwork, Note, Score } from '../src/core/types.ts';
import { plainText } from '../src/render/text.ts';
import { noise, oneChange, zeros } from '../src/samples.ts';

const read = <T>(medium: 'music' | 'image', bytes: Uint8Array): T =>
  claudeFable52[medium]!.read({ bytes, profile: profileFile(bytes), style: claudeFable52[medium]!.styles[0].id }) as T;

/** Noise with one byte changed in the middle. */
function edited(n: number): [Uint8Array, Uint8Array, number] {
  const a = noise(n);
  const b = a.slice();
  const at = n >> 1;
  b[at] ^= 0xff;
  return [a, b, at];
}

describe('Claude Fable 5.2', () => {
  it('weaves more picks for a bigger file, up to a limit', () => {
    expect(pickCount(0)).toBeLessThan(pickCount(1000));
    expect(pickCount(1000)).toBeLessThan(pickCount(1 << 20));
    expect(pickCount(1 << 30)).toBe(MAX_PICKS);
    const seconds = (s: Score) => (s.beats * 60) / s.bpm;
    const small = read<Score>('music', noise(64));
    const large = read<Score>('music', noise(1 << 20));
    expect(seconds(small)).toBeGreaterThan(25);
    expect(seconds(large)).toBeGreaterThan(seconds(small) * 4);
    expect(large.tracks.length).toBeGreaterThan(small.tracks.length);
    // The slowest loom, at its longest cloth, stays near eight minutes.
    expect(((MAX_PICKS * 4 + 7) * 60) / 76).toBeLessThanOrEqual(490);
  });

  it.each([
    ['in noise', ...edited(40_000)],
    ['in an empty file', zeros(), oneChange(), 2048],
  ] as Array<[string, Uint8Array, Uint8Array, number]>)('one changed byte %s changes one bar of the music', (_, a, b, at) => {
    const sa = read<Score>('music', a);
    const sb = read<Score>('music', b);
    expect(sb.bpm).toBe(sa.bpm);
    expect(sb.key).toEqual(sa.key);
    const picks = draft(a, profileFile(a)).picks;
    const bar = picks.findIndex((p) => p.start <= at && at < p.end);
    const key = (n: Note) => `${n.time.toFixed(3)}:${n.pitch}:${n.dur.toFixed(3)}:${n.vel.toFixed(3)}`;
    const all = (s: Score) => new Map(s.tracks.map((t) => [t.name.en, t.notes]));
    const [ma, mb] = [all(sa), all(sb)];
    let differences = 0;
    for (const name of new Set([...ma.keys(), ...mb.keys()])) {
      const na = ma.get(name) ?? [];
      const nb = mb.get(name) ?? [];
      const ka = new Set(na.map(key));
      const kb = new Set(nb.map(key));
      for (const n of [...na.filter((x) => !kb.has(key(x))), ...nb.filter((x) => !ka.has(key(x)))]) {
        differences++;
        // The second shuttle may land a quaver into the next bar.
        if (n.time < bar * 4 || n.time >= bar * 4 + 4.5) throw new Error(`${name}: note at beat ${n.time} changed, outside bar ${bar}`);
      }
    }
    expect(differences).toBeGreaterThan(0);
  });

  it.each([
    ['in noise', ...edited(40_000)],
    ['in an empty file', zeros(), oneChange(), 2048],
  ] as Array<[string, Uint8Array, Uint8Array, number]>)('one changed byte %s changes one pick of the cloth', (_, a, b) => {
    const pa = read<Artwork>('image', a);
    const pb = read<Artwork>('image', b);
    if (pa.kind !== 'raster' || pb.kind !== 'raster') throw new Error('raster expected');
    const rows = new Set<number>();
    for (let i = 0; i < pa.pixels.length; i++) if (pa.pixels[i] !== pb.pixels[i]) rows.add(Math.floor(i / 4 / pa.width));
    expect(rows.size).toBeGreaterThan(0);
    // One pick is at most 16 rows of pixels.
    expect(Math.max(...rows) - Math.min(...rows)).toBeLessThan(16);
  });

  it.each(DRAFTS)('$id is an unambiguous grammar that reads its own drafts back', ({ id, grammar }) => {
    expect(problems(grammar)).toEqual([]);
    const reader = claudeFable52.text!;
    for (const bytes of [new Uint8Array(0), new Uint8Array([0]), noise(1), noise(999), zeros(5000), noise(20_000)]) {
      const piece = reader.read({ bytes, profile: profileFile(bytes), style: id });
      const back = reader.decode!(plainText(piece));
      expect(back?.style).toBe(id);
      expect(back?.bytes).toEqual(bytes);
    }
  });

  it.each(DRAFTS)('$id: one changed byte rewrites one paragraph', ({ id }) => {
    const [a, b] = edited(3000);
    const reader = claudeFable52.text!;
    const pa = reader.read({ bytes: a, profile: profileFile(a), style: id });
    const pb = reader.read({ bytes: b, profile: profileFile(b), style: id });
    expect(pb.title).toBe(pa.title);
    expect(pb.paragraphs.length).toBe(pa.paragraphs.length);
    expect(pa.paragraphs.filter((p, i) => p !== pb.paragraphs[i]).length).toBe(1);
  });

  it('never names what it was made from', () => {
    const banned = /文件|文本|音频|视频|压缩包|字节|\bfiles?\b|\bbytes?\b|\barchive\b/i;
    for (const { grammar } of DRAFTS) {
      const all = [...grammar.titles, grammar.intro ?? '', ...(grammar.outros ?? []), ...grammar.sentences, ...Object.values(grammar.words).flat()];
      expect(all.filter((s) => banned.test(s))).toEqual([]);
    }
  });
});
