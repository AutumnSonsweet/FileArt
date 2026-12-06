/** Interface language: the strings, the current choice and size formatting. */

import type { Lang, Localized, Texture } from '../core/types.ts';
import { Store, useStore } from './store.ts';

const zh = {
  htmlLang: 'zh-CN',
  other: 'English',
  source: '源代码',
  title: 'FileArt：任意文件转音乐、图片和文章',
  description: '把任意文件转成一首曲子、一幅图和一篇文章，文章还能还原成原文件。文件只在浏览器里处理，不会上传。',
  heading: '任意文件转音乐、图片和文章',
  choose: '选择文件',
  dropHint: '或将文件拖到这里',
  dropLimit: (max: string) => `支持任意格式，最大 ${max}。文件只在浏览器里处理，不会上传。`,
  restoreTitle: '还原文件',
  restoreHint: '支持本站下载的 TXT 文章、隐写 PNG、隐写 WAV，以及 ZIP 压缩包。',
  restoreChoose: '选择作品',
  notWork: {
    lossyImage: (name: string) => `「${name}」是有损压缩过的图片，藏在里面的原文件已经丢失。发到聊天软件、转成 JPEG 或用工具压缩图片都会这样，请用当初下载的 PNG。`,
    lossyAudio: (name: string) => `「${name}」是有损压缩过的音频（比如 MP3），藏在里面的原文件已经丢失。请用当初下载的 WAV。`,
    image: (name: string) => `「${name}」里没有找到原文件。它可能不是在这里下载的，或者被缩放、裁剪、编辑或压缩过。`,
    audio: (name: string) => `「${name}」里没有找到原文件。它可能不是在这里下载的，或者被剪辑、调过音量、重新采样或压缩过。`,
    text: (name: string) => `「${name}」不是在这里写的文章，或者被改动过。文章里哪怕改了一个字，也无法还原。`,
    zip: (name: string) => `压缩包「${name}」里没有找到能还原的文章、图片或音乐。`,
    other: (name: string) => `「${name}」不是在这里下载的文章、图片或音乐，无法还原。`,
  },
  examples: '示例文件',
  tooBig: (name: string, size: string, max: string) => `${name} 有 ${size}，超过了 ${max} 的上限。在这里下载的作品不受这个限制。`,
  tooBigWork: (name: string, size: string, max: string) => `${name} 有 ${size}，超过了 ${max}，这里读不了这么大的作品。`,
  readFailed: (why: string) => `读取失败：${why}`,
  reading: (name: string) => `正在读取 ${name}`,
  dropping: '松开即可打开',
  works: '作品',
  media: { music: '音乐', image: '图像', text: '文字' } as Record<'music' | 'image' | 'text', string>,
  style: '风格',
  groups: { builtin: '内置', project: '开源项目', model: '模型自创' } as Record<'builtin' | 'project' | 'model', string>,
  credit: (name: string, license: string) => (license ? `来自 ${name}（${license} 许可）` : `思路来自 ${name}`),
  textTooLong: (max: string) => `超过 ${max} 的文件写成文章会太长，暂不生成文字。`,
  footer: (version: string) => `版本 ${version}`,
  credits: '乐器采样来源',
  file: '文件',
  replace: '换一个文件',
  size: '大小',
  format: '格式',
  entries: '条目',
  entriesValue: (n: number) => `${n} 个文件`,
  lines: '行数',
  distinct: '字节种类',
  copyHash: '复制完整哈希',
  copied: '已复制',
  structure: (parts: string) => `文件结构：${parts || '空'}`,
  emptyFile: '空文件',
  textures: { void: '空白', sparse: '稀疏', text: '文本', structured: '规整', dense: '密集' } as Record<Texture, string>,
  restored: (genre: string, size: string) => `已从一篇「${genre}」（${size}）还原出原文件。`,
  saveRestored: '下载还原的文件',
  composing: '正在作曲',
  drawing: '正在绘制',
  writing: '正在写',
  failed: (why: string) => `生成失败：${why}`,
  play: '播放',
  pause: '暂停',
  seek: '播放位置',
  synthOnly: '乐器录音没有加载成功，这一次用合成音色代替。重新打开文件可以再试。',
  rollLabel: '钢琴卷帘，点击跳到对应位置',
  saveWav: '下载 WAV',
  saveMidi: '下载 MIDI',
  savePng: '下载 PNG',
  saveSvg: '下载 SVG',
  saveCarrierPng: '下载隐写 PNG',
  saveCarrierWav: '下载隐写 WAV',
  carrierName: '隐写',
  preparing: '正在生成',
  pictureAlt: '由文件画出的图',
  saveTxt: '下载全文 TXT',
  copyAll: '复制全文',
  textStats: (chars: string, paragraphs: string) => `全文 ${chars} 字，${paragraphs} 段`,
  textMore: (n: string) => `还有 ${n} 段，见下载的全文。`,
  textDecodes: '下载的 TXT 可在首页的“还原文件”中还原出原文件。',
  imageDecodes: '隐写 PNG 把原文件编码在像素里，可在首页的“还原文件”中还原。',
  musicDecodes: '隐写 WAV 把原文件编码在采样里，可在首页的“还原文件”中还原。',
  musicNoRoom: (max: string) => `这首曲子最多可隐写 ${max}，小于文件大小，不提供隐写 WAV。可改用隐写 PNG 或文章还原。`,
  restoredImage: (theme: string, size: string) => (theme ? `已从一幅「${theme}」图片（${size}）还原出原文件。` : `已从一幅图片（${size}）还原出原文件。`),
  restoredMusic: (theme: string, size: string) => (theme ? `已从一首「${theme}」曲子（${size}）还原出原文件。` : `已从一首曲子（${size}）还原出原文件。`),
  bytes: (n: string) => `${n} 字节`,
  sizeWithBytes: (size: string, n: string) => `${size}（${n} 字节）`,
  list: '、',
  comma: '，',
};

