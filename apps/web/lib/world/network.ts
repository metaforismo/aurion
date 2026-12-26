// What ties districts together: roads that follow the land and bridge the
// narrows, railways with their trains, shipping lanes with their ships — and
// at night the light that runs along them.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  attribute,
  float,
  fract,
  max,
  mix,
  normalize,
  positionWorld,
  sin,
  smoothstep,
  step,
} from 'three/tsl';
import { cellRandom, type Link, type Planet, type World } from '@aurion/engine/genesis';

import type { Ground } from './ground';
import { NATION_COLORS } from './settle';
import { R, dayAt, grainAt, rgb, world as uniforms, type N } from './shared';

type Way = {
  link: Link;
  key: string;
  mesh: THREE.Mesh;
  curve: Float32Array;
  length: number;
  mid: THREE.Vector3;
  lines: Map<number, THREE.Vector3[]>;
  piers: THREE.Matrix4[];
};

export type Network = {
  group: THREE.Group;
  /** Returns true when a road was added or removed. */
  sync(world: World): boolean;
  lines(): Map<number, THREE.Vector3[]>;
  update(camera: THREE.Vector3, altitude: number, dt: number): void;
  dispose(): void;
};

const KIND = { road: 0, rail: 1, sea: 2 } as const;
const HALF = { road: 0.125, rail: 0.15, sea: 0.12 } as const;

function wayMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -8,
  });
  const at = attribute('way', 'vec4') as unknown as N; // along, across, kind, length
  const st = attribute('status', 'vec4') as unknown as N; // built, load, lit, seed
  const up = normalize(positionWorld) as N;
  const night = float(1).sub(dayAt(up));
  const is = (v: number) => float(1).sub(step(0.5, at.z.sub(v).abs())) as unknown as N;
  const w = at.y.abs();
  const grit = grainAt(positionWorld as unknown as N, up, 0.9).x;

  // Tarmac with pale kerbs and a dashed line.
  const dash = smoothstep(0.07, 0.03, w).mul(step(0.45, fract(at.x.mul(1.9))));
  let road = mix(rgb(0x8b8a88), rgb(0xa09d98), grit) as N;
  road = mix(road, rgb(0xd9cfb6), smoothstep(0.74, 0.84, w)) as N;
  road = mix(road, rgb(0xf1e6c4), dash.mul(0.8)) as N;
  // Ballast, sleepers, two rails.
  const sleeper = step(0.5, fract(at.x.mul(5))).mul(smoothstep(0.76, 0.7, w));
  const rails = smoothstep(0.1, 0.05, w.sub(0.42).abs());
  let rail = mix(rgb(0x8d857a), rgb(0xa59c8f), grit) as N;
  rail = mix(rail, rgb(0x5b4636), sleeper) as N;
  rail = mix(rail, rgb(0xd7dee4), rails) as N;
  const sea = rgb(0xe8fbff);
  m.colorNode = road
    .mul(is(KIND.road))
    .add(rail.mul(is(KIND.rail)))
    .add(sea.mul(is(KIND.sea)));
  const edge = smoothstep(1, 0.86, w);
  const lane = smoothstep(1, 0.2, w)
    .mul(step(0.4, fract(at.x.mul(0.62).sub(uniforms.time.mul(0.22)))))
    .mul(0.4);
  // Under construction: laid from one end to the other.
  const laid = step(at.x.div(at.w), st.x);
  const plan = step(0.55, fract(at.x.mul(1.5)))
    .mul(0.35)
    .mul(smoothstep(0.7, 0.4, w));
  m.opacityNode = max(laid.mul(mix(edge, lane, is(KIND.sea))), plan.mul(float(1).sub(laid))).mul(
    float(1).sub(uniforms.lens.mul(0.25)),
  );
  // Lamps at the kerb, and a slow pulse of traffic where it runs full.
  const lamp = smoothstep(0.2, 0.0, fract(at.x.mul(1.15)).sub(0.5).abs()).mul(
    smoothstep(0.35, 0.9, w),
  );
  const flow = smoothstep(
    0.72,
    1,
    sin(at.x.mul(2.1).sub(uniforms.time.mul(2.4)).add(st.w.mul(9)))
      .mul(0.5)
      .add(0.5),
  ).mul(smoothstep(0.8, 0.1, w));
  const land = float(1).sub(is(KIND.sea));
  const glow = rgb(0xffb45a)
    .mul(lamp.mul(1.7).add(0.16))
    .add(rgb(0xffe0a8).mul(flow).mul(0.55))
    .mul(land)
    .mul(night)
    .mul(st.z)
    .mul(laid);
  // On the network lens each way wears its load, from calm to choked.
  const heat = mix(
    mix(rgb(0x3fd0a0), rgb(0xf2c14e), smoothstep(0.35, 0.85, st.y)),
    rgb(0xf0523c),
    smoothstep(0.85, 1.15, st.y),
  );
  m.emissiveNode = glow.add(heat.mul(uniforms.lens).mul(0.85).mul(laid));
  return m;
}

