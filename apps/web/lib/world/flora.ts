// Woods, jungles, savannas: tens of thousands of trees standing on the
// globe, planted by climate and clumped by noise. They are grouped by patch
// of the sphere so that those over the horizon are skipped, drawn simpler
// from afar, and give way where people build.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  max,
  mix,
  normalWorld,
  normalize,
  positionWorld,
  saturate,
  smoothstep,
  vec3,
  vertexColor,
  attribute,
} from 'three/tsl';
import { Noise3, biomeAt, cellRandom, type Biome, type Planet } from '@aurion/engine/genesis';

import type { Ground } from './ground';
import { R, rgb, world, type N } from './shared';

type Species = 'broad' | 'conifer' | 'jungle' | 'acacia' | 'cactus' | 'blossom';
const SPECIES: readonly Species[] = ['broad', 'conifer', 'jungle', 'acacia', 'cactus', 'blossom'];

/** Trees per cell and what they are. */
const COVER: Partial<Record<Biome, { density: number; mix: [Species, number][] }>> = {
  jungle: { density: 88, mix: [['jungle', 1]] },
  forest: {
    density: 84,
    mix: [
      ['broad', 0.86],
      ['blossom', 1],
    ],
  },
  taiga: {
    density: 74,
    mix: [
      ['conifer', 0.93],
      ['broad', 1],
    ],
  },
  meadow: {
    density: 20,
    mix: [
      ['broad', 0.8],
      ['blossom', 1],
    ],
  },
  savanna: { density: 17, mix: [['acacia', 1]] },
  steppe: {
    density: 5,
    mix: [
      ['broad', 0.5],
      ['acacia', 1],
    ],
  },
  tundra: { density: 9, mix: [['conifer', 1]] },
  desert: { density: 1.6, mix: [['cactus', 1]] },
};

function paint(
  g: THREE.BufferGeometry,
  color: string,
  leaf: number,
  shade = 0,
): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const p = out.getAttribute('position');
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < p.count; i += 1) {
    lo = Math.min(lo, p.getY(i));
    hi = Math.max(hi, p.getY(i));
  }
  const col = new Float32Array(p.count * 3);
  const lf = new Float32Array(p.count);
  for (let i = 0; i < p.count; i += 1) {
    // Darker underneath: the crown stands in its own shade.
    const k = 1 - shade * (1 - (p.getY(i) - lo) / Math.max(1e-3, hi - lo));
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
    lf[i] = leaf;
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('leaf', new THREE.BufferAttribute(lf, 1));
  return out;
}

