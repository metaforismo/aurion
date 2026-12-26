// A game on the living planet from the first week to the last: how a world
// starts, what the player can do, what happens on its own.
//
// Every entry point takes a world and returns a new one; the planet is read
// from the seed and never changes.

import { DISCOVERIES, KINDS, LAWS, LEVEL, LINKS, ORBIT, PRICE, RECIPE, WEEKS } from './catalog.js';
import { arc, cellsWithin, findPath } from './grid.js';
import { cellRandom, hashString } from './noise.js';
import { isLand, type Planet } from './planet.js';
import {
  ashOn, canStudy, clamp01, discovery, districtAt, emptyFlow, groundIssue, has, healAsh, homesOf, isOpen, lawSlots, lawSupport, log, ownerOf, planFoundation, player, roll, siteRisk, siteValue, stepNation, storeLimit,
} from './rules.js';
import { advanceStory } from './story.js';
import type { District, DistrictKind, HazardKind, Link, LinkKind, Mode, Nation, Outcome, Pact, StockId, Voice, World } from './types.js';

/** Names each nation gives its places. */
const NAMES: readonly (readonly string[])[] = [
  ['Auronia', 'Vespera', 'Lumera', 'Montelume', 'Sant’Orio', 'Fiordalba', 'Valchiara', 'Ponteoro', 'Ombralta', 'Rocca Lieve', 'Marefermo', 'Selvanera', 'Altofuoco', 'Dorsale', 'Campolungo', 'Solcavento', 'Terranova', 'Lanterna', 'Fontespina', 'Belvento', 'Casaluce', 'Portoquieto', 'Pianadoro', 'Cimabruna', 'Acquaviva', 'Braciere', 'Molo Vecchio', 'Radura', 'Tramonte', 'Levante'],
  ['Cala Velmar', 'Ysel', 'Marisca', 'Tornavela', 'Ondine', 'Porto Seren', 'Alissa', 'Verdemare', 'Nerida', 'Corallo', 'Lagora', 'Venturia', 'Sirenea', 'Bassacala', 'Isola Prima', 'Mareamica', 'Altavela', 'Salina', 'Brezza', 'Duna Chiara'],
  ['Sahr', 'Qasira', 'Tamazul', 'Ourien', 'Zarif', 'Nahara', 'Ksar Amer', 'Oum Sel', 'Tinzaria', 'Agadel', 'Rimal', 'Hoggara', 'Sirocca', 'Azalai', 'Medra', 'Tafrat', 'Oasi Nera', 'Erg Alto', 'Wadira', 'Barqa'],
  ['Vyrgrad', 'Halvik', 'Isenholm', 'Karelstad', 'Norheim', 'Frostvik', 'Bjornar', 'Skarn', 'Ulvenik', 'Tundrheim', 'Vinterborg', 'Grahult', 'Myrk', 'Steinvik', 'Osthavn', 'Rauma', 'Kaldur', 'Fenrik', 'Hvitnes', 'Eldby'],
];

export const NATION_KEYS = ['aurion', 'velmara', 'saharel', 'borea'] as const;

function placeName(world: World, nation: number): string {
  const used = new Set(world.districts.map((d) => d.name));
  const pool = NAMES[nation] ?? NAMES[0]!;
  const free = pool.find((x) => !used.has(x));
  if (free) return free;
  const base = pool[Math.floor(roll(world) * pool.length)]!;
  for (let i = 2; ; i += 1) if (!used.has(`${base} ${i}`)) return `${base} ${i}`;
}

function newDistrict(world: World, cell: number, nation: number, kind: DistrictKind, open: boolean): District {
  return {
    cell, nation, kind, name: placeName(world, nation), level: 1, founded: world.tick, travel: 0, built: open ? 1 : 0, upgrade: 0,
    pop: open ? (kind === 'city' ? 120 : 6) : 0, growth: open ? 0.55 : 0, condition: 1, power: 1, water: 1, supply: 1, staff: 1, output: 0, morale: 0.55, restless: 0,
  };
}

export type NewWorld = { seed: string; mode: Mode; challenge?: 0 | 1 | 2; rivals?: number };

