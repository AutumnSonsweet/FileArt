import { useState } from 'preact/hooks';
import type { FileSummary } from '../app/protocol.ts';
import type { Texture } from '../core/types.ts';
import { findTheme } from '../authors/catalog.ts';
import { type Strings, count, formatSize, useT } from './i18n.ts';
import { type Store, download, useStore } from './util.ts';

interface Props {
  name: string;
  summary: FileSummary;
  /** File offset being played, or null. */
  playhead: Store<number | null>;
  onReplace(): void;
}

export function FileCard({ name, summary, playhead, onReplace }: Props) {
  const { t, pick } = useT();
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(summary.sha256).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => {},
    );
  return (
    <section class="file" aria-label={t.file}>
      <div class="file-head">
        <h2 class="file-name" title={name}>
          {name}
        </h2>
        <button type="button" class="link" onClick={onReplace}>
          {t.replace}
        </button>
      </div>
      {summary.restored && <Restored summary={summary} name={name} />}
      <dl class="facts">
        <div>
          <dt>{t.size}</dt>
          <dd>{summary.size < 1024 ? formatSize(summary.size, t) : t.sizeWithBytes(formatSize(summary.size, t), count(summary.size))}</dd>
        </div>
        <div>
          <dt>{t.format}</dt>
          <dd>{pick(summary.format.name)}</dd>
        </div>
        {summary.entries !== null && (
          <div>
            <dt>{t.entries}</dt>
            <dd>{t.entriesValue(summary.entries)}</dd>
          </div>
        )}
        {summary.lines !== null && (
          <div>
            <dt>{t.lines}</dt>
            <dd>{count(summary.lines)}</dd>
          </div>
        )}
        <div>
          <dt>{t.distinct}</dt>
          <dd>{summary.distinct} / 256</dd>
        </div>
        <div class="hash">
          <dt>SHA-256</dt>
          <dd>
            <button type="button" class="mono link" title={t.copyHash} onClick={copy}>
              {copied ? t.copied : `${summary.sha256.slice(0, 12)}…${summary.sha256.slice(-6)}`}
            </button>
          </dd>
        </div>
      </dl>
      <Strip summary={summary} playhead={playhead} t={t} />
    </section>
  );
}

/** Where a restored file came from, and a way to save it. */
function Restored({ summary, name }: { summary: FileSummary; name: string }) {
  const { t, pick } = useT();
  const r = summary.restored!;
  // A picture or WAV names its theme itself, perhaps one this version does not have.
  const theme = findTheme(summary.catalog, r.medium, r.author, r.style);
  const label = theme ? pick(theme.style.name) : r.style;
  const size = formatSize(r.dropped, t);
  const said = r.medium === 'image' ? t.restoredImage(label, size) : r.medium === 'music' ? t.restoredMusic(label, size) : t.restored(label, size);
  return (
    <div class="restored">
      <span>{said}</span>
      <button type="button" class="link" onClick={() => download(r.bytes as Uint8Array<ArrayBuffer>, 'application/octet-stream', name)}>
        {t.saveRestored}
      </button>
    </div>
  );
}

const ORDER: Texture[] = ['void', 'sparse', 'text', 'structured', 'dense'];

/** The file from first byte to last, coloured by how each section reads. */
function Strip({ summary, playhead, t }: { summary: FileSummary; playhead: Store<number | null>; t: Strings }) {
  const at = useStore(playhead);
  const { size, sections } = summary;
  const present = ORDER.filter((t) => sections.some((s) => s.texture === t));
  return (
    <figure class="strip">
      <div class="strip-bar" role="img" aria-label={t.structure(sections.map((s) => t.textures[s.texture]).join(t.list))}>
        {sections.map((s) => (
          <span
            key={s.start}
            class={`t-${s.texture}`}
            style={{ left: `${(s.start / size) * 100}%`, width: `${((s.end - s.start) / size) * 100}%` }}
            title={`${t.textures[s.texture]}${t.comma}${formatSize(s.end - s.start, t)}`}
          />
        ))}
        {at !== null && size > 0 && <i class="strip-head" style={{ left: `${(at / size) * 100}%` }} />}
      </div>
      <figcaption class="legend">
        {present.map((k) => (
          <span key={k}>
            <b class={`t-${k}`} />
            {t.textures[k]}
          </span>
        ))}
        {!present.length && <span>{t.emptyFile}</span>}
      </figcaption>
    </figure>
  );
}
