# How FileArt works

[中文](internals.md)

The details behind the [README](../README.en.md): the rules every theme follows, how works turn back into files, how the code is laid out, how to add a theme, and what has been checked.

## Three rules

Every theme follows them:

1. **Reproducible.** The same file, version and theme give the same work. MIDI, SVG, text and the pixels of raster pictures are identical byte for byte in every browser and in Node. All decisions use integer math and exactly rounded IEEE operations (hashes and random numbers in `src/core/rng.ts`; trigonometry, logarithms and noise in `src/core/dmath.ts`), so results do not depend on the JavaScript engine.
2. **Local.** Changing one byte changes one bar, one region of the picture, or one paragraph. The tests check this for every theme. Open-source themes do as their originals do, and several of them hash the whole file first, so this rule does not bind them.
3. **Grows with the file.** Built-in music runs from just over half a minute for an empty file to about 4 minutes at 1 MB and 8 minutes at 10 MB, adding voices as the file grows; pictures gain detail; articles gain paragraphs. An empty file still gets a complete work.

## How each medium reads the file

### Music

Piano, Pop, Lo-fi, 8-bit, Music box, Bossa nova, Guzheng, Blues, Synthwave, Minimalism, Ambient.

The file runs start to end through the piece, one bar per stretch of bytes. The header picks the motif; overall statistics pick key, mode and tempo. One genre writes pieces of different character for different files: pop has a ballad, a mid-tempo song and a fast one, piano a nocturne, a waltz and a song, blues a slow blues, a shuffle and a jump; files of one kind get the same character. Each genre opens and closes in its own way: the music box starts on its tune, the blues comes in from the five with a guitar lick, the guzheng begins in free time, minimalism builds from one marimba. Each genre has a form of its own as well as its own harmony and instruments, and the form follows the layout of the file, with a new section where the file turns: the piano plays a nocturne in three parts, a waltz as a rondo, or a theme with variations; pop runs verse, pre-chorus and chorus to a bridge and a last chorus a tone up; the blues is twelve-bar choruses of call and response, passed from the head to the guitar, the piano and a stop-time chorus; bossa nova states a 32-bar head over jazz-standard ii–V chains, hands solos over the same changes to guitar, flute or electric piano, and plays the head out; the guzheng goes from free time through slow and moderate to fast and never turns back; 8-bit is level music with a loop point and a new stage where the file changes; the music box turns its cylinder and winds down; lo-fi is one loop that drops its tune or its drums; synthwave builds to a drop; minimalism only ever adds; ambient drifts with no sections at all. A counter line under the melody avoids parallel fifths and octaves. Piano, strings, woodwinds, harp, guitar and others are real recordings.

### Picture

Ribbons, Topographic map, Ink circle, Geometric collage, Curved tiles, Woodcut town, Ridgelines, Stained glass, Kaleidoscope, Tree rings, Memphis, Star chart, Circuit board, Paper cut.

Each theme is a different way of seeing the bytes: a current the file bends, terrain printed as a contour map, a single brush stroke, or a harbour town where stray bytes become boats. Palette and large composition come from what kind of file it is and what it is made of (text, packed data and tables each have their own colours), so files of one kind look related, and changing the header or inserting a few bytes does not redraw the picture. Inside a family of looks, the make-up of the file chooses among many variations: the contour map has eight landforms, the stained glass five windows, the star chart six projections, the kaleidoscope four arrangements of mirrors, the ribbons six currents, the tree rings six cuts, the circuit board six board shapes, the ink circle four kinds of stroke. Empty and dense stretches of the file each have their place in it: on the map empty stretches are open water and text is woodland; on the star chart the Milky Way is lit only where there is data, and empty stretches are left blank; in the woodcut town they are open water, on the circuit board a copper pour, in the tree rings a few smooth pale rings. So a long run of zeros put into a file adds one such patch and does not redraw the picture.

### Text

