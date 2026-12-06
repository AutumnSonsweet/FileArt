# Recorded instruments

FileArt plays its recorded instruments from the files in this folder. Each `<instrument>.bin` is
built by `scripts/build-samples.ts` from the free sample libraries below. Every library allows
redistribution in this form; the piano requires attribution, given here.

## What was changed, for every instrument

The recordings were mixed to mono and trimmed at the start. They were tuned to equal temperament
by measuring each note's pitch and resampled to 24 or 28 kHz. Each was then levelled against the
other notes of its velocity layer, and encoded in FileArt's 3- or 4-bit ADPCM
(`src/render/audio/codec.ts`). Struck and plucked notes were cut where they fall silent or after a
few seconds, with a fade. Bowed and blown notes were given a crossfaded loop and played with a
synthetic release. A soft take that swells slowly was started where it reaches about a third of
its steady level.

## Piano: Salamander Grand Piano V3

- Author: Alexander Holm (axeldenstore at gmail dot com)
- Source: https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html, file
  `SalamanderGrandPianoV3+20161209_44khz16bit.tar.xz` (44.1 kHz, 16 velocity layers)
- License: Creative Commons Attribution 3.0, https://creativecommons.org/licenses/by/3.0/
- Changes: 4 of the 16 velocity layers (v4, v8, v11, v14), all 30 notes of each (every minor
  third from A0 to C8). Rings were cut to 1.2 to 3.2 seconds, then the last half second was looped
  with its decay put back as it plays, so long notes keep fading naturally. Below C3 the notes were
  tuned with the offsets in the package's own `SalamanderGrandPianoV3Retuned.sfz`; from C3 up, by
  measuring them. The release and pedal samples are not used.

## Violin, viola, cello, contrabass, strings, flute, clarinet, oboe: VSCO 2 Community Edition

- Author: Versilian Studios LLC. Recorded by Sam Gossner and Simon Dalzell, sample cutting by
  Elan Hickler (Soundemote).
- Source: https://github.com/sgossner/VSCO-2-CE (homepage
  http://vis.versilstudios.net/vsco-community.html)
- License: CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/. The authors
  ask for credit to Versilian Studios and a link to the homepage, and that the samples not be sold
  directly.
- Used:
  - violin: Solo Violin, arco with vibrato, p and f layers
  - viola: Viola Section, sustain with vibrato, 2 layers
  - cello: Cello Section, sustain with vibrato, 2 layers
  - contrabass: Solo Contrabass, sustain with vibrato, 2 layers
  - strings: Violin Section, sustain with vibrato, filled in below its range by the viola and
    cello sections
  - flute: Flute, sustain with vibrato
  - clarinet: Clarinet, long sustain, 2 layers
  - oboe: Oboe, vibrato, 2 layers

## Harpsichord, harp, marimba: Versilian Community Sample Library (VCSL)

- Author: Versilian Studios LLC
- Source: https://github.com/sgossner/VCSL
- License: CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/
- Used:
  - harpsichord: Harpsichord, French, sustains, every other note of the recorded whole tones
  - harp: Concert Harp, the mezzo-forte takes (forte for the lowest string)
  - marimba: Marimba, outrigger, soft and loud hits

## Guitar: Spanish Classical Guitar (FreePats)

- Author: roberto@zenvoid.org for the FreePats project, version 2019-06-18
- Source: https://freepats.zenvoid.org/Guitar/acoustic-guitar.html, file
  `SpanishClassicalGuitar-SFZ-20190618.7z`
- License: CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/
- Used: one take of every third semitone across the range.
