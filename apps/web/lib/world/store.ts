// The game on the living planet as the interface sees it: the world, the
// clock, what is chosen on the globe and what waits for an answer.
import {
  CHAPTERS,
  advance,
  generatePlanet,
  type DistrictKind,
  type LinkKind,
  type LogEntry,
  type Outcome,
  type Planet,
  type World,
} from '@aurion/engine/genesis';
import { create } from 'zustand';

import { getWorld, putWorld } from './db';

export type PageId = 'science' | 'council' | 'powers' | 'treasury' | 'sky' | 'log';
export const PAGES: readonly PageId[] = ['science', 'council', 'powers', 'treasury', 'sky', 'log'];
export type LensId = 'none' | 'light' | 'water' | 'riches' | 'wind' | 'ways' | 'powers';
export const LENSES: readonly LensId[] = [
  'none',
  'light',
  'water',
  'riches',
  'wind',
  'ways',
  'powers',
];

export type Interlude =
  | { kind: 'chapter'; id: string }
  | { kind: 'fragment'; n: number }
  | { kind: 'ending'; choice: 'share' | 'keep' };
export type Detail = 'low' | 'medium' | 'high';
const DETAIL_KEY = 'aurion.world.detail';
/** What the player asked for, or null to let the machine decide. */
export function savedDetail(): Detail | null {
  try {
    const v = window.localStorage.getItem(DETAIL_KEY);
    return v === 'low' || v === 'medium' || v === 'high' ? v : null;
  } catch {
    return null;
  }
}

export type Toast = { id: number; entry: LogEntry };
export type Flight = { cell: number; altitude?: number; at: number };

/** How long a week lasts at each speed, in milliseconds. */
export const PACE = [0, 2400, 1000, 400] as const;

type Store = {
  id: string | null;
  world: World | null;
  planet: Planet | null;
  status: 'idle' | 'loading' | 'ready' | 'failed';
  speed: 0 | 1 | 2 | 3;
  lastSpeed: 1 | 2 | 3;
  selected: number | null;
  /** Vocation being considered for the selected cell. */
  draft: DistrictKind | null;
  /** Link being drawn from the selected district. */
  linking: LinkKind | null;
  linkTo: number | null;
  lens: LensId;
  page: PageId | null;
  menu: boolean;
  interludes: Interlude[];
  toasts: Toast[];
  error: { id: string; at: number } | null;
  flight: Flight | null;
  savedAt: number;
  detail: Detail | null;

  open(id: string): Promise<void>;
  close(): void;
  save(): Promise<void>;
  tick(): void;
  /** Try something; returns whether it went through. */
  act<T extends Outcome>(fn: (world: World, planet: Planet) => T): T | null;
  setDetail(detail: Detail): void;
  setSpeed(speed: 0 | 1 | 2 | 3): void;
  togglePause(): void;
  select(cell: number | null): void;
  set(patch: Partial<Pick<Store, 'draft' | 'linking' | 'linkTo' | 'lens' | 'page' | 'menu'>>): void;
  fly(cell: number, altitude?: number): void;
  dismissInterlude(): void;
  dismissToast(id: number): void;
};

let toastId = 0;
/** Things worth a word on screen; the rest is only in the chronicle. */
const SPOKEN = new Set<LogEntry['kind']>([
  'built',
  'enlarged',
  'linked',
  'discovery',
  'hazard',
  'left',
  'joined',
  'raid',
  'orbit',
  'healed',
  'chapter',
  'spy',
  'law',
  'lawFailed',
]);

/** What the new entries of the chronicle ask of the interface. */
function reactions(before: World, after: World): { toasts: Toast[]; interludes: Interlude[] } {
  const known = new Set(before.log);
  const seen = before.log.length > 0 ? before.log[before.log.length - 1]! : null;
  // Worlds are copied every week, so entries are told apart by content.
  const same = (a: LogEntry, b: LogEntry) =>
    a.tick === b.tick &&
    a.kind === b.kind &&
    a.cell === b.cell &&
    a.ref === b.ref &&
    a.nation === b.nation;
  let from = 0;
  if (seen)
    for (let i = after.log.length - 1; i >= 0; i -= 1)
      if (known.has(after.log[i]!) || same(after.log[i]!, seen)) {
        from = i + 1;
        break;
      }
  const toasts: Toast[] = [];
  const interludes: Interlude[] = [];
  for (const entry of after.log.slice(from)) {
    if (entry.kind === 'ruin') interludes.push({ kind: 'fragment', n: Number(entry.ref) });
    else if (entry.kind === 'chapter') {
      const next = CHAPTERS[CHAPTERS.findIndex((c) => c.id === entry.ref) + 1];
      toasts.push({ id: (toastId += 1), entry });
      if (next) interludes.push({ kind: 'chapter', id: next.id });
    } else if (
      SPOKEN.has(entry.kind) &&
      (entry.nation === undefined || entry.nation === 0 || entry.kind !== 'discovery')
    )
      toasts.push({ id: (toastId += 1), entry });
  }
  return { toasts, interludes };
}

