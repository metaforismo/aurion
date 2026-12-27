// A colony on the ground: its buildings, the pressurised corridors that join
// them, paved ring roads with their lamps, the crews on foot, the rovers and
// the ship that comes and goes. Whatever repeats is one instanced draw.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  Fn,
  attribute,
  cameraPosition,
  dot,
  float,
  floor,
  fract,
  fwidth,
  hash as hash1,
  mix,
  mx_noise_float,
  normalWorld,
  normalize,
  positionWorld,
  pow,
  saturate,
  smoothstep,
  step,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';

import type { N } from '../world/shared';

import { hash } from './geometry';
import type { BaseModel, Building, BuildingKind } from './model';
import { RINGS } from './model';
import { FINISH, Shell, astronaut, corridor, lander, outpost, roadLamp, rover, type Plan } from './outpost';
import type { OffWorld } from './off-world';

const GROUND_Y = 0.2;
/** Roads run this far inside the ring of plots they serve. */
const SETBACK = 17;

export type ColonyScene = {
  group: THREE.Group;
  pickables: { mesh: THREE.Mesh; kind: BuildingKind }[];
  solids: { x: number; z: number; r: number; h: number }[];
  update: (dt: number, clock: number) => void;
};

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

const is = (finish: N, k: number) => step(finish.sub(k).abs(), 0.5) as unknown as N;
/** A line every `size` metres along `x`, that fades before it can shimmer. */
const seam = (x: N, size: number, width: number) => {
  const d = fract(x.div(size)).sub(0.5).abs().mul(-1).add(0.5).mul(size) as unknown as N;
  const w = fwidth(x) as unknown as N;
  return smoothstep(w.add(width), float(width).mul(0.4), d).mul(smoothstep(size * 0.3, size * 0.08, w)) as unknown as N;
};

export type ColonyKit = {
  shell: THREE.Material;
  glass: THREE.Material;
  road: THREE.Material;
  pool: THREE.Material;
  flame: THREE.Material;
};

