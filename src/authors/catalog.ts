/**
 * What the page needs to know about authors and their styles, as plain data. The worker sends it
 * with each file's summary, so the readers themselves (word lists, composers, painters) stay out
 * of the page's own script. Import only types here.
 */

import type { Author, Medium, Style } from '../core/types.ts';

export interface AuthorInfo {
  id: string;
  kind: Author['kind'];
  name: string;
  version: string;
  styles: Readonly<Record<Medium, readonly Style[]>>;
}

/** A style together with the author it belongs to. */
export interface Theme {
  author: AuthorInfo;
  style: Style;
}

const KINDS: readonly Author['kind'][] = ['builtin', 'project', 'model'];

export function describe(authors: readonly Author[]): AuthorInfo[] {
  return authors.map((a) => ({
    id: a.id,
    kind: a.kind,
    name: a.name,
    version: a.version,
    styles: { music: a.music?.styles ?? [], image: a.image?.styles ?? [], text: a.text?.styles ?? [] },
  }));
}

/** Every theme for a medium: FileArt's own first, then open-source projects, then models. */
export function themes(catalog: readonly AuthorInfo[], medium: Medium): Theme[] {
  return KINDS.flatMap((kind) =>
    catalog.filter((a) => a.kind === kind).flatMap((author) => author.styles[medium].map((style) => ({ author, style }))),
  );
}

/** The theme a work names, if this version has it. */
export function findTheme(catalog: readonly AuthorInfo[], medium: Medium, author: string, style: string): Theme | null {
  const info = catalog.find((a) => a.id === author);
  const found = info?.styles[medium].find((s) => s.id === style);
  return info && found ? { author: info, style: found } : null;
}
