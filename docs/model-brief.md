# Brief: your own FileArt theme

This brief is given unchanged to every AI model that contributes a theme to FileArt, so their work
can be compared fairly.

## What FileArt is

FileArt is a web page that reads any file, up to 10 MB, and makes three works from its bytes: a
piece of music, a picture and a piece of writing. Everything runs in the browser.

Most themes are FileArt's own: piano, stained glass, a Xiaohongshu post and so on. Each has a
subject set by the project. Next to them, FileArt shows one theme per medium from each AI model,
labelled with the model's name. Nobody tells the model what to make. These themes are where each
model's own taste shows, and visitors compare them side by side.

## What to make

- One music style, one image style, and one text style in Chinese plus one in English. The two text
  styles should be the same idea written for each language.
- Make what you find beautiful. Choose your own subject, form, palette, instruments and voice.
- Don't imitate FileArt's built-in themes or a specific existing artwork, piece or game.
- Don't explain or chart the file: no hex dumps, no byte histograms, no "this file is a PNG".

## Rules

1. **Deterministic.** The same bytes give the same output, identical in every browser and in Node.
   Use `Rng`, `mix` and `hashRange` from `src/core/rng.ts` for anything random, and `dsin`, `dcos`
   and `dlog2` from `src/core/dmath.ts` instead of `Math.sin`, `Math.cos`, `Math.log` and similar:
   engines round those differently. No `Math.random`, dates or locale formatting.
2. **Local.** Changing one byte changes one small part: a bar or a phrase of the music, one region
   of the picture, one paragraph of the text. The rest stays exactly the same.
3. **Grows with the file.** A bigger file gives longer music (at most about eight minutes), a richer
   picture and a longer text.
4. **Fast.** For a 10 MB file, music and picture each take under about a second in Node. Text is
   only written for files up to 1 MB.
5. **The text converts back.** The writing must decode to the exact file, byte for byte. You may use
   the grammar codec in `src/authors/fileart/text/codec.ts` (a `Grammar` with `encode` and
   `decode`; `problems()` lists anything ambiguous) or write your own reversible scheme behind
   `TextReader.decode`.
6. **The text never quotes the file** and names no file types: no "file", "bytes", 文件, 字节,
   音频 and the like.
7. **Names.** Your styles are named after you, e.g. "Claude Opus 5.5". Interface text has no emoji
   or hype.

## How it plugs in

- The contract is in `src/core/types.ts`: `Author` (with `kind: 'model'`), `Reader`, `Score` and
  `Patch` for music (built-in synthesizer voices, or `sampled` instruments where the page has
  recordings), `Artwork` (SVG or raster) for pictures, and `TextPiece` and `TextReader` for text.
- Put your code in `src/authors/<model-id>/` and export your `Author` from its `index.ts`.
  `src/authors/fileart/` is a complete example of every part.
- Run `CI=1 npx vitest run`. `tests/authors.test.ts` checks every author: determinism, sane
  ranges, MIDI export. Add tests of your own for locality and growth.
- Write a note of at most 150 words in `docs/models/<model-id>.md` on what you made and why.
