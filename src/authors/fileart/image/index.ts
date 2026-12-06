import { L } from '../../../core/lang.ts';
import type { Artwork, Localized, ReadInput, Reader } from '../../../core/types.ts';
import { H, W, buildScene } from './scene.ts';
import { bauhaus } from './styles/bauhaus.ts';
import { circuit } from './styles/circuit.ts';
import { contour } from './styles/contour.ts';
import { enso } from './styles/enso.ts';
import { flow } from './styles/flow.ts';
import { glass } from './styles/glass.ts';
import { kaleido } from './styles/kaleido.ts';
import { loops } from './styles/loops.ts';
import { memphis } from './styles/memphis.ts';
import { papercut } from './styles/papercut.ts';
import { ridges } from './styles/ridges.ts';
import { rings } from './styles/rings.ts';
import { stars } from './styles/stars.ts';
import { woodcut } from './styles/woodcut.ts';

interface ImageStyle {
  id: string;
  name: Localized;
  draw(bytes: Uint8Array, profile: ReadInput['profile']): string;
}

/** To add a style, write a renderer in styles/ and list it here. */
const STYLES: readonly ImageStyle[] = [
  { id: 'flow', name: L('流动彩带', 'Ribbons'), draw: flow },
  { id: 'contour', name: L('等高线', 'Topographic map'), draw: contour },
  { id: 'enso', name: L('水墨圆', 'Ink circle'), draw: enso },
  { id: 'bauhaus', name: L('几何拼贴', 'Geometric collage'), draw: bauhaus },
  { id: 'loops', name: L('曲线花砖', 'Curved tiles'), draw: loops },
  { id: 'woodcut', name: L('木刻小镇', 'Woodcut town'), draw: (bytes, profile) => woodcut(buildScene(bytes, profile)) },
  { id: 'ridges', name: L('山脊线', 'Ridgelines'), draw: ridges },
  { id: 'glass', name: L('彩色玻璃', 'Stained glass'), draw: glass },
  { id: 'kaleido', name: L('万花筒', 'Kaleidoscope'), draw: kaleido },
  { id: 'rings', name: L('年轮', 'Tree rings'), draw: rings },
  { id: 'memphis', name: L('孟菲斯', 'Memphis'), draw: memphis },
  { id: 'stars', name: L('星图', 'Star chart'), draw: stars },
  { id: 'circuit', name: L('电路板', 'Circuit board'), draw: circuit },
  { id: 'papercut', name: L('剪纸', 'Paper cut'), draw: papercut },
];

export const image: Reader<Artwork> = {
  styles: STYLES.map(({ id, name }) => ({ id, name })),
  read({ bytes, profile, style }) {
    const def = STYLES.find((s) => s.id === style);
    if (!def) throw new Error(`Unknown image style: ${style}`);
    return { kind: 'svg', width: W, height: H, svg: def.draw(bytes, profile) };
  },
};
