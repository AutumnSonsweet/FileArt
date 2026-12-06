import { describe, expect, it } from 'vitest';
import { AUTHORS } from '../src/authors/index.ts';
import { buildScene } from '../src/authors/fileart/image/scene.ts';
import { targetSeconds } from '../src/authors/fileart/music/compose.ts';
import { profileFile } from '../src/core/profile.ts';
import { hashString } from '../src/core/rng.ts';
import type { Artwork, Author, Score, TextPiece } from '../src/core/types.ts';
import { noise, oneChange, zeros } from '../src/samples.ts';
import { CASES, poemsZip } from './fixtures.ts';

type Run = { author: Author; medium: 'music' | 'image' | 'text'; style: string };

const RUNS: Run[] = AUTHORS.flatMap((author) =>
  (['music', 'image', 'text'] as const).flatMap((medium) => (author[medium]?.styles ?? []).map(({ id }) => ({ author, medium, style: id }))),
);

function read(run: Run, bytes: Uint8Array): Score | Artwork | TextPiece {
  const reader = run.author[run.medium]!;
  return reader.read({ bytes, profile: profileFile(bytes), style: run.style });
}

function fingerprint(work: Score | Artwork | TextPiece): number {
  if ('kind' in work && work.kind === 'raster') {
    let h = 0;
    for (let i = 0; i < work.pixels.length; i++) h = (Math.imul(h, 31) + work.pixels[i]) | 0;
    return h >>> 0;
  }
  return hashString(JSON.stringify(work));
}

function checkScore(s: Score, author: Author): void {
  expect(s.bpm).toBeGreaterThan(30);
  expect(s.bpm).toBeLessThan(240);
  expect(s.beats).toBeGreaterThan(0);
  // A ported project may make all of its sound directly, with no notes to show.
  if (!(author.kind === 'project' && s.audio)) expect(s.tracks.length).toBeGreaterThan(0);
  expect(s.parts.length).toBeGreaterThan(0);
  for (const t of s.tracks) {
    expect(Number.isFinite(t.gain) && Math.abs(t.pan) <= 1).toBe(true);
    for (const n of t.notes) {
      const ok =
        Number.isFinite(n.time) && n.time >= 0 && n.time <= s.beats &&
        Number.isFinite(n.dur) && n.dur > 0 &&
        Number.isInteger(n.pitch) && n.pitch >= 0 && n.pitch <= 127 &&
        n.vel > 0 && n.vel <= 1;
      if (!ok) throw new Error(`Bad note in ${t.name.en}: ${JSON.stringify(n)}`);
    }
  }
  for (let i = 1; i < s.map.length; i++) {
    expect(s.map[i][0]).toBeGreaterThanOrEqual(s.map[i - 1][0]);
    expect(s.map[i][1]).toBeGreaterThanOrEqual(s.map[i - 1][1]);
  }
}

function checkArtwork(a: Artwork): void {
  if (a.kind === 'svg') {
    expect(a.svg.startsWith('<svg')).toBe(true);
    expect(a.svg).not.toMatch(/NaN|undefined|Infinity/);
  } else {
    expect(a.pixels.length).toBe(a.width * a.height * 4);
    for (let i = 3; i < a.pixels.length; i += 4) if (a.pixels[i] !== 255) throw new Error(`Transparent pixel at ${i >> 2}`);
  }
}

function checkText(t: TextPiece): void {
  expect(t.title.length).toBeGreaterThan(0);
  expect(t.paragraphs.length).toBeGreaterThan(0);
  expect(t.title + t.paragraphs.join('\n')).not.toMatch(/NaN|undefined|Infinity|\{|\}/);
  for (const p of t.paragraphs) expect(p.trim().length).toBeGreaterThan(0);
}

describe.each(RUNS.map((r) => [`${r.author.id} ${r.medium} ${r.style}`, r] as const))('%s', (_, run) => {
  it.each(CASES)('reads %s', (_, make) => {
    const work = read(run, make());
    if (run.medium === 'music') checkScore(work as Score, run.author);
    else if (run.medium === 'image') checkArtwork(work as Artwork);
    else checkText(work as TextPiece);
  });

  it('is deterministic', () => {
    const bytes = poemsZip();
    expect(fingerprint(read(run, bytes))).toBe(fingerprint(read(run, bytes.slice())));
  });

  it('matches the recorded output for this version', () => {
    const prints = [zeros(), noise(), poemsZip()].map((b) => fingerprint(read(run, b)));
    expect(prints).toMatchSnapshot();
  });
});

describe('music', () => {
  const music = AUTHORS[0].music!;
  const seconds = (s: Score) => (s.beats * 60) / s.bpm;

  it('grows with the file, then levels off', () => {
    const run = (bytes: Uint8Array) => {
      const s = music.read({ bytes, profile: profileFile(bytes), style: 'chip' });
      return { seconds: seconds(s), tracks: s.tracks.filter((t) => t.notes.length).length };
    };
    const small = run(noise(64));
    const large = run(noise(1 << 20));
    expect(large.seconds).toBeGreaterThan(small.seconds);
    expect(large.tracks).toBeGreaterThan(small.tracks);
    expect(small.seconds).toBeGreaterThan(25);
    expect(small.seconds).toBeLessThan(55);
    expect(large.seconds).toBeGreaterThan(200);
    expect(large.seconds).toBeLessThan(250);
    expect(targetSeconds(1 << 30)).toBeLessThanOrEqual(480);
  });

  it.each(music.styles.map((s) => s.id))('%s: one changed byte changes one bar', (style) => {
    const a = music.read({ bytes: zeros(), profile: profileFile(zeros()), style });
    const b = music.read({ bytes: oneChange(), profile: profileFile(oneChange()), style });
    expect(b.bpm).toBe(a.bpm);
    expect(b.key).toEqual(a.key);
    expect(b.meter).toEqual(a.meter);
    // Where offset 2048 sits in time, and the bar around it.
    const barBeats = (a.meter[0] * 4) / a.meter[1];
    const [[b0, o0], [b1, o1]] = [a.map[1], a.map[2]];
    const beat = b0 + ((2048 - o0) / (o1 - o0)) * (b1 - b0);
    const bar = Math.floor(beat / barBeats) * barBeats;
    const key = (n: { time: number; pitch: number; dur: number }) => `${n.time.toFixed(4)}:${n.pitch}:${n.dur.toFixed(4)}`;
    let differences = 0;
    a.tracks.forEach((ta, i) => {
      const sa = new Set(ta.notes.map(key));
      const sb = new Set(b.tracks[i].notes.map(key));
      const changed = [...b.tracks[i].notes.filter((n) => !sa.has(key(n))), ...ta.notes.filter((n) => !sb.has(key(n)))];
      differences += changed.length;
      for (const n of changed) {
        if (n.time < bar - 0.01 || n.time >= bar + barBeats) throw new Error(`${ta.name.en}: note at beat ${n.time} changed, outside bar ${bar}`);
      }
    });
    // The changed byte is heard: the bar is not identical.
    expect(differences).toBeGreaterThan(0);
  });
});

describe('image', () => {
  it('one changed byte adds one boat and nothing else', () => {
    const a = buildScene(zeros(), profileFile(zeros()));
    const b = buildScene(oneChange(), profileFile(oneChange()));
    expect(b.boats.length).toBe(a.boats.length + 1);
    expect({ ...b, boats: [] }).toEqual({ ...a, boats: [] });
  });
});