/** A crown: a ball pushed about by noise, still smooth. */
function crown(
  r: number,
  detail: number,
  seed: number,
  squash: number,
  x = 0,
  y = 0,
  z = 0,
): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const n = new Noise3(seed);
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  const nor = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 1 + n.at(v.x * 1.9 + seed, v.y * 1.9, v.z * 1.9) * 0.42;
    p.setXYZ(i, v.x * r * k + x, v.y * r * k * squash + y, v.z * r * k + z);
    v.y /= squash;
    v.normalize();
    nor.set([v.x, v.y, v.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

function model(kind: Species, near: boolean): THREE.BufferGeometry {
  const d = near ? 1 : 0;
  const trunk = (h: number, r: number, color = '#5d4633') =>
    paint(
      new THREE.CylinderGeometry(r * 0.7, r, h, near ? 5 : 3, 1, true).translate(0, h / 2, 0),
      color,
      0,
    );
  const parts: THREE.BufferGeometry[] = [];
  switch (kind) {
    case 'broad':
      parts.push(
        trunk(0.34, 0.045),
        paint(crown(near ? 0.25 : 0.3, d, 3, 0.92, 0, 0.55, 0), '#76a445', 1, 0.5),
      );
      if (near)
        parts.push(
          paint(crown(0.2, 1, 5, 0.86, 0.17, 0.43, 0.08), '#66943c', 1, 0.5),
          paint(crown(0.18, 1, 8, 0.86, -0.15, 0.42, 0.1), '#6c9b40', 1, 0.5),
          paint(crown(0.17, 1, 6, 0.86, -0.02, 0.4, -0.17), '#5d8a37', 1, 0.5),
        );
      break;
    case 'blossom':
      parts.push(
        trunk(0.32, 0.04),
        paint(crown(near ? 0.22 : 0.27, d, 9, 0.86, 0, 0.51, 0), '#eeb0c2', 0.4, 0.4),
      );
      if (near)
        parts.push(
          paint(crown(0.18, 1, 4, 0.86, -0.16, 0.41, 0.07), '#e294ae', 0.4, 0.4),
          paint(crown(0.17, 1, 7, 0.86, 0.14, 0.4, 0.1), '#e7a0b8', 0.4, 0.4),
          paint(crown(0.15, 1, 3, 0.86, 0.04, 0.38, -0.15), '#d9869f', 0.4, 0.4),
        );
      break;
    case 'jungle':
      parts.push(trunk(0.5, 0.05), paint(crown(0.36, d, 11, 0.68, 0, 0.68, 0), '#3f8a3a', 0, 0.5));
      if (near) parts.push(paint(crown(0.22, 1, 13, 0.7, -0.2, 0.52, -0.1), '#357a35', 0, 0.5));
      break;
    case 'acacia':
      parts.push(
        trunk(0.42, 0.035, '#6d5440'),
        paint(crown(0.32, d, 17, 0.34, 0, 0.5, 0), '#94a045', 0.2, 0.3),
      );
      break;
    case 'cactus':
      parts.push(
        paint(
          new THREE.CapsuleGeometry(0.055, 0.26, 1, near ? 6 : 4).translate(0, 0.17, 0),
          '#5f8a52',
          0,
          0.3,
        ),
      );
      if (near)
        parts.push(
          paint(
            new THREE.CapsuleGeometry(0.035, 0.12, 1, 5).translate(0.1, 0.22, 0),
            '#5f8a52',
            0,
            0.3,
          ),
        );
      break;
    case 'conifer': {
      const seg = near ? 9 : 5;
      parts.push(trunk(0.2, 0.04, '#4f3d2f'));
      const tiers = near ? 3 : 1;
      for (let k = 0; k < tiers; k += 1) {
        const f = near ? k / 3 : 0;
        const g = new THREE.ConeGeometry(
          near ? 0.27 - f * 0.17 : 0.24,
          near ? 0.42 : 0.86,
          seg,
          1,
          true,
        ).translate(0, near ? 0.36 + k * 0.24 : 0.56, 0);
        parts.push(paint(g, k % 2 ? '#3f6f4c' : '#376345', 0, 0.45));
      }
    }
  }
  return mergeGeometries(parts, false)!;
}

/** One material for every tree: seasons, snow and night come from the shader. */
export function foliageMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 });
  const up = normalize(positionWorld) as N;
  const leaf = attribute('leaf', 'float') as unknown as N;
  let c = vertexColor().rgb as unknown as N;
  const autumn = saturate(world.season.mul(up.y).negate().mul(2.1));
  c = mix(c, vec3(0.86, 0.42, 0.12), leaf.mul(autumn).mul(0.78)) as N;
  const spring = saturate(world.season.mul(up.y).mul(1.6));
  c = mix(c, c.mul(vec3(1.12, 1.18, 0.86)), leaf.mul(spring)) as N;
  const lat = up.y.abs();
  const cold = smoothstep(0.84, 0.94, lat.sub(world.season.mul(up.y).mul(0.13)));
  const capped = smoothstep(0.15, 0.6, normalWorld.dot(up)).mul(cold);
  c = mix(c, rgb(0xf2f6fb), capped.mul(0.92)) as N;
  // Light comes through leaves: never quite black on the shady side.
  m.colorNode = c;
  m.emissiveNode = c.mul(0.055).mul(max(world.sun.dot(up), 0));
  m.opacity = 1;
  return m;
}

export type Flora = {
  group: THREE.Group;
  /** Clear trees round built cells: cell → share of the cell taken (0..1). */
  setClearings(cells: ReadonlyMap<number, number>): void;
  /** Points of the roads through each cell: trees keep off them. */
  setRoads(lines: ReadonlyMap<number, readonly THREE.Vector3[]>): void;
  update(camera: THREE.Vector3, altitude: number): void;
  count: number;
  dispose(): void;
};

