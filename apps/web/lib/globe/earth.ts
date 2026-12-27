// The real Earth in the shape the living world reads: the same terrain,
// cells and climate as an invented planet, but with true coasts, ranges,
// rivers and nations. `scripts/earth/bake.py` prepares the two pictures.
//
// Browser only (it reads pixels off a canvas).
import {
  BIOMES,
  Noise3,
  Terrain,
  biomeOf,
  buildGrid,
  cellAt,
  cellCenter,
  cellRandom,
  cellsWithin,
  findPath,
  type District,
  type DistrictKind,
  type Grid,
  type Link,
  type Planet,
  type World,
} from '@aurion/engine/genesis';

import { chartWorld, type WorldAtlas } from '@aurion/engine';

import { CITIES, RIVERS } from './places';

const DEG = Math.PI / 180;
/** Cells of the board: 10 242, about 240 km across. */
export const EARTH_GRID = 5;

type V3 = [number, number, number];

export function dirOf(lon: number, lat: number): V3 {
  const c = Math.cos(lat * DEG);
  return [c * Math.cos(lon * DEG), Math.sin(lat * DEG), -c * Math.sin(lon * DEG)];
}
export function lonLatOf(x: number, y: number, z: number): { lon: number; lat: number } {
  return { lon: Math.atan2(-z, x) / DEG, lat: Math.asin(Math.max(-1, Math.min(1, y))) / DEG };
}

export type Sheet = { width: number; height: number; data: Uint8ClampedArray };

async function sheet(url: string): Promise<Sheet> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  return g.getImageData(0, 0, canvas.width, canvas.height);
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Terrain that answers from the prepared pictures instead of from noise. */
export class EarthTerrain extends Terrain {
  private readonly crags = new Noise3(4021);
  constructor(private readonly map: Sheet) {
    super('earth');
  }

  /** One channel of the picture at a direction, smoothed between pixels. */
  private at(x: number, y: number, z: number, channel: number): number {
    const { width: W, height: H, data } = this.map;
    const u = ((Math.atan2(-z, x) / Math.PI + 1) / 2) * W - 0.5;
    const v = (0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI) * H - 0.5;
    const x0 = Math.floor(u);
    const y0 = Math.max(0, Math.min(H - 2, Math.floor(v)));
    const tx = u - x0;
    const ty = clamp01(v - y0);
    const px = (i: number, j: number) => data[(j * W + ((i + W) % W)) * 4 + channel]!;
    return (
      (px(x0, y0) * (1 - tx) + px(x0 + 1, y0) * tx) * (1 - ty) +
      (px(x0, y0 + 1) * (1 - tx) + px(x0 + 1, y0 + 1) * tx) * ty
    );
  }

  override height(x: number, y: number, z: number): number {
    const shore = (this.at(x, y, z, 0) - 128) / 127;
    const second = this.at(x, y, z, 1) / 255;
    if (shore < 0) return Math.max(-1, shore * 0.13 - smooth(0.05, 1, second) * 0.72);
    // Ranges rise in ridges and valleys, never as one smooth welt.
    const crag =
      this.crags.ridged(x * 9, y * 9, z * 9, 3) * 0.6 +
      this.crags.ridged(x * 21 + 7, y * 21, z * 21, 2) * 0.4;
    const range = Math.max(0, second - 0.05) * (0.3 + crag * 0.85);
    const hills = Math.max(0, this.crags.fbm(x * 11, y * 11 + 5, z * 11, 3)) * 0.09 * shore;
    return Math.min(1, 0.005 + shore * 0.034 + hills + range * smooth(0, 0.5, shore));
  }

  override warmth(y: number, height: number, x = 0, z = 0): number {
    // Snow lies lower than on invented worlds, or the Alps would never see it.
    return clamp01(super.warmth(y, height, x, z) - Math.max(0, height - 0.12) * 0.3);
  }

  override rain(x: number, y: number, z: number, height: number): number {
    const wobble = this.crags.fbm(x * 8, y * 8 + 13, z * 8, 2) * 0.12;
    return clamp01(this.at(x, y, z, 2) / 255 + wobble - Math.max(0, height - 0.4) * 0.3);
  }

  override ash(): number {
    return 0;
  }
}

