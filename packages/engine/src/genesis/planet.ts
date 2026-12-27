// A planet from a seed: relief, seas, climate, rivers, biomes, what lies
// under the ground, the ashen lands left by the Dark and the ruins at their
// hearts. Nothing here is saved: the same seed always gives the same world.
//
// `Terrain` answers for any point of the sphere and is what the renderer
// builds its mesh from; `Planet` is the same land as the rules see it, one
// value per cell.

import { buildGrid, cellCenter, cellsWithin, type Grid } from './grid.js';
import { Noise3, cellRandom, hashString, randomFrom } from './noise.js';

export const BIOMES = [
  'ocean', 'shelf', 'ice', 'tundra', 'taiga', 'forest', 'meadow', 'steppe', 'savanna', 'desert', 'jungle', 'peak',
] as const;
export type Biome = (typeof BIOMES)[number];

/** The shape and climate of the land at any point. Heights: 0 is the sea, 1 the highest peaks. */
export class Terrain {
  readonly seed: number;
  private readonly land: Noise3;
  private readonly detail: Noise3;
  private readonly air: Noise3;
  private readonly ashNoise: Noise3;
  /** Raw height that ends up at sea level. */
  private sea = 0;
  /** Centres of the ashen lands, xyz and reach. */
  scars: { x: number; y: number; z: number; reach: number }[] = [];

  constructor(seedText: string) {
    this.seed = hashString(seedText);
    this.land = new Noise3(this.seed);
    this.detail = new Noise3(this.seed ^ 0x5bd1e995);
    this.air = new Noise3(this.seed ^ 0x1b873593);
    this.ashNoise = new Noise3(this.seed ^ 0x3c6ef372);
  }

  private raw(x: number, y: number, z: number): number {
    // Coasts are bent by a slow warp, so they never look like plain noise.
    const wx = this.detail.fbm(x * 1.7 + 3, y * 1.7, z * 1.7, 3) * 0.34;
    const wy = this.detail.fbm(x * 1.7, y * 1.7 + 5, z * 1.7, 3) * 0.34;
    const wz = this.detail.fbm(x * 1.7, y * 1.7, z * 1.7 + 7, 3) * 0.34;
    const px = x + wx;
    const py = y + wy;
    const pz = z + wz;
    const continents = this.land.fbm(px * 1.25, py * 1.25, pz * 1.25, 7, 0.55);
    // The poles sink a little: open water round the ice.
    return continents - Math.max(0, Math.abs(y) - 0.86) * 0.9;
  }

  setSeaLevel(raw: number): void {
    this.sea = raw;
  }

  rawHeight(x: number, y: number, z: number): number {
    return this.raw(x, y, z);
  }

  /** Height above the sea, about -1..1. */
  height(x: number, y: number, z: number): number {
    const base = this.raw(x, y, z) - this.sea;
    if (base < 0) return Math.max(-1, base * 3.2);
    // Plains by the coast, chains inland where the ridges run.
    const inland = Math.min(1, base * 6.5);
    const chain = this.land.ridged(x * 2.1 + 20, y * 2.1, z * 2.1, 4);
    const where = Math.max(0, this.detail.fbm(x * 1.4 + 40, y * 1.4, z * 1.4, 2) + 0.12);
    const hills = this.detail.fbm(x * 7, y * 7, z * 7, 3) * 0.045 * inland;
    return Math.min(1, base * 0.42 + inland * inland * chain * where * 2.3 + Math.max(0, hills) + 0.004);
  }

  /** Mean yearly warmth, 0 (ice) .. 1 (hottest). */
  warmth(y: number, height: number, x = 0, z = 0): number {
    const lat = Math.asin(Math.max(-1, Math.min(1, y))) / (Math.PI / 2);
    const wobble = this.air.fbm(x * 2.2 + 9, y * 2.2, z * 2.2, 2) * 0.1;
    return clamp01(0.97 - Math.abs(lat) ** 1.3 * 1.08 - Math.max(0, height) * 0.62 + wobble);
  }