export function colonyKit(body: OffWorld): ColonyKit {
  const dust = body === 'moon' ? vec3(0.36, 0.355, 0.35) : vec3(0.48, 0.22, 0.11);

  const shell = new THREE.MeshStandardNodeMaterial();
  const finish = attribute('finish', 'float') as unknown as N;
  const m = uv() as unknown as N;
  const paint = vertexColor(0) as unknown as N;
  const plated = is(finish, FINISH.shell);
  const metal = is(finish, FINISH.metal);
  const glow = is(finish, FINISH.glow);
  const cells = is(finish, FINISH.solar);
  const leaf = is(finish, FINISH.leaf);
  shell.colorNode = Fn(() => {
    // Ceramic plates, each fired a shade apart, dark in the joints.
    const plate = floor(m.div(vec2(2.4, 1.7)));
    const fired = hash1(plate.x.mul(13.7).add(plate.y.mul(91.3))).sub(0.5).mul(0.11).add(1);
    const joints = saturate(seam(m.x as unknown as N, 2.4, 0.045).add(seam(m.y as unknown as N, 1.7, 0.045)));
    let c = (paint as unknown as { rgb: N }).rgb.mul(mix(float(1), fired.mul(float(1).sub(joints.mul(0.5))), plated)) as unknown as N;
    // Cells of a solar panel, on silver.
    const grid = saturate(seam(m.x as unknown as N, 0.9, 0.05).add(seam(m.y as unknown as N, 0.9, 0.05)));
    c = mix(c, mix(c, vec3(0.62, 0.7, 0.8), grid), cells) as unknown as N;
    // Dust, thick at the foot and thin on whatever faces the sky.
    const wind = mx_noise_float(positionWorld.mul(0.55)).mul(0.5).add(0.5) as unknown as N;
    const low = smoothstep(2.6, 0.1, positionWorld.y.add(wind.mul(1.6)));
    const lying = smoothstep(0.55, 1, normalWorld.y).mul(wind).mul(0.42);
    const settled = saturate(low.mul(0.62).add(lying)).mul(float(1).sub(glow)).mul(float(1).sub(leaf));
    // Lit windows shine by themselves: the sun must not wash them out.
    return mix(c, dust, settled).mul(float(1).sub(glow.mul(0.72)).sub(plated.mul(0.08)));
  })();
  shell.roughnessNode = mix(mix(float(0.5), float(0.3), metal), float(0.2), cells).add(is(finish, FINISH.matte).mul(0.35)).add(leaf.mul(0.4));
  shell.metalnessNode = metal.mul(0.85).add(cells.mul(0.35));
  shell.emissiveNode = (paint as unknown as { rgb: N }).rgb.mul(glow).mul(body === 'moon' ? 1.5 : 1.35);

  const glass = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.06, metalness: 0.1 });
  const look = normalize(cameraPosition.sub(positionWorld));
  const graze = pow(float(1).sub(saturate(dot(normalWorld, look).abs())), 2.2) as unknown as N;
  glass.colorNode = mix(vec3(0.55, 0.85, 0.85), vec3(0.85, 0.96, 1), graze);
  glass.opacityNode = mix(float(0.13), float(0.62), graze);
  glass.emissiveNode = vec3(1, 0.72, 0.36).mul(0.06);

  // Regolith baked into paving: slabs, two worn wheel tracks, a pale kerb.
  const road = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.92, metalness: 0 });
  const along = m.x as unknown as N;
  const across = m.y.abs() as unknown as N;
  const grit = mx_noise_float(positionWorld.xz.mul(1.3)).mul(0.5).add(0.5) as unknown as N;
  const coarse = mx_noise_float(positionWorld.xz.mul(0.22)).mul(0.5).add(0.5) as unknown as N;
  road.colorNode = Fn(() => {
    const slab = hash1(floor(along.div(3)).mul(7).add(floor(m.y.mul(1.5)))).mul(0.14).add(0.93);
    const base = body === 'moon' ? vec3(0.2, 0.205, 0.22) : vec3(0.3, 0.165, 0.11);
    const worn = smoothstep(0.17, 0.05, across.sub(0.42).abs());
    const joint = seam(along, 3, 0.05);
    const kerb = smoothstep(0.045, 0.02, across.sub(0.88).abs());
    const dash = smoothstep(0.035, 0.02, across).mul(step(fract(along.div(7)), 0.42));
    let c = base.mul(slab).mul(float(1).sub(worn.mul(0.24))).mul(float(1).sub(joint.mul(0.4))) as unknown as N;
    c = mix(c, vec3(0.62, 0.5, 0.33), kerb.mul(0.75)) as unknown as N;
    c = mix(c, vec3(0.72, 0.69, 0.62), dash.mul(0.7)) as unknown as N;
    return mix(c, dust, smoothstep(0.55, 0.95, grit.mul(0.45).add(coarse.mul(0.55)).add(across.mul(0.16))).mul(0.8));
  })();
  road.opacityNode = smoothstep(1, 0.93, across.add(grit.mul(0.08)));

  // Lamplight on the ground.
  const pool = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const d = m.sub(0.5).length().mul(2) as unknown as N;
  pool.colorNode = vec3(1, 0.66, 0.3).mul(pow(saturate(float(1).sub(d)), 2)).mul(body === 'moon' ? 0.42 : 0.26);

  const flame = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  flame.colorNode = mix(vec3(1.2, 0.35, 0.08), vec3(2.4, 2, 1.7), pow(m.y, 1.6)).mul(pow(m.y, 1.2));

  const kit = { shell, glass, road, pool, flame };
  for (const mat of Object.values(kit)) mat.userData.shared = true;
  return kit;
}

// ---------------------------------------------------------------------------
// Ground plan
// ---------------------------------------------------------------------------

type Spot = { b: Building; plan: Plan; ring: number; slot: number; angle: number };