export function createWorld(planet: Planet, opts: NewWorld): World {
  const world: World = {
    version: 1, seed: planet.seed, mode: opts.mode, challenge: opts.challenge ?? 1, tick: 0, nations: [], districts: [], links: [], nextLink: 1, healed: {}, hazards: [],
    ruins: planet.ruins.map((cell, i) => ({ cell, stage: i === 0 ? 'found' : 'hidden', weeks: 0 })),
    laws: [], lawWait: {}, favour: {}, dilemma: null, seen: [], story: { chapter: 0, done: false }, orbit: { stage: 0, progress: 0 }, log: [], history: [], rng: hashString(planet.seed) & 0xffff,
  };
  const count = Math.min(planet.starts.length, 1 + (opts.rivals ?? 3));
  for (let i = 0; i < count; i += 1) {
    const capital = planet.starts[i]!;
    world.nations.push({
      id: i, key: NATION_KEYS[i]!, capital, coins: i === 0 ? [520, 420, 340][world.challenge]! : 420, stocks: { food: 900, ore: 40, materials: 150, goods: 60 }, tax: 0.05,
      tech: [], study: { id: null, points: 0 }, opinion: i === 0 ? 0 : [0, 12, -8, 2][i]!, pact: 'none', flow: emptyFlow(), light: 0.3, alive: true, temper: [0, 1, 2, 0][i]!,
    });
    world.districts.push(newDistrict(world, capital, i, 'city', true));
    // The little that still works round each capital.
    for (const kind of ['farm', 'spring', 'wind'] as const) {
      const near = cellsWithin(planet.grid, capital, 2).filter((c) => !groundIssue(world, planet, c, kind));
      const cell = near.sort((a, b) => siteValue(world, planet, b, kind) - siteValue(world, planet, a, kind))[0];
      if (cell === undefined) continue;
      world.districts.push(newDistrict(world, cell, i, kind, true));
      const path = findPath(planet.grid, capital, cell, (c) => (planet.height[c]! < 0 ? 4 : 1), 400) ?? [capital, cell];
      world.links.push({ id: world.nextLink++, nation: i, kind: 'road', a: capital, b: cell, path, built: 1, load: 0 });
    }
  }
  for (const n of world.nations) stepNation(world, planet, n);
  // The first reckoning is only to know where things stand.
  for (const n of world.nations) n.coins = n.id === 0 ? [520, 420, 340][world.challenge]! : 420;
  if (opts.mode === 'creative') player(world).tech = DISCOVERIES.map((x) => x.id);
  return world;
}

const copy = (w: World): World => structuredClone(w);
const fail = (world: World, error: string): Outcome => ({ world, error });

// ---------------------------------------------------------------------------
// What the player (and the machine) can do
// ---------------------------------------------------------------------------

function placeFoundation(world: World, planet: Planet, n: Nation, cell: number, kind: DistrictKind): string | null {
  const plan = planFoundation(world, planet, n, cell, kind);
  if (typeof plan === 'string') return plan;
  if (n.coins < plan.coins) return 'coins';
  if (n.stocks.materials < plan.materials) return 'materials';
  n.coins -= plan.coins;
  n.stocks.materials -= plan.materials;
  const d = newDistrict(world, cell, n.id, kind, false);
  const quick = world.mode === 'creative' && n.id === 0 ? 0.25 : 1;
  d.travel = Math.round((plan.path.length - 1) * LINKS[plan.by].weeks * quick);
  world.districts.push(d);
  if (plan.path.length > 1) {
    world.links.push({ id: world.nextLink++, nation: n.id, kind: plan.by, a: plan.from, b: cell, path: plan.path, built: 0, load: 0 });
  }
  if (n.id === 0) log(world, { kind: 'founded', cell, ref: kind });
  return null;
}

export function found(world: World, planet: Planet, cell: number, kind: DistrictKind): Outcome {
  const w = copy(world);
  const error = placeFoundation(w, planet, player(w), cell, kind);
  return error ? fail(world, error) : { world: w };
}

/** Price of raising a district to its next level. */
export function enlargeCost(world: World, d: District): { coins: number; materials: number; weeks: number } {
  const def = KINDS[d.kind];
  const n = world.nations[d.nation]!;
  const k = d.level === 1 ? 1.5 : 2.6;
  return { coins: Math.round(def.coins * k), materials: Math.round((def.materials + 14) * k * (has(n, 'alloys') ? 0.8 : 1)), weeks: Math.round(def.weeks * (0.6 + d.level * 0.5)) };
}

export function enlargeIssue(world: World, d: District): string | null {
  if (!isOpen(d)) return 'building';
  if (d.level >= 3) return 'top';
  if (d.upgrade > 0) return 'building';
  if (d.growth < 0.6) return 'young';
  const c = enlargeCost(world, d);
  const n = world.nations[d.nation]!;
  if (n.coins < c.coins) return 'coins';
  if (n.stocks.materials < c.materials) return 'materials';
  return null;
}

function raise(world: World, d: District): string | null {
  const issue = enlargeIssue(world, d);
  if (issue) return issue;
  const c = enlargeCost(world, d);
  const n = world.nations[d.nation]!;
  n.coins -= c.coins;
  n.stocks.materials -= c.materials;
  d.upgrade = c.weeks;
  return null;
}

export function enlarge(world: World, cell: number): Outcome {
  const w = copy(world);
  const d = districtAt(w, cell);
  if (!d || d.nation !== 0) return fail(world, 'missing');
  const error = raise(w, d);
  return error ? fail(world, error) : { world: w };
}

/** Give a cell back to the land. Part of the materials is saved. */
export function dismantle(world: World, cell: number): Outcome {
  const w = copy(world);
  const d = districtAt(w, cell);
  const n = player(w);
  if (!d || d.nation !== 0) return fail(world, 'missing');
  if (d.cell === n.capital) return fail(world, 'capital');
  n.stocks.materials += KINDS[d.kind].materials * 0.4 * LEVEL[d.level]!;
  w.districts = w.districts.filter((x) => x.cell !== cell);
  w.links = w.links.filter((l) => l.a !== cell && l.b !== cell);
  // People find room elsewhere, not all of them.
  const cities = w.districts.filter((x) => x.nation === 0 && x.kind === 'city' && isOpen(x));
  for (const c of cities) c.pop += (d.pop * 0.7) / cities.length;
  return { world: w };
}

export type LinkPlan = { path: number[]; coins: number; materials: number; weeks: number };

