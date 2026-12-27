// The numbers of the living planet: what each vocation needs and gives,
// what can be discovered, which laws can be passed.
import type { DistrictKind, LinkKind, StockId, Voice } from './types.js';

export const WEEKS = 48;

export type KindDef = {
  coins: number;
  materials: number;
  weeks: number;
  /** Thousands of workers at level 1. */
  jobs: number;
  power: number;
  water: number;
  upkeep: number;
  /** Harm to nature round it; negative heals. */
  harm: number;
  voice: Voice;
  tech?: string;
};

export const KINDS: Record<DistrictKind, KindDef> = {
  city: { coins: 170, materials: 50, weeks: 12, jobs: 0, power: 0, water: 0, upkeep: 1.2, harm: 0.06, voice: 'hearth' },
  farm: { coins: 70, materials: 12, weeks: 7, jobs: 12, power: 3, water: 26, upkeep: 0.8, harm: 0.02, voice: 'roots' },
  spring: { coins: 80, materials: 20, weeks: 8, jobs: 5, power: 5, water: 0, upkeep: 1, harm: 0, voice: 'roots' },
  mine: { coins: 90, materials: 10, weeks: 8, jobs: 15, power: 7, water: 8, upkeep: 1.2, harm: 0.24, voice: 'iron' },
  forge: { coins: 130, materials: 20, weeks: 10, jobs: 17, power: 16, water: 18, upkeep: 1.8, harm: 0.32, voice: 'iron' },
  works: { coins: 160, materials: 45, weeks: 11, jobs: 24, power: 15, water: 12, upkeep: 2, harm: 0.14, voice: 'wit' },
  wind: { coins: 90, materials: 24, weeks: 7, jobs: 3, power: 0, water: 0, upkeep: 0.9, harm: 0.02, voice: 'wit' },
  solar: { coins: 100, materials: 32, weeks: 7, jobs: 2, power: 0, water: 2, upkeep: 0.8, harm: 0.03, voice: 'wit' },
  reactor: { coins: 420, materials: 170, weeks: 22, jobs: 11, power: 0, water: 40, upkeep: 5, harm: 0.05, voice: 'wit', tech: 'fission' },
  campus: { coins: 170, materials: 45, weeks: 11, jobs: 13, power: 9, water: 6, upkeep: 2.6, harm: 0, voice: 'wit' },
  clinic: { coins: 140, materials: 36, weeks: 9, jobs: 10, power: 7, water: 9, upkeep: 2.4, harm: 0, voice: 'hearth' },
  grove: { coins: 45, materials: 4, weeks: 5, jobs: 2, power: 0, water: 6, upkeep: 0.7, harm: -0.5, voice: 'roots' },
  harbor: { coins: 130, materials: 40, weeks: 10, jobs: 10, power: 5, water: 3, upkeep: 1.4, harm: 0.06, voice: 'iron' },
  spaceport: { coins: 900, materials: 380, weeks: 30, jobs: 24, power: 34, water: 14, upkeep: 8, harm: 0.12, voice: 'wit', tech: 'rockets' },
  bastion: { coins: 170, materials: 65, weeks: 11, jobs: 13, power: 7, water: 4, upkeep: 2.4, harm: 0.04, voice: 'iron' },
};

/** Size of a district at each level, against level 1. */
export const LEVEL = [0, 1, 1.9, 3] as const;
/** Homes in a city at each level, in thousands. */
export const HOMES = [0, 150, 340, 700] as const;

/** What one level-1 district makes in a week at a fair site. */
export const YIELD = { food: 185, water: 230, wind: 34, solar: 33, reactor: 190, ore: 20, materials: 13, goods: 15, knowledge: 4, care: 260, trade: 5 } as const;
/** Ore for one of materials; materials for one of goods. */
export const RECIPE = { ore: 1.25, materials: 0.36 } as const;
/** Needs of a thousand people a week. */
export const NEEDS = { food: 1, goods: 0.036, power: 0.13, water: 0.5 } as const;

export const LINKS: Record<LinkKind, { carries: number; coins: number; materials: number; weeks: number; tech?: string }> = {
  road: { carries: 26, coins: 5, materials: 0.6, weeks: 1.2 },
  rail: { carries: 95, coins: 16, materials: 7, weeks: 2, tech: 'rails' },
  sea: { carries: 70, coins: 6, materials: 1.5, weeks: 0.8 },
};

export type Branch = 'life' | 'matter' | 'energy' | 'bonds' | 'people' | 'sky';
export const BRANCHES: readonly Branch[] = ['life', 'matter', 'energy', 'bonds', 'people', 'sky'];

export type Discovery = { id: string; branch: Branch; cost: number; needs: readonly string[] };

