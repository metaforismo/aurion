// Which picture stands for what. Scenes are photographs taken in the game's
// own 3D views (640 × 360, webp), emblems small objects modelled for the
// menus (`scripts/art/emblems.js`); both live in `public/art`.
import type {
  CosmosProjectId,
  GameMode,
  TechBranch,
  VictoryConditionId,
  WorkId,
} from '@aurion/engine';

import type { PanelId } from './store';

export type SceneName =
  | 'city'
  | 'city-night'
  | 'city-far'
  | 'farm'
  | 'harbor'
  | 'harbor-far'
  | 'mine'
  | 'solar'
  | 'wind'
  | 'forge'
  | 'works'
  | 'campus'
  | 'reactor'
  | 'bastion'
  | 'spaceport'
  | 'grove'
  | 'clinic'
  | 'capital'
  | 'capital-night'
  | 'moon'
  | 'mars';

export const scene = (name: SceneName) => `/art/scenes/${name}.webp`;
export const emblem = (name: string) => `/art/emblems/${name}.webp`;

export const PANEL_ART: Readonly<Record<PanelId, { scene: SceneName; emblem: string }>> = {
  economy: { scene: 'harbor', emblem: 'coins' },
  research: { scene: 'campus', emblem: 'flask' },
  military: { scene: 'bastion', emblem: 'shield' },
  spies: { scene: 'capital-night', emblem: 'spyglass' },
  diplomacy: { scene: 'harbor-far', emblem: 'flags' },
  politics: { scene: 'capital', emblem: 'temple' },
  un: { scene: 'city-far', emblem: 'globe' },
  cosmos: { scene: 'moon', emblem: 'orbit' },
};

export const BRANCH_ART: Readonly<Record<TechBranch, { scene: SceneName; emblem: string }>> = {
  civil: { scene: 'city', emblem: 'gears' },
  military: { scene: 'bastion', emblem: 'shield' },
  intelligence: { scene: 'city-night', emblem: 'spyglass' },
  space: { scene: 'spaceport', emblem: 'rocket' },
};

export const WORK_ART: Readonly<Record<WorkId, { scene: SceneName; emblem: string }>> = {
  university: { scene: 'campus', emblem: 'book' },
  hospital: { scene: 'clinic', emblem: 'medical' },
  datacenter: { scene: 'works', emblem: 'servers' },
  exchange: { scene: 'city', emblem: 'temple' },
  airport: { scene: 'harbor-far', emblem: 'airliner' },
  solar: { scene: 'solar', emblem: 'solar' },
  nuclear: { scene: 'reactor', emblem: 'reactor' },
  fusion_lab: { scene: 'forge', emblem: 'tokamak' },
  observatory: { scene: 'grove', emblem: 'telescope' },
  collider: { scene: 'campus', emblem: 'atom' },
  intel_hq: { scene: 'city-night', emblem: 'cipher' },
};

const PROJECTS: Readonly<Record<string, string>> = {
  earth_smart_grid: 'bolt',
  earth_quantum_net: 'network',
  earth_arcologies: 'city',
  earth_fusion: 'tokamak',
  earth_spaceport: 'rocket',
  orbit_station: 'station',
  orbit_shipyard: 'robotarm',
  orbit_solar: 'solar',
  orbit_elevator: 'elevator',
  moon_survey: 'moonlander',
  moon_base: 'moonbase',
  moon_helium3: 'pickaxe',
  moon_mass_driver: 'cannon',
  moon_city: 'dome',
  mars_mission: 'mars',
  mars_colony: 'marsbase',
  mars_industry: 'factory',
  mars_city: 'dome',
  earth_planetary_grid: 'globe',
  mars_terraform: 'drop',
  belt_mining: 'asteroid',
  belt_ceres: 'asteroid',
  jupiter_europa: 'submarine',
  jupiter_helium: 'gasgiant',
  saturn_titan: 'gasgiant',
  sun_mercury: 'pickaxe',
  sun_swarm_1: 'constellation',
  sun_swarm_2: 'solar',
  sun_sphere: 'sphere',
  star_antimatter: 'atom',
  star_ark: 'starship',
  star_proxima: 'sun',
};

/** One object per stage of the ladder, Earth to the stars. */
export const STAGE_EMBLEM: readonly string[] = [
  'globe',
  'station',
  'moonbase',
  'marsbase',
  'gasgiant',
  'sphere',
  'starship',
];

export const projectEmblem = (id: CosmosProjectId): string => PROJECTS[id] ?? 'rocket';

