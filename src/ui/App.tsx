import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Cancelled, Session } from '../app/client.ts';
import { flacToWav, isFlac } from '../app/flac.ts';
import { type FileSummary, MAX_BYTES, MAX_RESTORE_BYTES, NOT_A_WORK, TOO_LARGE } from '../app/protocol.ts';
import { type Theme, themes } from '../authors/catalog.ts';
import { FILEART_ID, FILEART_VERSION } from '../authors/fileart/about.ts';
import type { Lang, Medium } from '../core/types.ts';
import type { Sample } from '../samples.ts';
import { FileCard } from './FileCard.tsx';
import { Gallery } from './Gallery.tsx';
import { STRINGS, type Strings, count, formatSize, lang as language, setLang, useT } from './i18n.ts';
import { ImageView } from './ImageView.tsx';
import { MARK } from './mark.ts';
import { MusicView } from './MusicView.tsx';
import { TextView } from './TextView.tsx';
import { ThemePicker, themeKey } from './ThemePicker.tsx';
import { Store, stem } from './util.ts';

export const REPO_URL = 'https://github.com/AutumnSonsweet/FileArt';

const MEDIA: readonly Medium[] = ['music', 'image', 'text'];

interface Current {
  name: string;
  session: Session;
  summary: FileSummary | null;
}

/** Why a file given to the restore box held nothing, from the extension its format usually has. */
function notWork(t: Strings, name: string, ext: string): string {
  const say = t.notWork;
  if (['jpg', 'heic', 'webp', 'gif'].includes(ext)) return say.lossyImage(name);
  if (['mp3', 'ogg', 'mp4'].includes(ext)) return say.lossyAudio(name);
  if (['png', 'bmp', 'ico'].includes(ext)) return say.image(name);
  if (['wav', 'flac'].includes(ext)) return say.audio(name);
  if (ext === 'zip') return say.zip(name);
  if (['txt', 'json', 'html', 'sh'].includes(ext)) return say.text(name);
  return say.other(name);
}

/** Themes shown for the interface language: those written in it, or in no language in particular. */
const forLang = (list: readonly Theme[], lang: Lang) => list.filter((th) => !th.style.lang || th.style.lang === lang);

