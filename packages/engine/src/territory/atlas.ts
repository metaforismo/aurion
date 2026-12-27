// The invented world of an Atlas game: a planet from a seed, divided among
// the scenario's nations and a number of free lands. Borders follow the
// mountains and keep to the coasts, nations of one region live side by side,
// and the same seed always draws the same map.

import { arc, cellRandom, cellsWithin, generatePlanet, hashString, randomFrom, type Planet } from '../genesis/index.js';
import type { CountryId, WorldAtlas } from '../types.js';

/** Fineness of the board (see `buildGrid`). */
export const ATLAS_LEVEL = 5;

export type Chart = {
  planet: Planet;
  /** Land id of every cell, '' at sea and on the ice. */
  owner: string[];
  /** Capital cell of each land. */
  seats: Map<string, number>;
};

/** Land ids: nations first, in the order given, then the free lands. */
const landId = (i: number) => `w${String(i).padStart(2, '0')}`;

const charts = new Map<string, Chart>();

/**
 * Draw the map. `regions` holds, nation by nation, the name of the region it
 * belongs to; nations with the same one settle near each other.
 */
export function chartWorld(seed: string, regions: readonly string[]): Chart {
  const key = `${seed}|${regions.join()}`;
  const known = charts.get(key);
  if (known) return known;
  const planet = generatePlanet(seed, 0, { level: ATLAS_LEVEL, calm: true });
  const { grid, height, warmth, rain, flow, coast } = planet;
  const salt = hashString(seed);
  const rnd = randomFrom(salt ^ 0x1f83d9ab);
  const n = grid.count;
  const good = (c: number) => height[c]! >= 0 && warmth[c]! >= 0.13;
  const land = [...Array(n).keys()].filter(good);

  // Whole islands and continents, to leave none of size without a people.
  const isle = new Int32Array(n).fill(-1);
  const isles: number[][] = [];
  for (const c of land) {
    if (isle[c] !== -1) continue;
    const group = [c];
    isle[c] = isles.length;
    for (let i = 0; i < group.length; i += 1)
      for (const k of grid.neighbors[group[i]!]!)
        if (good(k) && isle[k] === -1) {
          isle[k] = isles.length;
          group.push(k);
        }
    isles.push(group);
  }

  const count = regions.length;
  const free = Math.max(16, Math.min(34, 46 - count));
  const room = Math.sqrt((4 * Math.PI * land.length) / n / (count + free));
  const appeal = new Float32Array(n);
  for (const c of land) {
    if (height[c]! < 0.008 || height[c]! > 0.32) continue;
    const mild = 1 - Math.abs(warmth[c]! - 0.62) * 2.2;
    const open = grid.neighbors[c]!.filter(good).length / 6;
    appeal[c] = Math.max(0.02, mild + open * 0.5 + (coast[c] ? 0.3 : 0) + (flow[c]! > 0 ? 0.35 : 0) + rain[c]! * 0.3) + rnd() * 0.15;
  }
  const spots = land.filter(
    (c) => appeal[c]! > 0 && isles[isle[c]!]!.length > 14 && cellsWithin(grid, c, 2).filter(good).length > 10,
  );
  const seats: number[] = [];
  const clear = (c: number, gap: number) => seats.every((s) => arc(grid, s, c) > gap);

  // One heart per region, far apart; then each nation near its own.
  const hearts = new Map<string, number>();
  const names = [...new Set(regions)];
  for (const r of names) {
    let best = spots[0]!;
    let score = -Infinity;
    for (const c of spots) {
      let near = Math.PI;
      for (const h of hearts.values()) near = Math.min(near, arc(grid, h, c));
      const s = appeal[c]! + Math.min(1.1, near) * 2.2;
      if (s > score) {
        score = s;
        best = c;
      }
    }
    hearts.set(r, best);
  }
  for (const r of regions) {
    const heart = hearts.get(r)!;
    let best = -1;
    for (let gap = room * 0.92; best < 0 && gap > 0.02; gap *= 0.82) {
      let score = -Infinity;
      for (const c of spots) {
        if (!clear(c, gap)) continue;
        const s = appeal[c]! - arc(grid, heart, c) * 2.6;
        if (s > score) {
          score = s;
          best = c;
        }
      }
    }
    seats.push(best < 0 ? spots[0]! : best);
  }
  // Free lands fill the widest gaps, and every island worth the name.
  for (let i = 0; i < free; i += 1) {
    let best = -1;
    let score = room * 0.55;
    for (const c of spots) {
      let near = Math.PI;
      for (const s of seats) near = Math.min(near, arc(grid, s, c) * (isle[s] === isle[c] ? 1 : 1.7));
      const s = near + appeal[c]! * 0.06;
      if (s > score) {
        score = s;
        best = c;
      }
    }
    if (best < 0) break;
    seats.push(best);
  }

  // Everyone spreads from their seat; mountains are slow going.
  const owner = new Array<string>(n).fill('');
  const cost = new Float64Array(n).fill(Infinity);
  const heap: { c: number; d: number; who: number }[] = [];
  const push = (item: { c: number; d: number; who: number }) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]!.d <= heap[i]!.d) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = i * 2 + 1;
        let m = i;
        if (l < heap.length && heap[l]!.d < heap[m]!.d) m = l;
        if (l + 1 < heap.length && heap[l + 1]!.d < heap[m]!.d) m = l + 1;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };
  const vigour = seats.map((_, i) => (i < count ? 0.82 : 1.02) + rnd() * 0.3);
  seats.forEach((c, who) => {
    cost[c] = 0;
    push({ c, d: 0, who });
  });
  while (heap.length > 0) {
    const { c, d, who } = pop();
    if (owner[c] !== '' || d > cost[c]!) continue;
    owner[c] = landId(who);
    for (const k of grid.neighbors[c]!) {
      if (!good(k) || owner[k] !== '') continue;
      const step = d + (1 + Math.max(0, height[k]! - 0.06) * 9 + cellRandom(salt, k, 7) * 0.7) * vigour[who]!;
      if (step < cost[k]!) {
        cost[k] = step;
        push({ c: k, d: step, who });
      }
    }
  }
  // Islets go with the nearest shore.
  for (const group of isles) {
    if (owner[group[0]!] !== '') continue;
    let who = -1;
    let near = room * 1.1;
    seats.forEach((s, i) => {
      const a = arc(grid, s, group[0]!);
      if (a < near) {
        near = a;
        who = i;
      }
    });
    if (who >= 0) for (const c of group) owner[c] = landId(who);
  }
  const chart: Chart = { planet, owner, seats: new Map(seats.map((c, i) => [landId(i), c])) };
  charts.clear();
  charts.set(key, chart);
  return chart;
}

