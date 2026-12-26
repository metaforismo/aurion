// How the living planet works, week by week: people move in where life is
// good, districts turn what the land gives into what others need, and roads
// carry it all until they choke.
//
// Pure functions over the saved state plus the planet read from its seed.

import { HOMES, KINDS, LAWS, LAW_SLOTS, LEVEL, LINKS, NEEDS, RECIPE, SALVAGE, SPRAWL, STORE, WEEKS, YIELD, DISCOVERIES, type Discovery } from './catalog.js';
import { arc, cellsWithin, findPath } from './grid.js';
import { cellRandom } from './noise.js';
import { biomeAt, isLand, type Planet } from './planet.js';
import { VOICES, type District, type DistrictKind, type Flow, type Link, type LinkKind, type LogEntry, type Nation, type StockId, type Voice, type World } from './types.js';

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** -1 deep winter .. 1 high summer in the northern half. */
export function season(tick: number): number {
  return Math.sin(((tick % WEEKS) / WEEKS) * Math.PI * 2);
}

/** Repeatable chance: every draw moves the world's counter on. */
export function roll(world: World): number {
  world.rng = (world.rng + 1) >>> 0;
  return cellRandom(world.rng, world.tick, 17);
}

export function log(world: World, entry: Omit<LogEntry, 'tick'>): void {
  world.log.push({ tick: world.tick, ...entry });
  if (world.log.length > 80) world.log.splice(0, world.log.length - 80);
}

export const districtAt = (world: World, cell: number) => world.districts.find((d) => d.cell === cell);
export const isOpen = (d: District) => d.built >= 1;
export const player = (world: World) => world.nations[0]!;
export const has = (n: Nation, tech: string) => n.tech.includes(tech);
export const lawOn = (world: World, n: Nation, id: string) => n.id === 0 && world.laws.includes(id);

/** Ash on a cell today. */
export function ashOn(world: World, planet: Planet, cell: number): number {
  return planet.ash[cell]! * (1 - (world.healed[cell] ?? 0));
}

// ---------------------------------------------------------------------------
// What a place is good for
// ---------------------------------------------------------------------------

/** How well a vocation would do on a cell: 0 useless, 1 fair, up to 1.5. */
export function siteValue(world: World, planet: Planet, cell: number, kind: DistrictKind): number {
  const h = planet.height[cell]!;
  const ash = ashOn(world, planet, cell);
  const water = planet.flow[cell]! > 0 ? 1 : planet.coast[cell] ? 0.8 : Math.max(0.15, planet.rain[cell]! * 0.75);
  const mild = clamp01(1.25 - Math.abs(planet.warmth[cell]! - 0.58) * 1.9);
  switch (kind) {
    case 'city':
      return clamp01(0.35 + mild * 0.55 + water * 0.25 - Math.max(0, h - 0.18) * 1.6) * 1.15;
    case 'farm':
      return clamp01(planet.fertile[cell]! * (1 - ash) + (world.healed[cell] ?? 0) * 0.35) * 1.5;
    case 'spring':
      return water * 1.25 * (planet.warmth[cell]! < 0.2 ? 0.6 : 1);
    case 'mine':
      return 0.15 + planet.ore[cell]! * 1.35;
    case 'forge':
    case 'works':
      return clamp01(0.75 + water * 0.2 - Math.max(0, h - 0.2) * 1.2 + (neighbours(world, planet, cell, kind === 'forge' ? 'mine' : 'forge') > 0 ? 0.25 : 0)) * 1.1;
    case 'wind':
      return planet.wind[cell]! * 1.6;
    case 'solar':
      return planet.sun[cell]! * 1.35;
    case 'reactor':
      return clamp01(0.4 + water * 0.6 + planet.heat[cell]! * 0.4) * 1.1;
    case 'campus':
      return clamp01(0.55 + mild * 0.4 + (neighbours(world, planet, cell, 'city') > 0 ? 0.25 : 0)) * 1.1;
    case 'clinic':
      return clamp01(0.6 + mild * 0.25 + (neighbours(world, planet, cell, 'city') > 0 ? 0.3 : 0)) * 1.1;
    case 'grove':
      return 0.6 + Math.max(planet.rain[cell]! * 0.5, ash * 0.9);
    case 'harbor':
      return planet.coast[cell] ? 0.9 + planet.flow[cell]! * 0.4 : 0;
    case 'spaceport':
      return clamp01(1.1 - Math.abs(Math.asin(planet.grid.centers[cell * 3 + 1]!)) * 0.7 - Math.max(0, h - 0.2)) * 1.2;
    case 'bastion':
      return 0.7 + Math.min(0.6, h * 1.6);
  }
}

