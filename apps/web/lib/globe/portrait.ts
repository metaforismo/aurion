// An invented planet unrolled into a small picture, for the places that show
// it as a disc: the same coasts and climates the player sees up close.

import { biomeAt, cellAt } from '@aurion/engine/genesis';
import { chartWorld, type WorldAtlas } from '@aurion/engine';

/** Map colours of the biomes, RGB. */
export const PAINT: Record<string, [number, number, number]> = {
  ocean: [22, 66, 104],
  shelf: [44, 122, 142],
  ice: [224, 236, 244],
  tundra: [150, 158, 138],
  taiga: [62, 98, 74],
  forest: [66, 118, 60],
  meadow: [122, 160, 78],
  steppe: [172, 164, 96],
  savanna: [190, 160, 84],
  desert: [216, 182, 118],
  jungle: [40, 104, 54],
  peak: [150, 142, 134],
  ash: [52, 44, 48],
};

const W = 320;
const H = 160;
const kept = new Map<string, string>();

/** Address of the planet's map, equirectangular; painted once per world. */
export function portraitOf(atlas: WorldAtlas): string {
  const old = kept.get(atlas.seed);
  if (old) return old;
  const { planet } = chartWorld(atlas.seed, atlas.regions);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return '';
  const tint = Array.from(
    { length: planet.grid.count },
    (_, i) => PAINT[biomeAt(planet, i)] ?? PAINT.ocean!,
  );
  const image = g.createImageData(W, H);
  for (let y = 0; y < H; y += 1) {
    const lat = (0.5 - (y + 0.5) / H) * Math.PI;
    for (let x = 0; x < W; x += 1) {
      const lon = ((x + 0.5) / W - 0.5) * Math.PI * 2;
      const c = Math.cos(lat);
      const cell = cellAt(planet.grid, [c * Math.cos(lon), Math.sin(lat), -c * Math.sin(lon)]);
      image.data.set([...tint[cell]!, 255], (y * W + x) * 4);
    }
  }
  g.putImageData(image, 0, 0);
  const url = canvas.toDataURL('image/png');
  kept.set(atlas.seed, url);
  return url;
}
