// State of a game on the living planet. Everything here is plain data and
// goes into the save; the land itself comes back from the seed.

export const DISTRICT_KINDS = [
  'city', 'farm', 'spring', 'mine', 'forge', 'works', 'wind', 'solar', 'reactor', 'campus', 'clinic', 'grove', 'harbor', 'spaceport', 'bastion',
] as const;
export type DistrictKind = (typeof DISTRICT_KINDS)[number];

export const STOCKS = ['food', 'ore', 'materials', 'goods'] as const;
export type StockId = (typeof STOCKS)[number];

export type District = {
  cell: number;
  nation: number;
  kind: DistrictKind;
  name: string;
  level: 1 | 2 | 3;
  /** Week the first stone was laid. */
  founded: number;
  /** Weeks before the settlers arrive, then the share built, 0..1. */
  travel: number;
  built: number;
  /** Weeks left of an enlargement, 0 when none. */
  upgrade: number;
  /** Thousands of residents. */
  pop: number;
  /** How far the district has filled its cell, 0..1. */
  growth: number;
  /** State of its buildings, 0..1. */
  condition: number;
  /** Share of its needs met last week, 0..1. */
  power: number;
  water: number;
  supply: number;
  staff: number;
  /** What it gave last week, in its own unit. */
  output: number;
  morale: number;
  /** Weeks of discontent in a row: a district can walk away. */
  restless: number;
};

export type LinkKind = 'road' | 'rail' | 'sea';
export type Link = {
  id: number;
  nation: number;
  kind: LinkKind;
  a: number;
  b: number;
  /** Cells it runs through, ends included. */
  path: number[];
  built: number;
  /** Freight and commuters against what it can carry; above 1 it chokes. */
  load: number;
};

export type Stocks = Record<StockId, number>;
export type Pact = 'none' | 'trade' | 'alliance' | 'embargo';

export type Nation = {
  id: number;
  key: string;
  capital: number;
  coins: number;
  stocks: Stocks;
  /** Tax per thousand people and week. */
  tax: number;
  tech: string[];
  study: { id: string | null; points: number };
  /** Feeling towards the player, -100..100 (0 for the player). */
  opinion: number;
  pact: Pact;
  /** Weekly balance and flows of last week, for the interface. */
  flow: Flow;
  /** Kardashev rating of the nation. */
  light: number;
  alive: boolean;
  /** 0 builder, 1 trader, 2 conqueror: how the machine plays it. */
  temper: number;
};

export type Flow = {
  coins: number;
  taxes: number;
  trade: number;
  upkeep: number;
  food: number;
  ore: number;
  materials: number;
  goods: number;
  power: number;
  powerNeed: number;
  water: number;
  waterNeed: number;
  knowledge: number;
  pop: number;
  homes: number;
  workers: number;
  jobs: number;
  care: number;
  morale: number;
  nature: number;
};

export type HazardKind = 'storm' | 'quake' | 'eruption' | 'drought' | 'plague' | 'fire';
export type Hazard = { kind: HazardKind; cell: number; reach: number; from: number; until: number };

export type Voice = 'hearth' | 'roots' | 'wit' | 'iron';
export const VOICES: readonly Voice[] = ['hearth', 'roots', 'wit', 'iron'];

export type RuinState = { cell: number; stage: 'hidden' | 'found' | 'digging' | 'open'; weeks: number };

export type LogKind =
  | 'founded' | 'built' | 'enlarged' | 'linked' | 'discovery' | 'law' | 'lawFailed' | 'hazard' | 'ruin' | 'chapter' | 'left' | 'joined' | 'pact' | 'raid' | 'orbit' | 'short' | 'rival' | 'spy' | 'healed' | 'lost';
export type LogEntry = { tick: number; kind: LogKind; cell?: number; ref?: string; nation?: number };

export type Mode = 'story' | 'free' | 'creative';

export type World = {
  version: 1;
  seed: string;
  mode: Mode;
  /** 0 gentle, 1 fair, 2 harsh. */
  challenge: 0 | 1 | 2;
  tick: number;
  nations: Nation[];
  districts: District[];
  links: Link[];
  nextLink: number;
  /** Ash healed so far, per cell (0..1); missing means untouched. */
  healed: Record<number, number>;
  hazards: Hazard[];
  ruins: RuinState[];
  /** Laws in force, and the week each blocked one may be tried again. */
  laws: string[];
  lawWait: Record<string, number>;
  /** Favour bought from a voice for the next vote, 0..1. */
  favour: Partial<Record<Voice, number>>;
  /** A choice waiting for the player. */
  dilemma: { id: string; cell?: number; nation?: number } | null;
  seen: string[];
  story: { chapter: number; done: boolean; ending?: 'share' | 'keep' };
  orbit: { stage: number; progress: number };
  log: LogEntry[];
  history: { tick: number; pop: number; light: number; coins: number; morale: number }[];
  rng: number;
};

export type Outcome = { world: World; error?: string };