/** Which nation (ISO numeric) holds each cell; '' at sea. */
export type Zones = { iso: string[]; cells: Map<string, number[]> };

export type Earth = {
  planet: Planet;
  zones: Zones;
  /** Courses of the real rivers; an invented world's follow from its rain. */
  rivers?: readonly (readonly V3[])[];
  /** Where each nation's towns stand, the capital first. */
  towns: ReadonlyMap<string, readonly V3[]>;
  /** How a town at a cell is built (see settle's STYLES). */
  style: (cell: number) => number;
};

function zonesOf(grid: Grid, planet: Pick<Planet, 'height'>, map: Sheet): Zones {
  const pixel = (x: number, y: number, z: number): number => {
    const { lon, lat } = lonLatOf(x, y, z);
    const i = Math.min(map.width - 1, Math.floor(((lon + 180) / 360) * map.width));
    const j = Math.min(map.height - 1, Math.max(0, Math.floor(((90 - lat) / 180) * map.height)));
    const k = (j * map.width + i) * 4;
    return map.data[k]! * 256 + map.data[k + 1]!;
  };
  const name = (n: number) => String(n).padStart(3, '0');
  const iso = new Array<string>(grid.count).fill('');
  const share = new Float32Array(grid.count);
  const wish = new Map<string, { cell: number; n: number }>();
  for (let c = 0; c < grid.count; c += 1) {
    const [x, y, z] = cellCenter(grid, c);
    const votes = new Map<number, number>();
    let sea = 0;
    const count = (px: number, py: number, pz: number, w: number) => {
      const n = pixel(px, py, pz);
      if (n === 0) sea += w;
      else votes.set(n, (votes.get(n) ?? 0) + w);
    };
    count(x, y, z, 2);
    for (const k of grid.corners[c]!) {
      for (const t of [0.35, 0.72]) {
        const p: V3 = [x + (k[0] - x) * t, y + (k[1] - y) * t, z + (k[2] - z) * t];
        const l = Math.hypot(...p);
        count(p[0] / l, p[1] / l, p[2] / l, 1);
      }
    }
    for (const [n, v] of votes) {
      const was = wish.get(name(n));
      if (!was || v > was.n) wish.set(name(n), { cell: c, n: v });
    }
    const best = [...votes].sort((a, b) => b[1] - a[1])[0];
    if (!best || sea > 12) continue;
    iso[c] = name(best[0]);
    share[c] = best[1];
  }
  // Small countries still get a zone of their own, off a neighbour with plenty.
  const size = new Map<string, number>();
  for (const i of iso) if (i) size.set(i, (size.get(i) ?? 0) + 1);
  for (const [i, w] of [...wish].sort((a, b) => b[1].n - a[1].n)) {
    if (size.has(i) || w.n < 2 || !CITIES[i]) continue;
    const from = iso[w.cell]!;
    if (from && (size.get(from) ?? 0) < 3) continue;
    if (from) size.set(from, size.get(from)! - 1);
    iso[w.cell] = i;
    size.set(i, 1);
  }
  const cells = new Map<string, number[]>();
  iso.forEach((i, c) => {
    if (i) cells.set(i, [...(cells.get(i) ?? []), c]);
  });
  return { iso, cells };
}

let earth: Promise<Earth> | null = null;

/** The Earth, made once and kept. */
export function loadEarth(): Promise<Earth> {
  earth ??= Promise.all([sheet('/worlds/earth.png'), sheet('/worlds/earth-nations.png')]).then(
    ([map, nations]) => buildEarth(map, nations),
  );
  earth.catch(() => {
    earth = null;
  });
  return earth;
}

