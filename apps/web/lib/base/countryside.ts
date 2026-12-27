// The country round the capital: a patchwork of fields — wheat, maize,
// rape, ploughed earth, stubble with bales, orchards — with hedgerow trees
// along the borders and farms among them. It fills the plain between the
// edge of town and the hills, and steps aside for whatever is built there.
//
// Deterministic: the same city always sits in the same landscape, and a
// field only disappears when something is built on it.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';


import { BLOCK, PITCH, type CityLayout } from './city';
import { Batch, hash, tint } from './geometry';
import type { Facade } from './masonry';
import { treeMaterials } from './trees';

type Rect = { x: number; z: number; w: number; d: number };

export type Field = Rect & { crop: number; turned: boolean };

/** How far out the farmland reaches, inside the flat ground. */
const REACH = 1680;

/** Colour of each crop, as light through a pale furrow texture. */
const CROPS = [0xc2a45c, 0x7e9a4c, 0x55773c, 0x85644a, 0xc4b04c, 0xb7a272, 0x6b8a48] as const;
const STUBBLE = 5;
const ORCHARD = 6;

const overlaps = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2;

/** Which way the river lies from the city, and how wide it runs. */
const BANK = [-0.6, -0.8] as const;
const RIVER = 34;

/** The river: a slow meander past the far side of town, clear of whatever stands there. */
export function river(layout: CityLayout): { points: [number, number][]; near: (x: number, z: number) => number } {
  let out = 820;
  for (const r of built(layout)) {
    const reach = r.x * BANK[0] + r.z * BANK[1] + (r.w * Math.abs(BANK[0]) + r.d * Math.abs(BANK[1])) / 2;
    out = Math.max(out, reach + 150);
  }
  const bend = (t: number) => out + Math.sin(t * 0.0042) * 70 + Math.sin(t * 0.0101 + 2) * 26;
  const points: [number, number][] = [];
  for (let t = -2400; t <= 2400; t += 30) {
    const o = bend(t);
    points.push([BANK[0] * o - BANK[1] * t, BANK[1] * o + BANK[0] * t]);
  }
  /** Metres from the middle of the stream, near enough. */
  const near = (x: number, z: number) => Math.abs(x * BANK[0] + z * BANK[1] - bend(-x * BANK[1] + z * BANK[0]));
  return { points, near };
}

/** A strip along the river, `half` metres to either side. */
function strip(b: Batch, points: [number, number][], half: (i: number) => number, y: number, tile: number): void {
  const edge = points.map((p, i) => {
    const a = points[Math.max(0, i - 1)]!;
    const c = points[Math.min(points.length - 1, i + 1)]!;
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    const n = [-(c[1] - a[1]) / l, (c[0] - a[0]) / l] as const;
    const h = half(i);
    return [new THREE.Vector3(p[0] + n[0] * h, y, p[1] + n[1] * h), new THREE.Vector3(p[0] - n[0] * h, y, p[1] - n[1] * h)] as const;
  });
  const uv = (v: THREE.Vector3): [number, number] => [v.x / tile, v.z / tile];
  for (let i = 1; i < edge.length; i += 1) {
    const [a, b0] = edge[i - 1]!;
    const [c, d] = edge[i]!;
    const up = new THREE.Vector3().subVectors(b0, a).cross(new THREE.Vector3().subVectors(d, a)).y > 0;
    if (up) b.quad(a, b0, d, c, uv(a), uv(b0), uv(d), uv(c));
    else b.quad(a, c, d, b0, uv(a), uv(c), uv(d), uv(b0));
  }
}

/** How wooded the land is at a point, 0..1: broad patches, ragged at the edge. */
function wooded(x: number, z: number): number {
  return (
    0.5 +
    0.28 * Math.sin(x * 0.0061 + 1.3 + Math.sin(z * 0.004) * 1.4) * Math.cos(z * 0.0072 - 0.4) +
    0.2 * Math.sin(x * 0.017 + z * 0.011) * Math.sin(z * 0.019 - x * 0.006)
  );
}