Chinese: Official speech, Weekly report, Xiaohongshu post, Meltdown, Classical Chinese, Life lessons, Bullshit essay, Tautologies, Fan flattery, Simp diary, Tech jargon, Emo 2008, Year-end review, Dating profile, AI-speak, Clickbait explainer. English: Memo, LinkedIn post, Horoscope, Paper abstract, AI essay, Startup pitch, Wine notes, Real estate listing, Apology statement, Five-star review.

Fluent, empty prose in a familiar genre. It never quotes or explains the file. The file's bits choose every sentence pattern and every word, so the article decodes back into the file, byte for byte.

## Turning works back into files

### Articles

Each genre is a grammar: 64 to 144 sentence patterns and a set of word lists. Every list is prefix-free, so a reader never has to guess where a word ends. Each paragraph carries a fixed number of bytes, 17 to 50 depending on the genre. Writing treats those bytes as an arithmetic-coded message and decodes it: every pattern and word is drawn from a table of whole-number frequencies in which shorter wording is likelier, so the same bits come out in fewer characters. Reading encodes the choices again and gets the same bits (`src/authors/fileart/text/arith.ts`, whole-number arithmetic only, the same in every engine). No pattern takes more than an eighth of the sentences, so an article does not keep repeating one line. A grammar may ask that no paragraph use a pattern twice, or more than one pattern of a kind (the Simp diary, the Year-end review and the Five-star review do): options already used are left out of the frequency table, and the reader, knowing the same history, leaves them out too, so the text still decodes. A grammar may also open every paragraph with a line of its own that carries nothing: the Simp diary dates each paragraph, one day after another.

What an article carries is laid out like this:

1. First the file's length in 1 to 5 bytes. Their key depends on the title, so files of different sizes open differently. The title depends on the length alone, so editing the file never changes it.
2. Then the file in sections of 16 KB. A section that comes out shorter compressed is stored compressed, by context mixing (`src/core/cm.ts`: contexts of order 0 to 3, a word context and a model that follows the longest earlier match, bit-by-bit prediction, an integer arithmetic coder, so the result does not depend on the engine); any other section is stored as it is. Each section has paragraphs of its own, the odd bytes going into its first one with no padding, and every byte is XORed with a key that depends on its position.

An edit therefore rewrites only the paragraphs of its own section, and in a section stored as it is, only one paragraph. The Simp diary is the one exception: when an edit changes how many paragraphs its section takes, the dates that open the later paragraphs move along. Files that compress, such as text and code, give articles several times shorter: random data takes about 2 to 7 Chinese characters or 11 to 16 English characters per byte, and a 1 MB file that is half text gives an article of 3 to 10 MB. On text and code the compressor leaves 10% to 20% less to spell out than deflate would. Data that repeats only over a long distance, such as recorded sound, does worse than deflate, because every section is compressed on its own.

Drop an article (the downloaded TXT, or the same text pasted into a file) back onto the page and FileArt restores the original file. Line wrapping, Windows line endings and extra spaces don't matter; a changed word does.

An article is read by the version that wrote it: the genres carry no version mark, so once a grammar changes, articles written before no longer read back. Copies in PNG and WAV do not depend on the version.

### Pictures and music

Pictures and music can be downloaded two ways. "Download PNG" and "Download WAV" give the work alone: the PNG at its own size, the WAV as plain music. "Download stego PNG" and "Download stego WAV" save a copy that carries the file in the lowest one to few bits of the pixels' RGB values or of the 16-bit samples, with the theme's name, the length and a CRC-32. The picture looks practically the same but grows with the file (a 10 MB file needs 3345×4181 pixels); in the WAV this part stays below -77 dBFS, where it cannot be heard, and a piece too short to hold the file offers no such copy. Drop the copy back onto the page to restore the file; the page says which theme's work it came from.

### The restore box

Below the convert box on the home page is a restore box, just for turning works back into files. The convert box also restores a work dropped on it; the restore box only restores, and tries harder:

- A ZIP is opened and each file in it is tried.
- A picture saved again as BMP, lossless WebP or by another PNG encoder is decoded by the browser and read.
- A WAV saved again with 24-bit, 32-bit or float samples, or as FLAC, is read as the 16-bit samples it had. FLAC is decoded on the page with Web Audio at its own rate; Chromium scales positive samples by 32767 and the rest by 32768, and the page undoes whichever was used.
- An article saved as UTF-16 or GBK still reads.