export type Strings = typeof zh;

const en: Strings = {
  htmlLang: 'en',
  other: '中文',
  source: 'Source',
  title: 'FileArt: convert any file to music, images and text',
  description: 'Convert any file into a tune, a picture and an article. The article converts back into the file. Files stay in your browser and are never uploaded.',
  heading: 'Convert any file to music, images and text',
  choose: 'Choose a file',
  dropHint: 'or drag it here',
  dropLimit: (max: string) => `Any format, up to ${max}. Files stay in your browser and are never uploaded.`,
  restoreTitle: 'Restore a file',
  restoreHint: 'TXT articles, stego PNG and WAV, or a ZIP of them, downloaded here.',
  restoreChoose: 'Choose a work',
  notWork: {
    lossyImage: (name: string) =>
      `${name} has been through lossy compression, which erased the file it carried. Sending a picture through a chat app, converting it to JPEG or running it through an image compressor all do this. Use the PNG you downloaded.`,
    lossyAudio: (name: string) => `${name} is lossy audio, such as MP3, which erased the file it carried. Use the WAV you downloaded.`,
    image: (name: string) => `No file was found in ${name}. It may not have been downloaded here, or it was resized, cropped, edited or compressed.`,
    audio: (name: string) => `No file was found in ${name}. It may not have been downloaded here, or it was trimmed, made louder or softer, resampled or compressed.`,
    text: (name: string) => `${name} is not an article written here, or it was edited. Changing even one word stops it from turning back into the file.`,
    zip: (name: string) => `No article, picture or music to restore was found in ${name}.`,
    other: (name: string) => `${name} is not an article, picture or music downloaded here, so there is nothing to restore.`,
  },
  examples: 'Example files',
  tooBig: (name: string, size: string, max: string) => `${name} is ${size}, over the ${max} limit. Works downloaded here are exempt.`,
  tooBigWork: (name: string, size: string, max: string) => `${name} is ${size}, over ${max}, which is more than a work read back here can be.`,
  readFailed: (why: string) => `Could not read the file: ${why}`,
  reading: (name: string) => `Reading ${name}`,
  dropping: 'Release to open',
  works: 'Works',
  media: { music: 'Music', image: 'Picture', text: 'Text' },
  style: 'Style',
  groups: { builtin: 'Built-in', project: 'Open source', model: 'By models' },
  credit: (name: string, license: string) => (license ? `From ${name} (${license} license)` : `After an idea from ${name}`),
  textTooLong: (max: string) => `Files over ${max} would make an article too long to write.`,
  footer: (version: string) => `Version ${version}`,
  credits: 'Instrument samples',
  file: 'File',
  replace: 'Choose another file',
  size: 'Size',
  format: 'Format',
  entries: 'Entries',
  entriesValue: (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`,
  lines: 'Lines',
  distinct: 'Byte values',
  copyHash: 'Copy the full hash',
  copied: 'Copied',
  structure: (parts: string) => `File structure: ${parts || 'empty'}`,
  emptyFile: 'Empty file',
  textures: { void: 'Blank', sparse: 'Sparse', text: 'Text', structured: 'Regular', dense: 'Dense' },
  restored: (genre: string, size: string) => `Restored from this ${genre} article (${size}).`,
  saveRestored: 'Download the restored file',
  composing: 'Composing',
  drawing: 'Drawing',
  writing: 'Writing',
  failed: (why: string) => `Failed: ${why}`,
  play: 'Play',
  pause: 'Pause',
  seek: 'Playback position',
  synthOnly: 'The instrument recordings did not load, so this time the synthesizer plays instead. Open the file again to retry.',
  rollLabel: 'Piano roll; click to jump there',
  saveWav: 'Download WAV',
  saveMidi: 'Download MIDI',
  savePng: 'Download PNG',
  saveSvg: 'Download SVG',
  saveCarrierPng: 'Download stego PNG',
  saveCarrierWav: 'Download stego WAV',
  carrierName: 'stego',
  preparing: 'Preparing',
  pictureAlt: 'A picture drawn from the file',
  saveTxt: 'Download the full TXT',
  copyAll: 'Copy all',
  textStats: (chars: string, paragraphs: string) => `${chars} characters in ${paragraphs} paragraphs`,
  textMore: (n: string) => `${n} more paragraphs in the download.`,
  textDecodes: 'The downloaded TXT can be restored to the original file in "Restore a file" on the home page.',
  imageDecodes: 'A stego PNG has the original file encoded in its pixels and can be restored in "Restore a file" on the home page.',
  musicDecodes: 'A stego WAV has the original file encoded in its samples and can be restored in "Restore a file" on the home page.',
  musicNoRoom: (max: string) => `This piece can hide at most ${max}, less than this file, so no stego WAV is offered. Use a stego PNG or the article instead.`,
  restoredImage: (theme: string, size: string) => (theme ? `Restored from this ${theme} picture (${size}).` : `Restored from this picture (${size}).`),
  restoredMusic: (theme: string, size: string) => (theme ? `Restored from this ${theme} piece (${size}).` : `Restored from this piece of music (${size}).`),
  bytes: (n: string) => `${n} bytes`,
  sizeWithBytes: (size: string, n: string) => `${size} (${n} bytes)`,
  list: ', ',
  comma: ', ',
};

export const STRINGS: Readonly<Record<Lang, Strings>> = { zh, en };

const KEY = 'fileart-lang';

/**
 * The page under en/ is English, and says so in <html lang>. The root page takes the language
 * chosen here before, or else the browser's.
 */
function initial(): Lang {
  if (typeof document !== 'undefined' && /^en\b/i.test(document.documentElement.lang)) return 'en';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // Storage may be unavailable; fall back to the browser language.
  }
  return typeof navigator !== 'undefined' && /^zh\b/i.test(navigator.language) ? 'zh' : 'en';
}

/** The address of a language's page, worked out from the address of the page that is open. */
function pageOf(next: Lang): string {
  const root = location.pathname.replace(/(?:en\/)?(?:index\.html)?$/, '');
  return (next === 'en' ? `${root}en/` : root) + location.search + location.hash;
}

/** The interface language. */
export const lang = new Store<Lang>(initial());

/**
 * Switches in place, so an open file stays open; remembers the choice, and moves the address to
 * en/ for English or back to the root for Chinese.
 */
export function setLang(next: Lang): void {
  lang.set(next);
  try {
    localStorage.setItem(KEY, next);
    history.replaceState(history.state, '', pageOf(next));
  } catch {
    // Not remembered, or the address stays as it was, which is fine.
  }
}

/** The current language and its strings; re-renders when the language changes. */
export function useT(): { lang: Lang; t: Strings; pick: (s: Localized) => string } {
  const l = useStore(lang);
  return { lang: l, t: STRINGS[l], pick: (s) => s[l] };
}

/** Group digits the same way in both languages. */
export const count = (n: number) => n.toLocaleString('en-US');

export function formatSize(n: number, t: Strings): string {
  if (n < 1024) return t.bytes(count(n));
  const [value, unit] = n < 1024 * 1024 ? [n / 1024, 'KB'] : [n / 1024 / 1024, 'MB'];
  return `${value.toFixed(1).replace(/\.0$/, '')} ${unit}`;
}
