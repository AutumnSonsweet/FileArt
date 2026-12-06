import type { ArchiveEntry } from './types.ts';

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX_ENTRIES = 5000;

function u16(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8);
}

function u32(b: Uint8Array, o: number): number {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

const utf8 = new TextDecoder('utf-8', { fatal: true });
const legacy = (() => {
  try {
    return new TextDecoder('gbk');
  } catch {
    return new TextDecoder('windows-1252');
  }
})();

function decodeName(raw: Uint8Array, flaggedUtf8: boolean): string {
  try {
    return utf8.decode(raw);
  } catch {
    // Without the UTF-8 flag, Chinese archivers usually write GBK.
    return flaggedUtf8 ? new TextDecoder().decode(raw) : legacy.decode(raw);
  }
}

/** Read the central directory of a ZIP file. Returns null when there is none or it is damaged. */
export function readZipEntries(bytes: Uint8Array): ArchiveEntry[] | null {
  return members(bytes)?.map(({ name, size, packed, dir }) => ({ name, size, packed, dir })) ?? null;
}

/** An entry with what it takes to read its data. */
export interface ZipMember extends ArchiveEntry {
  /** 0 when stored, 8 when deflated; other methods are not read. */
  method: number;
  /** Where its local header starts. */
  offset: number;
}

/**
 * The stored bytes of a member: as they are when `method` is 0, raw deflate when it is 8. Null
 * when the local header does not match the central directory or the data runs past the end.
 */
export function zipData(bytes: Uint8Array, m: ZipMember): Uint8Array | null {
  const { offset } = m;
  if (offset + 30 > bytes.length || u32(bytes, offset) !== LOCAL) return null;
  const start = offset + 30 + u16(bytes, offset + 26) + u16(bytes, offset + 28);
  const end = start + m.packed;
  return end <= bytes.length ? bytes.subarray(start, end) : null;
}

/** Every entry of a ZIP file with its method and offset. */
export function members(bytes: Uint8Array): ZipMember[] | null {
  const n = bytes.length;
  if (n < 22) return null;
  const floor = Math.max(0, n - 22 - 0xffff);
  let eocd = -1;
  for (let i = n - 22; i >= floor; i--) {
    if (u32(bytes, i) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = u16(bytes, eocd + 10);
  const dirSize = u32(bytes, eocd + 12);
  const dirStart = u32(bytes, eocd + 16);
  if (dirStart + dirSize > eocd) return null;

  const entries: ZipMember[] = [];
  let p = dirStart;
  for (let k = 0; k < count && k < MAX_ENTRIES; k++) {
    if (p + 46 > eocd || u32(bytes, p) !== CENTRAL) break;
    const flags = u16(bytes, p + 8);
    const method = u16(bytes, p + 10);
    const packed = u32(bytes, p + 20);
    const size = u32(bytes, p + 24);
    const nameLen = u16(bytes, p + 28);
    const extraLen = u16(bytes, p + 30);
    const commentLen = u16(bytes, p + 32);
    const nameEnd = p + 46 + nameLen;
    if (nameEnd > eocd) break;
    const name = decodeName(bytes.subarray(p + 46, nameEnd), (flags & 0x800) !== 0);
    entries.push({ name, size, packed, dir: name.endsWith('/'), method, offset: u32(bytes, p + 42) });
    p = nameEnd + extraLen + commentLen;
  }
  return entries;
}
