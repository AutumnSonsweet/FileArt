/**
 * Makes the pictures the READMEs show, from the built-in sample files and the current code, so
 * they can be made again whenever a theme changes.
 *
 *   npm run build && node scripts/readme.ts [--out docs/images]
 *
 * For each language (zh, en):
 *   screen-picture-<lang>.png   the page with a sample open on the picture tab
 *   screen-music-<lang>.png     the same on the music tab
 *   styles-<lang>.jpg           one file in every built-in picture style
 *   files-<lang>.jpg            eight files in four styles
 *   edit-<lang>.jpg             a file of zeros beside the same file with one byte changed
 *
 * The page is served from dist/ by a preview server of this script's own; sheets are laid out
 * as HTML and photographed by the Chromium that Playwright installs.
 */

import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { type Page, chromium } from 'playwright';
import { fileart } from '../src/authors/fileart/index.ts';
import { profileFile } from '../src/core/profile.ts';
import type { Lang } from '../src/core/types.ts';
import { SAMPLES } from '../src/samples.ts';
import { STRINGS } from '../src/ui/i18n.ts';

const args = process.argv.slice(2);
const at = args.indexOf('--out');
const out = at >= 0 ? args[at + 1] : 'docs/images';
mkdirSync(out, { recursive: true });

const LANGS: Lang[] = ['zh', 'en'];
const PORT = 4199;
const sample = (id: string) => SAMPLES.find((s) => s.id === id)!;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** One picture as an <img> the sheet can lay out. */
function tile(id: string, style: string, width: number): string {
  const bytes = sample(id).bytes();
  const art = fileart.image!.read({ bytes, profile: profileFile(bytes), style });
  if (art.kind !== 'svg') throw new Error(`${style} is not an SVG`);
  const height = Math.round((width * art.height) / art.width);
  return `<img width="${width}" height="${height}" src="data:image/svg+xml;base64,${Buffer.from(art.svg).toString('base64')}">`;
}

const CSS = `
body { margin: 0; background: #fff; font: 14px/1.4 system-ui, "Segoe UI", "Microsoft YaHei", sans-serif; color: #222; }
main { display: inline-block; padding: 16px; }
table { border-collapse: separate; border-spacing: 10px 8px; }
td, th { padding: 0; text-align: center; font-weight: 400; vertical-align: top; }
th.row { text-align: right; vertical-align: middle; padding-right: 6px; white-space: nowrap; }
img { display: block; border-radius: 3px; }
.cap { padding-top: 5px; color: #444; }
`;

async function sheet(page: Page, name: string, body: string): Promise<void> {
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${CSS}</style><main>${body}</main>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await page.locator('main').screenshot({ path: join(out, name), type: 'jpeg', quality: 86 });
  console.log(name);
}

const STYLES = fileart.image!.styles;
const styleName = (id: string, lang: Lang) => STYLES.find((s) => s.id === id)!.name[lang];

/** One file in every built-in style, in two rows. */
function stylesSheet(lang: Lang, file: string): string {
  const half = Math.ceil(STYLES.length / 2);
  const row = (from: number) => `<tr>${STYLES.slice(from, from + half)
    .map((s) => `<td>${tile(file, s.id, 220)}<div class="cap">${esc(s.name[lang])}</div></td>`)
    .join('')}</tr>`;
  return `<table>${row(0)}${row(half)}</table>`;
}

/** Several files across, a few styles down. */
function filesSheet(lang: Lang, files: string[], styles: string[]): string {
  const head = `<tr><th></th>${files.map((f) => `<th class="cap">${esc(sample(f).name)}</th>`).join('')}</tr>`;
  const rows = styles.map((st) => `<tr><th class="row">${esc(styleName(st, lang))}</th>${files.map((f) => `<td>${tile(f, st, 170)}</td>`).join('')}</tr>`);
  return `<table>${head}${rows.join('')}</table>`;
}

/** A file of zeros and the same file with its middle byte changed, in a few styles. */
function editSheet(lang: Lang, styles: string[]): string {
  const label = { zh: ['4,096 个零', '正中间改一个字节'], en: ['4,096 zeros', 'the middle byte changed'] }[lang];
  const head = `<tr><th></th>${styles.map((st) => `<th class="cap">${esc(styleName(st, lang))}</th>`).join('')}</tr>`;
  const row = (id: string, text: string) => `<tr><th class="row">${esc(text)}</th>${styles.map((st) => `<td>${tile(id, st, 200)}</td>`).join('')}</tr>`;
  return `<table>${head}${row('zeros', label[0])}${row('one', label[1])}</table>`;
}

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: ['ignore', 'ignore', 'pipe'] });
const browser = await chromium.launch();
try {
  const url = `http://localhost:${PORT}/`;
  for (let i = 0; ; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    if (i > 100) throw new Error('the preview server did not start; run npm run build first');
    await new Promise((r) => setTimeout(r, 100));
  }

  for (const lang of LANGS) {
    const t = STRINGS[lang];
    const context = await browser.newContext({ viewport: { width: 1000, height: 1300 }, colorScheme: 'light', locale: lang === 'zh' ? 'zh-CN' : 'en-US' });
    const page = await context.newPage();
    await page.goto(lang === 'en' ? `${url}en/` : url);
    const file = sample('mandelbrot');
    await page.locator('input[type=file]').first().setInputFiles({ name: file.name, mimeType: 'application/octet-stream', buffer: Buffer.from(file.bytes()) });
    await page.locator('.file-name').waitFor();

    await page.getByRole('tab', { name: t.media.image }).click();
    await page.locator('.frame img').waitFor({ timeout: 120_000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(out, `screen-picture-${lang}.png`) });

    await page.getByRole('tab', { name: t.media.music }).click();
    await page.locator('.roll').waitFor({ timeout: 120_000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(out, `screen-music-${lang}.png`) });

    console.log(`screens ${lang}`);

    await sheet(page, `styles-${lang}.jpg`, stylesSheet(lang, 'mandelbrot'));
    await sheet(page, `files-${lang}.jpg`, filesSheet(lang, ['poem', 'sonnet', 'hello', 'mandelbrot', 'ode', 'a440', 'pi', 'zip'], ['flow', 'contour', 'rings', 'circuit']));
    await sheet(page, `edit-${lang}.jpg`, editSheet(lang, ['contour', 'stars', 'woodcut', 'circuit']));
    await context.close();
  }
} finally {
  await browser.close();
  server.kill();
}