export function buildEarth(map: Sheet, nations: Sheet): Earth {
  const grid = buildGrid(EARTH_GRID);
  const n = grid.count;
  const terrain = new EarthTerrain(map);
  const height = new Float32Array(n);
  const warmth = new Float32Array(n);
  const rain = new Float32Array(n);
  const biome = new Uint8Array(n);
  for (let c = 0; c < n; c += 1) {
    const [x, y, z] = cellCenter(grid, c);
    height[c] = terrain.height(x, y, z);
    warmth[c] = terrain.warmth(y, height[c]!, x, z);
    rain[c] = terrain.rain(x, y, z, height[c]!);
    biome[c] = BIOMES.indexOf(biomeOf(height[c]!, warmth[c]!, rain[c]!));
  }
  const rivers = RIVERS.map((course) => course.map(([lat, lon]) => dirOf(lon, lat)));
  const flow = new Float32Array(n);
  for (const course of rivers) {
    course.forEach((p, i) => {
      const q = course[i + 1] ?? p;
      for (let t = 0; t < 1; t += 0.2) {
        const m: V3 = [
          p[0] + (q[0] - p[0]) * t,
          p[1] + (q[1] - p[1]) * t,
          p[2] + (q[2] - p[2]) * t,
        ];
        const l = Math.hypot(...m);
        const c = cellAt(grid, [m[0] / l, m[1] / l, m[2] / l]);
        if (height[c]! >= 0) flow[c] = Math.max(flow[c]!, 0.3 + (0.7 * i) / course.length);
      }
    });
  }
  const coast = new Uint8Array(n);
  const fertile = new Float32Array(n);
  const ore = new Float32Array(n);
  const wind = new Float32Array(n);
  const sun = new Float32Array(n);
  for (let c = 0; c < n; c += 1) {
    if (height[c]! < 0) continue;
    if (grid.neighbors[c]!.some((k) => height[k]! < 0)) coast[c] = 1;
    const mild = clamp01(1 - Math.abs(warmth[c]! - 0.62) * 1.9);
    fertile[c] = clamp01(mild * (rain[c]! + (flow[c]! > 0 ? 0.35 : 0)) * 1.3 - height[c]!);
    ore[c] = clamp01(height[c]! * 1.6 + cellRandom(77, c, 1) * 0.4);
    wind[c] = clamp01((coast[c] ? 0.6 : 0.3) + cellRandom(77, c, 2) * 0.3);
    sun[c] = clamp01(warmth[c]! * 0.7 + (1 - rain[c]!) * 0.4);
  }
  const planet: Planet = {
    seed: 'earth',
    grid,
    terrain,
    height,
    warmth,
    rain,
    biome,
    ash: new Float32Array(n),
    coast,
    river: new Int32Array(n).fill(-1),
    flow,
    fertile,
    ore,
    wind,
    sun,
    heat: new Float32Array(n),
    region: new Int16Array(n),
    ruins: [],
    starts: [],
  };
  return {
    planet,
    zones: zonesOf(grid, planet, nations),
    rivers,
    towns: new Map(
      Object.entries(CITIES).map(([iso, list]) => [iso, list.map(([lat, lon]) => dirOf(lon, lat))]),
    ),
    style: (cell) => {
      const { lon, lat } = lonLatOf(...cellCenter(grid, cell));
      return styleOf(lon, lat);
    },
  };
}

/** The world of a game that is not set on the real Earth, back from its seed. */
export function inventedWorld(atlas: WorldAtlas): Earth {
  const { planet, owner, seats } = chartWorld(atlas.seed, atlas.regions);
  const { grid, height, warmth, rain, coast, flow, terrain } = planet;
  const cells = new Map<string, number[]>();
  owner.forEach((o, c) => {
    if (o) cells.set(o, [...(cells.get(o) ?? []), c]);
  });
  const towns = new Map<string, V3[]>();
  for (const [id, seat] of seats) {
    const list = [cellCenter(grid, seat) as V3];
    const good = (cells.get(id) ?? [])
      .filter((c) => height[c]! > 0.008 && height[c]! < 0.3 && warmth[c]! > 0.2)
      .map((c) => ({
        c,
        v:
          (coast[c] ? 0.5 : 0) +
          (flow[c]! > 0 ? 0.6 : 0) +
          rain[c]! * 0.4 -
          height[c]! +
          cellRandom(terrain.seed, c, 21) * 0.7,
      }))
      .sort((a, b) => b.v - a.v);
    for (const { c } of good) {
      if (list.length >= 8) break;
      const p = cellCenter(grid, c) as V3;
      if (list.every((q) => dot(p, q) < Math.cos(0.085))) list.push(p);
    }
    towns.set(id, list);
  }
  return {
    planet,
    zones: { iso: owner, cells },
    towns,
    // Built for the weather: timber and brick in the cold, clay where it is dry.
    style: (c) => {
      const w = warmth[c]!;
      if (w < 0.42) return 3;
      if (rain[c]! < 0.4) return 2;
      return w > 0.74 ? 1 : 0;
    },
  };
}

