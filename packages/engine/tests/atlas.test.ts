import { describe, expect, it } from 'vitest';

import { chartWorld, foundAtlas } from '../src/index.js';

const NATIONS = Array.from({ length: 25 }, (_, i) => ({ id: `n${i}`, regionId: `r${i % 5}` }));

describe('an invented world for the Atlas', () => {
  for (const seed of ['alba', 'bruma', 'cenere']) {
    it(`gives every nation of "${seed}" a home it can grow from`, () => {
      const atlas = foundAtlas(seed, NATIONS);
      expect(Object.values(atlas.homes)).toEqual(NATIONS.map((n) => n.id));
      const chart = chartWorld(seed, NATIONS.map((n) => n.regionId));
      const size = new Map<string, number>();
      for (const o of chart.owner) if (o) size.set(o, (size.get(o) ?? 0) + 1);
      for (const land of atlas.lands) {
        expect(size.get(land.id) ?? 0, land.id).toBeGreaterThan(3);
        expect(land.neighbours.length).toBeGreaterThanOrEqual(3);
        for (const k of land.neighbours) {
          expect(atlas.lands.find((l) => l.id === k)?.neighbours).toContain(land.id);
        }
      }
      expect(new Set(atlas.lands.map((l) => l.name)).size).toBe(atlas.lands.length);
      // Free lands to expand into.
      expect(atlas.lands.length - NATIONS.length).toBeGreaterThan(8);
    });
  }

  it('is the same for the same seed and different for another', () => {
    const a = foundAtlas('uno', NATIONS);
    chartWorld('due', []);
    expect(foundAtlas('uno', NATIONS)).toEqual(a);
    expect(foundAtlas('due', NATIONS)).not.toEqual(a);
  });
});