/** A strip of road along points on the ground; uv in metres along, −1..1 across. */
function ribbon(points: [number, number][], half: number, y: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  let run = 0;
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const nz = (b[0] - a[0]) / l;
    if (i) run += Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1]);
    // Three across: the uv must stay straight on a bend.
    for (const s of [-1, 0, 1]) {
      pos.push(p[0] + nx * half * s, y, p[1] + nz * half * s);
      uvs.push(run, s);
    }
    if (i) {
      const o = (i - 1) * 3;
      for (const k of [0, 1]) index.push(o + k, o + k + 3, o + k + 1, o + k + 1, o + k + 3, o + k + 4);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  // Face up whichever way the strip runs.
  const e = new THREE.Vector3(pos[9]! - pos[0]!, 0, pos[11]! - pos[2]!);
  const f = new THREE.Vector3(pos[3]! - pos[0]!, 0, pos[5]! - pos[2]!);
  if (e.cross(f).y < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
  g.setIndex(index);
  return g;
}
const arc = (r: number, from = 0, to = Math.PI * 2): [number, number][] => {
  const n = Math.max(3, Math.ceil((Math.abs(to - from) * r) / 3));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
};
const spoke = (a: number, r0: number, r1: number): [number, number][] => [
  [Math.cos(a) * r0, Math.sin(a) * r0],
  [Math.cos(a) * ((r0 + r1) / 2), Math.sin(a) * ((r0 + r1) / 2)],
  [Math.cos(a) * r1, Math.sin(a) * r1],
];

/** Many copies of one shape; a single one is a plain mesh, because the
 *  renderer keeps one set of instancing data for all meshes of count 1. */
function copies(g: THREE.BufferGeometry, material: THREE.Material, at: readonly THREE.Matrix4[]): THREE.Mesh {
  if (at.length === 1) {
    const mesh = new THREE.Mesh(g, material);
    at[0]!.decompose(mesh.position, mesh.quaternion, mesh.scale);
    return mesh;
  }
  const mesh = new THREE.InstancedMesh(g, material, at.length);
  at.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

type Leg = { x: number; z: number };
type Walker = { path: Leg[]; run: number[]; length: number; t: number; speed: number; phase: number; dir: 1 | -1 };

/** Buildings that look different from one plot to the next. */
const VARIED: Partial<Record<BuildingKind, number>> = { housing: 3, habitat: 3 };

export const buildingKey = (b: Building) => `${b.kind}:${Math.round(b.x)}:${Math.round(b.z)}`;

export function buildColonyScene(
  model: BaseModel,
  opts: {
    kit: ColonyKit;
    software: boolean;
    reducedMotion: boolean;
    /** What stood here a moment ago: anything else rises from the ground. */
    standing: ReadonlySet<string> | null;
  },
): ColonyScene {
  const { kit, software } = opts;
  const group = new THREE.Group();
  const pickables: ColonyScene['pickables'] = [];
  const solids: ColonyScene['solids'] = [];
  const dummy = new THREE.Object3D();
  const place = (x: number, y: number, z: number, turn = 0, s = 1) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, turn, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  };

  // ---- Buildings ---------------------------------------------------------
  const plans = new Map<string, Plan>();
  const spots: Spot[] = [];
  const lots = new Map<string, Building[]>();
  model.buildings.forEach((b, i) => {
    const key = `${b.kind}:${i % (VARIED[b.kind] ?? 1)}`;
    if (!plans.has(key)) plans.set(key, outpost(b.kind, i % (VARIED[b.kind] ?? 1)));
    lots.set(key, [...(lots.get(key) ?? []), b]);
    const plan = plans.get(key)!;
    solids.push({ x: b.x, z: b.z, r: plan.radius, h: plan.height });
    const r = Math.hypot(b.x, b.z);
    const ring = RINGS.findIndex((q) => Math.abs(q.radius - r) < 2);
    if (ring < 0) return;
    const angle = Math.atan2(b.z, b.x);
    const n = RINGS[ring]!.plots;
    spots.push({ b, plan, ring, angle, slot: ((Math.round(((angle - ring * 0.37) / (Math.PI * 2)) * n) % n) + n) % n });
  });
  const rising: { mesh: THREE.Mesh; index: number; matrix: THREE.Matrix4; age: number }[] = [];
  for (const [key, list] of lots) {
    const plan = plans.get(key)!;
    const kind = key.split(':')[0] as BuildingKind;
    const at = list.map((b) => place(b.x, GROUND_Y, b.z, b.rot));
    for (const [g, material] of [
      [plan.solid, kit.shell],
      [plan.glass, kit.glass],
    ] as const) {
      if (!g) continue;
      const mesh = copies(g, material, at);
      mesh.castShadow = material === kit.shell;
      mesh.receiveShadow = material === kit.shell;
      if (material === kit.glass) mesh.renderOrder = 4;
      group.add(mesh);
      pickables.push({ mesh, kind });
      if (opts.standing && !opts.reducedMotion)
        list.forEach((b, i) => {
          if (!opts.standing!.has(buildingKey(b))) rising.push({ mesh, index: i, matrix: at[i]!, age: 0 });
        });
    }
  }

  // ---- Roads -------------------------------------------------------------
  const taken = new Map(spots.map((s) => [`${s.ring}:${s.slot}`, s]));
  const outer = model.rings.length;
  const roads = Array.from({ length: outer + 1 }, (_, i) => (RINGS[i]?.radius ?? RINGS[i - 1]!.radius + 34) - SETBACK);
  const strips: THREE.BufferGeometry[] = roads.map((r) => ribbon(arc(r), 2.6, 0));
  // Between two rings, through gaps the corridors leave free.
  const gaps = new Set<string>();
  for (let ring = 0; ring < outer; ring += 1) {
    const n = RINGS[ring]!.plots;
    for (let k = 0; k < 3 + (ring > 1 ? 2 : 0); k += 1) {
      const slot = Math.floor(((k + 0.4) / (3 + (ring > 1 ? 2 : 0))) * n);
      gaps.add(`${ring}:${slot}`);
      strips.push(ribbon(spoke(((slot + 0.5) / n) * Math.PI * 2 + ring * 0.37, roads[ring]! + 2, roads[ring + 1]! - 2), 2, 0));
    }
  }
  for (const s of spots) strips.push(ribbon(spoke(s.angle, roads[s.ring]! + 2, RINGS[s.ring]!.radius - s.plan.radius + 1.5), 1.5, 0));
  for (let k = 0; k < 4; k += 1) if (k !== 3) strips.push(ribbon(spoke(k * (Math.PI / 2) + 0.4, 19, roads[0]! - 2), 2, 0));
  strips.forEach((g, i) => {
    const mesh = new THREE.Mesh(g, kit.road);
    // Rings over spokes, each a finger higher: never two at one height.
    mesh.position.y = 0.24 + (i < roads.length ? 0.03 : 0) + (i % 7) * 0.002;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    group.add(mesh);
  });

  // ---- Corridors ---------------------------------------------------------
  const links: THREE.Matrix4[] = [];
  for (const s of spots) {
    const n = RINGS[s.ring]!.plots;
    const next = taken.get(`${s.ring}:${(s.slot + 1) % n}`);
    if (!next || !s.plan.sealed || !next.plan.sealed || gaps.has(`${s.ring}:${s.slot}`)) continue;
    const dx = next.b.x - s.b.x;
    const dz = next.b.z - s.b.z;
    const l = Math.hypot(dx, dz);
    const from = s.plan.radius * 0.72;
    const span = l - from - next.plan.radius * 0.72;
    const parts = Math.max(1, Math.round(span / 4));
    for (let k = 0; k < parts; k += 1) {
      const t = (from + ((k + 0.5) / parts) * span) / l;
      dummy.position.set(s.b.x + dx * t, GROUND_Y, s.b.z + dz * t);
      dummy.rotation.set(0, -Math.atan2(dz, dx), 0);
      dummy.scale.set(span / parts / 4, 1, 1);
      dummy.updateMatrix();
      links.push(dummy.matrix.clone());
    }
  }
  const still: THREE.Mesh[] = [];
  if (links.length) still.push(copies(corridor().solid, kit.shell, links));

  // ---- Lamps, and the light they throw -----------------------------------
  const lamps: THREE.Matrix4[] = [];
  const pools: THREE.Matrix4[] = [];
  roads.forEach((r, i) => {
    const n = Math.round((r * Math.PI * 2) / 21);
    for (let k = 0; k < n; k += 1) {
      const a = (k / n) * Math.PI * 2 + i;
      const c = Math.cos(a);
      const s = Math.sin(a);
      lamps.push(place(c * (r + 3.3), GROUND_Y, s * (r + 3.3), Math.atan2(-c, -s)));
      pools.push(place(c * (r + 1.6), 0.31, s * (r + 1.6), 0, 13));
    }
  });
  still.push(copies(roadLamp().solid, kit.shell, lamps));
  const pooled = copies(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), kit.pool, pools);
  pooled.renderOrder = 2;
  group.add(pooled);

  // ---- Freight, tanks and boulders of ice, dropped about the plots -------
  const crates = new Shell();
  for (let i = 0; i < 5; i += 1) crates.box(2.3, 1.5, 1.6, (i % 3) * 2.6 - 2.6, i > 2 ? 1.5 : 0, i > 2 ? 0.2 : 0, i % 2 ? 'copper' : 'shell');
  crates.cyl(0.9, 0.9, 3, 4.2, 0.2, 0.4, 'shell').ring(0.92, 0.07, 4.2, 1.6, 0.4, 'brass', 'metal', 20);
  const yard: THREE.Matrix4[] = [];
  spots.forEach((s, i) => {
    if (hash(i, 81) > 0.62) return;
    const side = hash(i, 82) > 0.5 ? 1 : -1;
    const a = s.angle + (side * (s.plan.radius + 3.5)) / RINGS[s.ring]!.radius;
    const r = RINGS[s.ring]!.radius - 8 + hash(i, 83) * 4;
    yard.push(place(Math.cos(a) * r, GROUND_Y, Math.sin(a) * r, hash(i, 84) * 6.28, 0.8 + hash(i, 85) * 0.3));
  });
  if (yard.length > 1) still.push(copies(crates.build().solid, kit.shell, yard));
  for (const mesh of still) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // ---- Tower cranes on the building sites --------------------------------
  const jibs: THREE.Object3D[] = [];
  const shapes = { mast: null as THREE.BufferGeometry | null, jib: null as THREE.BufferGeometry | null };
  for (const b of model.buildings.filter((q) => q.kind === 'site')) {
    if (!shapes.mast || !shapes.jib) {
      const k = new Shell();
      k.box(3.4, 0.7, 3.4, 0, 0, 0, 'slate').mast(19, 0.7, 0.7, 0, 0.6, 0, 'paint');
      shapes.mast = k.build().solid;
      const j = new Shell();
      j.box(1.7, 1.9, 1.7, 0, 0, 0, 'shell').box(0.08, 0.9, 1.3, 0.87, 0.6, 0, 'lamp', 'glow');
      for (const z of [-0.5, 0.5]) j.beam([-6, 2, z], [17, 2, z], 0.18, 'paint');
      j.beam([-6, 3.1, 0], [16, 3.1, 0], 0.18, 'paint').beam([0, 2, 0], [0, 6, 0], 0.24, 'paint').beam([0, 6, 0], [15, 3, 0], 0.07, 'steel').beam([0, 6, 0], [-6, 3, 0], 0.07, 'steel');
      for (let i = -3; i < 9; i += 1) j.beam([i * 2, 2, i % 2 ? -0.5 : 0.5], [i * 2 + 1, 3.1, 0], 0.09, 'paint');
      j.box(2.4, 1.8, 1.7, -5.4, 0.6, 0, 'slate').beam([12.5, 2, 0], [12.5, -8, 0], 0.06, 'dark').box(2.4, 1.2, 1.6, 12.5, -9.2, 0, 'copper');
      shapes.jib = j.build().solid;
    }
    const crane = new THREE.Group();
    const jib = new THREE.Mesh(shapes.jib, kit.shell);
    jib.position.y = 19.4;
    crane.add(new THREE.Mesh(shapes.mast, kit.shell), jib);
    crane.position.set(b.x + Math.cos(-b.rot + 1.2) * 10, GROUND_Y, b.z + Math.sin(-b.rot + 1.2) * 10);
    crane.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
    group.add(crane);
    jibs.push(jib);
  }

  // ---- Crews on foot: door, road, along it, another door -----------------
  const walkers: Walker[] = [];
  const crowd = spots.length > 1 ? Math.round(model.people * (software ? 0.4 : 1)) : 0;
  for (let i = 0; i < crowd; i += 1) {
    const a = spots[Math.floor(hash(i, 21) * spots.length)]!;
    const same = spots.filter((s) => s.ring === a.ring && s !== a);
    const near = same.sort((p, q) => Math.hypot(p.b.x - a.b.x, p.b.z - a.b.z) - Math.hypot(q.b.x - a.b.x, q.b.z - a.b.z));
    const b = near[Math.floor(hash(i, 22) * Math.min(4, near.length))];
    if (!b) continue;
    const kerb = roads[a.ring]! + (hash(i, 23) > 0.5 ? 3.3 : -3.3) + (hash(i, 24) - 0.5) * 1.1;
    let turn = b.angle - a.angle;
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    const drift = (hash(i, 28) - 0.5) * 1.8;
    const door = (s: Spot) => {
      const r = RINGS[s.ring]!.radius - s.plan.radius - 0.6;
      return { x: Math.cos(s.angle) * r - Math.sin(s.angle) * drift, z: Math.sin(s.angle) * r + Math.cos(s.angle) * drift };
    };
    const path = [door(a), ...arc(kerb, a.angle, a.angle + turn).map(([x, z]) => ({ x, z })), door(b)];
    const run = [0];
    for (let k = 1; k < path.length; k += 1) run.push(run[k - 1]! + Math.hypot(path[k]!.x - path[k - 1]!.x, path[k]!.z - path[k - 1]!.z));
    const length = run[run.length - 1]!;
    walkers.push({ path, run, length, t: hash(i, 25) * length, speed: 1.1 + hash(i, 26) * 0.6, phase: hash(i, 27) * 6.28, dir: hash(i, 29) > 0.5 ? 1 : -1 });
  }
  let people: THREE.InstancedMesh | null = null;
  if (walkers.length > 1) {
    people = new THREE.InstancedMesh(astronaut(), kit.shell, walkers.length);
    const suit = new THREE.Color();
    for (let i = 0; i < walkers.length; i += 1) {
      // Mostly white, some amber and blue: crews are told by their colour.
      const pick = hash(i, 31);
      people.setColorAt(i, suit.set(pick > 0.8 ? 0xffa347 : pick > 0.62 ? 0x7fbcff : 0xffffff));
    }
    people.castShadow = true;
    people.frustumCulled = false;
    group.add(people);
  }

  // ---- Rovers, keeping to their side of the road -------------------------
  const drivers = Array.from({ length: Math.max(2, Math.round(model.rovers * (software ? 0.6 : 1.4))) }, (_, i) => {
    const way = i % 2 === 0 ? 1 : -1;
    return { radius: roads[i % roads.length]! + way * 1.15, angle: hash(i, 41) * 6.28, speed: way * (4 + hash(i, 42) * 3) };
  });
  const rovers = new THREE.InstancedMesh(rover(), kit.shell, drivers.length);
  rovers.castShadow = true;
  rovers.receiveShadow = true;
  rovers.frustumCulled = false;
  group.add(rovers);

  // ---- The supply ship ---------------------------------------------------
  const pad = model.buildings.find((b) => b.kind === 'pad');
  const ship = new THREE.Group();
  const flame = new THREE.Mesh(new THREE.ConeGeometry(1, 7, 20, 1, true).rotateX(Math.PI).translate(0, -3, 0), kit.flame);
  const blast = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), kit.pool);
  if (pad) {
    const hull = new THREE.Mesh(lander().solid, kit.shell);
    hull.castShadow = true;
    flame.renderOrder = 5;
    flame.position.y = 1.1;
    ship.add(hull, flame);
    ship.position.set(pad.x, 0, pad.z);
    blast.position.set(pad.x, 0.95, pad.z);
    blast.renderOrder = 3;
    group.add(ship, blast);
  }

  const update = (dt: number, clock: number) => {
    for (let i = rising.length - 1; i >= 0; i -= 1) {
      const r = rising[i]!;
      r.age += dt / 3.2;
      const t = Math.min(1, r.age);
      const e = 1 - (1 - t) ** 3;
      dummy.scale.set(1, Math.max(0.02, e), 1);
      const m = r.matrix.clone().scale(dummy.scale);
      if (r.mesh instanceof THREE.InstancedMesh) {
        r.mesh.setMatrixAt(r.index, m);
        r.mesh.instanceMatrix.needsUpdate = true;
      } else r.mesh.scale.y = dummy.scale.y;
      if (t === 1) rising.splice(i, 1);
    }
    if (people) {
      // Weak gravity turns a walk into a slow bound.
      const hop = model.body === 'moon' ? 0.4 : 0.14;
      walkers.forEach((w, i) => {
        w.t += dt * w.speed * w.dir;
        if (w.t >= w.length || w.t <= 0) {
          w.t = THREE.MathUtils.clamp(w.t, 0, w.length);
          w.dir = w.t > 0 ? -1 : 1;
        }
        let k = 1;
        while (k < w.run.length - 1 && w.run[k]! < w.t) k += 1;
        const a = w.path[k - 1]!;
        const b = w.path[k]!;
        const f = (w.t - w.run[k - 1]!) / (w.run[k]! - w.run[k - 1]! || 1);
        dummy.position.set(a.x + (b.x - a.x) * f, 0.28 + Math.abs(Math.sin(clock * w.speed * 2.4 + w.phase)) * hop, a.z + (b.z - a.z) * f);
        dummy.rotation.set(0, Math.atan2((b.x - a.x) * w.dir, (b.z - a.z) * w.dir), Math.sin(clock * w.speed * 2.4 + w.phase) * 0.06);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        people!.setMatrixAt(i, dummy.matrix);
      });
      people.instanceMatrix.needsUpdate = true;
    }
    drivers.forEach((d, i) => {
      d.angle += (dt * d.speed) / d.radius;
      const c = Math.cos(d.angle);
      const s = Math.sin(d.angle);
      rovers.setMatrixAt(i, place(c * d.radius, 0.29, s * d.radius, Math.atan2(-c, -s) + (d.speed > 0 ? 0 : Math.PI)));
    });
    rovers.instanceMatrix.needsUpdate = true;
    // Each crane swings on its own beat.
    jibs.forEach((j, i) => {
      j.rotation.y = Math.sin(clock * 0.35 + i * 1.7) * 1.3 + i;
    });
    if (pad) {
      // A round of 48 seconds: come down, sit, climb away, stay gone.
      const t = (clock % 48) / 48;
      const TOP = 330;
      const y = t < 0.6 ? 0 : t < 0.76 ? TOP * ((t - 0.6) / 0.16) ** 2 : t < 0.84 ? TOP : TOP * (1 - (t - 0.84) / 0.16) ** 2;
      const burning = t > 0.592 && !(t >= 0.76 && t < 0.84);
      ship.visible = t < 0.76 || t >= 0.84;
      ship.position.y = GROUND_Y + 0.62 + y;
      flame.visible = burning;
      flame.scale.set(1, 1 + Math.sin(clock * 31) * 0.16, 1);
      blast.visible = burning && y < 60;
      blast.scale.setScalar(Math.max(1, 46 - y * 0.6));
    }
  };
  update(0, 0);
  return { group, pickables, solids, update };
}