const d = (id: string, branch: Branch, cost: number, ...needs: string[]): Discovery => ({ id, branch, cost, needs });

/** Thirty discoveries, five in each constellation. */
export const DISCOVERIES: readonly Discovery[] = [
  d('irrigation', 'life', 40),
  d('medicine', 'life', 90, 'irrigation'),
  d('greenhouses', 'life', 160, 'irrigation'),
  d('ashseed', 'life', 250, 'greenhouses'),
  d('genome', 'life', 670, 'medicine', 'ashseed'),
  d('tempering', 'matter', 50),
  d('prefab', 'matter', 120, 'tempering'),
  d('alloys', 'matter', 210, 'tempering'),
  d('automation', 'matter', 450, 'prefab'),
  d('nanoforge', 'matter', 830, 'alloys', 'automation'),
  d('longblades', 'energy', 40),
  d('storage', 'energy', 140, 'longblades'),
  d('fission', 'energy', 300, 'storage'),
  d('superconductors', 'energy', 580, 'storage'),
  d('fusion', 'energy', 1120, 'fission', 'superconductors'),
  d('rails', 'bonds', 60),
  d('searoutes', 'bonds', 90, 'rails'),
  d('drones', 'bonds', 220, 'rails'),
  d('maglev', 'bonds', 510, 'drones'),
  d('lightgrid', 'bonds', 830, 'maglev', 'searoutes'),
  d('schools', 'people', 40),
  d('rights', 'people', 120, 'schools'),
  d('envoys', 'people', 150, 'schools'),
  d('listeners', 'people', 260, 'envoys'),
  d('union', 'people', 770, 'rights', 'listeners'),
  d('rockets', 'sky', 420, 'tempering'),
  d('stations', 'sky', 610, 'rockets'),
  d('mirrors', 'sky', 900, 'stations'),
  d('tether', 'sky', 1220, 'stations'),
  d('ringworks', 'sky', 1760, 'mirrors', 'tether'),
];

export type LawDef = {
  id: string;
  /** How each voice feels about it, -2..2. */
  mood: Record<Voice, number>;
  /** Coins a week while in force, per thousand people. */
  cost: number;
};

export const LAWS: readonly LawDef[] = [
  { id: 'openhomes', mood: { hearth: 2, roots: 0, wit: 1, iron: -1 }, cost: 0.006 },
  { id: 'freecare', mood: { hearth: 2, roots: 1, wit: 0, iron: 0 }, cost: 0.008 },
  { id: 'nightshift', mood: { hearth: -2, roots: -1, wit: 1, iron: 2 }, cost: 0 },
  { id: 'greenbelt', mood: { hearth: 1, roots: 2, wit: 0, iron: -2 }, cost: 0.003 },
  { id: 'scholars', mood: { hearth: 0, roots: -1, wit: 2, iron: 0 }, cost: 0.006 },
  { id: 'lantern', mood: { hearth: 1, roots: -1, wit: 1, iron: 1 }, cost: 0.004 },
  { id: 'granaries', mood: { hearth: 1, roots: 1, wit: -1, iron: 0 }, cost: 0.002 },
  { id: 'freeports', mood: { hearth: 0, roots: -1, wit: 1, iron: 1 }, cost: 0 },
  { id: 'watch', mood: { hearth: -1, roots: 0, wit: -1, iron: 2 }, cost: 0.004 },
];
export const LAW_SLOTS = 2;

/** Steps in orbit: launches needed, and what each launch takes. */
export const ORBIT: readonly { id: string; tech: string; launches: number; materials: number; goods: number; coins: number }[] = [
  { id: 'satellites', tech: 'rockets', launches: 3, materials: 40, goods: 20, coins: 60 },
  { id: 'station', tech: 'stations', launches: 5, materials: 70, goods: 40, coins: 90 },
  { id: 'mirrors', tech: 'mirrors', launches: 7, materials: 90, goods: 50, coins: 120 },
  { id: 'tether', tech: 'tether', launches: 8, materials: 120, goods: 60, coins: 150 },
  { id: 'ring', tech: 'ringworks', launches: 12, materials: 150, goods: 90, coins: 200 },
];

/** How much each store holds, before harbours and cities add to it. */
export const STORE: Record<StockId, number> = { food: 1800, ore: 260, materials: 420, goods: 260 };

/** What the open market asks for a unit, in coins; it pays far less. */
export const PRICE: Record<StockId, number> = { food: 0.12, ore: 0.9, materials: 1.9, goods: 2.4 };

/** Weekly scrap a city picks out of the old world's bones. */
export const SALVAGE = 0.7;
/** Each district past this many makes the next one dearer. */
export const SPRAWL = { free: 10, step: 0.035 } as const;