export function App() {
  const { lang, t } = useT();
  const [current, setCurrent] = useState<Current | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  // A drag held over the restore box, which then takes the drop.
  const [overRestore, setOverRestore] = useState(false);
  const [tab, setTab] = useState<Medium>('music');
  // The chosen theme per medium, as `author/style`; empty means the first one shown.
  const [chosen, setChosen] = useState<Record<Medium, string>>({ music: '', image: '', text: '' });
  const playhead = useMemo(() => new Store<number | null>(null), []);
  const picker = useRef<HTMLInputElement>(null);
  // Whether the file picker was opened from the restore box.
  const picking = useRef(false);
  // How many elements a drag is inside; shared by the window and the restore box.
  const depth = useRef(0);
  // Counts calls to open, so one that finishes late does not replace a newer file.
  const opened = useRef(0);

  useEffect(() => {
    document.documentElement.lang = t.htmlLang;
    document.title = t.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.description);
  }, [t]);

  // The notice may be about a file in the other language; drop it rather than mix languages.
  useEffect(() => setNotice(null), [lang]);

  /** Open a file to make works from; with `restore`, only to read a work back into its file. */
  const open = async (file: Blob, name: string, restore = false) => {
    // Messages are built when they happen, in the language of that moment.
    const now = () => STRINGS[language.get()];
    const turn = ++opened.current;
    /** Say the file is over a limit: the one for files, or the larger one for works. */
    const tooBig = (limit = MAX_BYTES) => {
      const t = now();
      const [size, max] = [formatSize(file.size, t), formatSize(limit, t)];
      // Just over the limit, both round to the same figure; give the bytes too.
      const shown = size === max ? t.sizeWithBytes(size, count(file.size)) : size;
      setNotice(limit === MAX_BYTES ? t.tooBig(name, shown, max) : t.tooBigWork(name, shown, max));
    };
    if (file.size > MAX_RESTORE_BYTES) return tooBig(MAX_RESTORE_BYTES);
    if (restore) {
      // A WAV saved again as FLAC: the browser decodes it here, as workers cannot.
      try {
        if (isFlac(new Uint8Array(await file.slice(0, 4).arrayBuffer()))) file = (await flacToWav(file)) ?? file;
      } catch (err) {
        if (turn === opened.current) setNotice(now().readFailed(err instanceof Error ? err.message : String(err)));
        return;
      }
      // Another file was opened while this one was decoding.
      if (turn !== opened.current) return;
    }
    setNotice(null);
    const session = new Session(file, restore);
    setCurrent((prev) => {
      prev?.session.close();
      return { name, session, summary: null };
    });
    session.summary.then(
      (summary) => {
        const shown = summary.restored ? `${stem(name)}-restored${summary.format.ext ? `.${summary.format.ext}` : ''}` : name;
        setCurrent((c) => (c?.session === session ? { ...c, name: shown, summary } : c));
        scrollTo({ top: 0 });
      },
      (err: unknown) => {
        session.close();
        setCurrent((c) => (c?.session === session ? null : c));
        // Closed because another file was opened or the page went home: nothing to report.
        if (err instanceof Cancelled || turn !== opened.current) return;
        const message = err instanceof Error ? err.message : String(err);
        if (message === TOO_LARGE) tooBig();
        else if (message.startsWith(`${NOT_A_WORK}:`)) setNotice(notWork(now(), name, message.slice(NOT_A_WORK.length + 1)));
        else setNotice(now().readFailed(message));
      },
    );
  };

  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current++;
      setDragging(true);
    };
    const leave = () => {
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) {
        setDragging(false);
        setOverRestore(false);
      }
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      setOverRestore(false);
      const file = e.dataTransfer?.files[0];
      if (file) open(file, file.name);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

  const pick = (restore: boolean) => {
    picking.current = restore;
    picker.current?.click();
  };
  const choose = () => pick(false);
  const chooseWork = () => pick(true);
  // The restore box takes drops itself, before the window's handler would open them as files.
  const restoreDrop = {
    onDragEnter: () => setOverRestore(true),
    onDragLeave: (e: DragEvent) => {
      if (!(e.currentTarget as Element).contains(e.relatedTarget as Node | null)) setOverRestore(false);
    },
    onDrop: (e: DragEvent) => {
      const file = e.dataTransfer?.files[0];
      if (!file) return;
      e.preventDefault();
      e.stopPropagation();
      // The window's own drop handler will not see this drop.
      depth.current = 0;
      setDragging(false);
      setOverRestore(false);
      open(file, file.name, true);
    },
  };
  const openSample = (s: Sample, imageStyle?: string) => {
    if (imageStyle) setChosen((c) => ({ ...c, image: `${FILEART_ID}/${imageStyle}` }));
    open(new Blob([s.bytes() as Uint8Array<ArrayBuffer>]), s.name);
  };
  const reset = () => {
    opened.current++;
    current?.session.close();
    setCurrent(null);
    setNotice(null);
  };
  const shown = current?.summary ? forLang(themes(current.summary.catalog, tab), lang) : [];
  const theme = shown.find((th) => themeKey(th) === chosen[tab]) ?? shown[0];
  const [author, style] = theme ? [theme.author.id, theme.style.id] : ['', ''];
  const fileStem = current ? stem(current.name) : 'file';

  return (
    <div class={`app${dragging ? ' dragging' : ''}`}>
      <header class="top">
        <a
          class="brand"
          href="./"
          onClick={(e) => {
            e.preventDefault();
            reset();
          }}
        >
          <span class="mark" dangerouslySetInnerHTML={{ __html: MARK }} />
          FileArt
        </a>
        <nav class="nav">
          <button type="button" class="quiet" lang={lang === 'zh' ? 'en' : 'zh-CN'} onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>
            {t.other}
          </button>
          <a class="quiet" href={REPO_URL} target="_blank" rel="noreferrer">
            {t.source}
          </a>
        </nav>
      </header>

      <input
        ref={picker}
        type="file"
        hidden
        onChange={(e) => {
          const input = e.currentTarget as HTMLInputElement;
          const file = input.files?.[0];
          if (file) open(file, file.name, picking.current);
          picking.current = false;
          input.value = '';
        }}
      />

      <main>
        {!current && (
          <>
            <section class="intro">
              <h1>{t.heading}</h1>
              <div class="drop" onClick={(e) => !(e.target as Element).closest('.pick') && choose()}>
                <svg class="drop-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
                </svg>
                <button type="button" class="pick" onClick={choose}>
                  {t.choose}
                </button>
                <span class="drop-hint">{t.dropHint}</span>
                <span class="drop-limit">{t.dropLimit(formatSize(MAX_BYTES, t))}</span>
              </div>
              <div class={`restore-box${overRestore ? ' over' : ''}`} onClick={(e) => !(e.target as Element).closest('.pick') && chooseWork()} {...restoreDrop}>
                <div class="restore-text">
                  <strong>{t.restoreTitle}</strong>
                  <span>{t.restoreHint}</span>
                </div>
                <button type="button" class="pick secondary" onClick={chooseWork}>
                  {t.restoreChoose}
                </button>
              </div>
              {notice && (
                <p class="notice" role="alert">
                  {notice}
                </p>
              )}
            </section>
            <section class="examples">
              <h2>{t.examples}</h2>
              <Gallery onOpen={openSample} />
            </section>
          </>
        )}

        {notice && current && (
          <p class="notice" role="alert">
            {notice}
          </p>
        )}

        {current && !current.summary && <p class="loading">{t.reading(current.name)}</p>}

        {current?.summary && (
          <>
            <FileCard name={current.name} summary={current.summary} playhead={playhead} onReplace={choose} />
            <section class="works">
              <div class="works-head">
                <div class="tabs" role="tablist" aria-label={t.works}>
                  {MEDIA.map((m) => (
                    <button key={m} type="button" role="tab" aria-selected={tab === m} onClick={() => setTab(m)}>
                      {t.media[m]}
                    </button>
                  ))}
                </div>
              </div>
              {theme && <ThemePicker label={t.style} themes={shown} value={themeKey(theme)} onChange={(key) => setChosen({ ...chosen, [tab]: key })} />}
              <div role="tabpanel" class="panel">
                {tab === 'music' && <MusicView session={current.session} author={author} style={style} stem={fileStem} playhead={playhead} />}
                {tab === 'image' && <ImageView session={current.session} author={author} style={style} stem={fileStem} />}
                {tab === 'text' && <TextView session={current.session} author={author} style={style} stem={fileStem} />}
              </div>
            </section>
          </>
        )}
      </main>

      <footer class="foot">
        <span>{t.footer(FILEART_VERSION)}</span>
        <span class="foot-links">
          <a class="quiet" href={`${REPO_URL}/blob/main/public/samples/CREDITS.md`} target="_blank" rel="noreferrer">
            {t.credits}
          </a>
          <a class="quiet" href={REPO_URL} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </span>
      </footer>

      {/* On the home page the two boxes show where a drop goes; over a file, a drop opens a new one. */}
      {dragging && current && (
        <div class="dropping" aria-hidden="true">
          <span>{t.dropping}</span>
        </div>
      )}
    </div>
  );
}