const HEAD = ['Al', 'Bor', 'Cal', 'Dor', 'El', 'Far', 'Gal', 'Hel', 'Is', 'Kar', 'Lor', 'Mar', 'Nov', 'Or', 'Per', 'Quel', 'Ros', 'Sel', 'Tar', 'Ul', 'Var', 'Yr', 'Zan', 'Ost', 'Mir', 'Ner'];
const HEART = ['a', 'an', 'e', 'en', 'i', 'il', 'o', 'or', 'u', 'av', 'ed', 'im'];
const TAIL = ['dia', 'ria', 'land', 'via', 'mar', 'nia', 'gard', 'sia', 'tia', 'mere', 'dor', 'lia', 'na', 'thal'];

/** Name the lands and work out who borders whom, for the state of a new game. */
export function foundAtlas(seed: string, nations: readonly { id: CountryId; regionId: string }[]): WorldAtlas {
  const regions = nations.map((c) => c.regionId);
  const chart = chartWorld(seed, regions);
  const { grid } = chart.planet;
  const rnd = randomFrom(hashString(seed) ^ 0x5be0cd19);
  const ids = [...chart.seats.keys()];
  const size = new Map<string, number>();
  const borders = new Map<string, Set<string>>(ids.map((id) => [id, new Set()]));
  chart.owner.forEach((o, c) => {
    if (!o) return;
    size.set(o, (size.get(o) ?? 0) + 1);
    for (const k of grid.neighbors[c]!) {
      const other = chart.owner[k]!;
      if (other && other !== o) {
        borders.get(o)!.add(other);
        borders.get(other)!.add(o);
      }
    }
  });
  // Across the water, everyone reaches at least the three nearest.
  for (const id of ids) {
    const mine = borders.get(id)!;
    const near = ids
      .filter((o) => o !== id)
      .sort((a, b) => arc(grid, chart.seats.get(id)!, chart.seats.get(a)!) - arc(grid, chart.seats.get(id)!, chart.seats.get(b)!));
    for (const o of near) {
      if (mine.size >= 3) break;
      mine.add(o);
      borders.get(o)!.add(id);
    }
  }
  const used = new Set<string>();
  const name = () => {
    for (;;) {
      const pick = (list: readonly string[]) => list[Math.floor(rnd() * list.length)]!;
      const word = pick(HEAD) + pick(HEART) + pick(TAIL);
      if (used.has(word)) continue;
      used.add(word);
      return word;
    }
  };
  const mean = [...size.values()].reduce((a, v) => a + v, 0) / Math.max(1, size.size);
  return {
    seed,
    regions,
    lands: ids.map((id) => ({
      id,
      name: name(),
      weight: Math.round(Math.max(0.4, Math.min(3, Math.sqrt((size.get(id) ?? 1) / mean))) * 100) / 100,
      neighbours: [...borders.get(id)!].sort(),
    })),
    homes: Object.fromEntries(nations.map((c, i) => [landId(i), c.id])),
  };
}