export function planLink(world: World, planet: Planet, a: number, b: number, kind: LinkKind): LinkPlan | string {
  const n = player(world);
  const da = districtAt(world, a);
  const db = districtAt(world, b);
  if (!da || !db || a === b || da.nation !== 0 || db.nation !== 0 || !isOpen(da) || !isOpen(db)) return 'ends';
  const def = LINKS[kind];
  if (def.tech && !has(n, def.tech) && world.mode !== 'creative') return 'tech';
  if (world.links.some((l) => l.nation === 0 && l.kind === kind && ((l.a === a && l.b === b) || (l.a === b && l.b === a)))) return 'taken';
  if (kind === 'sea' && (!planet.coast[a] || !planet.coast[b])) return 'coast';
  const path = findPath(planet.grid, a, b, (c) => {
    const h = planet.height[c]!;
    if (kind === 'sea') return h < 0 ? 1 : Infinity;
    // Narrow straits can be bridged, at a price.
    return h < 0 ? (h > -0.12 ? 3.2 : Infinity) : 1 + h * 4;
  }, 2600);
  if (!path || path.length > 34) return 'route';
  const steps = path.length - 1;
  return { path, coins: Math.round(def.coins * steps * 1.4), materials: Math.round(def.materials * steps * (has(n, 'alloys') ? 0.8 : 1)), weeks: Math.round(def.weeks * steps) };
}

export function connect(world: World, planet: Planet, a: number, b: number, kind: LinkKind): Outcome {
  const plan = planLink(world, planet, a, b, kind);
  if (typeof plan === 'string') return fail(world, plan);
  const w = copy(world);
  const n = player(w);
  if (n.coins < plan.coins) return fail(world, 'coins');
  if (n.stocks.materials < plan.materials) return fail(world, 'materials');
  n.coins -= plan.coins;
  n.stocks.materials -= plan.materials;
  w.links.push({ id: w.nextLink++, nation: 0, kind, a, b, path: plan.path, built: 0, load: 0 });
  return { world: w };
}

export function study(world: World, id: string): Outcome {
  const x = discovery(id);
  if (!x) return fail(world, 'missing');
  if (!canStudy(player(world), x)) return fail(world, 'needs');
  const w = copy(world);
  player(w).study.id = id;
  return { world: w };
}

/** Buy (or, below zero, sell) on the open market. Harbours get better terms. */
export function marketPrice(world: World, id: StockId, amount: number): number {
  const ports = world.districts.filter((d) => d.nation === 0 && d.kind === 'harbor' && isOpen(d)).length;
  const terms = Math.min(0.3, ports * 0.1);
  return amount > 0 ? Math.ceil(PRICE[id] * amount * (1 - terms)) : -Math.floor(PRICE[id] * -amount * (0.35 + terms * 0.5));
}

export function market(world: World, id: StockId, amount: number): Outcome {
  const w = copy(world);
  const n = player(w);
  const price = marketPrice(w, id, amount);
  if (amount > 0 && n.coins < price) return fail(world, 'coins');
  if (amount > 0 && n.stocks[id] + amount > storeLimit(w, n, id)) return fail(world, 'full');
  if (amount < 0 && n.stocks[id] < -amount) return fail(world, id);
  n.coins -= price;
  n.stocks[id] += amount;
  return { world: w };
}

export function setTax(world: World, tax: number): Outcome {
  const w = copy(world);
  player(w).tax = Math.max(0.02, Math.min(0.1, tax));
  return { world: w };
}

/** Put a law to the council, or repeal it. */
export function vote(world: World, id: string): Outcome & { passed?: boolean } {
  const def = LAWS.find((l) => l.id === id);
  if (!def) return fail(world, 'missing');
  const w = copy(world);
  if (w.laws.includes(id)) {
    w.laws = w.laws.filter((l) => l !== id);
    w.lawWait[id] = w.tick + 12;
    return { world: w, passed: true };
  }
  if ((w.lawWait[id] ?? 0) > w.tick) return fail(world, 'wait');
  if (w.laws.length >= lawSlots(w)) return fail(world, 'slots');
  const passed = lawSupport(w, id).total > 0.5;
  if (passed) w.laws.push(id);
  else w.lawWait[id] = w.tick + 16;
  // Favours are spent on the vote, whichever way it goes.
  w.favour = {};
  log(w, { kind: passed ? 'law' : 'lawFailed', ref: id });
  return { world: w, passed };
}

export const FAVOUR_PRICE = 60;
export function court(world: World, voice: Voice): Outcome {
  const w = copy(world);
  const n = player(w);
  if (n.coins < FAVOUR_PRICE) return fail(world, 'coins');
  if ((w.favour[voice] ?? 0) >= 0.3) return fail(world, 'enough');
  n.coins -= FAVOUR_PRICE;
  w.favour[voice] = (w.favour[voice] ?? 0) + 0.1;
  return { world: w };
}

export const GIFT = 70;
export const PACT_AT: Record<'trade' | 'alliance', number> = { trade: 15, alliance: 60 };