// ---------------------------------------------------------------------------
// What stands on it
// ---------------------------------------------------------------------------

/** What the map needs to know of a nation to build it. */
export type EarthNation = {
  iso: string;
  /** Economy against the largest one, 0..1. */
  weight: number;
  sectors: { agriculture: number; industry: number; services: number; tech: number };
  /** Great works finished on Earth (ids of the cosmos projects). */
  works: readonly string[];
};

/** Region of the world → how its walls and roofs look (see settle's STYLES). */
function styleOf(lon: number, lat: number): number {
  if (lon < -30) return 1;
  if (lat > 36 && lon < 45) return lat > 49 ? 3 : 0;
  if (lon < 62) return 2;
  return lat > 48 ? 3 : lat < -8 ? 1 : lat > 29 ? 0 : 2;
}

const dot = (a: readonly number[], b: readonly number[]) =>
  a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** Smallest angle between two districts, so their streets do not run together. */
const APART = 4.3 / 100;

export type Seats = ReadonlyMap<string, { lon: number; lat: number }>;

/** Turns the nations of a game into districts and roads for the world renderer. */
export class EarthBuilder {
  private readonly ids = new Map<string, number>();
  private readonly paths = new Map<string, number[] | null>();
  private readonly linkIds = new Map<string, number>();
  /** Where each nation's capital ended up. */
  readonly seats = new Map<string, { lon: number; lat: number }>();
  constructor(private readonly earth: Earth) {}

  /** The seat of every nation that has cities, before anything is built. */
  private seatCell(iso: string): number | null {
    const at = this.earth.towns.get(iso)?.[0];
    const own = this.earth.zones.cells.get(iso);
    if (at) return this.settle(iso, at);
    return own ? own[Math.floor(own.length / 2)]! : null;
  }

  /** The nearest cell a town can stand on. */
  private settle(iso: string, dir: V3): number | null {
    const { grid, height } = this.earth.planet;
    const owner = this.earth.zones.iso;
    let best: number | null = null;
    let score = -Infinity;
    for (const c of cellsWithin(grid, cellAt(grid, dir), 2)) {
      const h = height[c]!;
      if (h < 0.006 || h > 0.42) continue;
      const wet = grid.neighbors[c]!.filter((k) => height[k]! < 0).length;
      const away = Math.acos(Math.min(1, dot(cellCenter(grid, c), dir))) / grid.spacing;
      const s = -away * 3.4 - (owner[c] === iso ? 0 : 2.4) - wet * 0.18 - h * 2;
      if (s > score) {
        score = s;
        best = c;
      }
    }
    return best;
  }

