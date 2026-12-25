// People in the capital: articulated figures that walk the sidewalks —
// legs and arms swinging in step, each with their own clothes, skin and
// hair, some quicker than others — and little groups standing and talking
// in squares and parks.
//
// A figure is seven instanced meshes (torso, hips, legs, arms, hands,
// head and neck, hair); limbs are posed on the CPU each frame from the
// walker's position, a few thousand matrices for the whole city.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { BLOCK, type CityLayout } from './city';
import { hash, tint } from './geometry';

const TOPS = [0x2b3a55, 0x1f1f22, 0x6b6f76, 0x8a2f2f, 0x2f5d50, 0xd8d2c4, 0x3e2f5b, 0xc28a3a, 0x24456b, 0x7d7f84, 0xe8e4dc, 0x9b3d5a, 0x4f6d3a];
const BOTTOMS = [0x1e2533, 0x2a2b30, 0x3a4a66, 0x4b4038, 0x5c5f66, 0x1a1a1c, 0x6b5a45, 0x2d3d5c];
const SKIN = [0xf1c9a5, 0xe0ac86, 0xc68a62, 0x8d5a3c, 0x5c3a28, 0xf6d7bd];
const HAIR = [0x1d1612, 0x2a1d14, 0x4a3222, 0x7a5a36, 0xb08a58, 0x9a9a9a, 0x101010];

