import { useEffect, useState } from 'preact/hooks';
import type { Session } from '../app/client.ts';
import { packedFile, picturePng, seal } from '../app/embed.ts';
import type { Artwork } from '../core/types.ts';
import { Failed, Pending } from './Status.tsx';
import { useT } from './i18n.ts';
import { download, useWork } from './util.ts';

interface Props {
  session: Session;
  author: string;
  style: string;
  stem: string;
}

export function ImageView({ session, author, style, stem }: Props) {
  const { t } = useT();
  const { work, progress, error } = useWork(session, { medium: 'image', author, style });
  if (error) return <Failed message={error} />;
  if (work?.medium !== 'image') return <Pending label={t.drawing} progress={progress} />;
  return <Picture key={`${author}/${style}`} artwork={work.artwork} name={`${stem}-${style}`} session={session} theme={`${author}/${style}`} />;
}

/** An SVG drawn at width × height over white, so every pixel is opaque, as RGBA. */
async function drawSvg(svg: string, svgUrl: string | null, width: number, height: number): Promise<Uint8ClampedArray> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = new Image();
  img.src = svgUrl ?? URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await img.decode();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  if (!svgUrl) URL.revokeObjectURL(img.src);
  return ctx.getImageData(0, 0, width, height).data;
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png'));
}

/** The artwork as a PNG at its display size; pixel art is scaled up without smoothing. */
async function toPng(art: Artwork, svgUrl: string | null): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  if (art.kind === 'svg') {
    canvas.width = art.width;
    canvas.height = art.height;
    const img = new Image();
    img.src = svgUrl ?? URL.createObjectURL(new Blob([art.svg], { type: 'image/svg+xml' }));
    await img.decode();
    ctx.drawImage(img, 0, 0, art.width, art.height);
    if (!svgUrl) URL.revokeObjectURL(img.src);
  } else {
    const small = document.createElement('canvas');
    small.width = art.width;
    small.height = art.height;
    small.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(art.pixels), art.width, art.height), 0, 0);
    canvas.width = art.width * art.scale;
    canvas.height = art.height * art.scale;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  }
  return canvasBlob(canvas);
}

function Picture({ artwork, name, session, theme }: { artwork: Artwork; name: string; session: Session; theme: string }) {
  const { t } = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    let made = '';
    const blob = artwork.kind === 'svg' ? Promise.resolve(new Blob([artwork.svg], { type: 'image/svg+xml' })) : toPng(artwork, null);
    void blob.then((b) => {
      if (!live) return;
      made = URL.createObjectURL(b);
      setUrl(made);
    });
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [artwork]);

  // The picture as it is, at its own size.
  const savePng = async () => download(await toPng(artwork, url), 'image/png', `${name}.png`);
  // A copy carrying the file in the low bits of its pixels, to be read back in the restore box.
  const saveCarrier = async () => {
    setSaving(true);
    try {
      const payload = seal(await packedFile(session), theme);
      const { png } = await picturePng(artwork, payload, (w, h) => drawSvg(artwork.kind === 'svg' ? artwork.svg : '', url, w, h));
      download(png as Uint8Array<ArrayBuffer>, 'image/png', `${name}-${t.carrierName}.png`);
    } finally {
      setSaving(false);
    }
  };

  const width = artwork.kind === 'svg' ? artwork.width : artwork.width * artwork.scale;
  const height = artwork.kind === 'svg' ? artwork.height : artwork.height * artwork.scale;

  return (
    <div class="image">
      <div class="frame" style={{ aspectRatio: `${width} / ${height}` }}>
        {url && <img src={url} width={width} height={height} alt={t.pictureAlt} class={artwork.kind === 'raster' ? 'pixelated' : ''} />}
      </div>
      <p class="decodes">{t.imageDecodes}</p>
      <div class="below">
        <p class="specs">
          <span>
            {width} × {height}
          </span>
        </p>
        <div class="actions">
          <button type="button" disabled={!url} onClick={savePng}>
            {t.savePng}
          </button>
          {artwork.kind === 'svg' && (
            <button type="button" onClick={() => download(artwork.svg, 'image/svg+xml', `${name}.svg`)}>
              {t.saveSvg}
            </button>
          )}
          <button type="button" disabled={!url || saving} onClick={saveCarrier}>
            {saving ? t.preparing : t.saveCarrierPng}
          </button>
        </div>
      </div>
    </div>
  );
}
