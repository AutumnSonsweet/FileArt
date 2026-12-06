/**
 * Times every theme as the worker runs it: music and pictures on a 10 MB file, articles on a
 * 1 MB one (the largest written out). The files are half text and half noise, so the article's
 * compressor has something to do. Figures depend on the machine; compare runs on the same one.
 *
 *   npm run perf
 */

import { AUTHORS } from '../src/authors/index.ts';
import { profileFile } from '../src/core/profile.ts';
import { loadBank } from '../src/render/audio/bank.ts';
import { renderScore, scoreSeconds } from '../src/render/audio/render.ts';
import { plainText } from '../src/render/text.ts';
import { noise } from '../src/samples.ts';

const since = (t: number) => `${(performance.now() - t).toFixed(0)} ms`;

function halfText(n: number): Uint8Array {
  const line = new TextEncoder().encode('The quick brown fox jumps over the lazy dog. 床前明月光，疑是地上霜。\n');
  const out = noise(n, 3);
  for (let i = 0; i < n >> 1; i++) out[i] = line[i % line.length];
  return out;
}

const big = halfText(10 * 1024 * 1024);
let t = performance.now();
const profile = profileFile(big);
console.log(`profile 10 MB: ${since(t)}`);
for (const a of AUTHORS) {
  for (const s of a.music?.styles ?? []) {
    t = performance.now();
    const score = a.music!.read({ bytes: big, profile, style: s.id });
    const compose = since(t);
    const bank = await loadBank(score.tracks.flatMap((tr) => (tr.patch.sampled && tr.notes.length ? [tr.patch.sampled] : [])));
    t = performance.now();
    renderScore(score, undefined, bank);
    console.log(`music ${a.id}/${s.id}: ${(scoreSeconds(score) / 60).toFixed(1)} min, compose ${compose}, render ${since(t)}`);
  }
  for (const s of a.image?.styles ?? []) {
    t = performance.now();
    a.image!.read({ bytes: big, profile, style: s.id });
    console.log(`image ${a.id}/${s.id}: ${since(t)}`);
  }
}
const mb = halfText(1024 * 1024);
const small = profileFile(mb);
for (const a of AUTHORS) {
  for (const s of a.text?.styles ?? []) {
    t = performance.now();
    const plain = plainText(a.text!.read({ bytes: mb, profile: small, style: s.id }));
    const write = since(t);
    t = performance.now();
    const back = a.text!.decode!(plain);
    const size = new TextEncoder().encode(plain).length / 1048576;
    console.log(`text ${a.id}/${s.id}: ${size.toFixed(1)} MB, write ${write}, read ${since(t)}, ${back?.bytes.length === mb.length ? 'restores' : 'DOES NOT RESTORE'}`);
  }
}