function clean(g: THREE.BufferGeometry, color = 0xffffff): THREE.BufferGeometry {
  const n = tint(g, color);
  for (const name of Object.keys(n.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') n.deleteAttribute(name);
  return n;
}

/** Body parts, each with its pivot at the origin (hips and shoulders). */
function parts() {
  const torso = clean(new THREE.CapsuleGeometry(0.17, 0.36, 4, 12).scale(1.05, 1, 0.68).translate(0, 1.2, 0));
  const hips = clean(new THREE.CapsuleGeometry(0.15, 0.1, 3, 10).scale(1.15, 1, 0.75).translate(0, 0.95, 0));
  // A leg hangs from the hip: trouser leg, then a dark shoe.
  const leg = mergeGeometries(
    [
      clean(new THREE.CapsuleGeometry(0.07, 0.68, 3, 8).translate(0, -0.42, 0)),
      clean(new THREE.BoxGeometry(0.12, 0.08, 0.26).translate(0, -0.84, 0.05), 0x262626),
    ],
    false,
  )!;
  // An arm hangs from the shoulder; the hand is its own mesh, in skin tone.
  const arm = clean(new THREE.CapsuleGeometry(0.05, 0.46, 3, 8).translate(0, -0.28, 0));
  const hand = clean(new THREE.SphereGeometry(0.05, 8, 6).scale(0.9, 1.2, 0.7).translate(0, -0.58, 0));
  // Head and neck, in skin tone.
  const head = mergeGeometries(
    [
      clean(new THREE.SphereGeometry(0.11, 14, 10).scale(0.95, 1.12, 1).translate(0, 1.68, 0)),
      clean(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 8).translate(0, 1.52, 0)),
    ],
    false,
  )!;
  const hair = clean(new THREE.SphereGeometry(0.118, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.98, 1.05, 1.05).translate(0, 1.7, -0.012));
  return { torso, hips, leg, arm, hand, head, hair };
}

type Walker = { cx: number; cz: number; half: number; s: number; speed: number; dir: number; stride: number; scale: number };
type Idler = { x: number; z: number; yaw: number; scale: number; t: number };

export type Crowd = {
  /** `distance` from the camera to what it looks at: too far, and nobody is drawn. */
  update(dt: number, time: number, distance: number): void;
};

/** Beyond this many metres a person is a pixel or two: not worth posing. */
const SEEN_WITHIN = 520;

export function buildCrowd(layout: CityLayout, city: THREE.Group, opts: { software: boolean; ground: number }): Crowd {
  const group = new THREE.Group();
  city.add(group);
  const walkers: Walker[] = [];
  const idlers: Idler[] = [];
  const busy = (zone: string) => (zone === 'downtown' ? 9 : zone === 'core' ? 12 : zone === 'civic' ? 8 : zone === 'midtown' ? 6 : zone === 'park' ? 6 : 2);
  const maxPeople = opts.software ? 240 : 620;
  for (const b of layout.blocks) {
    for (let k = 0; k < busy(b.zone) && walkers.length < maxPeople; k += 1) {
      walkers.push({
        cx: b.x,
        cz: b.z,
        half: BLOCK / 2 - (k % 2 ? 0.9 : 2.6),
        s: hash(b.x + k, b.z) * BLOCK * 4,
        speed: 1.05 + hash(k, b.x) * 0.55,
        dir: k % 2 ? 1 : -1,
        stride: 0.9 + hash(b.z, k) * 0.25,
        scale: 0.92 + hash(k * 3, b.x) * 0.16,
      });
    }
    // People standing about in squares and parks, in twos and threes.
    if (b.zone === 'core' || b.zone === 'park' || b.zone === 'civic' || (b.zone === 'downtown' && hash(b.i, b.j) < 0.3)) {
      const groups = b.zone === 'park' ? 3 : 2;
      for (let gk = 0; gk < groups; gk += 1) {
        const gx = b.x + (hash(b.i * 5 + gk, b.j) - 0.5) * (BLOCK - 20);
        const gz = b.z + (hash(b.j * 5 + gk, b.i) - 0.5) * (BLOCK - 20);
        const n = 2 + Math.floor(hash(gx, gz) * 2);
        for (let k = 0; k < n; k += 1) {
          const a = (k / n) * Math.PI * 2 + hash(gk, k);
          idlers.push({ x: gx + Math.cos(a) * 0.65, z: gz + Math.sin(a) * 0.65, yaw: -a - Math.PI / 2, scale: 0.92 + hash(k, gx) * 0.16, t: hash(gz, k) * 10 });
        }
      }
    }
  }
  const people = walkers.length + idlers.length;
  const p = parts();
  const cloth = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9 });
  const make = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(2, count));
    m.count = count;
    m.castShadow = true;
    group.add(m);
    return m;
  };
  const torso = make(p.torso, cloth, people);
  const hips = make(p.hips, cloth, people);
  const legs = make(p.leg, cloth, people * 2);
  const arms = make(p.arm, cloth, people * 2);
  const hands = make(p.hand, skinMat, people * 2);
  const head = make(p.head, skinMat, people);
  const hair = make(p.hair, hairMat, people);
  const colour = new THREE.Color();
  for (let i = 0; i < people; i += 1) {
    const top = TOPS[Math.floor(hash(i, 7) * TOPS.length)]!;
    const bottom = BOTTOMS[Math.floor(hash(i, 8) * BOTTOMS.length)]!;
    torso.setColorAt(i, colour.set(top));
    hips.setColorAt(i, colour.set(bottom));
    for (const side of [0, 1]) {
      legs.setColorAt(i * 2 + side, colour.set(bottom));
      arms.setColorAt(i * 2 + side, colour.set(top));
    }
    const skin = SKIN[Math.floor(hash(i, 9) * SKIN.length)]!;
    head.setColorAt(i, colour.set(skin));
    for (const side of [0, 1]) hands.setColorAt(i * 2 + side, colour.set(skin));
    hair.setColorAt(i, colour.set(HAIR[Math.floor(hash(i, 10) * HAIR.length)]!));
  }
  for (const m of [torso, hips, legs, arms, hands, head, hair]) if (m.instanceColor) m.instanceColor.needsUpdate = true;

  const body = new THREE.Matrix4();
  const limb = new THREE.Matrix4();
  const rot = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const splay = [new THREE.Matrix4().makeRotationZ(0.08), new THREE.Matrix4().makeRotationZ(-0.08)];
  /** Place person `i` at (x, z) facing `yaw`, legs swung by `swing` radians. */
  const pose = (i: number, x: number, y: number, z: number, yaw: number, s: number, swing: number, armLift = 0) => {
    pos.set(x, y, z);
    quat.setFromAxisAngle(up, yaw);
    scl.setScalar(s);
    body.compose(pos, quat, scl);
    torso.setMatrixAt(i, body);
    hips.setMatrixAt(i, body);
    head.setMatrixAt(i, body);
    hair.setMatrixAt(i, body);
    for (const side of [0, 1]) {
      const sign = side === 0 ? 1 : -1;
      limb.makeTranslation(sign * 0.09, 0.9, 0).multiply(rot.makeRotationX(sign * swing));
      legs.setMatrixAt(i * 2 + side, limb.premultiply(body));
      limb.makeTranslation(sign * 0.25, 1.42, 0).multiply(rot.makeRotationX(-sign * swing * 0.8 - armLift)).multiply(splay[side]!);
      arms.setMatrixAt(i * 2 + side, limb.premultiply(body));
      hands.setMatrixAt(i * 2 + side, limb);
    }
  };

  const update = (dt: number, time: number, distance: number) => {
    group.visible = distance < SEEN_WITHIN;
    if (!group.visible) return;
    walkers.forEach((w, i) => {
      const side = w.half * 2;
      w.s = (w.s + dt * w.speed * w.dir + side * 4) % (side * 4);
      const edge = Math.floor(w.s / side);
      const t = w.s - edge * side - w.half;
      let x: number;
      let z: number;
      let yaw: number;
      if (edge === 0) [x, z, yaw] = [w.cx + t, w.cz + w.half, Math.PI / 2];
      else if (edge === 1) [x, z, yaw] = [w.cx + w.half, w.cz - t, Math.PI];
      else if (edge === 2) [x, z, yaw] = [w.cx - t, w.cz - w.half, -Math.PI / 2];
      else [x, z, yaw] = [w.cx - w.half, w.cz + t, 0];
      if (w.dir < 0) yaw += Math.PI;
      // Steps: the stride sets the cadence, the body bobs twice a stride.
      const phase = (w.s / w.stride) * Math.PI;
      const swing = Math.sin(phase) * 0.45;
      const bob = Math.abs(Math.cos(phase)) * 0.035;
      pose(i, x, opts.ground + bob, z, yaw, w.scale, swing);
    });
    idlers.forEach((d, k) => {
      const i = walkers.length + k;
      // Weight shifting, and now and then a gesture.
      const gesture = Math.max(0, Math.sin(time * 0.9 + d.t * 3)) * 0.6;
      pose(i, d.x, opts.ground, d.z, d.yaw + Math.sin(time * 0.3 + d.t) * 0.15, d.scale, Math.sin(time * 0.5 + d.t) * 0.04, gesture * (k % 2));
    });
    for (const m of [torso, hips, legs, arms, hands, head, hair]) m.instanceMatrix.needsUpdate = true;
  };
  update(0, 0, 0);
  return { update };
}