type Stand = {
  species: Species;
  mesh: THREE.InstancedMesh;
  /** All its trees; what is drawn is the part not cleared. */
  matrices: Float32Array;
  colors: Float32Array;
  cells: Uint16Array;
  /** Distance of each tree from its cell's centre, as a share of the cell. */
  away: Float32Array;
  center: THREE.Vector3;
  near: boolean;
};

export async function buildFlora(
  planet: Planet,
  land: Ground,
  density: number,
  patchCenters: readonly THREE.Vector3[],
  tick: () => Promise<void>,
): Promise<Flora> {
  const { grid, terrain } = planet;
  const material = foliageMaterial();
  const geometry = new Map<string, THREE.BufferGeometry>();
  for (const s of SPECIES)
    for (const near of [true, false]) geometry.set(`${s}${near}`, model(s, near));
  const clump = new Noise3(terrain.seed ^ 0x9d2c5680);

  type Pile = { m: number[]; c: number[]; cell: number[]; away: number[] };
  const piles = new Map<string, Pile>();
  const M = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const up = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const cellRadius = grid.spacing * 0.58;
  let count = 0;

  for (let cell = 0; cell < grid.count; cell += 1) {
    if (cell % 260 === 0) await tick();
    const h = planet.height[cell]!;
    if (h < -0.03) continue;
    const cover =
      COVER[biomeAt(planet, cell)] ??
      (h > 0 && h < 0.7 ? { density: 5, mix: [['conifer', 1]] as [Species, number][] } : undefined);
    if (!cover) continue;
    up.fromArray(grid.centers, cell * 3);
    let patch = 0;
    let best = -1;
    patchCenters.forEach((p, i) => {
      const d = p.dot(up);
      if (d > best) {
        best = d;
        patch = i;
      }
    });
    e1.crossVectors(up, Math.abs(up.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : Y).normalize();
    e2.crossVectors(up, e1);
    const river = planet.flow[cell]! > 0 ? 1.35 : 1;
    const wanted = cover.density * density * river * (1 - planet.ash[cell]! * 0.94);
    const tries = Math.ceil(wanted * 1.7);
    for (let k = 0; k < tries; k += 1) {
      const a = cellRandom(terrain.seed, cell, k * 5 + 1) * Math.PI * 2;
      const rr = Math.sqrt(cellRandom(terrain.seed, cell, k * 5 + 2));
      pos
        .fromArray(grid.centers, cell * 3)
        .addScaledVector(e1, Math.cos(a) * rr * cellRadius)
        .addScaledVector(e2, Math.sin(a) * rr * cellRadius)
        .normalize();
      // Clumps and glades rather than an even scatter.
      const c = clump.fbm(pos.x * 9, pos.y * 9, pos.z * 9, 2);
      if (c + cover.density * 0.006 < 0.02 + cellRandom(terrain.seed, cell, k * 5 + 3) * 0.26)
        continue;
      const th = land.height(pos.x, pos.y, pos.z);
      if (th < 0.012 || th > 0.52) continue;
      const pick = cellRandom(terrain.seed, cell, k * 5 + 4);
      // Blossoming trees keep together in groves.
      const grove = clump.at(pos.x * 6 + 30, pos.y * 6, pos.z * 6) > 0.22;
      let species = cover.mix.find(([, p]) => pick <= p)?.[0] ?? cover.mix[0]![0];
      if (species === 'blossom' && !grove) species = 'broad';
      else if (species === 'broad' && grove && biomeAt(planet, cell) !== 'taiga')
        species = 'blossom';
      const key = `${patch}|${species}`;
      let pile = piles.get(key);
      if (!pile) {
        pile = { m: [], c: [], cell: [], away: [] };
        piles.set(key, pile);
      }
      const s =
        (0.72 + cellRandom(terrain.seed, k, cell) * 0.62) * (species === 'jungle' ? 1.12 : 1);
      q.setFromUnitVectors(Y, pos);
      spin.setFromAxisAngle(Y, cellRandom(terrain.seed, k + 7, cell) * 6.28);
      scale.set(s, s * (0.88 + cellRandom(terrain.seed, k + 9, cell) * 0.3), s);
      M.compose(
        up.copy(pos).multiplyScalar(land.radius(pos.x, pos.y, pos.z) - 0.03),
        q.multiply(spin),
        scale,
      );
      pile.m.push(...M.elements);
      const v = 0.82 + cellRandom(terrain.seed, k + 11, cell) * 0.36;
      const y = cellRandom(terrain.seed, k + 13, cell) * 0.16;
      pile.c.push(v + y, v, v - y);
      pile.cell.push(cell);
      pile.away.push(rr);
      count += 1;
    }
  }

  const group = new THREE.Group();
  const stands: Stand[] = [];
  for (const [key, pile] of piles) {
    const [patch, species] = key.split('|') as [string, Species];
    const n = pile.cell.length;
    // Never a lone instance: the renderer can misplace those.
    const mesh = new THREE.InstancedMesh(
      geometry.get(`${species}false`)!,
      material,
      Math.max(2, n),
    );
    mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(Math.max(2, n) * 3),
      3,
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    stands.push({
      species,
      mesh,
      matrices: Float32Array.from(pile.m),
      colors: Float32Array.from(pile.c),
      cells: Uint16Array.from(pile.cell),
      away: Float32Array.from(pile.away),
      center: patchCenters[Number(patch)]!,
      near: false,
    });
  }

  let cleared: ReadonlyMap<number, number> = new Map();
  let roads: ReadonlyMap<number, readonly THREE.Vector3[]> = new Map();
  const onRoad = (s: Stand, i: number): boolean => {
    const lines = roads.get(s.cells[i]!);
    if (!lines) return false;
    const x = s.matrices[i * 16 + 12]!;
    const y = s.matrices[i * 16 + 13]!;
    const z = s.matrices[i * 16 + 14]!;
    return lines.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2 < 0.2);
  };
  const fill = (s: Stand) => {
    let k = 0;
    const im = s.mesh.instanceMatrix.array as Float32Array;
    const ic = s.mesh.instanceColor!.array as Float32Array;
    for (let i = 0; i < s.cells.length; i += 1) {
      const taken = cleared.get(s.cells[i]!) ?? 0;
      if (s.away[i]! < taken || onRoad(s, i)) continue;
      im.set(s.matrices.subarray(i * 16, i * 16 + 16), k * 16);
      ic.set(s.colors.subarray(i * 3, i * 3 + 3), k * 3);
      k += 1;
    }
    s.mesh.count = k;
    s.mesh.instanceMatrix.needsUpdate = true;
    s.mesh.instanceColor!.needsUpdate = true;
  };
  stands.forEach(fill);

  return {
    group,
    count,
    setClearings(cells) {
      const changed = new Set<number>();
      for (const [c, v] of cells) if (cleared.get(c) !== v) changed.add(c);
      for (const c of cleared.keys()) if (!cells.has(c)) changed.add(c);
      if (changed.size === 0) return;
      cleared = new Map(cells);
      for (const s of stands) if (s.cells.some((c) => changed.has(c))) fill(s);
    },
    setRoads(lines) {
      const changed = new Set<number>();
      for (const [c, v] of lines) if (roads.get(c)?.length !== v.length) changed.add(c);
      for (const c of roads.keys()) if (!lines.has(c)) changed.add(c);
      if (changed.size === 0) return;
      roads = lines;
      for (const s of stands) if (s.cells.some((c) => changed.has(c))) fill(s);
    },
    update(camera, altitude) {
      const eye = camera.clone().normalize();
      // How far round the globe the horizon lies, plus a patch.
      const horizon = Math.acos(Math.min(1, R / Math.max(R + 0.1, camera.length()))) + 0.36;
      for (const s of stands) {
        const a = Math.acos(Math.min(1, s.center.dot(eye)));
        s.mesh.visible = s.mesh.count > 0 && a < horizon;
        if (!s.mesh.visible) continue;
        const near = altitude < 75 && a < 0.62;
        if (near !== s.near) {
          s.near = near;
          s.mesh.geometry = geometry.get(`${s.species}${near}`)!;
        }
        s.mesh.castShadow = altitude < 150 && a < 0.7;
      }
    },
    dispose() {
      for (const s of stands) s.mesh.dispose();
      for (const g of geometry.values()) g.dispose();
      material.dispose();
    },
  };
}
