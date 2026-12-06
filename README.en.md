<h1 align="center">FileArt</h1>

<p align="center">A lossless file encoding carried by music, pictures and articles.</p>

<p align="center"><a href="https://autumnsonsweet.github.io/FileArt/en/"><b>Try it online</b></a> | English | <a href="README.md">简体中文</a></p>

<p align="center">
  <img src="docs/images/styles-en.jpg" alt="One file drawn in fourteen styles" width="920">
</p>

<p align="center"><sub>One file, a 36 KB bitmap of the Mandelbrot set, in the fourteen built-in picture styles</sub></p>

## About

FileArt is a web tool that turns files into art.

- Sonification: composes from the structure of the file, in 11 styles
- Generative art: draws from the contents of the file, in 14 styles
- Linguistic steganography: encodes the file losslessly as a readable article, in 26 genres (16 Chinese, 10 English)
- Image and audio steganography: a stego PNG or stego WAV is hard to tell from the plain work and gives the file back byte for byte
- Any file up to 10 MB, including an empty one
- Runs entirely in the browser; the file is not uploaded
- The same file always gives the same works, in every browser
- Changing one byte of the file changes only a small part of each work
- Larger files give longer music (half a minute to 8 minutes), more detailed pictures and longer articles

Articles are only made for files up to 1 MB.

Online: <https://autumnsonsweet.github.io/FileArt/en/>. To run it locally, see [Development](#development).

## Examples

The pictures and text below come from the code in this repository and the sample files on the home page. `npm run readme` makes the pictures again.

### Pictures of different files

<p align="center">
  <img src="docs/images/files-en.jpg" alt="Eight files in four styles" width="920">
</p>

Each column is a file and each row a style. The kind of file sets the palette and the broad composition, and its contents set the detail, so text, a bitmap, audio and an archive each get a look of their own. The second and third columns are two short English texts, and their pictures are close.

### Changing one byte

<p align="center">
  <img src="docs/images/edit-en.jpg" alt="A file of zeros and the same file with one byte changed" width="640">
</p>

The top row is 4,096 zeros. In the bottom row the middle byte is 0xFF. The map gains an island, the star chart a star, the woodcut town a boat and the circuit board a component; nothing else moves. Music and articles behave the same way: one byte changes one bar or one paragraph.

### An article

`hello.c`, one of the samples on the home page, is 61 bytes:

```c
#include <stdio.h>

main()
{
    printf("hello, world\n");
}
```

In the Wine notes genre it becomes this:

> **Clos Sablonnet, Old Vines Lagrein**
>
> Palate: raw cherry pie, edgy barnyard. Palate: lush bramble, smitten iodine. Food: popcorn, a heatwave or a Monday. Think lychee, iron, orris and a call center. Still macho, but perky underneath. Nose: pomelo, river stones, decorum. Imagine a pork pie, but severe. Palate: sharp yuzu, testy soot.
>
> Gentle salami, waxy cassis, cagey oak. Palate: nervy plum skin, idle sage. Imagine a sundial, but heavy. Earthy, with campfire, tar and your ex. Gentle butter, supple blood orange, elegant oak. Nose: loganberry, oak bark, a tax form. Nose: lychee, campfire, a new car. Imagine a tracksuit, but crisp.
>
> Sample provided by the winery. Opinions are the wine's own.

The note quotes nothing from the program. Which sentence pattern comes next and which word fills each slot is decided by the file's bits, so saving this text as a file and dropping it on the page gives `hello.c` back.

The same file in another genre is another article. Three more openings:

| Genre | Opening |
| --- | --- |
| Memo | Attendees: Florian, Beth, Ava and Bruno. Note: Cody's dashboard is live until H1. Can Owen rework the moonshot by noon? I'm looping in Nell, Jiho and Dov. |
| Horoscope | Go easy on your pantry. If a speech happens, lend a hand. Your laugh enters a season of rumors. Family? Reschedule. Home? Take a bath. |
| Real estate listing | Built in 1954, updated right now. Great bones, bold den! Steps from the bakery! Truly hidden and peaceful. Rare custom studio on Dogwood Street! |

### The page

<table>
  <tr>
    <td width="50%"><img src="docs/images/screen-music-en.png" alt="The music tab"></td>
    <td width="50%"><img src="docs/images/screen-picture-en.png" alt="The picture tab"></td>
  </tr>
</table>

Music cannot be played on this page, so the left screenshot shows the piano roll: the same bitmap as a rondo in 3/4, a refrain alternating with episodes, with the sections placed where the file's layout changes. The coloured strip under the file name is that layout, and during playback it marks the part being played. Music downloads as WAV and MIDI, pictures as PNG and SVG, articles as TXT.

## Themes

Each medium's themes come in three groups: built in, open source, and by models.

### Music

The file is laid out along the piece from start to end, each bar reading its own stretch of bytes. The head of the file gives the motif, overall statistics give the mode and tempo, and where the file changes character the music moves to a new section. Piano, strings, woodwinds, harp, guitar and others are recorded instruments.

