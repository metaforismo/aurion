// Saved worlds, in a database of their own: the land comes back from the
// seed, so a save is only what people have done to it.
import type { World } from '@aurion/engine/genesis';
import Dexie, { type Table } from 'dexie';

export type SavedWorld = { id: string; savedAt: number; world: World };

class WorldsDB extends Dexie {
  worlds!: Table<SavedWorld, string>;
  constructor() {
    super('aurion-worlds');
    this.version(1).stores({ worlds: '&id, savedAt' });
  }
}

let database: WorldsDB | null = null;
const db = () => (database ??= new WorldsDB());

export const newWorldId = () =>
  `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export async function putWorld(id: string, world: World): Promise<void> {
  await db().worlds.put({ id, savedAt: Date.now(), world });
}
export async function getWorld(id: string): Promise<SavedWorld | undefined> {
  return db().worlds.get(id);
}
/** Most recent first. */
export async function listWorlds(): Promise<SavedWorld[]> {
  return db().worlds.orderBy('savedAt').reverse().toArray();
}
export async function deleteWorld(id: string): Promise<void> {
  await db().worlds.delete(id);
}