function neighbours(world: World, planet: Planet, cell: number, kind: DistrictKind): number {
  return planet.grid.neighbors[cell]!.filter((c) => districtAt(world, c)?.kind === kind).length;
}

/** Danger that hangs over a cell: heat under it, storms on the coast. */
export function siteRisk(planet: Planet, cell: number): number {
  return clamp01(planet.heat[cell]! * 0.75 + (planet.coast[cell] ? planet.warmth[cell]! * 0.4 : 0));
}

/** Can people live there at all? Returns the reason when they cannot. */
export function groundIssue(world: World, planet: Planet, cell: number, kind?: DistrictKind): string | null {
  if (!isLand(planet, cell)) return 'sea';
  if (districtAt(world, cell)) return 'taken';
  if (world.ruins.some((r) => r.cell === cell)) return 'ruin';
  if (planet.height[cell]! > 0.6) return 'peak';
  if (biomeAt(planet, cell) === 'ice') return 'ice';
  if (ashOn(world, planet, cell) > 0.35 && kind !== 'grove' && kind !== 'mine') return 'ash';
  return null;
}

export const REACH = 6;

/** Whose land a cell is: the nation with the strongest pull on it, or -1. */
export function ownerOf(world: World, planet: Planet, cell: number): number {
  let best = -1;
  let pull = 0;
  for (const d of world.districts) {
    const steps = arc(planet.grid, d.cell, cell) / planet.grid.spacing;
    if (steps > 3.2) continue;
    const p = (0.6 + d.growth * 0.6 + d.morale * 0.3 + (d.kind === 'bastion' ? 0.5 : 0)) / (0.6 + steps);
    if (p > pull) {
      pull = p;
      best = d.nation;
    }
  }
  return best;
}

export type FoundPlan = { from: number; path: number[]; by: LinkKind; coins: number; materials: number; weeks: number };

