import { useEffect, useState } from 'preact/hooks';
import type { Thumb, ThumbRequest } from '../app/gallery.ts';
import type { Artwork, Localized } from '../core/types.ts';
import { CLASSICS, type Sample } from '../samples.ts';
import { formatSize, useT } from './i18n.ts';

interface Shown {
  url: string;
  size: number;
  format: Localized;
  style: string;
  pixelated: boolean;
}

/** Pictures already drawn this visit; they stay valid until the page closes. */
const drawn = new Map<string, Shown>();

/**
 * The picture style for each card, picked so no two cards share one and each file suits its
 * style. Unlisted samples take the styles in turn.
 */
const PICTURE: Readonly<Record<string, string>> = {
  poem: 'papercut',
  dao: 'glass',
  sonnet: 'stars',
  hello: 'circuit',
  mandelbrot: 'kaleido',
  spacer: 'rings',
  ode: 'memphis',
  a440: 'ridges',
  pi: 'flow',
};
const PAIRED = Object.values(PICTURE);
const styleOf = (id: string, i: number) => PICTURE[id] ?? PAIRED[i % PAIRED.length];

async function pictureUrl(art: Artwork): Promise<string> {
  if (art.kind === 'svg') return URL.createObjectURL(new Blob([art.svg], { type: 'image/svg+xml' }));
  const canvas = document.createElement('canvas');
  canvas.width = art.width;
  canvas.height = art.height;
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(art.pixels), art.width, art.height), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob ? URL.createObjectURL(blob) : '';
}

/** Every example's picture, drawn once per visit in a worker; re-renders as each one arrives. */
function useThumbs(): ReadonlyMap<string, Shown> {
  const [, setCount] = useState(drawn.size);

  useEffect(() => {
    const missing: ThumbRequest = CLASSICS.flatMap((s, i) => (drawn.has(s.id) ? [] : [{ id: s.id, style: styleOf(s.id, i) }]));
    if (!missing.length) return;
    const worker = new Worker(new URL('../app/gallery.ts', import.meta.url), { type: 'module' });
    let live = true;
    worker.onmessage = async ({ data }: MessageEvent<Thumb>) => {
      const url = await pictureUrl(data.artwork);
      drawn.set(data.id, { url, size: data.size, format: data.format, style: data.style, pixelated: data.artwork.kind === 'raster' });
      if (live) setCount(drawn.size);
      if (drawn.size === CLASSICS.length) worker.terminate();
    };
    worker.postMessage(missing);
    return () => {
      live = false;
      worker.terminate();
    };
  }, []);

  return drawn;
}

type Open = (sample: Sample, imageStyle: string) => void;

function Thumbnail({ shown }: { shown: Shown | undefined }) {
  return (
    <span class="thumb">
      {shown?.url && <img src={shown.url} alt="" class={shown.pixelated ? 'pixelated' : shown.style === 'woodcut' ? 'plate' : ''} />}
    </span>
  );
}

/** Example files as cards with pictures. */
export function Gallery({ onOpen }: { onOpen: Open }) {
  const { t, pick } = useT();
  const thumbs = useThumbs();
  return (
    <div class="gallery">
      {CLASSICS.map((s, i) => {
        const shown = thumbs.get(s.id);
        return (
          <button key={s.id} type="button" class="card" onClick={() => onOpen(s, shown?.style ?? styleOf(s.id, i))}>
            <Thumbnail shown={shown} />
            <span class="card-text">
              <strong>{s.name}</strong>
              <span>{pick(s.note)}</span>
              <span class="card-meta">{shown ? `${formatSize(shown.size, t)}${t.comma}${pick(shown.format)}` : ' '}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
