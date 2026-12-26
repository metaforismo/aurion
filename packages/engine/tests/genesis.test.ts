import { beforeAll, describe, expect, it } from 'vitest';

import {
  CHAPTERS,
  DILEMMAS,
  DISCOVERIES,
  DISTRICT_KINDS,
  ENDING,
  LAWS,
  ORBIT,
  VOICES,
  WEEKS,
  advance,
  bestSite,
  canStudy,
  choose,
  connect,
  createWorld,
  dig,
  dismantle,
  enlarge,
  enlargeIssue,
  found,
  generatePlanet,
  gift,
  goals,
  isLand,
  isOpen,
  launch,
  lawSupport,
  market,
  ownerOf,
  planFoundation,
  player,
  setPact,
  siteValue,
  study,
  troubles,
  vote,
  voices,
  wanted,
  type Planet,
  type World,
} from '../src/genesis/index.js';

let planet: Planet;
const fresh = (mode: World['mode'] = 'free', challenge: 0 | 1 | 2 = 1) =>
  createWorld(planet, { seed: 'aurion', mode, challenge });
/** Let weeks pass, always taking the first answer. */
function pass(world: World, weeks: number): World {
  let w = world;
  for (let i = 0; i < weeks; i += 1) {
    w = advance(w, planet);
    if (w.dilemma) w = choose(w, 0).world;
  }
  return w;
}
const rich = (world: World): World => {
  const w = structuredClone(world);
  const n = player(w);
  n.coins = 5000;
  n.stocks = { food: 1500, ore: 250, materials: 400, goods: 250 };
  return w;
};
const everyNumberFinite = (value: unknown): boolean =>
  typeof value === 'number'
    ? Number.isFinite(value)
    : value && typeof value === 'object'
      ? Object.values(value).every(everyNumberFinite)
      : true;

beforeAll(() => {
  planet = generatePlanet('aurion');
});

describe('planet', () => {
  it('comes back the same from the same seed, and different from another', () => {
    const again = generatePlanet('aurion');
    expect(again.height).toEqual(planet.height);
    expect(again.starts).toEqual(planet.starts);
    expect(generatePlanet('vespera').height).not.toEqual(planet.height);
  });

  it('gives four nations land to start from, well apart, and seven ruins', () => {
    for (const seed of ['aurion', 'vespera', 'kappa', 'x', 'una città']) {
      const p = generatePlanet(seed);
      expect(p.starts.length, seed).toBe(4);
      expect(new Set(p.starts).size, seed).toBe(4);
      for (const s of p.starts) expect(isLand(p, s), seed).toBe(true);
      expect(p.ruins.length, seed).toBe(7);
    }
  });
});

describe('a world', () => {
  it('starts with a capital for everyone and room to grow', () => {
    const w = fresh();
    expect(w.nations).toHaveLength(4);
    for (const n of w.nations) expect(ownerOf(w, planet, n.capital)).toBe(n.id);
    expect(createWorld(planet, { seed: 'aurion', mode: 'free', rivals: 0 }).nations).toHaveLength(
      1,
    );
  });

  it('is reproducible, and survives being written down', () => {
    const a = pass(fresh(), 60);
    const b = pass(fresh(), 60);
    expect(b).toEqual(a);
    const back = JSON.parse(JSON.stringify(a)) as World;
    expect(pass(back, 30)).toEqual(pass(a, 30));
  });

  it('never changes a world it was given', () => {
    const w = fresh();
    const before = structuredClone(w);
    advance(w, planet);
    study(w, 'irrigation');
    market(w, 'food', 10);
    expect(w).toEqual(before);
  });

  it('keeps every number finite over six years, in every mode', () => {
    for (const [mode, challenge] of [
      ['free', 0],
      ['story', 2],
      ['creative', 1],
    ] as const) {
      const w = pass(fresh(mode, challenge), WEEKS * 6);
      expect(everyNumberFinite(w), mode).toBe(true);
      expect(
        w.nations.slice(1).some((n) => w.districts.filter((d) => d.nation === n.id).length > 5),
        mode,
      ).toBe(true);
    }
  });
});