export function gift(world: World, id: number): Outcome {
  const w = copy(world);
  const n = player(w);
  const o = w.nations[id];
  if (!o || id === 0) return fail(world, 'missing');
  if (n.coins < GIFT) return fail(world, 'coins');
  n.coins -= GIFT;
  o.coins += GIFT;
  o.opinion = Math.min(100, o.opinion + (has(n, 'envoys') ? 16 : 11));
  return { world: w };
}

export function setPact(world: World, id: number, pact: Pact): Outcome {
  const o = world.nations[id];
  if (!o || id === 0) return fail(world, 'missing');
  if ((pact === 'trade' || pact === 'alliance') && o.opinion < PACT_AT[pact]) return fail(world, 'opinion');
  const w = copy(world);
  const t = w.nations[id]!;
  if (pact === 'embargo') t.opinion = Math.max(-100, t.opinion - 30);
  if (pact === 'none' && t.pact !== 'embargo') t.opinion = Math.max(-100, t.opinion - 18);
  t.pact = pact;
  log(w, { kind: 'pact', ref: pact, nation: id });
  return { world: w };
}

export type Mission = 'learn' | 'sabotage' | 'whisper';
export const MISSION_COST: Record<Mission, number> = { learn: 90, sabotage: 120, whisper: 80 };

/** Chance that a mission against a nation comes off. */
export function missionOdds(world: World, id: number): number {
  const n = player(world);
  const mine = world.districts.filter((d) => d.nation === 0 && d.kind === 'bastion' && isOpen(d)).reduce((a, d) => a + LEVEL[d.level]!, 0);
  const theirs = world.districts.filter((d) => d.nation === id && d.kind === 'bastion' && isOpen(d)).reduce((a, d) => a + LEVEL[d.level]!, 0);
  return mine === 0 ? 0 : Math.max(0.12, Math.min(0.9, 0.42 + mine * 0.09 - theirs * 0.1 + (has(n, 'listeners') ? 0.18 : 0)));
}

export function mission(world: World, id: number, kind: Mission): Outcome & { success?: boolean } {
  const odds = missionOdds(world, id);
  const w = copy(world);
  const n = player(w);
  const o = w.nations[id];
  if (!o || id === 0) return fail(world, 'missing');
  if (odds === 0) return fail(world, 'bastion');
  if (n.coins < MISSION_COST[kind]) return fail(world, 'coins');
  n.coins -= MISSION_COST[kind];
  const success = roll(w) < odds;
  if (success) {
    if (kind === 'learn') {
      const x = DISCOVERIES.find((t) => has(o, t.id) && canStudy(n, t));
      if (x) {
        n.study = { id: x.id, points: Math.max(n.study.points, x.cost * 0.6) };
      } else n.study.points += 30;
    } else if (kind === 'sabotage') {
      const targets = w.districts.filter((d) => d.nation === id && isOpen(d) && d.kind !== 'city');
      const t = targets[Math.floor(roll(w) * targets.length)];
      if (t) t.condition = Math.max(0.1, t.condition - 0.5);
    } else {
      const edge = w.districts.filter((d) => d.nation === id && isOpen(d) && d.cell !== o.capital);
      const t = edge.sort((a, b) => a.morale - b.morale)[0];
      if (t) {
        t.morale = Math.max(0.05, t.morale - 0.25);
        t.restless += 10;
      }
    }
  } else o.opinion = Math.max(-100, o.opinion - 22);
  log(w, { kind: 'spy', ref: `${kind}.${success ? 'ok' : 'no'}`, nation: id });
  return { world: w, success };
}

export const DIG = { coins: 90, materials: 20, weeks: 12 } as const;

/** Diggers go a week's march from a district; drones and satellites carry them further. */
export function digReach(world: World, planet: Planet, cell: number): boolean {
  if (world.mode === 'creative' || world.orbit.stage >= 1) return true;
  const range = has(player(world), 'drones') ? 16 : 8;
  return world.districts.some((d) => d.nation === 0 && isOpen(d) && arc(planet.grid, d.cell, cell) / planet.grid.spacing <= range);
}

/** Send diggers to a ruin that has been found and lies within reach. */
export function dig(world: World, planet: Planet, cell: number): Outcome {
  const w = copy(world);
  const n = player(w);
  const r = w.ruins.find((x) => x.cell === cell);
  if (!r || r.stage !== 'found') return fail(world, 'missing');
  if (!digReach(w, planet, cell)) return fail(world, 'far');
  if (n.coins < DIG.coins) return fail(world, 'coins');
  if (n.stocks.materials < DIG.materials) return fail(world, 'materials');
  n.coins -= DIG.coins;
  n.stocks.materials -= DIG.materials;
  r.stage = 'digging';
  r.weeks = w.mode === 'creative' ? 3 : DIG.weeks;
  return { world: w };
}

export function launchIssue(world: World): string | null {
  const next = ORBIT[world.orbit.stage];
  if (!next) return 'top';
  const n = player(world);
  if (!world.districts.some((d) => d.nation === 0 && d.kind === 'spaceport' && isOpen(d))) return 'spaceport';
  if (!has(n, next.tech)) return 'tech';
  if (n.coins < next.coins) return 'coins';
  if (n.stocks.materials < next.materials) return 'materials';
  if (n.stocks.goods < next.goods) return 'goods';
  return null;
}