/** Trucks, trains and ships, painted by the colour of their nation. */
function bodyMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({
    roughness: 0.5,
    metalness: 0.1,
    vertexColors: true,
  });
  const lamp = attribute('lamp', 'float') as unknown as N;
  const night = float(1).sub(dayAt(normalize(positionWorld) as N));
  m.emissiveNode = rgb(0xffdf9a).mul(lamp).mul(night.mul(3).add(0.1));
  return m;
}

function body(
  parts: [
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: string,
    lamp?: number,
  ][],
): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const lam: number[] = [];
  const c = new THREE.Color();
  for (const [w, h, d, x, y, z, color, lamp = 0] of parts) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z);
    pos.push(...(g.getAttribute('position').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
    c.set(color);
    for (let i = 0; i < g.getAttribute('position').count; i += 1) {
      col.push(c.r, c.g, c.b);
      lam.push(lamp);
    }
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('lamp', new THREE.Float32BufferAttribute(lam, 1));
  return g;
}

// Everything faces +z; white parts take the nation's colour.
const truck = () =>
  body([
    [0.085, 0.085, 0.17, 0, 0.08, -0.035, '#ffffff'],
    [0.08, 0.07, 0.06, 0, 0.07, 0.085, '#d8dde2'],
    [0.086, 0.02, 0.24, 0, 0.025, 0, '#2c2f35'],
    [0.07, 0.014, 0.01, 0, 0.055, 0.118, '#fff2c8', 1],
  ]);
const car = () =>
  body([
    [0.07, 0.035, 0.14, 0, 0.04, 0, '#ffffff'],
    [0.06, 0.03, 0.075, 0, 0.07, -0.008, '#3a4757'],
    [0.05, 0.012, 0.008, 0, 0.042, 0.071, '#fff2c8', 1],
  ]);
const wagon = () =>
  body([
    [0.12, 0.13, 0.4, 0, 0.12, 0, '#f1ede4'],
    [0.123, 0.035, 0.36, 0, 0.14, 0, '#ffe6b0', 0.8],
    [0.122, 0.03, 0.4, 0, 0.07, 0, '#ffffff'],
    [0.11, 0.03, 0.41, 0, 0.03, 0, '#2c2f35'],
  ]);
const ship = () =>
  body([
    [0.24, 0.12, 0.95, 0, 0.04, 0, '#ffffff'],
    [0.16, 0.12, 0.12, 0, 0.04, 0.53, '#ffffff'],
    [0.2, 0.12, 0.2, 0, 0.13, 0.24, '#c96f42'],
    [0.2, 0.15, 0.2, 0, 0.15, 0.02, '#4f83b4'],
    [0.2, 0.1, 0.18, 0, 0.13, -0.19, '#d9b25a'],
    [0.18, 0.22, 0.12, 0, 0.18, -0.37, '#f3f1ea'],
    [0.182, 0.035, 0.1, 0, 0.24, -0.36, '#ffe6b0', 1],
  ]);

export function buildNetwork(planet: Planet, land: Ground, detail: number, scale = 1): Network {
  const { grid, terrain } = planet;
  const group = new THREE.Group();
  const material = wayMaterial();
  const paint = bodyMaterial();
  const ways = new Map<number, Way>();
  let clock = 0;
  const tints = NATION_COLORS.map((c) => new THREE.Color(c));

  const fleet = (geometry: THREE.BufferGeometry, room: number) => {
    const mesh = new THREE.InstancedMesh(geometry, paint, room);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3).fill(1), 3);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    group.add(mesh);
    return { mesh, room, n: 0 };
  };
  const fleets = {
    truck: fleet(truck(), Math.round(500 * detail) + 40),
    car: fleet(car(), Math.round(700 * detail) + 40),
    wagon: fleet(wagon(), 420),
    ship: fleet(ship(), 160),
  };
  const pierGeo = new THREE.BoxGeometry(0.1, 1, 0.22).translate(0, -0.5, 0);
  const pierMat = new THREE.MeshStandardNodeMaterial({ color: 0xb9b1a2, roughness: 0.9 });
  let piers: THREE.InstancedMesh | null = null;

  /** Every way through a cell passes the same point, so roads meet. */
  const knot = (cell: number, end: boolean) => {
    const v = new THREE.Vector3().fromArray(grid.centers, cell * 3);
    if (end) return v;
    const e = new THREE.Vector3(
      cellRandom(terrain.seed, cell, 61) - 0.5,
      cellRandom(terrain.seed, cell, 62) - 0.5,
      cellRandom(terrain.seed, cell, 63) - 0.5,
    );
    return v.addScaledVector(e, grid.spacing * 0.78).normalize();
  };

  const lay = (link: Link): Way => {
    const last = link.path.length - 1;
    const curve = new THREE.CatmullRomCurve3(
      link.path.map((c, i) => knot(c, i === 0 || i === last)),
      false,
      'centripetal',
    );
    const steps = Math.max(10, last * 18);
    const half = HALF[link.kind] * scale;
    // A railway beside a road keeps to its own side.
    const shift = link.kind === 'rail' ? 0.42 * scale : 0;
    const pts: THREE.Vector3[] = [];
    const over: boolean[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const p = curve.getPoint(t).normalize();
      if (shift)
        p.addScaledVector(
          new THREE.Vector3().crossVectors(p, curve.getTangent(t)).normalize(),
          shift / R,
        ).normalize();
      const r = land.radius(p.x, p.y, p.z);
      const sea = link.kind === 'sea';
      over.push(!sea && r < R + 0.12);
      pts.push(p.multiplyScalar(sea ? Math.max(R + 0.1, r + 0.05) : Math.max(r + 0.085, R + 0.42)));
    }
    if (link.kind !== 'sea') {
      // Ease the bumps out of the profile, never below the ground.
      for (let pass = 0; pass < 3; pass += 1) {
        const r = pts.map((p) => p.length());
        for (let i = 1; i < pts.length - 1; i += 1)
          pts[i]!.setLength(Math.max(r[i]!, (r[i - 1]! + r[i]! + r[i + 1]!) / 3));
      }
    }
    const n = pts.length;
    const pos = new Float32Array(n * 6);
    const nor = new Float32Array(n * 6);
    const way = new Float32Array(n * 8);
    const status = new Float32Array(n * 8);
    const idx: number[] = [];
    const flat = new Float32Array(n * 4);
    const lines: Way['lines'] = new Map();
    const pierAt: THREE.Matrix4[] = [];
    let length = 0;
    const side = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (let i = 0; i < n; i += 1) {
      const p = pts[i]!;
      if (i > 0) length += p.distanceTo(pts[i - 1]!);
      dir.copy(pts[Math.min(n - 1, i + 1)]!).sub(pts[Math.max(0, i - 1)]!);
      side.crossVectors(p, dir).normalize();
      p.toArray(flat, i * 4);
      flat[i * 4 + 3] = length;
      for (const [k, s] of [
        [0, -1],
        [1, 1],
      ] as const) {
        const e = p.clone().addScaledVector(side, s * half);
        // The outer edge may cut a slope: lift it clear.
        const g = land.radius(e.x / e.length(), e.y / e.length(), e.z / e.length()) + 0.06;
        if (link.kind !== 'sea' && e.length() < g) e.setLength(g);
        e.toArray(pos, (i * 2 + k) * 3);
        p.clone()
          .normalize()
          .toArray(nor, (i * 2 + k) * 3);
        way.set([length, s, KIND[link.kind], 1], (i * 2 + k) * 4);
      }
      if (i > 0) {
        const a = (i - 1) * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      if (link.kind !== 'sea') {
        const cell = link.path[Math.round((i / (n - 1)) * last)]!;
        for (const c of [cell, ...grid.neighbors[cell]!]) {
          if (i % 2 !== 0) continue;
          const list = lines.get(c) ?? [];
          list.push(p.clone());
          lines.set(c, list);
        }
        if (over[i] && i % 5 === 0) {
          const m = new THREE.Matrix4().makeBasis(
            side.clone(),
            p.clone().normalize(),
            dir.clone().normalize(),
          );
          pierAt.push(m.setPosition(p.clone().setLength(p.length() - 0.02)));
        }
      }
    }
    for (let i = 0; i < n * 2; i += 1) way[i * 4 + 3] = length;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('way', new THREE.BufferAttribute(way, 4));
    g.setAttribute('status', new THREE.BufferAttribute(status, 4));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    mesh.renderOrder = link.kind === 'sea' ? 3 : 2;
    group.add(mesh);
    return {
      link,
      key: `${link.kind}${link.path.join()}`,
      mesh,
      curve: flat,
      length,
      mid: pts[Math.floor(n / 2)]!.clone().normalize(),
      lines,
      piers: pierAt,
    };
  };

  const remove = (id: number) => {
    const w = ways.get(id)!;
    group.remove(w.mesh);
    w.mesh.geometry.dispose();
    ways.delete(id);
  };

  const M = new THREE.Matrix4();
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const F = new THREE.Vector3();
  const U = new THREE.Vector3();
  const X = new THREE.Vector3();
  /** Put a vehicle on a way at a distance from its start. */
  const drive = (w: Way, at: number, back: boolean, side: number, size: number): boolean => {
    const { curve } = w;
    const n = curve.length / 4;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (curve[mid * 4 + 3]! <= at) lo = mid;
      else hi = mid;
    }
    const lane = side * scale;
    const big = size * scale;
    const span = curve[hi * 4 + 3]! - curve[lo * 4 + 3]! || 1;
    const t = (at - curve[lo * 4 + 3]!) / span;
    A.fromArray(curve, lo * 4);
    B.fromArray(curve, hi * 4);
    F.copy(B).sub(A).normalize();
    if (back) F.negate();
    A.lerp(B, t);
    U.copy(A).normalize();
    X.crossVectors(U, F).normalize();
    F.crossVectors(X, U);
    A.addScaledVector(X, -lane).addScaledVector(U, 0.012);
    M.makeBasis(X.multiplyScalar(big), U.multiplyScalar(big), F.multiplyScalar(big)).setPosition(A);
    return true;
  };
  const add = (f: (typeof fleets)['car'], color: THREE.Color) => {
    if (f.n >= f.room - 1) return;
    M.toArray(f.mesh.instanceMatrix.array as Float32Array, f.n * 16);
    color.toArray(f.mesh.instanceColor!.array as Float32Array, f.n * 3);
    f.n += 1;
  };
  const cars = ['#e9e4d8', '#c94f42', '#3f6f9e', '#e0b04c', '#4d5661', '#6f9c78'].map(
    (c) => new THREE.Color(c),
  );

  return {
    group,
    sync(next) {
      let changed = false;
      const seen = new Set<number>();
      const lit = next.nations.map((n) =>
        n.flow.powerNeed > 0 ? Math.min(1, n.flow.power / n.flow.powerNeed) : 1,
      );
      for (const l of next.links) {
        seen.add(l.id);
        const was = ways.get(l.id);
        if (was) was.link = l;
        else {
          ways.set(l.id, lay(l));
          changed = true;
        }
        const w = ways.get(l.id)!;
        const st = w.mesh.geometry.getAttribute('status') as THREE.BufferAttribute;
        const arr = st.array as Float32Array;
        const want = [
          l.built,
          l.load,
          THREE.MathUtils.smoothstep(lit[l.nation] ?? 1, 0.35, 0.95),
          (l.id * 0.37) % 1,
        ];
        if (
          Math.abs(arr[0]! - want[0]!) > 0.002 ||
          Math.abs(arr[1]! - want[1]!) > 0.02 ||
          Math.abs(arr[2]! - want[2]!) > 0.02
        ) {
          for (let i = 0; i < arr.length; i += 4) arr.set(want, i);
          st.needsUpdate = true;
        }
      }
      for (const id of [...ways.keys()]) {
        if (seen.has(id)) continue;
        remove(id);
        changed = true;
      }
      if (changed) {
        if (piers) {
          group.remove(piers);
          piers.dispose();
          piers = null;
        }
        const list = [...ways.values()].flatMap((w) => w.piers);
        if (list.length > 1) {
          piers = new THREE.InstancedMesh(pierGeo, pierMat, list.length);
          list.forEach((m, i) => piers!.setMatrixAt(i, m));
          piers.castShadow = true;
          piers.frustumCulled = false;
          group.add(piers);
        }
      }
      return changed;
    },
    lines() {
      const out = new Map<number, THREE.Vector3[]>();
      for (const w of ways.values())
        for (const [c, pts] of w.lines) out.set(c, [...(out.get(c) ?? []), ...pts]);
      return out;
    },
    update(camera, altitude, dt) {
      clock += dt;
      const eye = U.copy(camera).normalize().clone();
      const horizon = Math.acos(Math.min(1, R / Math.max(R + 0.1, camera.length())));
      for (const f of Object.values(fleets)) f.n = 0;
      const close = altitude < 95;
      for (const w of ways.values()) {
        const a = w.mid.angleTo(eye);
        const seen = a < horizon + w.length / R / 2 + 0.06;
        w.mesh.visible = seen;
        if (!seen) continue;
        const { link } = w;
        const tint = tints[link.nation % tints.length]!;
        if (link.built < 1) {
          // Settlers and builders on their way.
          for (let k = 0; k < 3; k += 1) {
            const at = Math.min(w.length * 0.98, w.length * link.built + 0.05 + k * 0.32);
            drive(w, at, false, 0.05, 1.7);
            add(link.kind === 'sea' ? fleets.ship : fleets.truck, tint);
          }
          continue;
        }
        if (link.kind === 'sea') {
          const n = 1 + Math.round(Math.min(1.4, link.load) * 3);
          for (let k = 0; k < n; k += 1) {
            const lap = w.length * 2;
            const at = (clock * 0.42 + (k / n) * lap + link.id) % lap;
            drive(w, at < w.length ? at : lap - at, at >= w.length, 0.22, 1.15);
            add(fleets.ship, tint);
          }
          continue;
        }
        if (link.kind === 'rail') {
          const lap = w.length * 2;
          const trains = link.load > 0.45 ? 2 : 1;
          for (let k = 0; k < trains; k += 1) {
            const head = (clock * 1.9 + (k / trains) * lap) % lap;
            for (let c = 0; c < 4; c += 1) {
              const at = head - c * 0.46 * scale;
              const pos = ((at % lap) + lap) % lap;
              drive(w, pos < w.length ? pos : lap - pos, pos >= w.length, 0, 1.1);
              add(fleets.wagon, tint);
            }
          }
          continue;
        }
        if (!close || a > 0.5) continue;
        const n = Math.round(w.length * (0.35 + Math.min(1.3, link.load) * 1.5) * detail);
        for (let k = 0; k < n; k += 1) {
          const seed = cellRandom(link.id, k, 5);
          const back = k % 2 === 1;
          // Traffic crawls where the road is full.
          const speed = (0.62 + seed * 0.25) / (1 + Math.max(0, link.load - 0.8) * 1.6);
          const at = (clock * speed + seed * w.length + (k / n) * w.length) % w.length;
          drive(w, back ? w.length - at : at, back, 0.068, 1);
          if (k % 3 === 0) add(fleets.truck, tint);
          else add(fleets.car, cars[k % cars.length]!);
        }
      }
      for (const f of Object.values(fleets)) {
        if (f.n === 1) (f.mesh.instanceMatrix.array as Float32Array).fill(0, 16, 32);
        f.mesh.count = f.n === 1 ? 2 : f.n;
        f.mesh.visible = f.n > 0;
        f.mesh.instanceMatrix.needsUpdate = true;
        f.mesh.instanceColor!.needsUpdate = true;
      }
    },
    dispose() {
      for (const id of [...ways.keys()]) remove(id);
      for (const f of Object.values(fleets)) {
        f.mesh.geometry.dispose();
        f.mesh.dispose();
      }
      piers?.dispose();
      pierGeo.dispose();
      pierMat.dispose();
      material.dispose();
      paint.dispose();
    },
  };
}
