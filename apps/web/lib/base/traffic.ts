// Traffic for the capital: several kinds of vehicle (saloons, hatchbacks,
// SUVs, vans, taxis, buses, box trucks) with rounded bodies, glass, tyres
// and rims, lights; cars that keep their distance, queue and stop at red
// lights; traffic lights at every crossing; cars parked along the kerbs.
//
// Every vehicle kind is three instanced meshes (paint, glass, trim), so the
// whole of traffic is a couple of dozen draw calls; positions are worked
// out on the CPU each frame, a few hundred matrices.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { PITCH, ROAD, type CityLayout } from './city';
import { hash, tint } from './geometry';
import { beamMaterial, night } from './night';

type Kind = 'sedan' | 'hatch' | 'suv' | 'van' | 'taxi' | 'bus' | 'truck';

type Model = { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; trim: THREE.BufferGeometry; length: number };

const PAINT = [0xf2f2f0, 0xf2f2f0, 0xe9e9e6, 0xc9ccd0, 0xb8bcc2, 0x1c1d20, 0x1c1d20, 0x34373c, 0x5d6168, 0x1f3a66, 0x8c1c1c, 0x2f4f3a, 0xb9a27c, 0x6e2a3e, 0x3b5f8a];
const BUS_PAINT = [0xe0662a, 0x2a6fb0, 0xd9d9d6, 0xc0392b];

/** A smooth side profile through `pts`, extruded to `width` with rounded edges. */
function shell(pts: [number, number][], width: number, round = 0.08): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(pts[0]![0], pts[0]![1]);
  s.splineThru(pts.slice(1).map(([x, y]) => new THREE.Vector2(x, y)));
  s.closePath();
  const depth = width - 2 * round;
  return new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSize: round,
    bevelThickness: round,
    // There are over a thousand cars: each triangle here is paid for by the
    // thousand. Three steps between profile points read as a curve already.
    bevelSegments: 2,
    curveSegments: 3,
  }).translate(0, 0, -depth / 2);
}

/** A flat-sided polygon extruded to `width` (glass bands, boxes). */
function slab(pts: [number, number][], width: number): THREE.BufferGeometry {
  // Glass sits just proud of the body: a little larger in profile, a
  // little wider, so it shows on the sides and as windscreens.
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const out = pts.map(([x, y]) => {
    const d = Math.hypot(x - cx, y - cy) || 1;
    return [x + ((x - cx) / d) * 0.1, y + ((y - cy) / d) * 0.1] as [number, number];
  });
  width += 0.12;
  const s = new THREE.Shape();
  s.moveTo(out[0]![0], out[0]![1]);
  for (const p of out.slice(1)) s.lineTo(p[0], p[1]);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2);
}

/** A windscreen lying on the slope between two points of a profile. */
function screen(a: [number, number], b: [number, number], width: number): THREE.BufferGeometry {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  // Just outside the body: up and away from the middle of the car.
  const side = a[0] + b[0] > 0 ? 1 : -1;
  const nx = (Math.abs(dy) / len) * side;
  const ny = Math.abs(dx) / len;
  return new THREE.BoxGeometry(len * 0.84, 0.03, width - 0.36)
    .rotateZ(Math.atan2(dy, dx))
    .translate((a[0] + b[0]) / 2 + nx * 0.11, (a[1] + b[1]) / 2 + ny * 0.11, 0);
}

function clean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  if (!n.getAttribute('color')) tint(n, 0xffffff);
  for (const name of Object.keys(n.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') n.deleteAttribute(name);
  return n;
}

/** Tyres with rims and hub caps, at the given axle positions. */
function wheels(axles: number[], track: number, r: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (const x of axles) {
    for (const side of [-1, 1]) {
      const z = (side * track) / 2;
      out.push(tint(new THREE.CylinderGeometry(r, r, 0.26, 14).rotateX(Math.PI / 2).translate(x, r, z), 0x151517));
      out.push(tint(new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.04, 10).rotateX(Math.PI / 2).translate(x, r, z + side * 0.14), 0xb9bdc3));
      out.push(tint(new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.05, 5).rotateX(Math.PI / 2).translate(x, r, z + side * 0.16), 0x55595f));
    }
  }
  return out;
}