  /** Rainfall, 0..1: wet at the equator and mid latitudes, dry between. */
  rain(x: number, y: number, z: number, height: number): number {
    const lat = Math.abs(Math.asin(Math.max(-1, Math.min(1, y))));
    const belts = 0.55 + 0.24 * Math.cos(lat * 5.4);
    const n = this.air.fbm(x * 1.9, y * 1.9 + 13, z * 1.9, 4) * 0.72;
    return clamp01(belts + n - Math.max(0, height - 0.35) * 0.5);
  }

  /** How deep the ash of the Dark lies, 0..1. */
  ash(x: number, y: number, z: number): number {
    let a = 0;
    for (const s of this.scars) {
      const d = Math.acos(Math.max(-1, Math.min(1, x * s.x + y * s.y + z * s.z)));
      if (d > s.reach * 1.5) continue;
      const edge = this.ashNoise.fbm(x * 6, y * 6, z * 6, 4) * 1.15;
      a = Math.max(a, clamp01((0.92 - d / s.reach + edge) * 2.2));
    }
    return a;
  }
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function biomeOf(height: number, warmth: number, rain: number): Biome {
  if (height < -0.16) return warmth < 0.06 ? 'ice' : 'ocean';
  if (height < 0) return warmth < 0.08 ? 'ice' : 'shelf';
  if (height > 0.56) return 'peak';
  if (warmth < 0.13) return 'ice';
  if (warmth < 0.26) return 'tundra';
  if (warmth < 0.42) return rain > 0.4 ? 'taiga' : 'steppe';
  if (warmth < 0.7) return rain > 0.56 ? 'forest' : rain > 0.34 ? 'meadow' : 'steppe';
  return rain > 0.66 ? 'jungle' : rain > 0.4 ? 'savanna' : rain > 0.3 ? 'steppe' : 'desert';
}

export type Planet = {
  seed: string;
  grid: Grid;
  terrain: Terrain;
  height: Float32Array;
  warmth: Float32Array;
  rain: Float32Array;
  biome: Uint8Array;
  /** Ash at the start of the game. */
  ash: Float32Array;
  /** Land cell touching the sea. */
  coast: Uint8Array;
  /** Cell a river leaves to, -1 where none flows. */
  river: Int32Array;
  /** Strength of that river. */
  flow: Float32Array;
  /** Richness of each, 0..1. */
  fertile: Float32Array;
  ore: Float32Array;
  wind: Float32Array;
  sun: Float32Array;
  /** Heat of the ground: cheap power, and the risk that comes with it. */
  heat: Float32Array;
  /** Continent number of each land cell, -1 at sea; 0 is the largest. */
  region: Int16Array;
  /** Cells of the ruins, the first one nearest to the player's start. */
  ruins: number[];
  /** Capital cells: the player's first. */
  starts: number[];
};

export function isLand(p: Planet, cell: number): boolean {
  return p.height[cell]! >= 0;
}

export function biomeAt(p: Planet, cell: number): Biome {
  return BIOMES[p.biome[cell]!]!;
}

const OCEAN_SHARE = 0.56;

export type PlanetOptions = {
  /** Fineness of the cells: 4 is the living world's 2 562, 5 the Atlas's 10 242. */
  level?: number;
  /** No ashen lands and no ruins: a world the Dark never touched. */
  calm?: boolean;
};

export function generatePlanet(seed: string, nations = 4, options: PlanetOptions = {}): Planet {
  const grid = buildGrid(options.level ?? 4);
  const n = grid.count;
  const terrain = new Terrain(seed);
  const rnd = randomFrom(terrain.seed ^ 0xa5a5a5a5);
  const xyz = (c: number) => cellCenter(grid, c);

  // The sea fills the lowest cells up to its share of the surface.
  const raws = new Float32Array(n);
  for (let c = 0; c < n; c += 1) raws[c] = terrain.rawHeight(...xyz(c));
  terrain.setSeaLevel([...raws].sort((a, b) => a - b)[Math.floor(n * OCEAN_SHARE)]!);

  const height = new Float32Array(n);
  const warmth = new Float32Array(n);
  const rain = new Float32Array(n);
  for (let c = 0; c < n; c += 1) {
    const [x, y, z] = xyz(c);
    height[c] = terrain.height(x, y, z);
    warmth[c] = terrain.warmth(y, height[c]!, x, z);
    rain[c] = terrain.rain(x, y, z, height[c]!);
  }

  const coast = new Uint8Array(n);
  for (let c = 0; c < n; c += 1) {
    if (height[c]! >= 0 && grid.neighbors[c]!.some((k) => height[k]! < 0)) coast[c] = 1;
  }

  const region = regions(grid, height);
  const { river, flow } = rivers(grid, height, rain, warmth);

  // Capitals first: temperate, watered, on the larger lands, far apart.
  const appeal = new Float32Array(n);
  for (let c = 0; c < n; c += 1) {
    if (height[c]! < 0 || height[c]! > 0.34) continue;
    const near = cellsWithin(grid, c, 3).filter((k) => height[k]! >= 0 && height[k]! < 0.5).length;
    if (near < 14) continue;
    const mild = 1 - Math.abs(warmth[c]! - 0.6) * 2.4;
    appeal[c] = Math.max(0, mild) + near * 0.03 + (coast[c] ? 0.35 : 0) + (flow[c]! > 0 ? 0.3 : 0) + rain[c]! * 0.3 + rnd() * 0.12;
  }
  const starts: number[] = [];
  const order = [...Array(n).keys()].filter((c) => appeal[c]! > 0).sort((a, b) => appeal[b]! - appeal[a]!);
  const far = (c: number, list: readonly number[], min: number) =>
    list.every((s) => {
      const [x, y, z] = xyz(c);
      const [a, b, d] = xyz(s);
      return Math.acos(Math.min(1, x * a + y * b + z * d)) > min;
    });
  for (let gap = 1.15; starts.length < nations && gap > 0.25; gap -= 0.15) {
    for (const c of order) {
      if (starts.length >= nations) break;
      if (!starts.includes(c) && far(c, starts, gap)) starts.push(c);
    }
  }

  // Ruins: on land, clear of the capitals but one within the player's reach.
  const ruins: number[] = [];
  const inland = [...Array(n).keys()].filter((c) => height[c]! > 0.02 && height[c]! < 0.45 && warmth[c]! > 0.2);
  const angle = (a: number, b: number) => {
    const [x, y, z] = xyz(a);
    const [d, e, f] = xyz(b);
    return Math.acos(Math.max(-1, Math.min(1, x * d + y * e + z * f)));
  };
  const home = starts[0] ?? inland[0]!;
  const first = inland
    .filter((c) => region[c] === region[home] && angle(c, home) > 0.3 && angle(c, home) < 0.62)
    .sort((a, b) => cellRandom(terrain.seed, a, 5) - cellRandom(terrain.seed, b, 5))[0];
  if (first !== undefined) ruins.push(first);
  const shuffled = [...inland].sort((a, b) => cellRandom(terrain.seed, a, 9) - cellRandom(terrain.seed, b, 9));
  if (options.calm) ruins.length = 0;
  for (let gap = options.calm ? 0 : 0.75; ruins.length < 7 && gap > 0.3; gap -= 0.15) {
    for (const c of shuffled) {
      if (ruins.length >= 7) break;
      if (far(c, ruins, gap) && far(c, starts, 0.34)) ruins.push(c);
    }
  }
  terrain.scars = ruins.map((c, i) => {
    const [x, y, z] = xyz(c);
    return { x, y, z, reach: i === 0 ? 0.15 : 0.17 + cellRandom(terrain.seed, c, 3) * 0.16 };
  });

  const biome = new Uint8Array(n);
  const ash = new Float32Array(n);
  const fertile = new Float32Array(n);
  const ore = new Float32Array(n);
  const wind = new Float32Array(n);
  const sun = new Float32Array(n);
  const heat = new Float32Array(n);
  const veins = new Noise3(terrain.seed ^ 0x27d4eb2f);
  for (let c = 0; c < n; c += 1) {
    const [x, y, z] = xyz(c);
    const h = height[c]!;
    biome[c] = BIOMES.indexOf(biomeOf(h, warmth[c]!, rain[c]!));
    const land = h >= 0;
    ash[c] = land ? terrain.ash(x, y, z) : 0;
    const w = warmth[c]!;
    if (land) {
      const mild = clamp01(1 - Math.abs(w - 0.62) * 1.9);
      const water = clamp01(rain[c]! * 1.15 + (flow[c]! > 0 ? 0.35 : 0));
      fertile[c] = clamp01(mild * water * 1.35 - Math.max(0, h - 0.2) * 1.6) * (1 - ash[c]! * 0.85);
      const vein = veins.fbm(x * 4.2, y * 4.2, z * 4.2, 3);
      ore[c] = clamp01((vein - 0.05) * 2.6 + h * 0.75);
      heat[c] = clamp01((veins.ridged(x * 2.6 + 8, y * 2.6, z * 2.6, 2) - 0.52) * 2.8 + Math.max(0, h - 0.4) * 0.5);
    }
    wind[c] = clamp01(0.3 + (coast[c] ? 0.34 : 0) + (land ? 0 : 0.4) + h * 0.5 + terrain.rain(z, x, y, 0) * 0.28 - (rain[c]! > 0.62 ? 0.16 : 0));
    sun[c] = clamp01(0.2 + w * 0.62 + (1 - rain[c]!) * 0.32 - (land ? 0 : 1));
  }
  // The land a capital stands on is never ashen.
  for (const s of starts) for (const c of cellsWithin(grid, s, 3)) ash[c] = 0;

  return { seed, grid, terrain, height, warmth, rain, biome, ash, coast, river, flow, fertile, ore, wind, sun, heat, region, ruins, starts };
}

/** Number the continents by size, largest first. */
function regions(grid: Grid, height: Float32Array): Int16Array {
  const out = new Int16Array(grid.count).fill(-1);
  const groups: number[][] = [];
  for (let c = 0; c < grid.count; c += 1) {
    if (height[c]! < 0 || out[c] !== -1) continue;
    const id = groups.length;
    const group = [c];
    out[c] = id;
    for (let i = 0; i < group.length; i += 1) {
      for (const k of grid.neighbors[group[i]!]!) {
        if (height[k]! < 0 || out[k] !== -1) continue;
        out[k] = id;
        group.push(k);
      }
    }
    groups.push(group);
  }
  groups.sort((a, b) => b.length - a.length).forEach((g, i) => g.forEach((c) => (out[c] = i)));
  return out;
}

/**
 * Rivers: water finds its way to the sea by the lowest pass (basins fill up
 * and spill over), gathering rain on the way; where enough has gathered, a
 * river shows.
 */
function rivers(grid: Grid, height: Float32Array, rain: Float32Array, warmth: Float32Array): { river: Int32Array; flow: Float32Array } {
  const n = grid.count;
  const river = new Int32Array(n).fill(-1);
  const flow = new Float32Array(n);
  const spill = new Float32Array(n).fill(Infinity);
  const down = new Int32Array(n).fill(-1);
  const order: number[] = [];
  // From the sea inland, always raising the lowest shore first.
  const open: number[] = [];
  for (let c = 0; c < n; c += 1) {
    if (height[c]! >= 0) continue;
    spill[c] = height[c]!;
    if (grid.neighbors[c]!.some((k) => height[k]! >= 0)) open.push(c);
  }
  while (open.length > 0) {
    let best = 0;
    for (let i = 1; i < open.length; i += 1) if (spill[open[i]!]! < spill[open[best]!]!) best = i;
    const c = open.splice(best, 1)[0]!;
    if (height[c]! >= 0) order.push(c);
    for (const k of grid.neighbors[c]!) {
      if (spill[k] !== Infinity) continue;
      spill[k] = Math.max(height[k]!, spill[c]! + 1e-4);
      down[k] = c;
      open.push(k);
    }
  }
  const water = new Float32Array(n);
  // Finer boards gather the same rain over more cells.
  const fine = 2562 / n;
  for (const c of order) water[c] = Math.max(0, rain[c]! - 0.22) * (warmth[c]! > 0.16 ? 1 : 0.2) * fine;
  for (let i = order.length - 1; i >= 0; i -= 1) {
    const c = order[i]!;
    const to = down[c]!;
    if (to >= 0) water[to] = water[to]! + water[c]!;
  }
  for (const c of order) {
    if (water[c]! < 2.1) continue;
    river[c] = down[c]!;
    flow[c] = Math.min(1, water[c]! / 12);
  }
  return { river, flow };
}