export function launch(world: World): Outcome {
  const issue = launchIssue(world);
  if (issue) return fail(world, issue);
  const w = copy(world);
  const n = player(w);
  const next = ORBIT[w.orbit.stage]!;
  n.coins -= next.coins;
  n.stocks.materials -= next.materials;
  n.stocks.goods -= next.goods;
  w.orbit.progress += 1;
  if (w.orbit.progress >= next.launches) {
    w.orbit = { stage: w.orbit.stage + 1, progress: 0 };
    log(w, { kind: 'orbit', ref: next.id });
    if (next.id === 'satellites') for (const r of w.ruins) if (r.stage === 'hidden') r.stage = 'found';
  }
  return { world: w };
}

// ---------------------------------------------------------------------------
// Choices that find the player
// ---------------------------------------------------------------------------

type Dilemma = {
  id: string;
  /** When it may come up. */
  when: (w: World) => boolean;
  options: readonly ((w: World) => void)[];
};

const boost = (w: World, by: number) => w.districts.forEach((d) => d.nation === 0 && (d.morale = clamp01(d.morale + by)));
const biggest = (w: World) => w.districts.filter((d) => d.nation === 0 && d.kind === 'city' && isOpen(d)).sort((a, b) => b.pop - a.pop)[0];
const pay = (w: World, coins: number) => (player(w).coins -= coins);

export const DILEMMAS: readonly Dilemma[] = [
  { id: 'wanderers', when: (w) => w.tick > 10, options: [(w) => { const c = biggest(w); if (c) c.pop += 26; player(w).stocks.food = Math.max(0, player(w).stocks.food - 120); }, (w) => { boost(w, -0.03); }] },
  { id: 'lampnight', when: (w) => w.tick > 24 && player(w).coins > 60, options: [(w) => { pay(w, 50); boost(w, 0.09); }, (w) => { player(w).stocks.materials += 18; boost(w, -0.02); }] },
  { id: 'deepvein', when: (w) => w.districts.some((d) => d.nation === 0 && d.kind === 'mine' && isOpen(d)), options: [(w) => { player(w).stocks.ore += 120; w.districts.forEach((d) => d.nation === 0 && d.kind === 'mine' && (d.condition = Math.max(0.2, d.condition - 0.35))); }, (w) => { boost(w, 0.03); }] },
  { id: 'walkout', when: (w) => player(w).flow.morale < 0.5 && w.districts.filter((d) => d.nation === 0 && KINDS[d.kind].voice === 'iron').length > 1, options: [(w) => { pay(w, 80); boost(w, 0.06); }, (w) => { w.districts.forEach((d) => { if (d.nation === 0 && KINDS[d.kind].voice === 'iron') { d.morale = clamp01(d.morale - 0.15); d.condition = clamp01(d.condition + 0.1); } }); }] },
  { id: 'oldmap', when: (w) => w.ruins.some((r) => r.stage === 'hidden') && w.tick > 60, options: [(w) => { pay(w, 60); const r = w.ruins.find((x) => x.stage === 'hidden'); if (r) r.stage = 'found'; }, (w) => { player(w).coins += 40; }] },
  { id: 'coldspell', when: (w) => w.tick > 40 && Math.abs(Math.sin((w.tick / WEEKS) * Math.PI * 2)) > 0.8, options: [(w) => { player(w).stocks.materials = Math.max(0, player(w).stocks.materials - 25); boost(w, 0.05); }, (w) => { const c = biggest(w); if (c) c.pop *= 0.96; boost(w, -0.05); }] },
  { id: 'inventor', when: (w) => player(w).tech.length >= 3, options: [(w) => { pay(w, 90); player(w).study.points += 80; }, (w) => { boost(w, 0.02); }] },
  { id: 'envoy', when: (w) => w.nations.some((n) => n.id > 0 && n.opinion < 40 && n.opinion > -60), options: [(w) => { const n = w.nations[w.dilemma?.nation ?? 1]; if (n) n.opinion += 20; player(w).stocks.food = Math.max(0, player(w).stocks.food - 200); }, (w) => { const n = w.nations[w.dilemma?.nation ?? 1]; if (n) n.opinion -= 12; player(w).coins += 30; }] },
  { id: 'ashchildren', when: (w) => Object.keys(w.healed).length > 6, options: [(w) => { pay(w, 60); boost(w, 0.07); }, (w) => { player(w).study.points += 50; boost(w, -0.03); }] },
  { id: 'signal', when: (w) => w.orbit.stage >= 1, options: [(w) => { player(w).study.points += 160; w.nations.forEach((n) => n.id > 0 && (n.opinion += 10)); }, (w) => { player(w).study.points += 260; w.nations.forEach((n) => n.id > 0 && (n.opinion -= 12)); }] },
];

/** The last question of the story, asked by the oldest ruin of all. */
export const ENDING = 'ending';

export function choose(world: World, option: number): Outcome {
  if (!world.dilemma) return fail(world, 'missing');
  const w = copy(world);
  const id = w.dilemma!.id;
  if (id === ENDING) {
    w.story.ending = option === 0 ? 'share' : 'keep';
    if (option === 0) for (const n of w.nations) { if (n.id > 0) { n.opinion = Math.min(100, n.opinion + 45); n.tech = [...new Set([...n.tech, ...player(w).tech])]; } }
    else { player(w).study.points += 900; for (const n of w.nations) if (n.id > 0) n.opinion -= 30; }
  } else DILEMMAS.find((x) => x.id === id)?.options[option]?.(w);
  w.dilemma = null;
  return { world: w };
}