export const useWorld = create<Store>((set, get) => ({
  id: null,
  world: null,
  planet: null,
  status: 'idle',
  speed: 0,
  lastSpeed: 1,
  selected: null,
  draft: null,
  linking: null,
  linkTo: null,
  lens: 'none',
  page: null,
  menu: false,
  interludes: [],
  toasts: [],
  error: null,
  flight: null,
  savedAt: 0,
  detail: null,

  async open(id) {
    set({
      id,
      status: 'loading',
      detail: savedDetail(),
      world: null,
      planet: null,
      selected: null,
      draft: null,
      linking: null,
      linkTo: null,
      page: null,
      menu: false,
      interludes: [],
      toasts: [],
      speed: 0,
      lens: 'none',
    });
    try {
      const saved = await getWorld(id);
      if (!saved) throw new Error('missing');
      if (get().id !== id) return;
      const { world } = saved;
      const fresh = world.mode === 'story' && world.tick === 0;
      set({
        world,
        planet: generatePlanet(world.seed),
        status: 'ready',
        interludes: fresh ? [{ kind: 'chapter', id: CHAPTERS[0]!.id }] : [],
      });
    } catch {
      if (get().id === id) set({ status: 'failed' });
    }
  },
  close() {
    set({ id: null, world: null, planet: null, status: 'idle', speed: 0 });
  },
  async save() {
    const { id, world } = get();
    if (!id || !world) return;
    await putWorld(id, world);
    set({ savedAt: Date.now() });
  },
  tick() {
    const { world, planet, interludes } = get();
    if (!world || !planet || world.dilemma || interludes.length > 0) return;
    const next = advance(world, planet);
    const news = reactions(world, next);
    set((s) => ({
      world: next,
      toasts: [...s.toasts, ...news.toasts].slice(-4),
      interludes: [...s.interludes, ...news.interludes],
    }));
    if (next.tick % 12 === 0)
      void get()
        .save()
        .catch(() => undefined);
  },
  act(fn) {
    const { world, planet } = get();
    if (!world || !planet) return null;
    const out = fn(world, planet);
    if (out.error) {
      set({ error: { id: out.error, at: Date.now() } });
      return null;
    }
    const news = reactions(world, out.world);
    const ended = !world.story.ending && out.world.story.ending;
    set((s) => ({
      world: out.world,
      error: null,
      toasts: [...s.toasts, ...news.toasts].slice(-4),
      interludes: [
        ...s.interludes,
        ...news.interludes,
        ...(ended ? [{ kind: 'ending' as const, choice: ended }] : []),
      ],
    }));
    return out;
  },
  setDetail(detail) {
    try {
      window.localStorage.setItem(DETAIL_KEY, detail);
    } catch {
      // Private windows: it lasts for this visit.
    }
    set({ detail });
  },
  setSpeed(speed) {
    set((s) => ({ speed, lastSpeed: speed === 0 ? s.lastSpeed : speed }));
    if (speed === 0)
      void get()
        .save()
        .catch(() => undefined);
  },
  togglePause() {
    const { speed, lastSpeed } = get();
    get().setSpeed(speed === 0 ? lastSpeed : 0);
  },
  select(cell) {
    set({ selected: cell, draft: null, linking: null, linkTo: null, error: null });
  },
  set(patch) {
    set(patch);
  },
  fly(cell, altitude) {
    set({ flight: { cell, altitude, at: Date.now() } });
  },
  dismissInterlude() {
    set((s) => ({ interludes: s.interludes.slice(1) }));
  },
  dismissToast(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));
