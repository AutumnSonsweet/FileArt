/**
 * Render every work of every author for the built-in samples and any files given, the same
 * way the page does, and save them to disk.
 *
 *   npm run samples -- [--out dir] [files...]
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { AUTHORS } from '../src/authors/index.ts';
import { profileFile } from '../src/core/profile.ts';
import type { Artwork, Score, TextPiece } from '../src/core/types.ts';
import { loadBank } from '../src/render/audio/bank.ts';
import { encodeMidi, encodeWav } from '../src/render/audio/export.ts';
import { renderScore } from '../src/render/audio/render.ts';
import { plainText } from '../src/render/text.ts';
import { SAMPLES } from '../src/samples.ts';
import { encodePng } from './png.ts';

const args = process.argv.slice(2);
const at = args.indexOf('--out');
const out = at >= 0 ? args.splice(at, 2)[1] : 'samples-out';

const inputs: Array<[string, Uint8Array]> = SAMPLES.map((s) => [s.name, s.bytes()]);
for (const file of args) inputs.push([basename(file), new Uint8Array(readFileSync(file))]);

for (const [name, bytes] of inputs) {
  const dir = join(out, name.replace(/[^\p{L}\p{N}._-]+/gu, '_'));
  mkdirSync(dir, { recursive: true });
  const profile = profileFile(bytes);
  for (const author of AUTHORS) {
    for (const medium of ['music', 'image', 'text'] as const) {
      for (const { id } of author[medium]?.styles ?? []) {
        const started = performance.now();
        const work = author[medium]!.read({ bytes, profile, style: id });
        const path = join(dir, `${author.id}-${medium}-${id}`);
        if (medium === 'music') {
          const score = work as Score;
          const bank = await loadBank(score.tracks.flatMap((t) => (t.patch.sampled && t.notes.length ? [t.patch.sampled] : [])));
          writeFileSync(`${path}.wav`, new Uint8Array(encodeWav(renderScore(score, undefined, bank))));
          writeFileSync(`${path}.mid`, encodeMidi(score));
        } else if (medium === 'image') {
          const art = work as Artwork;
          if (art.kind === 'svg') writeFileSync(`${path}.svg`, art.svg);
          else writeFileSync(`${path}.png`, encodePng(art.pixels, art.width, art.height, art.scale));
        } else {
          writeFileSync(`${path}.txt`, plainText(work as TextPiece));
        }
        console.log(`${path}  ${(performance.now() - started).toFixed(0)} ms`);
      }
    }
  }
}