/** A tree as it looks from the road out of town: three soft masses on a trunk. */
function copseTree(seed: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [tint(new THREE.CylinderGeometry(0.28, 0.42, 3.4, 5).translate(0, 1.7, 0), 0x5a4634)];
  const tones = [0x3b5c2a, 0x4b7032, 0x5f843c];
  for (let k = 0; k < 3; k += 1) {
    const r = 2.9 - k * 0.55;
    const a = hash(seed, k) * 6.28;
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 1) {
      v.fromBufferAttribute(p, i);
      const s = 0.82 + 0.34 * hash(Math.round(v.x * 30) + seed, Math.round(v.y * 50 + v.z * 30) + k);
      p.setXYZ(i, v.x * s, v.y * s * 0.86, v.z * s);
      v.normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
    parts.push(tint(g.translate(Math.cos(a) * 1.3 * (k ? 1 : 0.3), 4.2 + k * 1.75, Math.sin(a) * 1.3 * (k ? 1 : 0.3)), tones[k]!));
  }
  return mergeGeometries(parts, false)!;
}

/** Everything a field must keep clear of. */
function built(layout: CityLayout): Rect[] {
  return [
    ...layout.blocks.map((b) => ({ x: b.x, z: b.z, w: BLOCK + 40, d: BLOCK + 40 })),
    ...layout.works.filter((w) => !w.inTown).map((w) => ({ x: w.x, z: w.z, w: w.w + 24, d: w.d + 24 })),
    ...layout.specials.map((s) => ({ x: s.x, z: s.z, w: 340, d: 260 })),
    ...layout.roads.map((r) => {
      const len = r.to - r.from + PITCH / 4;
      const mid = (r.from + r.to) / 2;
      return r.axis === 'x' ? { x: mid, z: r.at, w: len, d: r.width + 10 } : { x: r.at, z: mid, w: r.width + 10, d: len };
    }),
  ];
}

/** The patchwork: columns of uneven width, each cut into fields of its own. */
export function layoutFields(layout: CityLayout): Field[] {
  const taken = built(layout);
  const stream = river(layout);
  const fields: Field[] = [];
  let x = -REACH;
  for (let i = 0; x < REACH; i += 1) {
    const w = 95 + hash(i, 201) * 85;
    let z = -REACH + hash(i, 202) * 60;
    for (let j = 0; z < REACH; j += 1) {
      const d = 70 + hash(i * 3 + 1, j) * 95;
      const f: Field = {
        x: x + w / 2,
        z: z + d / 2,
        w: w - 7,
        d: d - 7,
        crop: Math.floor(hash(i + 11, j * 7 + 3) * (CROPS.length + 1.4)),
        turned: hash(i, j + 77) < 0.5,
      };
      z += d;
      // Beyond the last crop: left as meadow. Round off the corners of the plain.
      if (f.crop >= CROPS.length || Math.hypot(f.x, f.z) > REACH) continue;
      if (taken.some((t) => overlaps(f, t))) continue;
      if (stream.near(f.x, f.z) < Math.hypot(f.w, f.d) / 2 + RIVER + 30) continue;
      if (wooded(f.x, f.z) > 0.64) continue;
      fields.push(f);
    }
    x += w;
  }
  return fields;
}