/** How settlers would get to a cell, and what the whole thing costs. */
export function planFoundation(world: World, planet: Planet, nation: Nation, cell: number, kind: DistrictKind): FoundPlan | string {
  const issue = groundIssue(world, planet, cell, kind);
  if (issue) return issue;
  const def = KINDS[kind];
  if (def.tech && !has(nation, def.tech) && world.mode !== 'creative') return 'tech';
  if (kind === 'harbor' && !planet.coast[cell]) return 'coast';
  const owner = ownerOf(world, planet, cell);
  if (owner !== -1 && owner !== nation.id) return 'foreign';
  const own = world.districts.filter((d) => d.nation === nation.id && isOpen(d));
  const near = own.map((d) => ({ d, steps: arc(planet.grid, d.cell, cell) / planet.grid.spacing })).sort((a, b) => a.steps - b.steps);
  if (near.length === 0) return 'far';
  const landCost = (c: number) => (planet.height[c]! < 0 ? Infinity : planet.height[c]! > 0.6 ? 6 : 1 + planet.height[c]! * 3 + ashOn(world, planet, c) * 2);
  let route: { from: number; path: number[]; by: LinkKind } | null = null;
  for (const { d, steps } of near.slice(0, 3)) {
    if (steps > REACH) break;
    const path = findPath(planet.grid, d.cell, cell, landCost, 500);
    if (path && path.length - 1 <= REACH + 2 && (!route || path.length < route.path.length)) route = { from: d.cell, path, by: 'road' };
  }
  if (!route) {
    // By sea, from a harbour (or any shore once the routes are known).
    const ports = own.filter((d) => planet.coast[d.cell] && (d.kind === 'harbor' || has(nation, 'searoutes')));
    if (planet.coast[cell]) {
      for (const d of ports) {
        const range = has(nation, 'searoutes') ? 40 : 18;
        if (arc(planet.grid, d.cell, cell) / planet.grid.spacing > range) continue;
        const path = findPath(planet.grid, d.cell, cell, (c) => (planet.height[c]! < 0 ? 1 : Infinity), 2600);
        if (path && (!route || path.length < route.path.length)) route = { from: d.cell, path, by: 'sea' };
      }
    }
  }
  if (!route) return near[0]!.steps > REACH ? 'far' : 'route';
  const steps = route.path.length - 1;
  const cheap = has(nation, 'alloys') ? 0.8 : 1;
  const link = LINKS[route.by];
  const sprawl = 1 + Math.max(0, world.districts.filter((d) => d.nation === nation.id).length - SPRAWL.free) * SPRAWL.step;
  const hard = sprawl * (world.mode === 'creative' ? 0 : [0.8, 1, 1.2][nation.id === 0 ? world.challenge : 1]!);
  return {
    ...route,
    coins: Math.round((def.coins + link.coins * steps) * hard),
    materials: Math.round((def.materials + link.materials * steps) * cheap * hard),
    weeks: Math.max(1, Math.round((def.weeks * (has(nation, 'prefab') ? 0.7 : 1) + steps * link.weeks) * (world.mode === 'creative' ? 0.25 : 1))),
  };
}

// ---------------------------------------------------------------------------
// The council
// ---------------------------------------------------------------------------

/** Weight (shares of 1) and mood (0..1) of each voice of the council. */
export function voices(world: World): Record<Voice, { weight: number; mood: number }> {
  const out = Object.fromEntries(VOICES.map((v) => [v, { weight: 0.06, mood: 0 }])) as Record<Voice, { weight: number; mood: number }>;
  const seats = Object.fromEntries(VOICES.map((v) => [v, 0])) as Record<Voice, number>;
  for (const d of world.districts) {
    if (d.nation !== 0 || !isOpen(d)) continue;
    const v = KINDS[d.kind].voice;
    const w = 1 + d.pop / 220 + (d.level - 1) * 0.5;
    out[v].weight += w;
    out[v].mood += d.morale * w;
    seats[v] += w;
  }
  const total = VOICES.reduce((a, v) => a + out[v].weight, 0);
  for (const v of VOICES) {
    out[v].mood = seats[v] > 0 ? out[v].mood / seats[v] : 0.5;
    out[v].weight /= total;
  }
  return out;
}

/** Share of the council in favour of a law, and each voice's part in it. */
export function lawSupport(world: World, id: string): { total: number; by: Record<Voice, number> } {
  const def = LAWS.find((l) => l.id === id)!;
  const vs = voices(world);
  const by = {} as Record<Voice, number>;
  let total = 0;
  for (const v of VOICES) {
    by[v] = clamp01(0.46 + def.mood[v] * 0.19 + (vs[v].mood - 0.55) * 0.5 + (world.favour[v] ?? 0));
    total += by[v] * vs[v].weight;
  }
  return { total, by };
}

export const lawSlots = (world: World) => LAW_SLOTS + (has(player(world), 'rights') ? 1 : 0) + (has(player(world), 'union') ? 1 : 0);

// ---------------------------------------------------------------------------
// Discoveries
// ---------------------------------------------------------------------------

export const discovery = (id: string): Discovery | undefined => DISCOVERIES.find((x) => x.id === id);
export const canStudy = (n: Nation, x: Discovery) => !has(n, x.id) && x.needs.every((k) => has(n, k));

// ---------------------------------------------------------------------------
// A week
// ---------------------------------------------------------------------------