// ---------------------------------------------------------------------------
// What happens on its own
// ---------------------------------------------------------------------------

function hazards(world: World, planet: Planet): void {
  world.hazards = world.hazards.filter((h) => h.until > world.tick);
  const pace = [0.012, 0.02, 0.032][world.challenge]! * (world.mode === 'creative' ? 0.3 : 1);
  if (world.tick < 30 || roll(world) > pace * Math.min(2.2, 0.6 + world.districts.length / 45)) return;
  const spots = world.districts.filter(isOpen);
  const at = spots[Math.floor(roll(world) * spots.length)];
  if (!at) return;
  const heat = planet.heat[at.cell]!;
  const coast = planet.coast[at.cell]! > 0;
  const pick = roll(world);
  const kind: HazardKind =
    heat > 0.6 && pick < 0.5 ? 'eruption' : heat > 0.35 && pick < 0.45 ? 'quake' : coast && pick < 0.6 ? 'storm' : planet.warmth[at.cell]! > 0.55 && pick < 0.75 ? 'drought' : at.kind === 'city' && pick < 0.92 ? 'plague' : 'fire';
  const reach = { storm: 0.17, quake: 0.12, eruption: 0.13, drought: 0.3, plague: 0.14, fire: 0.05 }[kind];
  const weeks = { storm: 3, quake: 1, eruption: 5, drought: 14, plague: 10, fire: 2 }[kind];
  world.hazards.push({ kind, cell: at.cell, reach, from: world.tick, until: world.tick + weeks });
  const n = world.nations[at.nation]!;
  const warned = at.nation === 0 && world.orbit.stage >= 1 ? 0.5 : 1;
  for (const d of world.districts) {
    if (!isOpen(d) || arc(planet.grid, d.cell, at.cell) > reach) continue;
    const guard = world.districts.some((b) => b.nation === d.nation && b.kind === 'bastion' && isOpen(b) && arc(planet.grid, b.cell, d.cell) / planet.grid.spacing < 4) ? 0.55 : 1;
    const blow = (0.55 + roll(world) * 0.6) * warned * guard * (world.laws.includes('watch') && d.nation === 0 ? 0.7 : 1);
    if (kind === 'plague') d.pop *= 1 - 0.05 * blow * (1 - Math.min(1, n.flow.care / Math.max(1, n.flow.pop)) * 0.6);
    else if (kind !== 'drought') {
      d.condition = Math.max(0.15, d.condition - { storm: 0.28, quake: 0.42, eruption: 0.5, fire: 0.45 }[kind] * blow);
      d.growth = Math.max(0.08, d.growth - 0.1 * blow);
    }
    d.morale = clamp01(d.morale - 0.06 * blow);
  }
  if (at.nation === 0) log(world, { kind: 'hazard', cell: at.cell, ref: kind });
}

/** Districts that have had enough go to whoever is next door and happier. */
function secessions(world: World, planet: Planet): void {
  for (const d of world.districts) {
    const n = world.nations[d.nation]!;
    if (!isOpen(d) || d.restless < 26 || d.cell === n.capital) continue;
    const near = world.districts
      .filter((x) => x.nation !== d.nation && isOpen(x) && arc(planet.grid, x.cell, d.cell) / planet.grid.spacing < 6.5)
      .sort((a, b) => b.morale - a.morale)[0];
    d.restless = 0;
    if (!near || near.morale < d.morale + 0.15) continue;
    const from = d.nation;
    d.nation = near.nation;
    d.morale = 0.5;
    world.links = world.links.filter((l) => l.nation !== from || (l.a !== d.cell && l.b !== d.cell));
    const path = findPath(planet.grid, near.cell, d.cell, (c) => (planet.height[c]! < 0 ? 5 : 1), 700);
    if (path) world.links.push({ id: world.nextLink++, nation: near.nation, kind: 'road', a: near.cell, b: d.cell, path, built: 1, load: 0 });
    if (from === 0) log(world, { kind: 'left', cell: d.cell, nation: near.nation });
    else if (near.nation === 0) log(world, { kind: 'joined', cell: d.cell, nation: from });
  }
}

