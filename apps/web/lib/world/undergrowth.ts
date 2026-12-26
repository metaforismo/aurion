// What grows between the trees: grass in tufts, bushes, stones and flowers.
// Too small to see from above, so it exists only round the place the player
// is looking at, and only once the camera has come down to it.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cellAt, cellRandom, biomeAt, type Biome, type Planet } from '@aurion/engine/genesis';

import { clearedDiscs, crown, paint, type Disc } from './flora';
import type { Ground } from './ground';

const KINDS = ['grass', 'reed', 'bush', 'stone', 'flower'] as const;
type Kind = (typeof KINDS)[number];

/** How many of each, per cell. */
const FLOOR: Partial<Record<Biome, Partial<Record<Kind, number>>>> = {
  meadow: { grass: 240, flower: 80, bush: 26, stone: 8 },
  forest: { grass: 130, flower: 26, bush: 60, stone: 10 },
  jungle: { grass: 60, bush: 120, flower: 20 },
  taiga: { grass: 70, bush: 30, stone: 22 },
  savanna: { reed: 230, bush: 24, stone: 10 },
  steppe: { reed: 210, bush: 14, stone: 18, flower: 14 },
  tundra: { reed: 60, stone: 40 },
  desert: { stone: 46, reed: 18 },
};
const REACH = 0.17;
const SHOW_BELOW = 44;

function blades(n: number, h: number, spread: number, color: string, tips: string) {
  const parts: THREE.BufferGeometry[] = [];
  const low = new THREE.Color(color).multiplyScalar(0.62);
  const high = new THREE.Color(tips);
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + (i % 3) * 0.4;
    const r = spread * (0.25 + ((i * 7) % 5) * 0.14);
    const tall = h * (0.7 + ((i * 5) % 7) * 0.07);
    const w = 0.011;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const g = new THREE.BufferGeometry();
    const px = -Math.sin(a) * w;
    const pz = Math.cos(a) * w;
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [x - px, 0, z - pz, x + px, 0, z + pz, x * 1.9, tall, z * 1.9],
        3,
      ),
    );
    // Lit like the ground they stand on, not like walls.
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setAttribute(
      'color',
      new THREE.Float32BufferAttribute([...low.toArray(), ...low.toArray(), ...high.toArray()], 3),
    );
    g.setAttribute('leaf', new THREE.Float32BufferAttribute([0.3, 0, 0.3, 0, 0.3, 0], 2));
    parts.push(g);
  }
  return parts;
}

function model(kind: Kind): THREE.BufferGeometry {
  switch (kind) {
    case 'grass':
      return mergeGeometries(blades(11, 0.085, 0.06, '#5f8f38', '#a5c95e'), false)!;
    case 'reed':
      return mergeGeometries(blades(11, 0.12, 0.055, '#94813f', '#e0c77c'), false)!;
    case 'bush':
      return mergeGeometries(
        [
          paint(crown(0.085, 1, 21, 0.8, 0, 0.055, 0), '#5c8f3c', 0.7, 0.55),
          paint(crown(0.06, 1, 23, 0.8, 0.08, 0.04, 0.03), '#6b9d45', 0.7, 0.55),
        ],
        false,
      )!;
    case 'stone': {
      const g = crown(0.06, 0, 31, 0.62, 0, 0.018, 0);
      g.computeVertexNormals();
      return paint(g, '#a09a8e', 0, 0.3, false);
    }
    case 'flower': {
      const parts = blades(5, 0.06, 0.05, '#5f8f38', '#7fae4c');
      for (let i = 0; i < 5; i += 1) {
        const a = i * 2.4;
        parts.push(
          paint(
            new THREE.OctahedronGeometry(0.017, 0).translate(
              Math.cos(a) * 0.05,
              0.062 + (i % 3) * 0.012,
              Math.sin(a) * 0.05,
            ),
            '#ffffff',
            0,
            0,
          ),
        );
      }
      for (const g of parts) g.deleteAttribute('uv');
      return mergeGeometries(parts, false)!;
    }
  }
}

const PETALS = ['#f4e36a', '#f2f0ff', '#e88fb4', '#b79af0', '#f0a24e'].map(
  (c) => new THREE.Color(c),
);

export type Undergrowth = {
  group: THREE.Group;
  setClearings(cells: ReadonlyMap<number, number>): void;
  setRoads(lines: ReadonlyMap<number, readonly THREE.Vector3[]>): void;
  update(focus: THREE.Vector3, altitude: number): void;
  dispose(): void;
};