Lossy compression (converting to JPEG or MP3, sending through a chat app, running a picture through a compressor) erases what sits in the lowest bits, and the file cannot be recovered. The restore box then says why, from the file's format, and asks for the PNG or WAV as downloaded.

### Size limits

- Files up to 10 MB. A 10 MB file gives about 8 minutes of music and a picture at full detail.
- Articles are written only for files up to 1 MB. Larger files would make articles far too long, and the text tab says so.
- Works dropped back in are read up to 96 MB, enough for the WAV of a 10 MB file (about 85 MB) and for the longest article of a 1 MB file.

## How it works

```
file bytes
  └─ FileProfile (src/core)      up to 256 windows, each blank, sparse, text, regular or dense;
  │                              like windows merge into sections; common formats are detected
  └─ the authors' readers        bytes + profile + theme  →  Score / Artwork / TextPiece
  │  (src/authors)
  └─ rendering (src/render)      synthesizer and recorded instruments → WAV and MIDI; SVG → PNG; text → TXT
```

The page (src/ui, Preact) only handles interaction. Profiling and rendering run in Web Workers (src/app); music has a worker of its own so long renders never hold up the picture or the text. The page loads no reader itself: the worker sends the list of themes with each file's summary (`src/authors/catalog.ts`), so the page's own script is about 25 KB gzipped.

### Recorded instruments

`public/samples/` holds recordings of 13 instruments, about 7.6 MB in all, each fetched only when a piece uses it. They are encoded in FileArt's own ADPCM and decoded with integers, so every browser gets the same result. Sources:

- Piano: Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0
- Strings and woodwinds: VSCO 2 Community Edition by Versilian Studios, CC0
- Harpsichord, harp and marimba: VCSL by Versilian Studios, CC0
- Guitar: FreePats Spanish Classical Guitar, CC0

How each instrument was taken and processed is in [public/samples/CREDITS.md](../public/samples/CREDITS.md), linked from the page's footer. Instruments with no suitable recording (horn, celesta, choir and the synthesizer sounds) use the built-in synthesizer.

## Extending

### Improving or adding a built-in theme

| Medium | Write | Then list it in |
| --- | --- | --- |
| Music | a `StyleDef` in `src/authors/fileart/music/styles/`: tempo, modes, progressions, form, rhythms and how each voice plays. Shared composition, melody, counterpoint and theory live in `music/` | `STYLES` in `music/index.ts` |
| Picture | a function in `src/authors/fileart/image/styles/` that returns an SVG | `STYLES` in `image/index.ts` |
| Text | a `Grammar` in `src/authors/fileart/text/genres/`; `problems(grammar)` in `text/codec.ts` lists anything that would make it ambiguous | `GENRES` in `text/index.ts` |

Themes should not overlap: each is a genre, a style of picture or a kind of writing of its own. The page shows new themes on its own. Text genres carry a language, and the page offers each in that interface language only.

### Porting an open-source project

Add a reader to `src/authors/opensource/`, give its `Style` a `credit` (project, link and SPDX license; leave the license empty when only the idea is borrowed), and note in docs/opensource.md what was ported and what was changed. Code with no license may only be reimplemented from its idea. Code that cannot ship with the site, such as AGPL code, goes in `public/local/` and is used only in local builds.

### A model's own themes

Give [docs/model-brief.md](model-brief.md) to the model. It writes an author with `kind: 'model'` in `src/authors/<model-id>/`, with one music, one picture and a Chinese and an English text theme, all named after the model, and its own note in `docs/models/<model-id>.md`. Then add it to `AUTHORS` in `src/authors/index.ts`.

### Rules for readers

The contract is in `src/core/types.ts`.