| Style | Form |
| --- | --- |
| Piano | A nocturne in three parts, a waltz as a rondo, or a theme and variations, chosen by the file's character |
| Pop | Verse, pre-chorus and chorus, then a bridge and a last chorus a step higher |
| Lo-fi | A loop that drops its melody at times and its drums at others |
| 8-bit | Level music with a loop point; a new kind of content starts the next level |
| Music box | The cylinder turns again and again, and the spring winds down at the end |
| Bossa nova | A 32-bar head, solos over the same changes, and the head again |
| Guzheng | Free prelude, then slow, moderate and fast, never turning back |
| Blues | Twelve-bar choruses passed from the head to guitar, to piano, to stop-time |
| Synthwave | Groove, theme, build and drop, with the last drop a step higher |
| Minimalism | Instruments are only ever added, and the harmony keeps moving forward |
| Ambient | No sections: it fades in, drifts and fades out |

### Pictures

Each style is a way of looking at the bytes. The kind of file picks a family (palette and broad composition), and the make-up of the file picks a variation inside it. Empty stretches of the file have a place of their own in the picture, so a long run of zeros put into a file adds one patch and does not redraw the whole picture.

| Style | What it draws | Empty stretches |
| --- | --- | --- |
| Ribbons | A current the file bends, in 6 kinds of flow | A patch of thin pale lines |
| Topographic map | Terrain printed as a map, in 8 landforms | Open water |
| Ink circle | One brush stroke: a circle, spiral, crescent or oval | The dry part of the stroke |
| Geometric collage | A grid of geometric tiles | A patch of plain tiles |
| Curved tiles | Tiles woven of blobs or pipes | A pale band of lattice |
| Woodcut town | A town by the water; stray bytes are boats | Open water |
| Ridgelines | Layer on layer of rising lines, in 6 landforms | Flat lines |
| Stained glass | A church window, in 5 shapes | A band of plain glass |
| Kaleidoscope | Chips of coloured glass between mirrors, in 4 arrangements | Fine lace and rings |
| Tree rings | A cut through a tree, in 6 cuts | Smooth pale rings |
| Memphis | Geometric patterns of the 1980s | A quiet grid |
| Star chart | A chart of the sky, in 6 projections | Blank sky |
| Circuit board | A circuit board, in 6 board shapes | Copper pour |
| Paper cut | Layers of cut paper, through 5 window shapes | Clean pale sheets |

### Text

Fluent nonsense in a familiar genre, which neither quotes nor explains the file. The page offers each genre only when the interface is in its language.

- **Chinese:** Official speech, Weekly report, Xiaohongshu post, Meltdown, Classical Chinese, Life lessons, Bullshit essay, Tautologies, Fan flattery, Simp diary, Tech jargon, Emo 2008, Year-end review, Dating profile, AI-speak, Clickbait explainer
- **English:** Memo, LinkedIn post, Horoscope, Paper abstract, AI essay, Startup pitch, Wine notes, Real estate listing, Apology statement, Five-star review

### Open source

Ports of projects that already turn files into sound or pictures, to compare with the built-in themes. Each names its source and license; see [docs/opensource.md](docs/opensource.md).

| Medium | Theme | Source |
| --- | --- | --- |
| Picture | Jdenticon | Jdenticon (MIT), the npm package as is, fed the file's SHA-256 |
| Picture | Fractal-Hash | Fractal-Hash (MIT), ported; matches upstream's example images pixel for pixel |
| Picture | Bin2PNG | the idea of Bin2PNG (no license, so the idea only): three bytes to a pixel |
| Picture | binvis | the idea of binvis (no license): a Hilbert curve coloured by byte class |
| Picture | SSH randomart | OpenSSH's randomart (BSD-2-Clause), ported: the "drunken bishop" walk |
| Music | Fractal-Hash | Fractal-Hash's sonifyHash (MIT), ported sample for sample |
| Music | Raw bytes | the bytes played as 8 kHz, 8-bit audio, as `cat file > /dev/dsp` does |

### By models

Each AI model writes a set of algorithms from its own taste, one each for music, picture and text, named after the model. The brief is [docs/model-brief.md](docs/model-brief.md), and each model's own note is in [docs/models/](docs/models/). There are two sets so far:

- **Claude Opus 5.5**: a drop of water under the microscope. A passacaglia, a slide of diatoms and a naturalist's night notebook.
- **Claude Fable 5.2**: a length of handwoven cloth. A loom song, the hanging cloth and the weaver's draft; the file is read row by row, like the cards of a Jacquard loom.

## Getting the file back

| Work | Where the file is | Keep in mind |
| --- | --- | --- |
| Article (TXT) | Linguistic steganography: the file is compressed, then arithmetic coding writes its bits as choices of pattern and word. The article is the file | Change one word and it no longer reads back; line breaks and extra spaces do not matter |
| Stego PNG | Image steganography: in the lowest one or two bits of each pixel's red, green and blue, not as an attachment | The picture grows with the file: 10 MB needs 3345×4181 pixels |
| Stego WAV | Audio steganography: in the lowest one to four bits of the 16-bit samples, below -77 dBFS, not as an attachment | Not offered when the piece is too short to hold the file |

