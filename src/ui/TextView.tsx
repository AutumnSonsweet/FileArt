import { useState } from 'preact/hooks';
import type { Session } from '../app/client.ts';
import { MAX_TEXT_BYTES, type TextResult, TOO_LONG } from '../app/protocol.ts';
import { Failed, Pending } from './Status.tsx';
import { count, formatSize, useT } from './i18n.ts';
import { download, useWork } from './util.ts';

interface Props {
  session: Session;
  author: string;
  style: string;
  stem: string;
}

export function TextView({ session, author, style, stem }: Props) {
  const { t } = useT();
  const { work, progress, error } = useWork(session, { medium: 'text', author, style });
  if (error === TOO_LONG) return <p class="aside">{t.textTooLong(formatSize(MAX_TEXT_BYTES, t))}</p>;
  if (error) return <Failed message={error} />;
  if (work?.medium !== 'text') return <Pending label={t.writing} progress={progress} />;
  return <Article key={`${author}/${style}`} work={work} style={style} name={`${stem}-${style}`} />;
}

function Article({ work, style, name }: { work: TextResult; style: string; name: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const { piece } = work;
  const rest = work.paragraphs - piece.paragraphs.length;
  // The write has to start inside the click itself: Safari refuses one that waits for the text
  // first. A ClipboardItem takes the Blob as it is; without it, read the text and then write.
  const copy = () =>
    (typeof ClipboardItem === 'undefined'
      ? work.plain.text().then((text) => navigator.clipboard.writeText(text))
      : navigator.clipboard
          .write([new ClipboardItem({ 'text/plain': work.plain.slice(0, work.plain.size, 'text/plain') })])
          .catch(() => work.plain.text().then((text) => navigator.clipboard.writeText(text)))
    ).then(
        () => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        },
        () => {},
      );
  return (
    <div class="text">
      <article class={`piece genre-${style}`} lang={piece.lang === 'zh' ? 'zh-CN' : 'en'}>
        <h2>{piece.title}</h2>
        {piece.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        {rest > 0 && <p class="more">{t.textMore(count(rest))}</p>}
      </article>
      <p class="decodes">{t.textDecodes}</p>
      <div class="below">
        <p class="specs">
          <span>{t.textStats(count(work.chars), count(work.paragraphs))}</span>
        </p>
        <div class="actions">
          <button type="button" onClick={copy}>
            {copied ? t.copied : t.copyAll}
          </button>
          <button type="button" onClick={() => download(work.plain, 'text/plain;charset=utf-8', `${name}.txt`)}>
            {t.saveTxt}
          </button>
        </div>
      </div>
    </div>
  );
}