  build(nations: readonly EarthNation[], tick: number): World {
    const { grid } = this.earth.planet;
    const districts: District[] = [];
    const taken: V3[] = [];
    const clear = (cell: number, gap = APART) => {
      const p = cellCenter(grid, cell);
      return taken.every((q) => dot(p, q) < Math.cos(gap));
    };
    const cities: { iso: string; cell: number; level: 1 | 2 | 3 }[] = [];
    const add = (
      nation: number,
      cell: number,
      kind: DistrictKind,
      level: 1 | 2 | 3,
      growth: number,
    ) => {
      taken.push([...cellCenter(grid, cell)] as V3);
      districts.push({
        cell,
        nation,
        kind,
        name: '',
        level,
        founded: 0,
        travel: 0,
        built: 1,
        upgrade: 0,
        pop: 100,
        growth,
        condition: 1,
        power: 1,
        water: 1,
        supply: 1,
        staff: 1,
        output: 1,
        morale: 0.7,
        restless: 0,
      });
    };

    const order = [...nations].sort((a, b) => b.weight - a.weight);
    const nationOf = (iso: string, cell: number) => {
      let id = this.ids.get(iso);
      if (id === undefined) {
        id = this.ids.size * 4 + this.earth.style(cell);
        this.ids.set(iso, id);
      }
      return id;
    };
    // Every capital first, so no neighbour's suburb takes its place.
    for (const n of order) {
      const cell = this.seatCell(n.iso);
      if (cell === null || !clear(cell, 3.4 / 100)) continue;
      const level = n.weight > 0.55 ? 3 : n.weight > 0.2 ? 2 : 1;
      add(nationOf(n.iso, cell), cell, 'city', level, 0.6 + n.weight * 0.4);
      cities.push({ iso: n.iso, cell, level });
      const [x, y, z] = cellCenter(grid, cell);
      this.seats.set(n.iso, lonLatOf(x, y, z));
    }
    for (const n of order) {
      const towns = this.earth.towns.get(n.iso) ?? [];
      const seat = cities.find((c) => c.iso === n.iso);
      if (!seat) continue;
      const nation = this.ids.get(n.iso)!;
      const many = Math.round((towns.length - 1) * clamp01(0.3 + n.weight * 1.1));
      towns.slice(1, 1 + many).forEach((at, i) => {
        const cell = this.settle(n.iso, at);
        if (cell === null || !clear(cell)) return;
        const level = i < 2 && n.weight > 0.5 ? 2 : 1;
        add(nation, cell, 'city', level, 0.45 + n.weight * 0.5);
        cities.push({ iso: n.iso, cell, level });
      });
      this.works(n, nation, seat.cell, clear, add);
    }
    return {
      version: 1,
      seed: 'earth',
      mode: 'free',
      challenge: 1,
      tick,
      nations: [],
      districts,
      links: this.links(districts),
      nextLink: 0,
      healed: {},
      hazards: [],
      ruins: [],
      laws: [],
      lawWait: {},
      favour: {},
      dilemma: null,
      seen: [],
      story: { chapter: 0, done: false },
      orbit: { stage: 0, progress: 0 },
      log: [],
      history: [],
      rng: 0,
    };
  }

  /** Farms, ports, factories and the great works, where the land suits them. */
  private works(
    n: EarthNation,
    nation: number,
    seat: number,
    clear: (cell: number, gap?: number) => boolean,
    add: (nation: number, cell: number, kind: DistrictKind, level: 1 | 2 | 3, g: number) => void,
  ): void {
    const { planet, zones } = this.earth;
    const { grid } = planet;
    const own = (zones.cells.get(n.iso) ?? []).filter(
      (c) => planet.height[c]! > 0.008 && planet.height[c]! < 0.4,
    );
    if (own.length === 0) return;
    const home = cellCenter(grid, seat);
    const near = (c: number) => Math.acos(Math.min(1, dot(cellCenter(grid, c), home)));
    const worth: Partial<Record<DistrictKind, (c: number) => number>> = {
      farm: (c) => planet.fertile[c]! * 2 + (planet.flow[c]! > 0 ? 0.3 : 0),
      harbor: (c) => (planet.coast[c] ? 1.5 : -9),
      mine: (c) => planet.ore[c]! * 2,
      solar: (c) => planet.sun[c]! * 1.6,
      wind: (c) => planet.wind[c]! * 1.6,
      forge: (c) => 0.6 + planet.ore[c]! * 0.4,
      works: () => 0.8,
      campus: () => 0.8,
      reactor: (c) => (planet.flow[c]! > 0 || planet.coast[c] ? 1 : 0.4),
      bastion: (c) => near(c) * 1.4,
      spaceport: (c) => (planet.coast[c] ? 1 : 0) + planet.warmth[c]!,
      grove: (c) => planet.rain[c]!,
    };
    const put = (kind: DistrictKind, level: 1 | 2 | 3) => {
      let best = -1;
      let score = -4;
      for (const c of own) {
        const s = worth[kind]!(c) - near(c) * 1.6 + cellRandom(c, nation, 5) * 0.35;
        if (s > score && clear(c)) {
          score = s;
          best = c;
        }
      }
      if (best >= 0) add(nation, best, kind, level, 0.5 + n.weight * 0.5);
    };
    const GREAT: Record<string, DistrictKind> = {
      earth_spaceport: 'spaceport',
      earth_fusion: 'reactor',
      earth_quantum_net: 'campus',
      earth_smart_grid: 'solar',
      earth_planetary_grid: 'wind',
      earth_arcologies: 'city',
    };
    worth.city = () => 1;
    for (const w of n.works) if (GREAT[w]) put(GREAT[w], 3);
    const s = n.sectors;
    const list: DistrictKind[] = [];
    if (n.weight > 0.02) list.push('farm', 'harbor');
    if (n.weight > 0.14) list.push(s.industry > 0.3 ? 'forge' : 'works', 'wind');
    if (n.weight > 0.24) list.push('mine', s.tech > 0.09 ? 'campus' : 'farm');
    if (n.weight > 0.34) list.push('solar', 'bastion', 'works');
    if (n.weight > 0.5) list.push('reactor', 'harbor', 'farm', 'forge');
    if (n.weight > 0.7) list.push('spaceport', 'campus', 'farm', 'wind', 'grove');
    const level = n.weight > 0.6 ? 2 : 1;
    // A country has room for about one site in five zones.
    for (const kind of list.slice(0, Math.ceil(own.length / 3))) put(kind, level);
  }