export function buildUndergrowth(
  planet: Planet,
  land: Ground,
  material: THREE.Material,
): Undergrowth {
  const { grid, terrain } = planet;
  const crowd = 2562 / grid.count;
  const group = new THREE.Group();
  group.visible = false;
  const ROOM: Record<Kind, number> = {
    grass: 9000,
    reed: 8000,
    bush: 4000,
    stone: 2200,
    flower: 3200,
  };
  const meshes = Object.fromEntries(
    KINDS.map((k) => {
      const m = new THREE.InstancedMesh(model(k), material, ROOM[k]);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ROOM[k] * 3), 3);
      m.count = 0;
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.castShadow = k === 'bush' || k === 'stone';
      group.add(m);
      return [k, m];
    }),
  ) as Record<Kind, THREE.InstancedMesh>;

  let discs: ReadonlyMap<number, readonly Disc[]> = new Map();
  let roads: ReadonlyMap<number, readonly THREE.Vector3[]> = new Map();
  let at = -1;
  const Y = new THREE.Vector3(0, 1, 0);
  const M = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const c = new THREE.Vector3();
  const p = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();

  /** Everything a cell holds, worked out once and kept while it is near. */
  type Item = { kind: Kind; m: Float32Array; c: [number, number, number] };
  const cache = new Map<number, Item[]>();
  const sow = (cell: number): Item[] => {
    const known = cache.get(cell);
    if (known) return known;
    const out: Item[] = [];
    const cover = FLOOR[biomeAt(planet, cell)];
    if (cover && planet.height[cell]! > -0.02) {
      const rnd = (k: number) => cellRandom(terrain.seed ^ 0x51ab, cell, k);
      c.fromArray(grid.centers, cell * 3);
      e1.crossVectors(c, Math.abs(c.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : Y).normalize();
      e2.crossVectors(c, e1);
      let k = 0;
      for (const kind of KINDS) {
        const n = (cover[kind] ?? 0) * crowd * (1 - planet.ash[cell]!);
        for (let i = 0; i < n; i += 1, k += 8) {
          // Loose company: a few stand round each spot.
          const spot = Math.floor(i / 5) * 8 + KINDS.indexOf(kind) * 100003;
          const a = rnd(spot + 1) * Math.PI * 2 + (rnd(k + 1) - 0.5) * 0.24;
          const rr = Math.min(1, Math.sqrt(rnd(spot + 2)) + (rnd(k + 2) - 0.5) * 0.12);
          p.copy(c)
            .addScaledVector(e1, Math.cos(a) * rr * grid.spacing * 0.6)
            .addScaledVector(e2, Math.sin(a) * rr * grid.spacing * 0.6)
            .normalize();
          const h = land.height(p.x, p.y, p.z);
          if (h < 0.013 || h > 0.45) continue;
          q.setFromUnitVectors(Y, p).multiply(spin.setFromAxisAngle(Y, rnd(k + 3) * 6.28));
          const s = 0.75 + rnd(k + 4) * 0.8;
          M.compose(
            p.multiplyScalar(land.radius(p.x, p.y, p.z) - 0.008),
            q,
            scale.set(s, s * (0.8 + rnd(k + 5) * 0.4), s),
          );
          const v = 0.8 + rnd(k + 6) * 0.4;
          if (kind === 'flower') tint.copy(PETALS[Math.floor(rnd(spot + 7) * PETALS.length)]!);
          else tint.setRGB(v * (0.95 + rnd(k + 7) * 0.15), v, v * 0.94);
          out.push({
            kind,
            m: Float32Array.from(M.elements),
            c: [tint.r, tint.g, tint.b],
          });
        }
      }
    }
    cache.set(cell, out);
    return out;
  };

  const plant = (focus: THREE.Vector3) => {
    const n: Record<Kind, number> = { grass: 0, reed: 0, bush: 0, stone: 0, flower: 0 };
    const near = new Set<number>();
    for (let cell = 0; cell < grid.count; cell += 1) {
      if (c.fromArray(grid.centers, cell * 3).dot(focus) > Math.cos(REACH)) near.add(cell);
    }
    for (const cell of cache.keys()) if (!near.has(cell)) cache.delete(cell);
    for (const cell of near) {
      const towns = discs.get(cell);
      const lines = roads.get(cell);
      for (const it of sow(cell)) {
        if (
          towns?.some(
            (d) => (d.x - it.m[12]!) ** 2 + (d.y - it.m[13]!) ** 2 + (d.z - it.m[14]!) ** 2 < d.r2,
          )
        )
          continue;
        const mesh = meshes[it.kind];
        const i = n[it.kind];
        if (i >= ROOM[it.kind]) continue;
        if (
          lines?.some(
            (l) => (l.x - it.m[12]!) ** 2 + (l.y - it.m[13]!) ** 2 + (l.z - it.m[14]!) ** 2 < 0.07,
          )
        )
          continue;
        (mesh.instanceMatrix.array as Float32Array).set(it.m, i * 16);
        (mesh.instanceColor!.array as Float32Array).set(it.c, i * 3);
        n[it.kind] = i + 1;
      }
    }
    for (const k of KINDS) {
      // Never a lone instance: the renderer can misplace those.
      meshes[k].count = n[k] > 1 ? n[k] : 0;
      meshes[k].visible = n[k] > 1;
      meshes[k].instanceMatrix.needsUpdate = true;
      meshes[k].instanceColor!.needsUpdate = true;
    }
  };

  return {
    group,
    setClearings(next) {
      discs = clearedDiscs(grid, land, next);
      at = -1;
    },
    setRoads(lines) {
      roads = lines;
      at = -1;
    },
    update(focus, altitude) {
      group.visible = altitude < SHOW_BELOW;
      if (!group.visible) return;
      const cell = cellAt(grid, [focus.x, focus.y, focus.z]);
      if (cell === at) return;
      at = cell;
      plant(focus);
    },
    dispose() {
      for (const k of KINDS) {
        meshes[k].geometry.dispose();
        meshes[k].dispose();
      }
    },
  };
}