export const emptyFlow = (): Flow => ({
  coins: 0, taxes: 0, trade: 0, upkeep: 0, food: 0, ore: 0, materials: 0, goods: 0, power: 0, powerNeed: 0, water: 0, waterNeed: 0, knowledge: 0, pop: 0, homes: 0, workers: 0, jobs: 0, care: 0, morale: 0, nature: 1,
});

export function storeLimit(world: World, n: Nation, id: StockId): number {
  let k = 1;
  for (const d of world.districts) {
    if (d.nation !== n.id || !isOpen(d)) continue;
    if (d.kind === 'harbor') k += 0.45 * LEVEL[d.level]!;
    if (d.kind === 'city') k += 0.12 * LEVEL[d.level]!;
  }
  if (id === 'food' && lawOn(world, n, 'granaries')) k *= 1.8;
  return Math.round(STORE[id] * k);
}

/** Homes a city offers. */
export function homesOf(world: World, n: Nation, d: District): number {
  if (d.kind !== 'city') return 6 * LEVEL[d.level]! * d.growth;
  return HOMES[d.level]! * (0.35 + d.growth * 0.65) * (lawOn(world, n, 'openhomes') ? 1.15 : 1);
}

/** Which links reach each district from the capital, and how loaded they are. */
function network(world: World, n: Nation): Map<number, number> {
  const own = world.districts.filter((d) => d.nation === n.id && isOpen(d));
  const links = world.links.filter((l) => l.nation === n.id);
  for (const l of links) l.load = 0;
  const open = links.filter((l) => l.built >= 1);
  const at = new Map<number, { cost: number; via: Link | null; prev: number }>([[n.capital, { cost: 0, via: null, prev: -1 }]]);
  const queue = [n.capital];
  while (queue.length > 0) {
    queue.sort((a, b) => at.get(a)!.cost - at.get(b)!.cost);
    const c = queue.shift()!;
    for (const l of open) {
      const to = l.a === c ? l.b : l.b === c ? l.a : -1;
      if (to < 0) continue;
      const cost = at.get(c)!.cost + (l.path.length - 1) / (l.kind === 'rail' ? 3 : l.kind === 'sea' ? 1.6 : 1);
      const seen = at.get(to);
      if (seen && seen.cost <= cost) continue;
      at.set(to, { cost, via: l, prev: c });
      queue.push(to);
    }
  }
  for (const d of own) {
    const freight = 1.6 + d.pop / 55 + (d.kind === 'city' ? 0 : LEVEL[d.level]! * 2.1);
    let c = d.cell;
    for (let guard = 0; guard < 60; guard += 1) {
      const step = at.get(c);
      if (!step?.via) break;
      step.via.load += freight;
      c = step.prev;
    }
  }
  const boost = has(n, 'maglev') ? 2 : 1;
  for (const l of open) l.load /= LINKS[l.kind].carries * (l.kind === 'rail' ? boost : 1);
  const supply = new Map<number, number>();
  const cut = has(n, 'drones') ? 0.7 : 0.35;
  for (const d of own) {
    let share = 1;
    let c = d.cell;
    if (!at.has(c)) share = cut;
    for (let guard = 0; guard < 60; guard += 1) {
      const step = at.get(c);
      if (!step?.via) break;
      if (step.via.load > 1) share = Math.min(share, 1 / step.via.load);
      c = step.prev;
    }
    supply.set(d.cell, Math.max(cut * 0.8, share));
  }
  return supply;
}

/** Nature round a cell, 0 ruined .. 1 whole. */
export function natureAt(world: World, planet: Planet, cell: number): number {
  let harm = 0;
  for (const d of world.districts) {
    if (!isOpen(d)) continue;
    const steps = arc(planet.grid, d.cell, cell) / planet.grid.spacing;
    if (steps > 3.2) continue;
    const k = KINDS[d.kind].harm * LEVEL[d.level]! ** 0.7;
    const strict = d.nation === 0 && world.laws.includes('greenbelt') ? 0.6 : 1;
    harm += (k > 0 ? k * strict : k * d.staff) / (0.8 + steps);
  }
  return clamp01(1 - harm - ashOn(world, planet, cell) * 0.4);
}

