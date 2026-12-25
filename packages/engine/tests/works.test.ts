import { describe, expect, it } from 'vitest';
import {
  COSMOS_PROJECTS,
  WORKS,
  WORKS_EVENTS,
  WORK_SLOTS,
  applyAction,
  createGame,
  getWork,
  projectCostBreakdown,
  tick,
  weeksLeft,
  workBonuses,
  workCost,
  workDuration,
  workStatus,
} from '../src/index.js';
import { evaluateCondition } from '../src/events/conditions.js';
import type { GameState, Scenario, WorkId } from '../src/index.js';
import { makeScenario, sampleTechs } from './fixtures.js';

const scenario: Scenario = makeScenario();
const rich: GameState = (() => {
  const s = createGame(scenario, { seed: 'works', victory: 'economic', playerCountryId: 'aurion' });
  const me = s.countries.aurion!;
  return { ...s, countries: { ...s.countries, aurion: { ...me, economy: { ...me.economy, treasury: 1e14 } } } };
})();
const ctx = { techCatalog: sampleTechs, scenario };
const build = (s: GameState, workId: WorkId, who = 'aurion') => applyAction(s, { type: 'buildWork', workId }, who, sampleTechs);
const pass = (s: GameState, weeks: number) => {
  let next = s;
  for (let i = 0; i < weeks; i += 1) next = tick(next, ctx);
  return next;
};

describe('national works', () => {
  it('has a sane catalogue', () => {
    const ids = new Set(WORKS.map((w) => w.id));
    expect(ids.size).toBe(WORKS.length);
    for (const w of WORKS) {
      expect(w.cost).toBeGreaterThan(0);
      expect(w.maxLevel).toBeGreaterThanOrEqual(1);
      if (w.requires) expect(ids.has(w.requires.work)).toBe(true);
    }
  });

  it('charges, builds over the weeks and pays off once finished', () => {
    const def = getWork('university')!;
    const price = workCost(rich, def, 1);
    const { state, errors } = build(rich, 'university');
    expect(errors).toEqual([]);
    expect(state.countries.aurion!.economy.treasury).toBe(rich.countries.aurion!.economy.treasury - price);
    expect(workStatus(state, def).status).toBe('building');

    const research = state.countries.aurion!.science.researchOutput;
    const done = pass(state, workDuration(def, 1));
    expect(done.works!.levels.university).toBe(1);
    expect(done.works!.active).toHaveLength(0);
    expect(done.works!.finished.at(-1)).toMatchObject({ workId: 'university', level: 1 });
    expect(done.countries.aurion!.science.researchOutput).toBeGreaterThanOrEqual(research + 1.5 - 1e-9);
  });

  it('each level costs and lasts more than the last', () => {
    const def = getWork('nuclear')!;
    expect(workCost(rich, def, 2)).toBeGreaterThan(workCost(rich, def, 1));
    expect(workDuration(def, 3)).toBeGreaterThan(workDuration(def, 1));
  });

  it('refuses what is locked, busy, unaffordable or beyond the slots', () => {
    expect(build(rich, 'collider').errors).toEqual(['errors.works.locked']);
    let s = build(rich, 'university').state;
    expect(build(s, 'university').errors).toEqual(['errors.works.alreadyBuilding']);
    for (const id of ['hospital', 'solar', 'exchange'] as const) {
      const r = build(s, id);
      if (s.works!.active.length < WORK_SLOTS) {
        expect(r.errors).toEqual([]);
        s = r.state;
      } else {
        expect(r.errors).toEqual(['errors.works.noFreeSlot']);
      }
    }
    const me = rich.countries.aurion!;
    const poor = { ...rich, countries: { ...rich.countries, aurion: { ...me, economy: { ...me.economy, treasury: 0 } } } };
    expect(build(poor, 'solar').errors).toEqual(['errors.works.insufficientTreasury']);
    expect(build(rich, 'solar', 'borealis').errors).toEqual(['errors.works.playerOnly']);
  });

  it('refunds half when cancelled', () => {
    const s = build(rich, 'airport').state;
    const paid = s.works!.active[0]!.paid;
    const r = applyAction(s, { type: 'cancelWork', workId: 'airport' }, 'aurion', sampleTechs);
    expect(r.errors).toEqual([]);
    expect(r.state.works!.active).toHaveLength(0);
    expect(r.state.countries.aurion!.economy.treasury).toBe(s.countries.aurion!.economy.treasury + Math.round(paid / 2));
  });

  const withLevels = (levels: Partial<Record<WorkId, number>>): GameState => ({ ...rich, works: { levels, active: [], finished: [] } });

  it('engineers from the university speed up every building site', () => {
    const def = getWork('nuclear')!;
    const s = withLevels({ university: 3 });
    expect(workBonuses(s).buildSpeed).toBeCloseTo(0.24);
    const promised = workStatus(s, def);
    if (promised.status !== 'available') throw new Error('should be available');
    expect(promised.duration).toBe(weeksLeft(s, workDuration(def, 1)));
    expect(promised.duration).toBeLessThan(workDuration(def, 1));
    // The site keeps the promise, to the week.
    const started = build(s, 'nuclear').state;
    expect(pass(started, promised.duration - 1).works!.levels.nuclear).toBeUndefined();
    expect(pass(started, promised.duration).works!.levels.nuclear).toBe(1);
  });

  it('engineers speed megaprojects up too, policies or not', () => {
    const weeks = (s: GameState) => {
      let next: GameState = applyAction(s, { type: 'startProject', projectId: 'earth_smart_grid' }, 'aurion', sampleTechs).state;
      let n = 0;
      while (!next.cosmos!.completed.includes('earth_smart_grid') && n < 60) {
        next = tick(next, ctx);
        n += 1;
      }
      return n;
    };
    expect(weeks(withLevels({ university: 3 }))).toBeLessThan(weeks(withLevels({})));
  });

  it('the test reactor makes the real one cheaper, the observatory the sky', () => {
    const price = (s: GameState, id: string) => projectCostBreakdown(s, COSMOS_PROJECTS.find((p) => p.id === id)!).final;
    const plain = withLevels({});
    const learned = withLevels({ fusion_lab: 2, observatory: 3 });
    expect(price(learned, 'earth_fusion')).toBeCloseTo(price(plain, 'earth_fusion') * 0.8, -1);
    expect(price(learned, 'moon_base')).toBeCloseTo(price(plain, 'moon_base') * 0.91, -1);
    expect(price(learned, 'earth_smart_grid')).toBe(price(plain, 'earth_smart_grid'));
  });

  it('every event of the works waits for a level that can be reached', () => {
    const maxed = withLevels(Object.fromEntries(WORKS.map((w) => [w.id, w.maxLevel])));
    for (const e of WORKS_EVENTS) {
      if (e.trigger.type !== 'condition') throw new Error('condition expected');
      expect(evaluateCondition(e.trigger.expression, maxed), e.id).toBe(true);
      expect(evaluateCondition(e.trigger.expression, rich), e.id).toBe(false);
    }
  });

  it('an intelligence headquarters trains spies', () => {
    const spies = rich.countries.aurion!.intelligence.spyCount;
    const done = pass(build(rich, 'intel_hq').state, workDuration(getWork('intel_hq')!, 1));
    expect(done.countries.aurion!.intelligence.spyCount).toBeGreaterThanOrEqual(spies + 1);
  });
});