1. Pure functions: same input, same output. Decide with the hashes, random numbers and math in `src/core`; never `Math.random`, engine-dependent functions such as `Math.sin`, the clock or the file name.
2. Keep each part of a work tied to one part of the file, so edits stay local. `region` and `slices` in `src/core/bytes.ts` help.
3. Raise the author's `version` whenever output changes. `tests/authors.test.ts` records a fingerprint per theme; update the record with `npx vitest run -u` and say why in the commit.

## Layout

```
src/core/        profile, format detection, ZIP directory, hashes, random numbers, deterministic math, context-mixing compressor
src/authors/     authors and their readers: fileart/ (built-in), opensource/ (open source), claude-opus-5-5/ and claude-fable-5-2/ (by models)
src/render/      synthesizer, recorded instruments, effects, WAV and MIDI encoding, PNG encoding and decoding, plain text
src/app/         workers, their message protocol, the file carried inside PNG and WAV, FLAC to WAV
src/ui/          page components and strings in both languages
index.html       the page, in the browser's language; en/index.html is always English, over the same bundle
public/samples/  instrument recordings and their credits
docs/            notes on the open-source ports and on each model's themes
tests/           unit tests
scripts/         e2e checks, timing, command-line export, instrument bank builder
```

## Deployment

`.github/workflows/pages.yml` runs unit tests, the build and e2e on every push and pull request, without publishing. Publishing happens only when the workflow is run by hand, after the same checks pass:

1. Set Settings → Pages → Source to GitHub Actions, or run `gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow`.
2. Run Check and deploy from the Actions page, or `gh workflow run pages.yml`.

The build uses relative paths (`base: './'`), so `dist/` can be served from any static host and any subpath.

## Verification

These figures come from running the current version.

1. Unit tests: 3,340 pass. Inputs include empty, one-byte, 0xFF-filled, random, text, GBK-like and mixed files, normal, truncated and broken ZIPs, and the nine classic files. Every theme is checked for valid output, determinism, locality and its recorded fingerprint. Text genres must be unambiguous grammars that decode every input, reject edited articles, never quote the file and never use words such as "file" or "byte". The compressor and the PNG and WAV embedding each have round-trip and tamper tests.
2. End to end: 287 checks pass.
3. Speed on the development machine (Node 24, the range over two runs) for a 10 MB file: profiling 180 to 195 ms; composing each built-in music theme 35 to 190 ms and synthesizing its 8 minutes of audio 3 to 10 s; drawing 7 to 105 ms. For a 1 MB file that is half text and half random: writing the article 0.55 to 1.8 s and reading it back 0.54 to 3.8 s; the Simp diary, the Year-end review and the Five-star review, which keep a paragraph from repeating itself, write and read about half as fast as the other genres.
4. Sizes (`npm run ratios`, eleven files from 61 bytes to 10 MB): every stego WAV, stego PNG and article gave its file back, byte for byte. A WAV is as large as the piece is long, 9 MB for 52 seconds to 79 MB for 8 minutes, whatever the file; a PNG is typically 0.6 to 1.5 MB, and the one with a 10 MB file inside is 10.4 MB. An article of a 39 KB document in two languages is 2.6 times the file at the shortest and 5.1 times at the median; of random data, 6.6 to 20 times, 13 at the median; of a 36 KB bitmap, 0.43 to 1.3 times, 0.86 at the median, smaller than the file.

`npm run e2e` starts its own preview server. In Chinese, light and dark, it opens an example and goes through every theme (built-in, open source and by models), downloading MIDI, SVG, PNG and TXT and confirming they match what Node computes, byte for byte. It plays and downloads the music, confirms the plain PNG and WAV hold only the work, drops the article and the stego PNG and stego WAV back in and checks the restored file, has the restore box read back works zipped, saved as BMP, as 24-bit or float WAV, as FLAC and as UTF-16, checks that a JPEG and a plain text are explained, refuses an ordinary file over 10 MB, restores an article of several MB, and checks phone widths. It repeats the text and restore checks in English, checks that "Copy all" copies the whole article, and switches language. Last, with the instrument recordings blocked, it checks that music is still made and that the page says the synthesizer played.

To include Chiptunomatic in a local build, see docs/opensource.md. Any other build deletes `dist/local/`, so the AGPL files never ship.
