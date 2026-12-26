// The Rekindling: seven chapters from one lit window to a lit world.
//
// A hundred and twelve years ago every light on the planet went out in one
// night. The player keeps the last lamp of Auronia; the ruins of the old
// grid hold the reason it was put out. Copy lives with the host, under
// `world.story.<chapter>`.

import type { Planet } from './planet.js';
import { has, isOpen, log, player } from './rules.js';
import type { DistrictKind, World } from './types.js';

export type Goal = { id: string; now: number; target: number };
type GoalDef = { id: string; target: number; now: (w: World, p: Planet) => number };
export type Chapter = { id: string; goals: readonly GoalDef[]; coins: number; materials: number };

const count = (w: World, ...kinds: DistrictKind[]) => w.districts.filter((d) => d.nation === 0 && isOpen(d) && kinds.includes(d.kind)).length;
const goal = (id: string, target: number, now: GoalDef['now']): GoalDef => ({ id, target, now });
const pop = (w: World) => player(w).flow.pop;

export const CHAPTERS: readonly Chapter[] = [
  { id: 'lamp', coins: 120, materials: 40, goals: [
    goal('power', 2, (w) => count(w, 'wind', 'solar', 'reactor')),
    goal('table', 2, (w) => count(w, 'farm')),
    goal('study', 1, (w) => (player(w).study.id || player(w).tech.length > 0 ? 1 : 0)),
  ] },
  { id: 'hands', coins: 150, materials: 70, goals: [
    goal('mine', 1, (w) => count(w, 'mine')),
    goal('forge', 1, (w) => count(w, 'forge')),
    goal('cities', 2, (w) => count(w, 'city')),
    goal('pop', 230, pop),
  ] },
  { id: 'faces', coins: 200, materials: 80, goals: [
    goal('pact', 1, (w) => w.nations.filter((n) => n.id > 0 && (n.pact === 'trade' || n.pact === 'alliance')).length),
    goal('goods', 1, (w) => count(w, 'works')),
    goal('tech', 3, (w) => player(w).tech.length),
    goal('law', 1, (w) => w.laws.length),
  ] },
  { id: 'under', coins: 260, materials: 100, goals: [
    goal('ruin', 1, (w) => w.ruins.filter((r) => r.stage === 'open').length),
    goal('grove', 2, (w) => count(w, 'grove')),
    goal('heal', 8, (w) => Object.values(w.healed).filter((v) => v > 0.5).length),
    goal('pop', 480, pop),
  ] },
  { id: 'weight', coins: 420, materials: 180, goals: [
    goal('rail', 2, (w) => w.links.filter((l) => l.nation === 0 && l.kind === 'rail' && l.built >= 1).length),
    goal('light', 68, (w) => Math.floor(player(w).light * 100)),
    goal('morale', 60, (w) => Math.round(player(w).flow.morale * 100)),
    goal('pop', 900, pop),
  ] },
  { id: 'above', coins: 700, materials: 300, goals: [
    goal('rockets', 1, (w) => (has(player(w), 'rockets') ? 1 : 0)),
    goal('spaceport', 1, (w) => count(w, 'spaceport')),
    goal('orbit', 1, (w) => w.orbit.stage),
    goal('ruin', 3, (w) => w.ruins.filter((r) => r.stage === 'open').length),
  ] },
  { id: 'dawn', coins: 0, materials: 0, goals: [
    goal('orbit', 3, (w) => w.orbit.stage),
    goal('pop', 2000, pop),
    goal('light', 88, (w) => Math.floor(player(w).light * 100)),
  ] },
];

export function goals(world: World, planet: Planet): Goal[] {
  const c = CHAPTERS[world.story.chapter];
  return c ? c.goals.map((g) => ({ id: g.id, target: g.target, now: Math.min(g.target, Math.floor(g.now(world, planet))) })) : [];
}

/** Close the chapter once its goals are met; the last one asks a question. */
export function advanceStory(world: World, planet: Planet): void {
  if (world.mode !== 'story' || world.story.done || world.dilemma) return;
  const c = CHAPTERS[world.story.chapter];
  if (!c || goals(world, planet).some((g) => g.now < g.target)) return;
  const n = player(world);
  n.coins += c.coins;
  n.stocks.materials += c.materials;
  log(world, { kind: 'chapter', ref: c.id });
  world.story.chapter += 1;
  if (world.story.chapter >= CHAPTERS.length) {
    world.story.done = true;
    world.dilemma = { id: 'ending' };
  }
}