/** Move one nation on by a week. */
export function stepNation(world: World, planet: Planet, n: Nation): void {
  const own = world.districts.filter((d) => d.nation === n.id);
  const open = own.filter(isOpen);
  const f = emptyFlow();
  const s = season(world.tick);
  const easy = n.id === 0 ? [1.15, 1, 0.9][world.challenge]! : 1;
  const creative = world.mode === 'creative' && n.id === 0;

  // People and work.
  for (const d of open) {
    f.pop += d.pop;
    f.homes += homesOf(world, n, d);
    f.jobs += KINDS[d.kind].jobs * LEVEL[d.level]! * (0.35 + d.growth * 0.65) * (has(n, 'automation') ? 0.8 : 1);
  }
  f.workers = f.pop * 0.5;
  const crew = f.jobs > 0 ? Math.min(1, f.workers / f.jobs) : 1;
  const supply = network(world, n);

  // Power and water first: everything else leans on them.
  const shift = lawOn(world, n, 'nightshift') ? 1.18 : 1;
  const size = (d: District) => LEVEL[d.level]! * (0.35 + d.growth * 0.65) * (0.4 + d.condition * 0.6);
  const site = (d: District) => siteValue(world, planet, d.cell, d.kind);
  for (const d of open) {
    d.supply = supply.get(d.cell) ?? 0.35;
    d.staff = crew * (0.4 + 0.6 * d.supply);
    const lat = planet.grid.centers[d.cell * 3 + 1]!;
    if (d.kind === 'wind') d.output = YIELD.wind * size(d) * site(d) * d.staff * (has(n, 'longblades') ? 1.3 : 1) * (1 - s * lat * 0.2);
    else if (d.kind === 'solar') d.output = YIELD.solar * size(d) * site(d) * d.staff * (has(n, 'storage') ? 1.35 : 1) * (1 + s * lat * 0.35);
    else if (d.kind === 'reactor') d.output = YIELD.reactor * size(d) * site(d) * d.staff * (has(n, 'fusion') ? 2.1 : 1);
    else if (d.kind === 'spring') d.output = YIELD.water * size(d) * site(d) * d.staff * (0.45 + 0.55 * d.power);
    if (d.kind === 'wind' || d.kind === 'solar' || d.kind === 'reactor') f.power += d.output * easy;
    if (d.kind === 'spring') f.water += d.output * easy;
    f.powerNeed += d.kind === 'city' ? d.pop * NEEDS.power * (lawOn(world, n, 'lantern') ? 1.25 : 1) : KINDS[d.kind].power * size(d);
    f.waterNeed += d.kind === 'city' ? d.pop * NEEDS.water : KINDS[d.kind].water * size(d);
  }
  if (has(n, 'superconductors')) f.power *= 1.15;
  // Friends lend each other light.
  if (n.id === 0 && has(n, 'lightgrid')) f.power *= 1 + 0.06 * world.nations.filter((o) => o.id > 0 && (o.pact === 'trade' || o.pact === 'alliance')).length;
  if (n.id === 0 && world.orbit.stage >= 3) f.power += 220;
  if (n.id === 0 && world.orbit.stage >= 5) f.power += 900;
  if (creative) {
    f.power = Math.max(f.power, f.powerNeed * 1.1);
    f.water = Math.max(f.water, f.waterNeed * 1.1);
  }
  const lit = f.powerNeed > 0 ? Math.min(1, f.power / f.powerNeed) : 1;
  const wet = f.waterNeed > 0 ? Math.min(1, f.water / f.waterNeed) : 1;

  // Making things.
  const parched = world.hazards.filter((h) => h.kind === 'drought');
  let ore = 0;
  let forgeRoom = 0;
  let worksRoom = 0;
  for (const d of open) {
    d.power = d.kind === 'wind' || d.kind === 'solar' || d.kind === 'reactor' ? 1 : lit;
    d.water = wet;
    const run = d.staff * (0.3 + 0.7 * d.power) * shift;
    const lat = planet.grid.centers[d.cell * 3 + 1]!;
    if (d.kind === 'farm') {
      const calm = has(n, 'greenhouses') ? 0.12 : 0.4;
      const dry = parched.some((h) => arc(planet.grid, h.cell, d.cell) < h.reach) ? 0.45 : 1;
      d.output = YIELD.food * size(d) * site(d) * run * (0.35 + 0.65 * d.water) * (1 + s * Math.sign(lat || 1) * Math.min(1, Math.abs(lat) * 1.8) * calm) * (has(n, 'irrigation') ? 1.25 : 1) * dry * easy;
      f.food += d.output;
    } else if (d.kind === 'mine') {
      d.output = YIELD.ore * size(d) * site(d) * run * easy;
      ore += d.output;
    } else if (d.kind === 'forge') {
      d.output = YIELD.materials * size(d) * site(d) * run * (0.5 + 0.5 * d.water) * (has(n, 'tempering') ? 1.25 : 1) * easy;
      forgeRoom += d.output;
    } else if (d.kind === 'works') {
      d.output = YIELD.goods * size(d) * site(d) * run * (has(n, 'nanoforge') ? 1.5 : 1) * easy;
      worksRoom += d.output;
    } else if (d.kind === 'campus') {
      d.output = YIELD.knowledge * size(d) * site(d) * run * (has(n, 'schools') ? 1.3 : 1) * (lawOn(world, n, 'scholars') ? 1.25 : 1);
      f.knowledge += d.output;
    } else if (d.kind === 'clinic') {
      d.output = YIELD.care * size(d) * site(d) * run * (has(n, 'medicine') ? 1.4 : 1);
      f.care += d.output;
    } else if (d.kind === 'harbor') {
      d.output = YIELD.trade * size(d) * site(d) * run * (lawOn(world, n, 'freeports') ? 1.4 : 1);
      f.trade += d.output;
    } else if (d.kind === 'city') {
      d.output = d.pop;
      f.knowledge += (d.pop / 400) * lit;
    } else if (d.kind === 'grove' || d.kind === 'bastion' || d.kind === 'spaceport') {
      d.output = run;
    }
  }
  // Mines feed forges, forges feed workshops, as far as stocks go.
  const st = n.stocks;
  st.ore += ore;
  const smelted = Math.min(forgeRoom, st.ore / RECIPE.ore);
  st.ore -= smelted * RECIPE.ore;
  st.materials += smelted;
  // Workshops leave the builders their share: a third of the store is kept
  // back unless shops are short, and nothing is made that has no shelf.
  const wantGoods = f.pop * NEEDS.goods;
  const spare = Math.max(0, st.materials - storeLimit(world, n, 'materials') * 0.35);
  const short = Math.max(0, wantGoods * 1.3 - st.goods) * RECIPE.materials;
  const shelf = Math.max(0, storeLimit(world, n, 'goods') + wantGoods - st.goods);
  const made = Math.min(worksRoom, shelf, Math.max(0, Math.min(Math.max(spare, short), st.materials - 12)) / RECIPE.materials);
  st.materials -= made * RECIPE.materials;
  st.goods += made;
  const scrap = open.reduce((a, d) => a + (d.kind === 'city' ? SALVAGE * d.level * d.staff : 0), 0);
  st.materials += scrap;
  // A nation with a spaceport puts a quarter of its goods by for the launches.
  const keep = open.some((d) => d.kind === 'spaceport') ? Math.min(120, Math.max(0, st.goods - made) + made * 0.25) : 0;
  const gotGoods = Math.min(wantGoods, Math.max(0, st.goods - keep));
  st.goods -= gotGoods;
  const wantFood = f.pop * NEEDS.food;
  st.food += f.food;
  const gotFood = Math.min(wantFood, st.food);
  st.food -= gotFood;
  f.ore = ore - smelted * RECIPE.ore;
  f.materials = smelted + scrap - made * RECIPE.materials;
  f.goods = made - gotGoods;
  f.food -= wantFood;
  const fed = wantFood > 0 ? gotFood / wantFood : 1;
  const shops = wantGoods > 0 ? gotGoods / wantGoods : 1;
  const care = f.pop > 0 ? Math.min(1, (f.care * (lawOn(world, n, 'freecare') ? 1.3 : 1) + 60) / f.pop) : 1;

  // What does not fit in the stores is sold abroad for little.
  let sold = 0;
  for (const id of ['food', 'ore', 'materials', 'goods'] as const) {
    const over = st[id] - storeLimit(world, n, id);
    if (over > 0) {
      st[id] -= over;
      sold += over * ({ food: 0.012, ore: 0.12, materials: 0.3, goods: 0.4 } as const)[id];
    }
  }

  // Trade with those we have a pact with.
  for (const o of world.nations) {
    if (o.id === n.id || !o.alive) continue;
    const pact = n.id === 0 ? o.pact : o.id === 0 ? n.pact : 'trade';
    if (pact === 'trade' || pact === 'alliance') f.trade += Math.min(9, 1.2 + (o.flow.pop + n.flow.pop) / 420) * (n.id === 0 && has(n, 'envoys') ? 1.25 : 1);
    if (pact === 'embargo') f.trade -= 1.5;
  }

  // The books.
  f.taxes = f.pop * n.tax * (0.45 + 0.3 * lit + 0.25 * shops);
  f.trade += sold;
  let costs = 0;
  for (const d of open) costs += KINDS[d.kind].upkeep * LEVEL[d.level]!;
  for (const l of world.links) if (l.nation === n.id && l.built >= 1) costs += (l.path.length - 1) * (l.kind === 'rail' ? 0.16 : 0.05);
  if (n.id === 0) for (const id of world.laws) costs += LAWS.find((l) => l.id === id)!.cost * f.pop;
  f.upkeep = costs;
  f.coins = f.taxes + f.trade - f.upkeep;
  n.coins = creative ? Math.max(n.coins, 5000) : n.coins + f.coins;
  if (creative) st.materials = Math.max(st.materials, storeLimit(world, n, 'materials'));

  // Knowledge goes to the study under way.
  if (n.study.id) {
    const x = discovery(n.study.id)!;
    n.study.points += f.knowledge * (creative ? 8 : 1);
    if (n.study.points >= x.cost) {
      n.tech.push(x.id);
      n.study = { id: null, points: n.study.points - x.cost };
      log(world, { kind: 'discovery', ref: x.id, nation: n.id });
    }
  }

  // Life in each district.
  const taxed = (n.tax - 0.05) * 5.5;
  const broke = n.coins < 0 ? 0.12 : 0;
  let moraleSum = 0;
  let natureSum = 0;
  const full = f.homes > 0 ? f.pop / f.homes : 1;
  for (const d of open) {
    const nature = natureAt(world, planet, d.cell);
    natureSum += nature;
    const target = clamp01(
      0.17 + fed * 0.24 + d.power * 0.14 + d.water * 0.11 + shops * 0.1 + care * 0.1 + nature * 0.12 + d.supply * 0.07 - taxed - broke - Math.max(0, full - 1) * 0.4 -
        (lawOn(world, n, 'nightshift') ? 0.05 : 0) + (lawOn(world, n, 'lantern') ? 0.05 : 0) + (lawOn(world, n, 'greenbelt') ? 0.02 : 0) + (lawOn(world, n, 'watch') ? -0.02 : 0),
    );
    d.morale += (target - d.morale) * 0.12;
    moraleSum += d.morale * Math.max(1, d.pop);
    d.condition = clamp01(d.condition + (n.coins >= 0 ? 0.006 : -0.004) * d.supply + 0.002);
    // Streets fill where life is good, empty where it is not.
    d.growth = clamp01(d.growth + (d.morale - 0.42) * 0.028 * (0.4 + 0.6 * d.supply));
    if (d.upgrade > 0) {
      d.upgrade = Math.max(0, d.upgrade - (has(n, 'prefab') ? 1.4 : 1));
      if (d.upgrade === 0) {
        d.level = Math.min(3, d.level + 1) as District['level'];
        d.growth *= 0.62;
        if (n.id === 0) log(world, { kind: 'enlarged', cell: d.cell });
      }
    }
    d.restless = d.morale < 0.3 ? d.restless + 1 : Math.max(0, d.restless - 2);
  }
  f.morale = f.pop > 0 ? moraleSum / open.reduce((a, d) => a + Math.max(1, d.pop), 0) : 0.5;
  f.nature = open.length > 0 ? natureSum / open.length : 1;

  // Births, arrivals and departures, city by city.
  const born = (has(n, 'genome') ? 0.0052 : 0.0036) * (0.35 + care * 0.65);
  for (const d of open) {
    const room = homesOf(world, n, d);
    const pull = (d.morale - 0.45) * 0.022 + born - (1 - fed) * 0.02;
    const crowd = clamp01((room - d.pop) / Math.max(1, room * 0.22));
    const change = d.pop * pull * (pull > 0 ? crowd : 1) + (d.kind === 'city' && pull > 0 ? crowd * 0.5 * f.morale : 0);
    d.pop = Math.max(0.5, d.pop + change);
    if (d.pop > room) d.pop -= (d.pop - room) * 0.05;
  }

  // Building sites.
  for (const d of own) {
    if (isOpen(d)) continue;
    if (d.travel > 0) {
      d.travel -= 1;
      continue;
    }
    const weeks = KINDS[d.kind].weeks * (has(n, 'prefab') ? 0.7 : 1) * (creative ? 0.25 : 1);
    d.built = Math.min(1, d.built + 1 / weeks);
    if (d.built >= 1) {
      d.built = 1;
      d.pop = d.kind === 'city' ? 14 : 2;
      d.growth = 0.12;
      if (n.id === 0) log(world, { kind: 'built', cell: d.cell });
    }
  }
  for (const l of world.links) {
    if (l.nation !== n.id || l.built >= 1) continue;
    l.built = Math.min(1, l.built + 1 / Math.max(1, (l.path.length - 1) * LINKS[l.kind].weeks * (creative ? 0.25 : 1)));
    if (l.built >= 1 && n.id === 0 && l.kind !== 'road') log(world, { kind: 'linked', cell: l.b, ref: l.kind });
  }

  n.flow = f;
  n.light = lightOf(world, n, Math.min(f.power, f.powerNeed) * (0.55 + 0.45 * f.morale));
}

