# Open-source themes

FileArt's page shows these themes under "Open source", next to its own. They let you compare what other projects make of the same file. The code is in `src/authors/opensource/`, the tests are in `tests/opensource.test.ts`, and each style's credit names its source.

A port translates the original's code. A reimplementation rebuilds the idea from its description and observed behaviour, because the original has no license. The credit's license field is empty for a reimplementation.

Every theme is a pure function of the file's bytes. Where an original uses `Math.sin`, `Math.cos`, `Math.log2` or `Math.pow`, the port uses FileArt's deterministic versions from `src/core/dmath.ts` or exact constants, so output is identical in every browser and in Node. The places are listed per theme below.

## Pictures

### Jdenticon

- Upstream: https://github.com/dmester/jdenticon, npm package `jdenticon` 3.3.0, pinned in package.json.
- License: MIT, Copyright (c) 2014-2024 Daniel Mester Pirttijärvi.
- Ported: used as is. The package's `toSvg()` draws the icon.
- Input: the file's SHA-256 in hex. Jdenticon takes a hex string of 11 or more characters as a ready-made hash, so the icon is that of `sha256sum file`. The research comparison drew its icons the same way.
- Changes: none. The icon is 512 pixels square, and an explicit empty configuration keeps a page-wide `jdenticon_config` from changing it. Jdenticon uses no trigonometry.

### Fractal-Hash

- Upstream: https://github.com/tyrenker/fractal-hash, commit abbf4ea.
- License: MIT, Copyright (c) 2026 Fractal-Hash Contributors.
- Ported: `src/core/parameter-extractor.ts`, `src/color/palette-generator.ts`, `src/color/gradients.ts`, `src/utils/symmetry.ts` and the four renderers in `src/fractals/` (Julia, Sierpinski, L-system and dragon; "koch" draws the dragon and "flame" the Julia set, as upstream does). The picture is the core render that upstream's PNG renderer and CLI write.
- Input: the file's SHA-256. Upstream's normalizer decodes a 64-character hex string to its 32 bytes, so this is the picture of `fractal-hash $(sha256sum file)`.
- Fidelity: at 256 pixels the port reproduces upstream's `examples/gallery/compare-v1.0.0.png` (a Julia set) and `compare-v1.0.1.png` (an L-system) pixel for pixel. The test suite checks both.
- Determinism: `Math.cos` and `Math.sin` became `dcos` and `dsin` in the Julia rotation, the symmetry rotations, the Sierpinski vertices, the dragon's steps and the L-system turtle. `Math.log2` in the Julia smooth colouring became `dlog2`.
- Changes:
  - The picture is 512 pixels square. Upstream defaults to 256, and its demo downloads 512.
  - The symmetry rotations are worked out once per angle rather than once per point. The values are the same.
  - The Julia symmetry pass leaves some pixels unwritten, and upstream's PNG keeps them transparent. Here they take upstream's background colour: #0a0a0a when byte 20 is over 127, else #fafafa.
  - Upstream's Sierpinski random number can equal exactly 1.0 once in 2^32 draws, which loses the point. The port clamps it.
  - The browser demo's vignette and blur glow are canvas-only effects and are not part of the PNG output, so they are left out.

### Bin2PNG

- Upstream: https://github.com/iagustsson/bin2png, commit e14432a.
- License: none. The repository has no license file, so the idea is reimplemented and none of its code is used.
- Idea: three bytes become the red, green and blue of one pixel, filling rows left to right and top to bottom.
- Changes:
  - Bin2PNG makes rows 32,768 pixels wide. Here the picture is as near square as the pixel count allows, so a 10 MB file gives 1870 by 1870 pixels.
  - Bin2PNG marks unused pixels with alpha 0, and a final pixel holding one or two bytes with alpha 0xFD or 0xFE. FileArt pictures are opaque, so unused pixels show a light checkerboard, and the leftover bytes fill red and then green.
  - A small picture is scaled up with square pixels to about 512 pixels across.
  - Nothing is capped. 10 MB takes about 30 ms.