/** Head and tail lights, grille, bumpers, mirrors. */
function details(front: number, back: number, width: number, lightY: number, grilleY: number, mirrorX: number, mirrorY: number): THREE.BufferGeometry[] {
  const hw = width / 2;
  const out: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    out.push(tint(new THREE.BoxGeometry(0.08, 0.14, 0.42).translate(front + 0.07, lightY, side * (hw - 0.32)), 0xfffbe8));
    out.push(tint(new THREE.BoxGeometry(0.08, 0.16, 0.46).translate(back - 0.07, lightY + 0.08, side * (hw - 0.3)), 0xc0101c));
    out.push(tint(new THREE.BoxGeometry(0.22, 0.12, 0.08).translate(mirrorX, mirrorY, side * (hw + 0.08)), 0x222326));
  }
  out.push(tint(new THREE.BoxGeometry(0.06, 0.18, width * 0.45).translate(front + 0.08, grilleY, 0), 0x1d1e21));
  out.push(tint(new THREE.BoxGeometry(0.16, 0.18, width - 0.1).translate(front + 0.05, 0.36, 0), 0x2a2b2f));
  out.push(tint(new THREE.BoxGeometry(0.16, 0.18, width - 0.1).translate(back - 0.05, 0.38, 0), 0x2a2b2f));
  return out;
}

