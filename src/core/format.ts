import { L } from './lang.ts';
import type { ArchiveEntry, Family, FormatInfo, Localized } from './types.ts';

type Probe = [family: Family, name: Localized, ext: string, test: (b: Uint8Array) => boolean];

function at(b: Uint8Array, offset: number, ...sig: number[]): boolean {
  if (b.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) if (b[offset + i] !== sig[i]) return false;
  return true;
}

function ascii(b: Uint8Array, offset: number, text: string): boolean {
  if (b.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) if (b[offset + i] !== text.charCodeAt(i)) return false;
  return true;
}

const PROBES: Probe[] = [
  ['archive', L('ZIP 压缩包', 'ZIP archive'), 'zip', (b) => at(b, 0, 0x50, 0x4b, 0x03, 0x04) || at(b, 0, 0x50, 0x4b, 0x05, 0x06)],
  ['archive', L('GZIP 压缩包', 'GZIP archive'), 'gz', (b) => at(b, 0, 0x1f, 0x8b)],
  ['archive', L('7z 压缩包', '7z archive'), '7z', (b) => at(b, 0, 0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c)],
  ['archive', L('RAR 压缩包', 'RAR archive'), 'rar', (b) => ascii(b, 0, 'Rar!\x1a\x07')],
  ['archive', L('XZ 压缩包', 'XZ archive'), 'xz', (b) => at(b, 0, 0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00)],
  ['archive', L('BZIP2 压缩包', 'BZIP2 archive'), 'bz2', (b) => ascii(b, 0, 'BZh')],
  ['archive', L('Zstandard 压缩包', 'Zstandard archive'), 'zst', (b) => at(b, 0, 0x28, 0xb5, 0x2f, 0xfd)],
  ['archive', L('TAR 归档', 'TAR archive'), 'tar', (b) => ascii(b, 257, 'ustar')],
  ['image', L('PNG 图像', 'PNG image'), 'png', (b) => at(b, 0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
  ['image', L('JPEG 图像', 'JPEG image'), 'jpg', (b) => at(b, 0, 0xff, 0xd8, 0xff)],
  ['image', L('GIF 图像', 'GIF image'), 'gif', (b) => ascii(b, 0, 'GIF87a') || ascii(b, 0, 'GIF89a')],
  ['image', L('WebP 图像', 'WebP image'), 'webp', (b) => ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP')],
  ['image', L('BMP 图像', 'BMP image'), 'bmp', (b) => ascii(b, 0, 'BM') && b.length >= 26 && readU32(b, 2) === b.length],
  ['image', L('ICO 图标', 'ICO icon'), 'ico', (b) => at(b, 0, 0, 0, 1, 0) && b.length > 6 && b[4] > 0],
  ['image', L('HEIC 图像', 'HEIC image'), 'heic', (b) => ascii(b, 4, 'ftypheic') || ascii(b, 4, 'ftypmif1')],
  ['document', L('PDF 文档', 'PDF document'), 'pdf', (b) => ascii(b, 0, '%PDF-')],
  ['document', L('Office 文档', 'Office document'), 'doc', (b) => at(b, 0, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)],
  ['audio', L('WAV 音频', 'WAV audio'), 'wav', (b) => ascii(b, 0, 'RIFF') && ascii(b, 8, 'WAVE')],
  ['audio', L('FLAC 音频', 'FLAC audio'), 'flac', (b) => ascii(b, 0, 'fLaC')],
  ['audio', L('Ogg 音频', 'Ogg audio'), 'ogg', (b) => ascii(b, 0, 'OggS')],
  ['audio', L('MIDI 乐谱', 'MIDI file'), 'mid', (b) => ascii(b, 0, 'MThd')],
  ['audio', L('MP3 音频', 'MP3 audio'), 'mp3', (b) => ascii(b, 0, 'ID3') || (b.length > 2 && b[0] === 0xff && (b[1] & 0xe6) === 0xe2)],
  ['video', L('MP4 视频', 'MP4 video'), 'mp4', (b) => ascii(b, 4, 'ftyp')],
  ['video', L('Matroska 视频', 'Matroska video'), 'mkv', (b) => at(b, 0, 0x1a, 0x45, 0xdf, 0xa3)],
  ['executable', L('ELF 程序', 'ELF program'), 'elf', (b) => at(b, 0, 0x7f, 0x45, 0x4c, 0x46)],
  ['executable', L('Windows 程序', 'Windows program'), 'exe', (b) => ascii(b, 0, 'MZ') && b.length >= 64],
  ['executable', L('Mach-O 程序', 'Mach-O program'), 'macho', (b) =>
    at(b, 0, 0xcf, 0xfa, 0xed, 0xfe) || at(b, 0, 0xce, 0xfa, 0xed, 0xfe) || at(b, 0, 0xca, 0xfe, 0xba, 0xbe)],
  ['executable', L('WebAssembly 模块', 'WebAssembly module'), 'wasm', (b) => at(b, 0, 0x00, 0x61, 0x73, 0x6d)],
  ['data', L('SQLite 数据库', 'SQLite database'), 'sqlite', (b) => ascii(b, 0, 'SQLite format 3\0')],
];

function readU32(b: Uint8Array, offset: number): number {
  return (b[offset] | (b[offset + 1] << 8) | (b[offset + 2] << 16) | (b[offset + 3] << 24)) >>> 0;
}

/** Office Open XML, EPUB, JAR and APK files are ZIP archives; their entries tell them apart. */
function refineZip(entries: ArchiveEntry[] | null): FormatInfo | null {
  if (!entries) return null;
  const has = (prefix: string) => entries.some((e) => e.name.startsWith(prefix));
  if (has('word/')) return { family: 'document', name: L('Word 文档', 'Word document'), ext: 'docx' };
  if (has('xl/')) return { family: 'document', name: L('Excel 表格', 'Excel spreadsheet'), ext: 'xlsx' };
  if (has('ppt/')) return { family: 'document', name: L('PowerPoint 演示文稿', 'PowerPoint deck'), ext: 'pptx' };
  if (entries[0]?.name === 'mimetype' && has('META-INF/container.xml')) return { family: 'document', name: L('EPUB 电子书', 'EPUB book'), ext: 'epub' };
  if (has('AndroidManifest.xml')) return { family: 'executable', name: L('Android 安装包', 'Android package'), ext: 'apk' };
  if (has('META-INF/MANIFEST.MF')) return { family: 'executable', name: L('Java 归档', 'Java archive'), ext: 'jar' };
  return null;
}

function textFormat(b: Uint8Array): FormatInfo {
  let i = 0;
  if (at(b, 0, 0xef, 0xbb, 0xbf)) i = 3;
  while (i < b.length && (b[i] === 0x20 || b[i] === 0x09 || b[i] === 0x0a || b[i] === 0x0d)) i++;
  const c = b[i];
  if (c === 0x7b || c === 0x5b) return { family: 'text', name: L('JSON 文本', 'JSON text'), ext: 'json' };
  if (c === 0x3c) return { family: 'text', name: L('HTML / XML 文本', 'HTML / XML text'), ext: 'html' };
  if (c === 0x23 && b[i + 1] === 0x21) return { family: 'text', name: L('脚本', 'Script'), ext: 'sh' };
  return { family: 'text', name: L('文本', 'Text'), ext: 'txt' };
}

export function detectFormat(bytes: Uint8Array, textShare: number, entries: ArchiveEntry[] | null): FormatInfo {
  if (bytes.length === 0) return { family: 'empty', name: L('空文件', 'Empty file'), ext: '' };
  for (const [family, name, ext, test] of PROBES) {
    if (test(bytes)) return (ext === 'zip' && refineZip(entries)) || { family, name, ext };
  }
  if (textShare >= 0.9) return textFormat(bytes);
  return { family: 'data', name: L('二进制数据', 'Binary data'), ext: 'bin' };
}