### binvis

- Upstream: Aldo Cortesi's article https://corte.si/posts/visualisation/binvis/ and the `binvis` script in https://github.com/cortesi/scurve.
- License: none for the code behind the article. The Python scurve with `binvis` (last seen at commit ddc9783, 2013) has no license file and no license field in setup.py. The repository has since been rewritten in Rust, and that version declares MIT in Cargo.toml but has no `binvis`. The idea is therefore reimplemented.
- Idea, as in binvis's defaults (`-c class -m hilbert -t unrolled -s 256`):
  - The picture is 256 by 1024: four 256 by 256 Hilbert curves stacked top to bottom.
  - Each curve starts at its top left corner and ends at its bottom left, so the four join into one path. This is scurve's orientation.
  - Point i shows the byte at floor(i × size / 262,144). A large file is sampled and a small one is stretched, exactly as binvis does.
  - Colours by byte class: 0x00 black, 0xFF white, printable ASCII (Python's `string.printable`) blue (55, 126, 184), everything else red (228, 26, 28).
- The Hilbert curve is the usual construction mirrored in its diagonal, which gives scurve's orientation. This was checked by hand against scurve's algorithm for orders 1 and 2.
- Changes: shown at twice the size with square pixels. An empty file gives a plain grey picture, where binvis fails with an index error.

### OpenSSH randomart

- Upstream: `fingerprint_randomart()` in https://github.com/openssh/openssh-portable/blob/master/sshkey.c.
- License: BSD-2-Clause, Copyright (c) 2000, 2001 Markus Friedl, (c) 2008 Alexander von Gernler, (c) 2010, 2011 Damien Miller. The full notice is at the end of this page and at the top of `randomart.ts`.
- Ported: the "drunken bishop" walk on a 17 by 9 field, the character ramp ` .o+=*BOX@%&#/^SE`, the S and E marks, and the framed title and footer, including how they are centred and truncated.
- Input: the file's SHA-256, walked as OpenSSH walks a key's SHA-256 fingerprint. The footer reads `[SHA256]`.
- Fidelity: it reproduces the worked example from Loss, Limmer and von Gernler's paper on the algorithm (MD5 fc:94:b0:...:9f:b7). The test suite checks it.
- Changes:
  - Where OpenSSH's title names the key type and size in bits, this one names the file type (its usual extension in capitals, or FILE) and its size in bits, for example `[ZIP 19200]`.
  - The text is drawn as an SVG picture. Each character is centred in its own cell, so the grid holds whatever monospace font the viewer has. The colours are light grey on near black.

## Music

All three make their sound directly into `Score.audio`, which FileArt's renderer mixes in. The piano roll shows only section labels, file offsets in hex, except for Fractal-Hash, whose notes appear as a silent track.

### Fractal-Hash's sound

- Upstream: `src/audio/sonify.ts` in https://github.com/tyrenker/fractal-hash, commit abbf4ea.
- License: MIT, as above.
- Ported: `sonifyHash()` with its defaults (3 seconds at 44.1 kHz), sample for sample. That covers the scale, root, tempo, eight-note melody, rhythm, waveform, chord tones, envelope, feedback delay and peak normalisation, all from the 32 bytes.
- Input: the file's SHA-256, as for the picture.
- Determinism: `Math.sin` in the tone generator became `dsin`. `Math.pow(2, n / 12)` became a table of 2^(i/12) times an exact power of two.
- Changes: the notes are also listed as a track with zero gain, so the piano roll shows the melody and MIDI export holds it. The key line names the root and scale. FileArt's renderer adds its usual 3-second tail.

### Raw bytes

- Upstream idea: playing a file's bytes as sound. Examples are `cat file > /dev/dsp`, which defaults to unsigned 8-bit mono at 8 kHz, and Audacity's File > Import > Raw Data (https://manual.audacityteam.org/man/file_menu_import.html#raw_data). This is a reimplementation of the idea. No code is involved.
- What it does: every byte is one sample of unsigned 8-bit PCM ((byte − 128) / 128) at 8 kHz, mono.
- Changes:
  - A one-pole DC blocker (y = x − x₁ + 0.995 y₁) keeps a constant fill, such as zeros or 0xFF, silent rather than a held offset. If it overshoots, the result is scaled back within −1..1.
  - Cap: up to 60 seconds (480,000 bytes), the whole file plays. Past that, 60 one-second excerpts taken at even steps through the file play in order, joined with 4 ms fades so the joins do not click. A 10 MB file takes about 70 ms.

### Chiptunomatic (local builds only)

- Upstream: https://github.com/Nauja/chiptunomatic, v0.3.1 (commit a1feb11). It runs the official WebAssembly engine and its loader, from https://nauja.github.io/chiptunomatic/chiptunomatic-wasm/.
- License: AGPL-3.0. FileArt does not publish it.
  - The engine (`chiptunomatic_wasm_bg.wasm`), its loader (`chiptunomatic_wasm.js`) and its LICENSE are copied into `public/local/chiptunomatic/`, which .gitignore excludes.
  - The "Chiptunomatic chip" and "Chiptunomatic lo-fi" styles, which are its `chiptune` and `lofi` modes, exist only when the build sets `VITE_FILEART_LOCAL=1`.
  - The styles are never offered in tests (`MODE` is `test`) or in Node scripts (no `import.meta.env`), which cannot load the engine.
  - The loader is fetched at run time by the music reader's `prepare()`, in the worker, and is never bundled.
- Ported: nothing. The engine is called as the original's own web worker calls it. `createSongMetadataFromStringWithMode(name, length, mode)` comes first, then `IncrementalSynthesizer.consumeBytes()` on 4096-byte chunks. The 16-bit PCM it returns becomes `Score.audio` at 44.1 kHz.
- Changes:
  - Upstream names the song after the file name, and FileArt's readers see only the bytes, so the name given is the file's SHA-256 in hex.
  - The engine refuses an empty file, so 0 bytes give a second of silence.
  - A 300-second guard stops reading. It never triggers in practice, because the engine ends its songs by itself: about 40 to 85 seconds for chip and 60 to 135 seconds for lo-fi, whatever the file size. A 10 MB file takes 0.3 to 4.3 s to render in Node.

Local builds:

```sh
# Git Bash
VITE_FILEART_LOCAL=1 npm run build      # or: VITE_FILEART_LOCAL=1 npm run dev
```

```powershell
# PowerShell
$env:VITE_FILEART_LOCAL = '1'; npm run build; Remove-Item Env:VITE_FILEART_LOCAL
```

Vite copies everything in `public/` into the build. `vite.config.ts` deletes `dist/local/` again after every build without the flag, so only a local build carries the engine.

## Not included

- **cheapbin** (https://github.com/marioballano/cheapbin) is C code with no license file. It was left out.

## Notices

The BSD license of OpenSSH's sshkey.c asks that binary redistributions reproduce its notice in their documentation:

```
Copyright (c) 2000, 2001 Markus Friedl.  All rights reserved.
Copyright (c) 2008 Alexander von Gernler.  All rights reserved.
Copyright (c) 2010,2011 Damien Miller.  All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:
1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE AUTHOR ``AS IS'' AND ANY EXPRESS OR
IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES
OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED.
IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY DIRECT, INDIRECT,
INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT
NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF
THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

The MIT notices of Jdenticon and Fractal-Hash, and the BSD notice above, are written as `/*! ... */` comments at the top of `jdenticon.ts`, `fractal-hash.ts`, `fractal-sound.ts` and `randomart.ts`. The production build keeps them in the worker bundles but drops them from the main `index` bundle, which contains the same code. Jdenticon's own header in its package is a plain comment and is dropped everywhere.