/** Furrows and leaves, pale enough for the crop's colour to come through. */
function furrows(size: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d6d6d6';
  g.fillRect(0, 0, size, size);
  const rows = 10;
  for (let k = 0; k < rows; k += 1) {
    const y = (k * size) / rows;
    const grad = g.createLinearGradient(0, y, 0, y + size / rows);
    grad.addColorStop(0, 'rgba(40,36,26,0.62)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.5)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.2)');
    grad.addColorStop(1, 'rgba(40,36,26,0.62)');
    g.fillStyle = grad;
    g.fillRect(0, y, size, size / rows);
  }
  for (let k = 0; k < size * 14; k += 1) {
    const v = hash(k, 5);
    g.fillStyle = v > 0.5 ? `rgba(255,255,240,${v * 0.22})` : `rgba(20,24,8,${(1 - v) * 0.2})`;
    g.fillRect(hash(k, 1) * size, hash(k, 2) * size, 1 + v * 3, 1 + v * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export type CountrysideKit = {
  software: boolean;
  /** The batch that collects a material's geometry. */
  batch: (m: THREE.Material) => Batch;
  house: Facade;
  barn: Facade;
  roof: THREE.Material;
  yard: THREE.Material;
  metal: THREE.Material;
  water: THREE.Material;
};

/** A gable roof over a w × d box whose eaves are at y, ridge along x. */
function gable(b: Batch, wall: Batch, x: number, z: number, w: number, d: number, y: number, rise: number): void {
  const hw = w / 2 + 0.6;
  const hd = d / 2 + 0.6;
  const V = (dx: number, h: number, dz: number) => new THREE.Vector3(x + dx, y + h, z + dz);
  const u = (2 * hw) / 2.4;
  const v = Math.hypot(hd, rise) / 2.4;
  b.quad(V(-hw, -0.2, hd), V(hw, -0.2, hd), V(hw, rise, 0), V(-hw, rise, 0), [0, 0], [u, 0], [u, v], [0, v]);
  b.quad(V(hw, -0.2, -hd), V(-hw, -0.2, -hd), V(-hw, rise, 0), V(hw, rise, 0), [0, 0], [u, 0], [u, v], [0, v]);
  // Gable ends: a blank strip of the wall texture.
  wall.tri(V(w / 2, 0, d / 2), V(w / 2, 0, -d / 2), V(w / 2, rise, 0), [0, 0.96], [0.1, 0.96], [0.05, 1]);
  wall.tri(V(-w / 2, 0, -d / 2), V(-w / 2, 0, d / 2), V(-w / 2, rise, 0), [0, 0.96], [0.1, 0.96], [0.05, 1]);
}

export type Countryside = {
  /** Hedgerow and orchard trees, for the city to plant with its own. */
  hedges: THREE.Matrix4[];
  orchard: THREE.Matrix4[];
};

export function buildCountryside(layout: CityLayout, group: THREE.Group, kit: CountrysideKit): Countryside {
  const fields = layoutFields(layout);
  const rows = furrows(kit.software ? 256 : 512);
  const crops = CROPS.map((color) => new THREE.MeshStandardNodeMaterial({ map: rows, color, roughness: 1 }));
  const hedges: THREE.Matrix4[] = [];
  const orchard: THREE.Matrix4[] = [];
  const bales: THREE.Matrix4[] = [];
  const maxTrees = kit.software ? 260 : 1100;
  const y = 0.05;
  const up = new THREE.Vector3(0, 1, 0);
  const place = (x: number, z: number, s: number, yaw: number) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(up, yaw), new THREE.Vector3(s, s, s));
  let farms = 0;

  fields.forEach((f, i) => {
    const x0 = f.x - f.w / 2;
    const x1 = f.x + f.w / 2;
    const z0 = f.z - f.d / 2;
    const z1 = f.z + f.d / 2;
    // A farm takes a few plots: house, barn, silos on a gravel yard.
    if (farms < 16 && hash(i, 301) < 0.07 && f.w > 90) {
      farms += 1;
      kit.batch(kit.yard).flat(f.x, f.z, 62, 44, y, 2.4);
      const hw = kit.batch(kit.house.material);
      hw.walls(f.x - 18, f.z - 8, 14, 10, 0, 5.6, kit.house.tileW, kit.house.tileH);
      gable(kit.batch(kit.roof), hw, f.x - 18, f.z - 8, 14, 10, 5.6, 3.4);
      const bw = kit.batch(kit.barn.material);
      bw.walls(f.x + 12, f.z - 6, 26, 14, 0, 7, kit.barn.tileW, kit.barn.tileH);
      gable(kit.batch(kit.metal), bw, f.x + 12, f.z - 6, 26, 14, 7, 4.2);
      for (const k of [0, 1]) {
        kit.batch(kit.metal).add(new THREE.CylinderGeometry(2.6, 2.6, 12, 18).translate(f.x + 30, 6, f.z - 9 + k * 7));
        kit.batch(kit.metal).add(new THREE.SphereGeometry(2.6, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(f.x + 30, 12, f.z - 9 + k * 7));
      }
      for (let k = 0; k < 7; k += 1) hedges.push(place(f.x - 32 + hash(i, k) * 5, f.z - 18 + k * 6, 0.9 + hash(k, i) * 0.4, k));
      return;
    }
    // The field itself, furrows along x or along z.
    const t = 9;
    const V = (x: number, z: number) => new THREE.Vector3(x, y, z);
    const uv = (x: number, z: number): [number, number] => (f.turned ? [z / t, x / t] : [x / t, z / t]);
    kit.batch(crops[f.crop]!).quad(V(x0, z1), V(x1, z1), V(x1, z0), V(x0, z0), uv(x0, z1), uv(x1, z1), uv(x1, z0), uv(x0, z0));
    if (f.crop === ORCHARD && orchard.length < maxTrees) {
      for (let x = x0 + 8; x < x1 - 4; x += 10) {
        for (let z = z0 + 8; z < z1 - 4; z += 10) orchard.push(place(x, z, 0.75 + hash(x, z) * 0.2, hash(z, x) * 6));
      }
    }
    if (f.crop === STUBBLE) {
      const n = 5 + Math.floor(hash(i, 5) * 7);
      for (let k = 0; k < n; k += 1) {
        bales.push(place(x0 + 6 + hash(i, k + 20) * (f.w - 12), z0 + 6 + hash(k + 40, i) * (f.d - 12), 1, hash(k, i + 3) * 3.1));
      }
    }
    // Hedgerows: ragged lines of trees along two sides of about half the fields.
    if (hash(i, 401) < 0.5 && hedges.length < maxTrees) {
      for (let x = x0; x < x1; x += 11) if (hash(x, i) < 0.72) hedges.push(place(x + hash(i, x) * 4, z1 + 3.5, 0.6 + hash(x, z1) * 0.55, x));
      if (hash(i, 402) < 0.5) for (let z = z0; z < z1; z += 11) if (hash(z, i) < 0.72) hedges.push(place(x1 + 3.5, z + hash(i, z) * 4, 0.6 + hash(z, x1) * 0.55, z));
    }
  });

  // The river, its shingle and its woods; copses wherever nobody ploughs.
  const stream = river(layout);
  const width = (i: number) => RIVER + Math.sin(i * 0.7) * 5 + Math.sin(i * 0.23) * 7;
  strip(kit.batch(kit.yard), stream.points, (i) => width(i) + 9 + Math.sin(i * 1.3) * 4, 0.04, 2.4);
  strip(kit.batch(kit.water), stream.points, width, 0.14, 10);
  const taken = built(layout);
  const clear = (x: number, z: number) =>
    taken.every((t) => Math.abs(x - t.x) > t.w / 2 - 14 || Math.abs(z - t.z) > t.d / 2 - 14) &&
    fields.every((f) => Math.abs(x - f.x) > f.w / 2 + 2 || Math.abs(z - f.z) > f.d / 2 + 2);
  const wanted = kit.software ? 1300 : 9000;
  const copses: THREE.Matrix4[][] = [[], [], []];
  for (let i = 0, n = 0; n < wanted && i < wanted * 9; i += 1) {
    const x = (hash(i, 11) * 2 - 1) * REACH;
    const z = (hash(i, 12) * 2 - 1) * REACH;
    if (Math.hypot(x, z) > REACH) continue;
    const bank = stream.near(x, z);
    if (bank < RIVER + 20) continue;
    if (wooded(x, z) + (bank < RIVER + 70 ? 0.12 : 0) + (hash(i, 13) - 0.5) * 0.22 < 0.58) continue;
    if (!clear(x, z)) continue;
    const s = 0.75 + hash(i, 14) * 0.75;
    copses[n % 3]!.push(place(x, z, s, hash(i, 15) * 6.28));
    n += 1;
  }
  const foliage = treeMaterials(kit.software).mass;
  copses.forEach((list, k) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(copseTree(k + 3), foliage, list.length);
    const c = new THREE.Color();
    list.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      // Some lighter, some turning.
      const t = hash(i, k + 91);
      mesh.setColorAt(i, c.setRGB(0.82 + t * 0.4, 0.84 + t * 0.28, 0.8));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  if (bales.length > 1) {
    const bale = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.85, 0.85, 1.3, 16).rotateZ(Math.PI / 2).translate(0, 0.85, 0),
      new THREE.MeshStandardNodeMaterial({ color: 0xc9ab62, roughness: 1 }),
      bales.length,
    );
    bales.forEach((m, k) => bale.setMatrixAt(k, m));
    bale.castShadow = true;
    bale.receiveShadow = true;
    group.add(bale);
  }
  return { hedges, orchard };
}