function model(kind: Kind): Model {
  const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(clean), false)!;
  switch (kind) {
    case 'hatch': {
      const body = shell([[-1.9, 0.3], [1.95, 0.3], [2.0, 0.62], [1.7, 0.86], [0.85, 0.98], [0.2, 1.46], [-1.6, 1.5], [-1.95, 1.0]], 1.74);
      const glass = slab([[0.8, 1.0], [0.24, 1.42], [-1.52, 1.45], [-1.84, 1.02]], 1.66);
      return { body: merge([body]), glass: merge([glass, screen([0.85, 0.98], [0.2, 1.46], 1.74), screen([-1.6, 1.5], [-1.95, 1.0], 1.74)]), trim: merge([...wheels([-1.25, 1.3], 1.5, 0.31), ...details(2.0, -1.97, 1.74, 0.72, 0.55, 0.75, 1.05)]), length: 4 };
    }
    case 'suv': {
      const body = shell([[-2.3, 0.4], [2.3, 0.4], [2.38, 0.78], [2.15, 1.06], [1.2, 1.18], [0.65, 1.76], [-2.1, 1.8], [-2.36, 1.2]], 1.9, 0.14);
      const glass = slab([[1.15, 1.2], [0.7, 1.72], [-2.02, 1.74], [-2.25, 1.22]], 1.84);
      const rails = [tint(new THREE.BoxGeometry(2.4, 0.06, 0.06).translate(-0.6, 1.86, 0.75), 0x2a2b2f), tint(new THREE.BoxGeometry(2.4, 0.06, 0.06).translate(-0.6, 1.86, -0.75), 0x2a2b2f)];
      return { body: merge([body]), glass: merge([glass, screen([1.2, 1.18], [0.65, 1.76], 1.9), screen([-2.1, 1.8], [-2.36, 1.2], 1.9)]), trim: merge([...wheels([-1.5, 1.5], 1.64, 0.38), ...details(2.38, -2.37, 1.9, 0.92, 0.7, 1.1, 1.3), ...rails]), length: 4.7 };
    }
    case 'van': {
      const body = shell([[-2.6, 0.4], [2.6, 0.4], [2.65, 0.9], [2.3, 1.25], [1.7, 2.2], [-2.55, 2.25], [-2.62, 1.0]], 2.0, 0.12);
      const glass = slab([[2.25, 1.3], [1.72, 2.1], [0.9, 2.12], [0.9, 1.3]], 1.96);
      return { body: merge([body]), glass: merge([glass, screen([2.3, 1.25], [1.7, 2.2], 2.0), screen([-2.55, 2.2], [-2.6, 1.35], 2.0)]), trim: merge([...wheels([-1.8, 1.75], 1.72, 0.36), ...details(2.65, -2.63, 2.0, 0.95, 0.72, 1.6, 1.4)]), length: 5.2 };
    }
    case 'bus': {
      const body = shell([[-6, 0.35], [6, 0.35], [6.05, 2.9], [5.85, 3.1], [-5.9, 3.1], [-6.05, 2.8]], 2.5, 0.12);
      const glass = merge([
        slab([[5.6, 1.15], [5.6, 2.75], [-5.6, 2.75], [-5.6, 1.15]], 2.54),
        slab([[6.08, 0.9], [6.08, 2.85], [6.1, 2.85], [6.1, 0.9]], 2.2),
      ]);
      const ac = tint(new THREE.BoxGeometry(3, 0.35, 1.6).translate(-1, 3.25, 0), 0xc9ccd0);
      const doors = [tint(new THREE.BoxGeometry(1.2, 2.3, 0.04).translate(4.5, 1.5, 1.27), 0x2a2b2f), tint(new THREE.BoxGeometry(1.2, 2.3, 0.04).translate(-0.5, 1.5, 1.27), 0x2a2b2f)];
      const sign = tint(new THREE.BoxGeometry(0.05, 0.25, 1.6).translate(6.07, 2.95, 0), 0xffb02e);
      return { body: merge([body]), glass, trim: merge([...wheels([-3.6, 4.1], 2.1, 0.5), ...details(6.06, -6.06, 2.5, 0.75, 0.6, 5.7, 2.4), ac, ...doors, sign]), length: 12 };
    }
    case 'truck': {
      const cab = shell([[1.6, 0.5], [3.4, 0.5], [3.45, 1.4], [3.2, 2.6], [1.6, 2.7]], 2.2, 0.1);
      const box = tint(new THREE.BoxGeometry(5.4, 2.7, 2.3).translate(-1.2, 1.95, 0), 0xe9eaec);
      const glass = slab([[3.32, 1.55], [3.12, 2.45], [2.5, 2.48], [2.5, 1.55]], 2.24);
      const chassis = tint(new THREE.BoxGeometry(7, 0.3, 1.6).translate(-0.2, 0.55, 0), 0x2a2b2f);
      return { body: merge([cab]), glass: merge([glass]), trim: merge([box, chassis, ...wheels([-2.6, -1.4, 2.6], 1.9, 0.46), ...details(3.46, -3.92, 2.2, 0.95, 0.75, 3.2, 2)]), length: 7.6 };
    }
    case 'taxi':
    case 'sedan':
    default: {
      const body = shell([[-2.3, 0.32], [2.25, 0.32], [2.32, 0.62], [2.1, 0.84], [1.05, 0.96], [0.45, 1.42], [-0.95, 1.45], [-1.7, 1.02], [-2.3, 0.94]], 1.8);
      const glass = slab([[1.0, 0.98], [0.47, 1.38], [-0.93, 1.41], [-1.62, 1.03]], 1.72);
      const extra = kind === 'taxi' ? [tint(new THREE.BoxGeometry(0.6, 0.22, 0.3).translate(-0.25, 1.56, 0), 0xfff2b0)] : [];
      return { body: merge([body]), glass: merge([glass, screen([1.05, 0.96], [0.45, 1.42], 1.8), screen([-0.95, 1.45], [-1.7, 1.02], 1.8)]), trim: merge([...wheels([-1.4, 1.38], 1.56, 0.33), ...details(2.32, -2.31, 1.8, 0.7, 0.52, 0.85, 1.02), ...extra]), length: 4.6 };
    }
  }
}

type Lane = { axis: 'x' | 'z'; at: number; offset: number; from: number; to: number; dir: 1 | -1; stops: { s: number; key: string }[]; cars: Car[] };
type Car = { kind: Kind; index: number; s: number; v: number; vmax: number; length: number };

/** Length of one full cycle of the lights, in seconds. */
const CYCLE = 26;

export type Traffic = { update(dt: number, time: number, distance: number): void };