On the page, the buttons "Download stego PNG" and "Download stego WAV" save them. Nothing is encrypted: FileArt is all it takes to get the file back.

Drop any of these on the page and the file comes back; the page says which theme's work it came from. The home page also has a restore box, which goes further: it reads works packed in a ZIP, pictures saved again as BMP or lossless WebP, audio converted to 24-bit, 32-bit, float or FLAC, and articles saved as UTF-16 or GBK.

Two limits:

- Lossy compression (converting to JPEG or MP3, sending through a chat app, running an image optimizer) wipes the lowest bits, and the file is gone. The plain "Download PNG" and "Download WAV" carry no hidden data and cannot be restored.
- An article is read by the version that wrote it. Once a genre's patterns or word lists change, articles from the earlier version no longer read back. PNG and WAV copies do not depend on the version.

The encoding is described in [docs/internals.en.md](docs/internals.en.md#turning-works-back-into-files).

## How large the works are

The size of the music and the picture is set by the work and hardly by the file, so a small file comes out many times larger. The article is the only one that is compressed, and its size depends on how well the file compresses. These are `npm run ratios` on the current version:

| File | Size | WAV (Piano) | Stego PNG (median) | Article (shortest / median) |
| --- | --- | --- | --- | --- |
| A four-line poem | 94 bytes | 9.3 MB, 0:52 | 459 KB | 5.5× / 11× |
| Mandelbrot bitmap | 36 KB | 26 MB, 2:34 | 580 KB | 0.43× / 0.87× |
| Documents in two languages | 30 KB | 24 MB, 2:21 | 551 KB | 2.6× / 5.1× |
| Random data | 64 KB | 28 MB, 2:44 | 711 KB | 6.6× / 13× |
| Half text, half random | 1 MB | 39 MB, 3:51 | 1.49 MB | 3.4× / 6.7× |
| Half text, half random | 10 MB | 79 MB, 7:48 | 10.4 MB | not written |

The article column is the article's size in bytes over the file's, leaving out the themes by models. Every work of every one of these files gave its file back.

## How it works

```
file bytes
  └─ profile (src/core)       the file in up to 256 windows, each blank, sparse, text, regular
  │                           or dense; like neighbours merge, and common formats are detected
  └─ readers (src/authors)    bytes + profile + theme  →  score / picture / article
  └─ rendering (src/render)   synthesizer and recorded instruments → WAV and MIDI; SVG → PNG; text → TXT
```

- **Music** is written as a score first, then played into a WAV by recorded instruments and a synthesizer.
- **Pictures** are drawn as SVG, then turned into PNG.
- **Articles** start by compressing the file (in 16 KB sections, by context mixing). Arithmetic coding then spells the compressed bits out: a genre is a set of sentence patterns and word lists, and the next few bits choose the pattern and the word for each slot, with shorter patterns and words more likely. Reading recognises the pattern and words of each sentence and has the bits again. No word in a list is the beginning of another, so nothing can be misread.

Every decision uses whole numbers or floating-point steps with one defined result, never `Math.random`, `Math.sin` or anything else that differs between engines. That is why the works are identical in every browser.

More detail (the encoding, the rules readers follow, how to add a theme, what has been checked) is in [docs/internals.en.md](docs/internals.en.md).

## Development

Node.js 24 or later.

```sh
npm ci
npm run dev        # local development server
npm test           # unit tests
npm run build      # type check and build into dist/
```

The other commands:

```sh
npx playwright install chromium   # once, before the commands below
npm run e2e                       # check the build in dist/ with Chromium
npm run samples -- --out samples-out some-file    # export every work of a file from the command line
npm run perf                      # time every theme on a 10 MB file
npm run ratios                    # size of every work beside its file, and whether the file comes back
npm run readme                    # make the pictures on this page again
```

The build uses relative paths, so `dist/` can be served from any path on any static host. Deploying to GitHub Pages is described in [docs/internals.en.md](docs/internals.en.md#deployment).

The current version passes 3,340 unit tests and 287 browser checks.

## Contributing

- A new or better built-in theme: music lives in `src/authors/fileart/music/styles/`, pictures in `image/styles/`, genres in `text/genres/`, each registered in the `index.ts` one level up. Themes should not overlap: each is one style or genre of its own.
- A port of an open-source project: add a reader in `src/authors/opensource/` and name its source and license.
- A model's own themes: give the model [docs/model-brief.md](docs/model-brief.md).

The rules readers follow and the steps in full are in [docs/internals.en.md](docs/internals.en.md#extending).

## Credits and license

The code is under the MIT license.

Instrument recordings keep their own licenses; sources and processing are in [public/samples/CREDITS.md](public/samples/CREDITS.md):

- Piano: Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0
- Strings and woodwinds: VSCO 2 Community Edition by Versilian Studios, CC0
- Harpsichord, harp and marimba: VCSL by Versilian Studios, CC0
- Guitar: FreePats Spanish Classical Guitar, CC0

Ported open-source code keeps its license: Jdenticon and Fractal-Hash are MIT, OpenSSH randomart is BSD-2-Clause. Notices are at the top of each source file and in [docs/opensource.md](docs/opensource.md).