/** What a nation run by the machine would build next, by its worst shortage. */
export function wanted(world: World, n: Nation): DistrictKind[] {
  const f = n.flow;
  const own = world.districts.filter((d) => d.nation === n.id);
  const count = (k: DistrictKind) => own.filter((d) => d.kind === k).length;
  const busyWith = (k: DistrictKind) => own.filter((d) => d.kind === k && (!isOpen(d) || d.upgrade > 0)).length;
  const list: [DistrictKind, number][] = [
    [has(n, 'fission') && f.powerNeed > 260 ? 'reactor' : n.id === 2 ? 'solar' : 'wind', f.powerNeed > 0 ? (1.12 - f.power / f.powerNeed) * 5 : 0],
    ['farm', f.pop > 0 ? (0.1 - f.food / f.pop) * 7 + (n.stocks.food < 300 ? 1 : 0) : 0],
    ['spring', f.waterNeed > 0 ? (1.1 - f.water / f.waterNeed) * 5 : 0],
    ['city', f.homes > 0 ? (f.pop / f.homes - 0.8) * 5 + (f.workers < f.jobs * 1.1 ? 0.7 : 0) : 0],
    ['mine', (count('mine') === 0 ? 1.3 : 0) + (count('forge') > 0 && n.stocks.ore < 40 && busyWith('mine') === 0 ? 1.3 : 0)],
    ['forge', count('mine') > 0 && count('forge') === 0 ? 1.6 : n.stocks.materials < 140 && n.stocks.ore >= 40 && busyWith('forge') === 0 ? 1.4 : 0],
    ['works', count('forge') > 0 && f.goods < 0 && n.stocks.goods < 60 && n.stocks.materials > 90 && busyWith('works') === 0 ? 1.1 : 0],
    ['clinic', f.pop > 180 ? (0.75 - f.care / f.pop) * 1.8 : 0],
    ['campus', f.pop > 160 && count('campus') < 1 + f.pop / 700 ? 0.85 : 0],
    ['grove', (0.72 - f.nature) * 4 + (own.length > 9 && count('grove') === 0 ? 0.5 : 0)],
    ['bastion', n.temper === 2 && own.length > 8 && count('bastion') < own.length / 12 ? 0.8 : 0],
    ['harbor', n.temper === 1 && own.length > 6 && count('harbor') < own.length / 9 ? 0.9 : 0],
  ];
  return list.filter(([, v]) => v > 0.35).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

/** The best cell within reach for a vocation. */
export function bestSite(world: World, planet: Planet, n: Nation, kind: DistrictKind): number | null {
  const own = world.districts.filter((d) => d.nation === n.id && isOpen(d));
  let best: number | null = null;
  let score = 0.38;
  const seen = new Set<number>();
  for (const d of own) {
    for (const c of cellsWithin(planet.grid, d.cell, 3)) {
      if (seen.has(c)) continue;
      seen.add(c);
      if (!isLand(planet, c) || groundIssue(world, planet, c, kind)) continue;
      const v = siteValue(world, planet, c, kind) - siteRisk(planet, c) * 0.2 - (arc(planet.grid, c, d.cell) / planet.grid.spacing) * 0.035 + cellRandom(world.rng, c, 3) * 0.05;
      if (v <= score) continue;
      const owner = ownerOf(world, planet, c);
      if (owner !== -1 && owner !== n.id) continue;
      score = v;
      best = c;
    }
  }
  return best;
}

function rivals(world: World, planet: Planet): void {
  for (const n of world.nations) {
    if (n.id === 0 || !n.alive || (world.tick + n.id * 2) % 6 !== 0) continue;
    // Something to study, cheapest first, sky last.
    if (!n.study.id) {
      const x = DISCOVERIES.filter((t) => canStudy(n, t) && t.branch !== 'sky').sort((a, b) => a.cost - b.cost)[0];
      if (x) n.study.id = x.id;
    }
    const help = [0.75, 1, 1.35][world.challenge]!;
    n.coins += 4 * help;
    n.stocks.materials += 2.2 * help;
    const busy = world.districts.filter((d) => d.nation === n.id && !isOpen(d)).length;
    // A nation run by the machine grows by the year, not without end.
    const years = world.tick / WEEKS;
    const cap = Math.min(52, (9 + years * 1.7) * [0.8, 1, 1.25][world.challenge]!);
    if (busy >= 2) continue;
    if (world.districts.filter((d) => d.nation === n.id).length >= cap) {
      const best = world.districts.find((d) => d.nation === n.id && !enlargeIssue(world, d));
      if (best) raise(world, best);
      relate(world, planet, n);
      continue;
    }
    const needs = wanted(world, n);
    let acted = false;
    for (const kind of needs.slice(0, 3)) {
      // Enlarge what works before sprawling.
      const grown = world.districts.find((d) => d.nation === n.id && d.kind === kind && !enlargeIssue(world, d));
      if (grown && roll(world) < 0.5) {
        raise(world, grown);
        acted = true;
        break;
      }
      const cell = bestSite(world, planet, n, kind);
      if (cell !== null && !placeFoundation(world, planet, n, cell, kind)) {
        acted = true;
        break;
      }
    }
    if (!acted && needs.length === 0 && n.coins > 500) {
      const cell = bestSite(world, planet, n, 'city');
      if (cell !== null) placeFoundation(world, planet, n, cell, 'city');
    }
    relate(world, planet, n);
  }
}

/** Moods drift towards what the pact and the temper make natural. */
function relate(world: World, planet: Planet, n: Nation): void {
  const rest = { none: [0, 14, -14, 4][n.id]!, trade: 34, alliance: 72, embargo: -55 }[n.pact];
  n.opinion += (rest - n.opinion) * 0.035;
  if (n.pact === 'alliance' && n.opinion < 35) n.pact = 'trade';
  if (n.pact === 'trade' && n.opinion < 0) n.pact = 'none';
  raid(world, planet, n);
}

function raid(world: World, planet: Planet, n: Nation): void {
  if (n.temper !== 2 && n.opinion > -45) return;
  if (n.opinion > -18 || world.mode === 'creative' || world.tick < 90 || roll(world) > 0.06 + world.challenge * 0.05) return;
  const mine = world.districts.filter((d) => d.nation === 0 && isOpen(d));
  const theirs = world.districts.filter((d) => d.nation === n.id && isOpen(d));
  let target: District | null = null;
  let steps = 15;
  for (const d of mine) for (const t of theirs) {
    const s = arc(planet.grid, d.cell, t.cell) / planet.grid.spacing;
    if (s < steps) {
      steps = s;
      target = d;
    }
  }
  if (!target) return;
  const guard = mine.filter((d) => d.kind === 'bastion' && arc(planet.grid, d.cell, target!.cell) / planet.grid.spacing < 5).reduce((a, d) => a + LEVEL[d.level]!, 0);
  const held = roll(world) < guard * 0.4;
  if (!held) {
    target.condition = Math.max(0.1, target.condition - 0.38);
    target.morale = clamp01(target.morale - 0.12);
    const st = player(world).stocks;
    st.materials *= 0.88;
    st.goods *= 0.85;
  }
  log(world, { kind: 'raid', cell: target.cell, nation: n.id, ref: held ? 'held' : 'hit' });
}

function diggings(world: World): void {
  for (const r of world.ruins) {
    if (r.stage !== 'digging') continue;
    r.weeks -= 1;
    if (r.weeks > 0) continue;
    r.stage = 'open';
    const n = player(world);
    n.study.points += 45 + world.ruins.filter((x) => x.stage === 'open').length * 25;
    n.stocks.materials = Math.min(storeLimit(world, n, 'materials'), n.stocks.materials + 40);
    log(world, { kind: 'ruin', cell: r.cell, ref: String(world.ruins.filter((x) => x.stage === 'open').length) });
    // Each ruin holds the way to the next.
    const next = world.ruins.find((x) => x.stage === 'hidden');
    if (next) next.stage = 'found';
  }
}

function dilemmas(world: World): void {
  if (world.dilemma || world.mode === 'creative' || world.tick < 8 || roll(world) > 0.045) return;
  const open = DILEMMAS.filter((d) => !world.seen.includes(d.id) && d.when(world));
  const pick = open[Math.floor(roll(world) * open.length)];
  if (!pick) return;
  world.seen.push(pick.id);
  const others = world.nations.filter((n) => n.id > 0 && n.alive);
  world.dilemma = { id: pick.id, ...(biggest(world) ? { cell: biggest(world)!.cell } : {}), ...(others.length > 0 ? { nation: others[Math.floor(roll(world) * others.length)]!.id } : {}) };
}

/** One week in the life of the world. */
export function advance(world: World, planet: Planet): World {
  if (world.dilemma) return world;
  const w = copy(world);
  w.tick += 1;
  for (const n of w.nations) if (n.alive) stepNation(w, planet, n);
  healAsh(w, planet);
  diggings(w);
  hazards(w, planet);
  if (w.tick % 2 === 0) secessions(w, planet);
  rivals(w, planet);
  dilemmas(w);
  advanceStory(w, planet);
  if (w.tick % 4 === 0) {
    const n = player(w);
    w.history.push({ tick: w.tick, pop: n.flow.pop, light: n.light, coins: n.coins, morale: n.flow.morale });
    if (w.history.length > 240) w.history.splice(0, 1);
  }
  return w;
}

/** The nation's pressing problems, worst first, for the advisor. */
export function troubles(world: World): { id: string; cell?: number }[] {
  const n = player(world);
  const f = n.flow;
  const out: { id: string; cell?: number; w: number }[] = [];
  if (n.coins < 0) out.push({ id: 'debt', w: 10 });
  if (f.food < 0 && n.stocks.food < -f.food * 14) out.push({ id: 'hunger', w: 9 });
  if (f.powerNeed > f.power * 1.02) out.push({ id: 'dark', w: 8 + (f.powerNeed - f.power) / f.powerNeed });
  if (f.waterNeed > f.water * 1.02) out.push({ id: 'thirst', w: 7.5 });
  if (f.jobs > f.workers * 1.12) out.push({ id: 'hands', w: 6 });
  if (f.homes > 0 && f.pop > f.homes * 0.93) out.push({ id: 'crowded', w: 6.5 });
  if (f.pop > 220 && f.care + 60 < f.pop * 0.6) out.push({ id: 'sick', w: 4 });
  const choked = world.links.filter((l) => l.nation === 0 && l.load > 1.15).sort((a, b) => b.load - a.load)[0];
  if (choked) out.push({ id: 'choked', cell: choked.b, w: 5 + choked.load });
  const angry = world.districts.filter((d) => d.nation === 0 && d.restless > 8).sort((a, b) => b.restless - a.restless)[0];
  if (angry) out.push({ id: 'restless', cell: angry.cell, w: 9 });
  if (!n.study.id && DISCOVERIES.some((x) => canStudy(n, x))) out.push({ id: 'idle', w: 3 });
  if (f.coins < 0 && n.coins > 0 && n.coins < -f.coins * 20) out.push({ id: 'losses', w: 7 });
  if (n.stocks.ore < RECIPE.ore * 4 && world.districts.some((d) => d.nation === 0 && d.kind === 'forge' && isOpen(d))) out.push({ id: 'noore', w: 4.5 });
  return out.sort((a, b) => b.w - a.w).map(({ id, cell }) => (cell === undefined ? { id } : { id, cell }));
}

export type { Link };
export { homesOf, ashOn };
