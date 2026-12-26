// Mountains worth the name: peaks with ridges and gullies set along the high
// ground, bare rock below and snow where the air is cold enough.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  asin,
  attribute,
  cameraPosition,
  clamp,
  float,
  max,
  mix,
  normalLocal,
  normalWorld,
  normalize,
  positionWorld,
  pow,
  smoothstep,
  transformNormalToView,
  vec3,
} from 'three/tsl';
import { Noise3, cellRandom, cellsWithin, type Planet } from '@aurion/engine/genesis';

import { clearedDiscs } from './flora';
import type { Ground } from './ground';
import { R, RELIEF, grainAt, reliefAt, rgb, world, type N } from './shared';

const KINDS = 3;
/** From this height up the land carries peaks. */
const FOOT = 0.23;

/** One mountain, foot at the origin, about 1 across and 1 tall. */
function peak(kind: number, near: boolean): THREE.BufferGeometry {
  const n = new Noise3(911 + kind * 37);
  const rings = near ? 11 : 5;
  const segs = near ? 30 : 13;
  // Where the summit stands, and a shoulder beside it.
  const lean = [0.1, -0.14, 0.05][kind]!;
  const at = (r: number, a: number): [number, number, number] => {
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const wob = 1 + n.at(Math.cos(a) * 1.7 + kind, Math.sin(a) * 1.7, 2) * 0.34;
    const d = Math.hypot(x - lean, z + lean * 0.6);
    const cone = Math.max(0, 1 - d) ** 1.62;
    const shoulder = Math.max(0, 0.62 - Math.hypot(x + 0.34, z - 0.24 + kind * 0.2) * 1.15);
    // Ridges run from the top down, gullies between them.
    const ribs = n.ridged(Math.cos(a) * 1.5 + 5, Math.sin(a) * 1.5, r * 0.9 + kind * 3, 3) - 0.45;
    const h = Math.max(cone, shoulder) + ribs * 0.42 * Math.min(1, r * 2.6) * (1 - r);
    return [x * wob, r > 0.985 ? -0.32 : Math.max(-0.1, h), z * wob];
  };
  const pos: number[] = [];
  const point = (ring: number, seg: number) =>
    at((ring / rings) ** 0.9, ((seg % segs) / segs) * Math.PI * 2 + (ring % 2) * 0.1);
  for (let i = 0; i < rings; i += 1) {
    for (let s = 0; s < segs; s += 1) {
      const a = point(i, s);
      const b = point(i, s + 1);
      const c = point(i + 1, s);
      const d = point(i + 1, s + 1);
      if (i > 0) pos.push(...a, ...b, ...c);
      pos.push(...b, ...d, ...c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function rockMaterial(fancy: boolean): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.96, metalness: 0 });
  const up = normalize(positionWorld) as N;
  const at = positionWorld as unknown as N;
  const height = positionWorld.length().sub(R).div(RELIEF);
  const steep = float(1).sub(normalWorld.dot(up));
  const broad = grainAt(at, up, 0.16);
  const fine = grainAt(at, normalWorld as unknown as N, 0.8);
  // Beds of rock, tilted, some darker than others.
  const bed = grainAt(
    vec3(height.mul(26).add(broad.x.mul(3)), 0.3, 0.7) as unknown as N,
    up,
    0.3,
  ).x;
  let c = mix(rgb(0x6d6560), rgb(0xa89e92), fine.x.mul(0.6).add(bed.mul(0.4))) as N;
  c = mix(c, rgb(0x85705c), smoothstep(0.45, 0.7, broad.y).mul(0.55)) as N;
  c = c.mul(mix(float(1.12), float(0.66), smoothstep(0.25, 0.85, steep))) as N;
  // Turf and scree climb the lower slopes in the colour of the land around.
  const foot = attribute('foot', 'vec4') as unknown as N;
  const climb = smoothstep(0.17, 0.02, height.sub(foot.w).add(fine.y.sub(0.5).mul(0.12)));
  c = mix(c, foot.rgb.mul(mix(float(0.75), float(1.15), fine.x)), climb) as N;
  const lat = asin(clamp(up.y, -1, 1))
    .abs()
    .div(Math.PI / 2);
  const warm = float(0.97)
    .sub(pow(lat, 1.3).mul(1.08))
    .sub(max(height, 0).mul(0.78))
    .add(world.season.mul(up.y).mul(0.12));
  const snow = smoothstep(0.34, 0.24, warm.add(broad.x.sub(0.5).mul(0.16))).mul(
    smoothstep(0.86, 0.5, steep.add(fine.y.sub(0.5).mul(0.3))),
  );
  c = mix(c, mix(rgb(0xdde8f4), rgb(0xffffff), fine.x), snow) as N;
  m.colorNode = c;
  if (fancy) {
    const near = smoothstep(120, 40, cameraPosition.sub(positionWorld).length());
    const cut = reliefAt(at, normalWorld as unknown as N, 0.5)
      .add(reliefAt(at, normalWorld as unknown as N, 1.7).mul(0.6))
      .mul(float(1).sub(snow.mul(0.6)))
      .mul(near.mul(0.7).add(0.3));
    m.normalNode = transformNormalToView(normalize((normalLocal as unknown as N).sub(cut)));
  }
  return m;
}

export type Crags = {
  group: THREE.Group;
  /** Whether a peak stands on a spot, for the woods to keep off it. */
  covers(cell: number, x: number, y: number, z: number): boolean;
  setClearings(cells: ReadonlyMap<number, number>): void;
  update(camera: THREE.Vector3, altitude: number): void;
  dispose(): void;
};

type Spot = { cell: number; m: THREE.Matrix4; foot: number[]; p: THREE.Vector3; r: number };

export function buildCrags(
  planet: Planet,
  land: Ground,
  patchCenters: readonly THREE.Vector3[],
  colorAt: (cell: number) => THREE.Color,
  fancy: boolean,
  scale = 1,
): Crags {
  const { grid, terrain } = planet;
  const group = new THREE.Group();
  const material = rockMaterial(fancy);
  const shapes = Array.from({ length: KINDS }, (_, k) => [peak(k, false), peak(k, true)] as const);
  const piles = new Map<string, Spot[]>();
  const byCell = new Map<number, Spot[]>();
  const Y = new THREE.Vector3(0, 1, 0);
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const up = new THREE.Vector3();
  const p = new THREE.Vector3();
  const best = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const most = Math.max(1, Math.round((13 * (2562 / grid.count)) / scale ** 1.4));
  for (let cell = 0; cell < grid.count; cell += 1) {
    if (planet.height[cell]! < 0.05) continue;
    // Peaks come in ranges: a lone rise stays a green hill.
    const high = grid.neighbors[cell]!.filter((c) => planet.height[c]! > FOOT * 0.72).length;
    if (high < 2) continue;
    up.fromArray(grid.centers, cell * 3);
    e1.crossVectors(Math.abs(up.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : Y, up).normalize();
    e2.crossVectors(up, e1);
    for (let k = 0; k < most; k += 1) {
      const rnd = (i: number) => cellRandom(terrain.seed ^ 0x77a1, cell, k * 16 + i);
      // The highest of a few spots: peaks line up along the crests.
      let h = -1;
      for (let t = 0; t < 5; t += 1) {
        const a = rnd(t * 2) * Math.PI * 2;
        const r = Math.sqrt(rnd(t * 2 + 1)) * grid.spacing * 0.58;
        p.copy(up)
          .addScaledVector(e1, Math.cos(a) * r)
          .addScaledVector(e2, Math.sin(a) * r)
          .normalize();
        const v = terrain.height(p.x, p.y, p.z);
        if (v > h) {
          h = v;
          best.copy(p);
        }
      }
      if (h < FOOT + rnd(11) * 0.06) continue;
      const list = byCell.get(cell) ?? [];
      const size = (0.55 + rnd(12) ** 2 * 1.35 + Math.min(0.9, h) * 1.35) * scale;
      const crowded = grid.neighbors[cell]!.concat(cell).some((c) =>
        (byCell.get(c) ?? []).some((s) => s.p.distanceTo(best) * R < (s.r + size) * 0.47),
      );
      if (crowded) continue;
      const tall = size * (0.85 + rnd(13) * 0.5 + h * 0.8);
      q.setFromUnitVectors(Y, best).multiply(spin.setFromAxisAngle(Y, rnd(14) * 6.28));
      const c = colorAt(cell);
      const spot: Spot = {
        cell,
        m: new THREE.Matrix4().compose(
          best.clone().multiplyScalar(land.radius(best.x, best.y, best.z) - 0.1 * scale),
          q,
          new THREE.Vector3(size, tall, size),
        ),
        foot: [c.r, c.g, c.b, h],
        p: best.clone(),
        r: size,
      };
      list.push(spot);
      byCell.set(cell, list);
      let patch = 0;
      let d = -2;
      patchCenters.forEach((o, i) => {
        const v = o.dot(best);
        if (v > d) {
          d = v;
          patch = i;
        }
      });
      const key = `${patch}|${Math.floor(rnd(15) * KINDS)}`;
      piles.set(key, [...(piles.get(key) ?? []), spot]);
    }
  }

  type Stand = {
    mesh: THREE.InstancedMesh;
    foot: THREE.InstancedBufferAttribute;
    spots: Spot[];
    geometry: [THREE.BufferGeometry, THREE.BufferGeometry];
    center: THREE.Vector3;
    near: boolean;
  };
  const stands: Stand[] = [];
  for (const [key, spots] of piles) {
    const [patch, kind] = key.split('|').map(Number) as [number, number];
    // Never a lone instance: the renderer can misplace those.
    const room = Math.max(2, spots.length);
    const foot = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
    const geometry = shapes[kind]!.map((g) => {
      const own = new THREE.BufferGeometry();
      own.setAttribute('position', g.getAttribute('position'));
      own.setAttribute('normal', g.getAttribute('normal'));
      own.setAttribute('foot', foot);
      return own;
    }) as Stand['geometry'];
    const mesh = new THREE.InstancedMesh(geometry[0], material, room);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    stands.push({ mesh, foot, spots, geometry, center: patchCenters[patch]!, near: false });
  }
  const fill = (s: Stand, discs: ReturnType<typeof clearedDiscs>) => {
    let n = 0;
    const im = s.mesh.instanceMatrix.array as Float32Array;
    im.fill(0);
    for (const spot of s.spots) {
      const x = spot.m.elements[12]!;
      const y = spot.m.elements[13]!;
      const z = spot.m.elements[14]!;
      const town = discs
        .get(spot.cell)
        ?.some((d) => Math.hypot(d.x - x, d.y - y, d.z - z) < Math.sqrt(d.r2) + spot.r * 0.55);
      if (town) continue;
      spot.m.toArray(im, n * 16);
      (s.foot.array as Float32Array).set(spot.foot, n * 4);
      n += 1;
    }
    s.mesh.count = n === 0 ? 0 : Math.max(2, n);
    s.mesh.instanceMatrix.needsUpdate = true;
    s.foot.needsUpdate = true;
  };
  for (const s of stands) fill(s, new Map());
  let known = '';

  return {
    group,
    covers(cell, x, y, z) {
      for (const c of cellsWithin(grid, cell, 1))
        for (const s of byCell.get(c) ?? [])
          if (Math.hypot(s.p.x - x, s.p.y - y, s.p.z - z) * R < s.r * 0.72) return true;
      return false;
    },
    setClearings(cells) {
      const key = [...cells].map(([c, v]) => `${c}:${v.toFixed(2)}`).join();
      if (key === known) return;
      known = key;
      const discs = clearedDiscs(grid, land, cells);
      for (const s of stands) fill(s, discs);
    },
    update(camera, altitude) {
      const eye = camera.clone().normalize();
      const horizon = Math.acos(Math.min(1, R / Math.max(R + 0.1, camera.length()))) + 0.4;
      for (const s of stands) {
        const a = Math.acos(Math.min(1, s.center.dot(eye)));
        s.mesh.visible = s.mesh.count > 0 && a < horizon;
        if (!s.mesh.visible) continue;
        const near = altitude < 85 && a < 0.6;
        if (near !== s.near) {
          s.near = near;
          s.mesh.geometry = s.geometry[near ? 1 : 0];
        }
        s.mesh.castShadow = altitude < 170 && a < 0.8;
      }
    },
    dispose() {
      for (const s of stands) {
        s.mesh.dispose();
        for (const g of s.geometry) g.dispose();
      }
      for (const [a, b] of shapes) {
        a.dispose();
        b.dispose();
      }
      material.dispose();
    },
  };
}
