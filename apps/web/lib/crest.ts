// Every nation's coat of arms, worked out from its id: the same nation bears
// the same arms in every game, and no two neighbours are likely to share them.

export type Division =
  | 'plain'
  | 'pale'
  | 'fess'
  | 'bend'
  | 'chevron'
  | 'quarterly'
  | 'chief'
  | 'pile';
export type Charge =
  | 'star'
  | 'sun'
  | 'tower'
  | 'waves'
  | 'mountain'
  | 'tree'
  | 'crescent'
  | 'anchor'
  | 'sheaf'
  | 'key'
  | 'bird'
  | 'lamp';

const DIVISIONS: readonly Division[] = [
  'plain',
  'pale',
  'fess',
  'bend',
  'chevron',
  'quarterly',
  'chief',
  'pile',
];
const CHARGES: readonly Charge[] = [
  'star',
  'sun',
  'tower',
  'waves',
  'mountain',
  'tree',
  'crescent',
  'anchor',
  'sheaf',
  'key',
  'bird',
  'lamp',
];

export type Arms = {
  division: Division;
  charge: Charge;
  /** The second colour, next to the nation's own. */
  second: string;
  /** Colour of the charge: whichever metal reads on the field. */
  metal: string;
};

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/** How bright a `#rrggbb` colour looks, 0 to 1; anything else counts as mid. */
function brightness(color: string): number {
  const m = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color);
  if (!m) return 0.4;
  const [r, g, b] = [m[1]!, m[2]!, m[3]!].map((h) => parseInt(h, 16) / 255);
  return 0.3 * r! + 0.59 * g! + 0.11 * b!;
}

export function armsOf(id: string, color: string): Arms {
  const h = hash(id);
  const light = brightness(color) > 0.62;
  return {
    division: DIVISIONS[h % DIVISIONS.length]!,
    charge: CHARGES[(h >>> 8) % CHARGES.length]!,
    second: light ? '#1c2747' : ['#f3ead2', '#16203f', '#e2b75c'][(h >>> 16) % 3]!,
    metal: light ? '#1a2342' : '#ffe9b0',
  };
}