describe('building', () => {
  it('founds on good land, sends settlers and opens after a while', () => {
    let w = rich(fresh());
    const cell = bestSite(w, planet, player(w), 'wind')!;
    const out = found(w, planet, cell, 'wind');
    expect(out.error).toBeUndefined();
    expect(player(out.world).coins).toBeLessThan(5000);
    expect(found(out.world, planet, cell, 'farm').error).toBe('taken');
    w = pass(out.world, 30);
    expect(isOpen(w.districts.find((d) => d.cell === cell)!)).toBe(true);
  });

  it('says why not', () => {
    const w = rich(fresh());
    const sea = [...Array(planet.grid.count).keys()].find((c) => !isLand(planet, c))!;
    expect(planFoundation(w, planet, player(w), sea, 'city')).toBe('sea');
    const cell = bestSite(w, planet, player(w), 'city')!;
    expect(planFoundation(w, planet, player(w), cell, 'reactor')).toBe('tech');
    expect(planFoundation(w, planet, player(w), w.nations[1]!.capital, 'city')).toBe('taken');
    const poor = structuredClone(w);
    player(poor).coins = 0;
    expect(found(poor, planet, cell, 'city').error).toBe('coins');
  });

  it('values every vocation somewhere', () => {
    const w = fresh('creative');
    for (const kind of DISTRICT_KINDS) {
      let best = 0;
      for (let c = 0; c < planet.grid.count; c += 1)
        if (isLand(planet, c)) best = Math.max(best, siteValue(w, planet, c, kind));
      expect(best, kind).toBeGreaterThan(0.5);
    }
  });

  it('enlarges and dismantles, but never the capital', () => {
    let w = pass(rich(fresh()), 40);
    w = rich(w);
    const d = w.districts.find(
      (x) => x.nation === 0 && x.cell !== player(w).capital && !enlargeIssue(w, x),
    );
    if (d) {
      const out = enlarge(w, d.cell);
      expect(out.error).toBeUndefined();
      expect(pass(out.world, 40).districts.find((x) => x.cell === d.cell)!.level).toBe(2);
    }
    const other = w.districts.find((x) => x.nation === 0 && x.cell !== player(w).capital)!;
    expect(dismantle(w, other.cell).world.districts).toHaveLength(w.districts.length - 1);
    expect(dismantle(w, player(w).capital).error).toBe('capital');
  });

  it('lays railways only once they are known', () => {
    const w = rich(fresh());
    const [a, b] = w.districts.filter((d) => d.nation === 0 && isOpen(d));
    expect(connect(w, planet, a!.cell, b!.cell, 'rail').error).toBe('tech');
    player(w).tech.push('rails');
    expect(connect(w, planet, a!.cell, b!.cell, 'rail').error).toBeUndefined();
  });
});