/** Power well used, on Kardashev's scale: a dark world is 0.30, type I is 1. */
export function lightOf(world: World, n: Nation, served: number): number {
  const sky = n.id === 0 ? [0, 25, 90, 420, 700, 2600][world.orbit.stage]! : 0;
  return 0.3 + 0.7 * (Math.log10(1 + (served + sky) / 22) / Math.log10(1 + 3200 / 22));
}

/** The whole planet's light: what every nation has rekindled together. */
export function worldLight(world: World): number {
  return world.nations.reduce((a, n) => a + (n.alive ? (n.light - 0.3) / 0.7 : 0), 0) / world.nations.length;
}

/** Cells a grove brings back to life, a little every week. */
export function healAsh(world: World, planet: Planet): void {
  for (const d of world.districts) {
    if (d.kind !== 'grove' || !isOpen(d)) continue;
    const n = world.nations[d.nation]!;
    const pace = 0.006 * LEVEL[d.level]! * d.staff * (has(n, 'ashseed') ? 2.4 : 1) * (world.mode === 'creative' ? 5 : 1);
    for (const c of cellsWithin(planet.grid, d.cell, 1 + d.level)) {
      if (planet.ash[c]! < 0.02) continue;
      const was = world.healed[c] ?? 0;
      if (was >= 1) continue;
      world.healed[c] = Math.min(1, was + pace);
      if (world.healed[c]! >= 1 && d.nation === 0 && c === d.cell) log(world, { kind: 'healed', cell: c });
    }
  }
}