/** First match wins: ids read `tech_<scenario>_<branch>_<subject>`. */
const TECHS: readonly (readonly [RegExp, string])[] = [
  [/irrigation/, 'drop'],
  [/agricult|green_revolution/, 'wheat'],
  [/tax|aml_finance|post_scarcity/, 'coins'],
  [/health/, 'medical'],
  [/urban|smart_cities/, 'city'],
  [/mass_production|factories$|orbital_factory/, 'factory'],
  [/automated/, 'robotarm'],
  [/education/, 'book'],
  [/green_energy|renewables/, 'turbine'],
  [/rail/, 'train'],
  [/biotech/, 'helix'],
  [/smart_grid/, 'bolt'],
  [/ai_infra|smart_services|mainframe/, 'servers'],
  [/carbon|circular/, 'leafcycle'],
  [/arctic|logistics/, 'crane'],
  [/automobiles/, 'car'],
  [/television|color_tv/, 'tv'],
  [/microproc|quantum_computing/, 'chip'],
  [/personal_computer|offensive_cyber|computer_esp|cyber_warfare/, 'computer'],
  [/petro/, 'barrel'],
  [/welfare/, 'scales'],
  [/supersonic/, 'airliner'],
  [/unmanned_naval|submarine/, 'submarine'],
  [/carrier/, 'carrier'],
  [/navy|naval/, 'warship'],
  [/doctrine|combined/, 'command'],
  [/integrated_command/, 'radar'],
  [/artillery/, 'cannon'],
  [/air_superiority|airpower|jet_fighters/, 'jet'],
  [/drone/, 'drone'],
  [/hypersonic|icbm/, 'missile'],
  [/nuclear_arsenal|thermonuclear/, 'warhead'],
  [/missile_defense|anti_ballistic/, 'dome'],
  [/armored/, 'tank'],
  [/special_forces|wet_operations/, 'helmet'],
  [/stealth|u2/, 'stealth'],
  [/autonomous|ai_research/, 'robot'],
  [/counter/, 'shield'],
  [/crypto(graphy|$)|codebreaking/, 'cipher'],
  [/decryption/, 'key'],
  [/cyber_defense/, 'lock'],
  [/training|sleeper|human_networks/, 'agent'],
  [/propaganda/, 'megaphone'],
  [/false_flag|deepfake/, 'mask'],
  [/signals/, 'dish'],
  [/global_network|predictive/, 'network'],
  [/recon|sputnik|satellite_basic/, 'satellite'],
  [/pouch/, 'pouch'],
  [/weather/, 'weather'],
  [/satellite_advanced|space_comm/, 'constellation'],
  [/reusable|shuttle/, 'shuttle'],
  [/orbital_launch|manned_orbital/, 'rocket'],
  [/station/, 'station'],
  [/lunar_base/, 'moonbase'],
  [/lunar|apollo/, 'moonlander'],
  [/telescope/, 'telescope'],
  [/deep_space/, 'dish'],
  [/mars_colony/, 'marsbase'],
  [/mars/, 'mars'],
  [/fusion/, 'tokamak'],
];

export function techEmblem(id: string, branch: TechBranch): string {
  return TECHS.find(([re]) => re.test(id))?.[1] ?? BRANCH_ART[branch].emblem;
}

export const MODE_EMBLEM: Readonly<Record<GameMode, string>> = {
  eternal: 'orbit',
  classic: 'flags',
  'space-race': 'rocket',
  dethrone: 'laurels',
  'era-paced': 'hourglass',
};

export const VICTORY_EMBLEM: Readonly<Record<VictoryConditionId, string>> = {
  economic: 'coins',
  military: 'tank',
  scientific: 'flask',
  diplomatic: 'handshake',
  domination: 'globe',
  ascension: 'starship',
};

export const DIFFICULTY_EMBLEM: Readonly<Record<string, string>> = {
  easy: 'wheat',
  normal: 'scales',
  hard: 'cannon',
};

/** What is struck on each trophy's medal; the plain cup when it isn't listed. */
export const TROPHY_EMBLEM: Readonly<Record<string, string>> = {
  complete_first_tech: 'flask',
  popular_leader: 'megaphone',
  first_alliance: 'handshake',
  first_spy_op: 'mask',
  first_century: 'hourglass',
  master_spy: 'spyglass',
  peace_through_strength: 'shield',
  survivor: 'heart',
  cold_warrior: 'radar',
  coalition_builder: 'flags',
  beloved_government: 'temple',
  top3_economy: 'coins',
  industrial_powerhouse: 'factory',
  economic_titan: 'pouch',
  space_pioneer: 'rocket',
  global_alliance: 'globe',
  spy_master_general: 'agent',
  long_haul: 'book',
  warlord: 'tank',
  mars_conqueror: 'marsbase',
  scorched_earth: 'cannon',
  mutually_assured: 'warhead',
  disarmer: 'leafcycle',
};
