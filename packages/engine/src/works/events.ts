// Events set off by the national works: what goes on inside the buildings
// the player paid for. Like the space-age events they fire once each and
// ride the normal event system; a host appends `WORKS_EVENTS` to its pool.
//
// Copy lives with the host under `worksEvent.<id>.{name,desc,a,b}`.

import type { EventDefinition } from '../types.js';
import { milestoneEvent, stat } from '../cosmos/events.js';

const event = (
  id: string,
  expression: string,
  a: Parameters<typeof milestoneEvent>[3],
  b: Parameters<typeof milestoneEvent>[4],
  tag: 'crisis' | 'opportunity',
) => milestoneEvent('works', id, expression, a, b, [tag, 'economy']);

export const WORKS_EVENTS: readonly EventDefinition[] = [
  event('brain_drain', 'works.university >= 1',
    [stat('economy.treasury', -3), stat('science.researchOutput', 0, 1.06)],
    [stat('science.researchOutput', 0, 0.97), stat('politics.factions.reformist.satisfaction', 6)],
    'crisis'),
  event('ward_queues', 'works.hospital >= 2',
    [stat('economy.treasury', -3), stat('politics.popularity', 5)],
    [stat('politics.factions.business.satisfaction', 6), stat('politics.factions.populist.satisfaction', -6)],
    'crisis'),
  event('blackout', 'works.datacenter >= 2',
    [stat('economy.treasury', -3), stat('science.researchOutput', 0, 1.04)],
    [stat('politics.popularity', 3), stat('science.researchOutput', 0, 0.97)],
    'crisis'),
  event('market_fever', 'works.exchange >= 2',
    [stat('politics.popularity', 3), stat('politics.factions.business.satisfaction', -6)],
    [stat('economy.treasury', 6), stat('politics.factions.populist.satisfaction', -6)],
    'opportunity'),
  event('night_flights', 'works.airport >= 2',
    [stat('politics.popularity', 4), stat('politics.factions.business.satisfaction', -4)],
    [stat('economy.treasury', 5), stat('politics.popularity', -4)],
    'opportunity'),
  event('false_alarm', 'works.nuclear >= 1',
    [stat('economy.treasury', -3), stat('politics.popularity', 4)],
    [stat('politics.popularity', -5), stat('politics.factions.business.satisfaction', 5)],
    'crisis'),
  event('first_plasma', 'works.fusion_lab >= 1',
    [stat('worldTension', -6), stat('politics.popularity', 4)],
    [stat('science.researchOutput', 0, 1.07), stat('worldTension', 4)],
    'opportunity'),
  event('sky_signal', 'works.observatory >= 2',
    [stat('worldTension', -8), stat('politics.popularity', 3)],
    [stat('intelligence.spyCount', 1), stat('worldTension', 4)],
    'opportunity'),
  event('strange_tracks', 'works.collider >= 1',
    [stat('politics.popularity', 6), stat('science.researchOutput', 0, 0.98)],
    [stat('economy.treasury', -4), stat('science.researchOutput', 0, 1.1)],
    'opportunity'),
  event('dark_matter', 'works.collider >= 3',
    [stat('worldTension', -12), stat('politics.popularity', 8)],
    [stat('science.researchOutput', 0, 1.18), stat('worldTension', 8)],
    'opportunity'),
];