describe('government', () => {
  it('has a discovery tree without loops or dead ends', () => {
    const n = { tech: [] as string[] };
    for (let i = 0; i < DISCOVERIES.length; i += 1) {
      const next = DISCOVERIES.find((x) => canStudy(n as never, x));
      expect(next).toBeDefined();
      n.tech.push(next!.id);
    }
    expect(new Set(n.tech).size).toBe(30);
  });

  it('buys dear and sells cheap', () => {
    const w = rich(fresh());
    const bought = market(w, 'ore', 5).world;
    const back = market(bought, 'ore', -5).world;
    expect(player(back).coins).toBeLessThan(player(w).coins);
    expect(player(back).stocks.ore).toBeCloseTo(player(w).stocks.ore);
  });

  it('passes the laws the council would support, and only those', () => {
    const w = rich(fresh());
    const total = VOICES.reduce((a, v) => a + voices(w)[v].weight, 0);
    expect(total).toBeCloseTo(1);
    for (const law of LAWS)
      expect(vote(w, law.id).passed, law.id).toBe(lawSupport(w, law.id).total > 0.5);
  });

  it('needs regard before a pact, and gifts earn it', () => {
    let w = rich(fresh());
    w.nations[1]!.opinion = 0;
    expect(setPact(w, 1, 'trade').error).toBe('opinion');
    for (let i = 0; i < 3; i += 1) w = gift(w, 1).world;
    expect(setPact(w, 1, 'trade').world.nations[1]!.pact).toBe('trade');
  });

  it('answers every dilemma both ways without breaking', () => {
    for (const d of DILEMMAS) {
      for (const option of [0, 1]) {
        const w = rich(fresh());
        w.dilemma = { id: d.id, nation: 1 };
        expect(advance(w, planet)).toBe(w);
        const out = choose(w, option).world;
        expect(out.dilemma, d.id).toBeNull();
        expect(everyNumberFinite(out), d.id).toBe(true);
      }
    }
  });

  it('warns about a nation with nothing being studied', () => {
    expect(troubles(fresh()).map((x) => x.id)).toContain('idle');
  });
});

describe('the long way', () => {
  it('opens a ruin when diggers are sent', () => {
    let w = rich(fresh('creative'));
    const r = w.ruins[0]!;
    r.stage = 'found';
    w = dig(w, planet, r.cell).world;
    w = pass(w, 14);
    expect(w.ruins[0]!.stage).toBe('open');
    expect(w.log.some((e) => e.kind === 'ruin' && e.ref === '1')).toBe(true);
  });

  it('climbs from satellites to the Ring', () => {
    let w = fresh('creative');
    const at = player(w).capital;
    w.districts.find((d) => d.nation === 0 && d.cell !== at)!.kind = 'spaceport';
    for (const step of ORBIT) {
      for (let i = 0; i < step.launches; i += 1) {
        w = rich(w);
        const out = launch(w);
        expect(out.error, step.id).toBeUndefined();
        w = out.world;
      }
    }
    expect(w.orbit.stage).toBe(ORBIT.length);
    expect(launch(w).error).toBe('top');
  });

  it('tells its chapters in order and asks the question at the end', () => {
    const w = fresh('story');
    expect(goals(w, planet).map((g) => g.id)).toContain('power');
    w.story.chapter = CHAPTERS.length - 1;
    w.dilemma = { id: ENDING };
    const out = choose(w, 1).world;
    expect(out.story).toMatchObject({ ending: 'keep' });
  });

  it('can be played by following what the nation asks for', () => {
    let w = fresh('story', 0);
    for (let i = 0; i < WEEKS * 5; i += 1) {
      w = advance(w, planet);
      if (w.dilemma) w = choose(w, 0).world;
      const n = player(w);
      if (!n.study.id) {
        const x = DISCOVERIES.filter((d) => canStudy(n, d)).sort((a, b) => a.cost - b.cost)[0];
        if (x) w = study(w, x.id).world;
      }
      if (i % 4 !== 0) continue;
      const missing = goals(w, planet)
        .filter((g) => g.now < g.target)
        .map((g) => g.id);
      const first = [
        missing.includes('power') && 'wind',
        missing.includes('table') && 'farm',
        missing.includes('mine') && 'mine',
        missing.includes('forge') && 'forge',
      ].filter(Boolean) as ('wind' | 'farm' | 'mine' | 'forge')[];
      for (const kind of [...first, ...wanted(w, n)].slice(0, 3)) {
        const cell = bestSite(w, planet, player(w), kind);
        if (cell === null) continue;
        const out = found(w, planet, cell, kind);
        if (out.error) continue;
        w = out.world;
        break;
      }
    }
    expect(w.story.chapter).toBeGreaterThanOrEqual(1);
    expect(player(w).flow.pop).toBeGreaterThan(150);
  });
});