  private links(districts: readonly District[]): Link[] {
    const { planet } = this.earth;
    const { grid, height } = planet;
    const out: Link[] = [];
    const route = (a: number, b: number, sea: boolean, most: number): number[] | null => {
      const key = `${sea ? 's' : 'l'}${Math.min(a, b)}-${Math.max(a, b)}`;
      let path = this.paths.get(key);
      if (path === undefined) {
        path = findPath(
          grid,
          a,
          b,
          sea
            ? (c) => (height[c]! < 0 ? 1 : Infinity)
            : (c) => (height[c]! < 0 ? 5 : 1 + Math.max(0, height[c]! - 0.12) * 9),
          sea ? 5000 : 900,
        );
        this.paths.set(key, path);
      }
      return path && path.length <= most ? path : null;
    };
    const push = (nation: number, kind: Link['kind'], a: number, b: number, path: number[]) => {
      const key = `${kind}${a}-${b}`;
      let id = this.linkIds.get(key);
      if (id === undefined) {
        id = this.linkIds.size + 1;
        this.linkIds.set(key, id);
      }
      out.push({ id, nation, kind, a, b, path, built: 1, load: 0.55 });
    };
    const arc = (a: number, b: number) =>
      Math.acos(Math.min(1, dot(cellCenter(grid, a), cellCenter(grid, b))));
    const byNation = new Map<number, District[]>();
    for (const d of districts) byNation.set(d.nation, [...(byNation.get(d.nation) ?? []), d]);
    for (const [nation, list] of byNation) {
      const joined = [list[0]!];
      const rest = list.slice(1);
      while (rest.length > 0) {
        let pick: [number, District] | null = null;
        let gap = 0.5;
        rest.forEach((d, i) => {
          for (const j of joined) {
            const g = arc(d.cell, j.cell);
            if (g < gap) {
              gap = g;
              pick = [i, j];
            }
          }
        });
        if (!pick) break;
        const [i, j] = pick as [number, District];
        const d = rest.splice(i, 1)[0]!;
        const path = route(j.cell, d.cell, false, 13);
        if (path) {
          push(
            nation,
            j.kind === 'city' && d.kind === 'city' ? 'rail' : 'road',
            j.cell,
            d.cell,
            path,
          );
          joined.push(d);
        }
      }
    }
    // Shipping: every port trades with the two nearest abroad.
    const ports = districts.filter((d) => d.kind === 'harbor');
    const done = new Set<string>();
    for (const p of ports) {
      const abroad = ports
        .filter((q) => q.nation !== p.nation)
        .sort((a, b) => arc(p.cell, a.cell) - arc(p.cell, b.cell));
      let n = 0;
      for (const q of abroad.slice(0, 5)) {
        const [a, b] = p.cell < q.cell ? [p.cell, q.cell] : [q.cell, p.cell];
        if (n >= 2) break;
        n += 1;
        if (done.has(`${a}-${b}`)) continue;
        const path = route(a, b, true, 30);
        if (!path) continue;
        done.add(`${a}-${b}`);
        push(p.nation, 'sea', a, b, path);
      }
    }
    return out;
  }
}