/** Beyond this many metres wheels, lights and mirrors are under a pixel. */
const DETAIL_WITHIN = 650;

export function buildTraffic(layout: CityLayout, group: THREE.Group, opts: { software: boolean }): Traffic {
  const models = new Map<Kind, Model>();
  const get = (k: Kind) => {
    let m = models.get(k);
    if (!m) {
      m = model(k);
      models.set(k, m);
    }
    return m;
  };

  // Crossings: where a road along x meets a road along z.
  const crossings = new Map<string, { x: number; z: number; phase: number }>();
  const alongX = layout.roads.filter((r) => r.axis === 'x');
  const alongZ = layout.roads.filter((r) => r.axis === 'z');
  for (const a of alongX) {
    for (const b of alongZ) {
      if (b.at >= a.from - 0.1 && b.at <= a.to + 0.1 && a.at >= b.from - 0.1 && a.at <= b.to + 0.1) {
        const key = `${Math.round(b.at)}:${Math.round(a.at)}`;
        // Neighbouring crossings are a little out of step, like a green wave.
        crossings.set(key, { x: b.at, z: a.at, phase: ((b.at + a.at) / PITCH) * 3.1 });
      }
    }
  }
  /** Is the light green for traffic along `axis` at this crossing? */
  const green = (c: { phase: number }, axis: 'x' | 'z', time: number) => {
    const t = (((time + c.phase) % CYCLE) + CYCLE) % CYCLE;
    return axis === 'x' ? t < 11 : t >= 13 && t < 24;
  };

  // Lanes, two per road, cars on them.
  const lanes: Lane[] = [];
  const cars: Car[] = [];
  const counts = new Map<Kind, number>();
  const density = opts.software ? 0.55 : 1;
  for (const r of layout.roads) {
    const len = r.to - r.from;
    if (len < 40) continue;
    for (const dir of [1, -1] as const) {
      const stops: Lane['stops'] = [];
      for (const [key, c] of crossings) {
        const along = r.axis === 'x' ? c.x : c.z;
        const across = r.axis === 'x' ? c.z : c.x;
        if (Math.abs(across - r.at) > 0.5 || along <= r.from + 1 || along >= r.to - 1) continue;
        // The stop line, before the crossing in the direction of travel.
        const line = along - dir * (ROAD / 2 + 2.5);
        stops.push({ s: dir > 0 ? line - r.from : r.to - line, key });
      }
      stops.sort((a, b) => a.s - b.s);
      const lane: Lane = { axis: r.axis, at: r.at, offset: dir * 2.4, from: r.from, to: r.to, dir, stops, cars: [] };
      lanes.push(lane);
      const n = Math.max(1, Math.round((len / 48) * density));
      const busRoute = len > 360 && (Math.round(r.at) === Math.round(PITCH / 2) || Math.round(r.at) === -Math.round(PITCH / 2));
      for (let k = 0; k < n; k += 1) {
        const h = hash(r.at * 3 + k, dir * 7 + r.from);
        let kind: Kind = h < 0.42 ? 'sedan' : h < 0.62 ? 'hatch' : h < 0.78 ? 'suv' : h < 0.86 ? 'van' : h < 0.95 ? 'taxi' : 'truck';
        if (busRoute && k === 0) kind = 'bus';
        const index = counts.get(kind) ?? 0;
        counts.set(kind, index + 1);
        const car: Car = {
          kind,
          index,
          s: (k + hash(k, r.at) * 0.5) * (len / n),
          v: 0,
          vmax: kind === 'bus' || kind === 'truck' ? 8 : 10 + hash(k * 5, r.at) * 4,
          length: get(kind).length,
        };
        lane.cars.push(car);
        cars.push(car);
      }
    }
  }

  // Parked cars along the kerbs, between crossings.
  const parked: { kind: Kind; m: THREE.Matrix4; colour: number }[] = [];
  const m4 = (x: number, z: number, yaw: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0.02, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
  for (const r of layout.roads) {
    for (let s = r.from + 12; s < r.to - 12; s += 6.2) {
      for (const side of [-1, 1]) {
        if (hash(s * 1.3, r.at + side) < 0.5) continue;
        // Distance to the nearest crossing (streets meet at half-pitches).
        const near = Math.abs((((s % PITCH) + PITCH) % PITCH) - PITCH / 2);
        if (near < ROAD / 2 + 9) continue;
        const h = hash(s, r.at * side);
        const kind: Kind = h < 0.45 ? 'sedan' : h < 0.72 ? 'hatch' : h < 0.9 ? 'suv' : 'van';
        const across = side * 5.6;
        const yaw = r.axis === 'x' ? (side > 0 ? 0 : Math.PI) : side > 0 ? -Math.PI / 2 : Math.PI / 2;
        parked.push({ kind, m: r.axis === 'x' ? m4(s, r.at + across, yaw) : m4(r.at - across, s, yaw), colour: PAINT[Math.floor(hash(s * 7, r.at) * PAINT.length)]! });
      }
    }
  }

  // Meshes: per kind, moving cars first, then parked ones.
  const paint = new THREE.MeshStandardNodeMaterial({ roughness: 0.28, metalness: 0.6 });
  const glass = new THREE.MeshStandardNodeMaterial({ color: 0x141a20, roughness: 0.04, metalness: 0.8 });
  const trim = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 });
  const meshes = new Map<Kind, THREE.InstancedMesh[]>();
  const kinds: Kind[] = ['sedan', 'hatch', 'suv', 'van', 'taxi', 'bus', 'truck'];
  for (const kind of kinds) {
    const moving = counts.get(kind) ?? 0;
    const still = parked.filter((p) => p.kind === kind);
    const total = moving + still.length;
    if (total === 0) continue;
    const m = get(kind);
    // At least two instances: a single instance can be drawn at the wrong place.
    const list = [m.body, m.glass, m.trim].map((g, k) => {
      const mesh = new THREE.InstancedMesh(g, k === 0 ? paint : k === 1 ? glass : trim, Math.max(2, total));
      mesh.count = total;
      // The body's shadow is the car's shadow.
      mesh.castShadow = k === 0;
      mesh.receiveShadow = k !== 1;
      group.add(mesh);
      return mesh;
    });
    const body = list[0]!;
    const colour = new THREE.Color();
    for (let i = 0; i < moving; i += 1) {
      const c = kind === 'taxi' ? 0xf2c230 : kind === 'bus' ? BUS_PAINT[i % BUS_PAINT.length]! : PAINT[Math.floor(hash(i * 13, kinds.indexOf(kind)) * PAINT.length)]!;
      body.setColorAt(i, colour.set(c));
    }
    still.forEach((p, k) => {
      const i = moving + k;
      for (const mesh of list) mesh.setMatrixAt(i, p.m);
      body.setColorAt(i, colour.set(p.colour));
    });
    if (body.instanceColor) body.instanceColor.needsUpdate = true;
    meshes.set(kind, list);
  }

  // Traffic lights: a pole at each corner, its lamp showing the colour for
  // the traffic that faces it.
  const poles: THREE.Matrix4[] = [];
  const heads: { m: THREE.Matrix4; crossing: { phase: number }; axis: 'x' | 'z' }[] = [];
  const corner = ROAD / 2 + 1.2;
  for (const c of crossings.values()) {
    for (const [sx, sz, axis] of [[1, 1, 'x'], [-1, -1, 'x'], [1, -1, 'z'], [-1, 1, 'z']] as const) {
      const x = c.x + sx * corner;
      const z = c.z + sz * corner;
      poles.push(m4(x, z, 0));
      heads.push({ m: new THREE.Matrix4().makeTranslation(x, 4.1, z), crossing: c, axis });
    }
  }
  const poleGeo = mergeGeometries(
    [
      tint(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 8).translate(0, 2.2, 0), 0x2f3236),
      tint(new THREE.BoxGeometry(0.34, 0.95, 0.34).translate(0, 4.1, 0), 0x1c1d20),
    ].map(clean),
    false,
  )!;
  if (poles.length > 1) {
    const mesh = new THREE.InstancedMesh(poleGeo, trim, poles.length);
    poles.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = true;
    group.add(mesh);
  }
  const lamp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.28, 0.4), new THREE.MeshBasicNodeMaterial({ color: 0xffffff }), Math.max(2, heads.length));
  lamp.count = heads.length;
  heads.forEach((h, i) => lamp.setMatrixAt(i, h.m));
  group.add(lamp);
  // After dark every moving car throws light ahead and glows red behind.
  const beamGeo = mergeGeometries(
    [
      tint(new THREE.PlaneGeometry(17, 5.5).rotateX(-Math.PI / 2).translate(10.5, 0.07, 0), 0xb4ac92),
      tint(new THREE.PlaneGeometry(3.4, 2.6).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(-3.7, 0.07, 0), 0xc01408),
    ],
    false,
  )!;
  const beams = new THREE.InstancedMesh(beamGeo, beamMaterial(), Math.max(2, cars.length));
  beams.count = cars.length;
  beams.renderOrder = 3;
  beams.frustumCulled = false;
  group.add(beams);
  const red = new THREE.Color(0xff3b30);
  const amber = new THREE.Color(0xffb020);
  const go = new THREE.Color(0x3ddc6a);

  const dummy = new THREE.Object3D();
  const update = (dt: number, time: number, distance: number) => {
    for (const list of meshes.values()) list[2]!.visible = distance < DETAIL_WITHIN;
    // Lights.
    heads.forEach((h, i) => {
      const t = (((time + h.crossing.phase) % CYCLE) + CYCLE) % CYCLE;
      const on = green(h.crossing, h.axis, time);
      const ending = h.axis === 'x' ? t >= 9 && t < 11 : t >= 22 && t < 24;
      lamp.setColorAt(i, on ? (ending ? amber : go) : red);
    });
    if (lamp.instanceColor) lamp.instanceColor.needsUpdate = true;

    let beam = 0;
    beams.visible = night.value > 0.02;
    // Cars: keep a gap to the one ahead, stop at red lights, wrap at the end.
    for (const lane of lanes) {
      const len = lane.to - lane.from;
      lane.cars.sort((a, b) => a.s - b.s);
      const n = lane.cars.length;
      lane.cars.forEach((car, k) => {
        const ahead = lane.cars[(k + 1) % n]!;
        let gap = n > 1 ? ahead.s - car.s - (ahead.length + car.length) / 2 - 2.5 : 1e9;
        if (gap < -len / 2) gap += len;
        let target = Math.min(car.vmax, Math.max(0, gap * 0.9));
        for (const stop of lane.stops) {
          const d = stop.s - car.s;
          if (d < 0 || d > 45) continue;
          const c = crossings.get(stop.key);
          if (c && !green(c, lane.axis, time)) target = Math.min(target, Math.max(0, (d - car.length / 2) * 0.6));
          break;
        }
        const accel = target > car.v ? 2.6 : 7;
        car.v += Math.sign(target - car.v) * Math.min(Math.abs(target - car.v), accel * dt);
        car.s = (car.s + car.v * dt + len) % len;
      });
      for (const car of lane.cars) {
        const along = lane.dir > 0 ? lane.from + car.s : lane.to - car.s;
        if (lane.axis === 'x') {
          dummy.position.set(along, 0.02, lane.at + lane.offset);
          dummy.rotation.set(0, lane.dir > 0 ? 0 : Math.PI, 0);
        } else {
          dummy.position.set(lane.at - lane.offset, 0.02, along);
          dummy.rotation.set(0, lane.dir > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
        }
        dummy.updateMatrix();
        for (const mesh of meshes.get(car.kind) ?? []) mesh.setMatrixAt(car.index, dummy.matrix);
        beams.setMatrixAt(beam, dummy.matrix);
        beam += 1;
      }
    }
    for (const list of meshes.values()) for (const mesh of list) mesh.instanceMatrix.needsUpdate = true;
    if (beams.visible) beams.instanceMatrix.needsUpdate = true;
  };
  update(0, 0, 0);
  return { update };
}
