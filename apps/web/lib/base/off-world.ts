// What surrounds a colony: the light that comes off its ground, the sky over
// it, and the lie of the land out to the horizon.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  dot,
  float,
  mix,
  mx_fractal_noise_float,
  normalWorld,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  saturate,
  smoothstep,
  uniform,
  vec3,
} from 'three/tsl';

import type { N } from '../world/shared';

import { hash } from './geometry';

export type OffWorld = 'moon' | 'mars';

/** Where the sun stands: low, so that everything throws a long shadow. */
export const COLONY_SUN: Record<OffWorld, THREE.Vector3> = {
  moon: new THREE.Vector3(-0.72, 0.42, 0.5).normalize(),
  mars: new THREE.Vector3(-0.68, 0.4, 0.55).normalize(),
};

/** Light arriving from every direction but the sun's, as an equirectangular
 *  picture: bright ground below, sky above, a soft glow about the sun. */
export function ambience(body: OffWorld): THREE.DataTexture {
  const w = 128;
  const h = 64;
  const data = new Uint16Array(w * h * 4);
  const sun = COLONY_SUN[body];
  const tone =
    body === 'moon'
      ? { ground: [0.4, 0.4, 0.41], low: [0.06, 0.07, 0.1], high: [0.03, 0.04, 0.08], glow: [2.6, 2.3, 1.9] }
      : { ground: [0.5, 0.27, 0.16], low: [1.05, 0.68, 0.45], high: [0.5, 0.36, 0.3], glow: [2.2, 1.9, 1.7] };
  const d = new THREE.Vector3();
  for (let j = 0; j < h; j += 1) {
    const e = ((j + 0.5) / h - 0.5) * Math.PI;
    for (let i = 0; i < w; i += 1) {
      const a = ((i + 0.5) / w - 0.5) * Math.PI * 2;
      d.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
      const up = THREE.MathUtils.smoothstep(d.y, -0.03, 0.05);
      const climb = Math.sqrt(Math.max(0, d.y));
      const glow = Math.max(0, d.dot(sun)) ** 14;
      // The Moon has the Earth for a night lamp, cool and across the sky.
      const earthshine = body === 'moon' ? Math.max(0, d.x * 0.55 + d.y * 0.3 - d.z * 0.78) ** 10 : 0;
      const at = (j * w + i) * 4;
      for (let c = 0; c < 3; c += 1) {
        const sky = tone.low[c]! + (tone.high[c]! - tone.low[c]!) * climb + tone.glow[c]! * glow;
        const v = tone.ground[c]! * (1 - up) + sky * up + earthshine * [0.5, 0.8, 1.5][c]!;
        data[at + c] = THREE.DataUtils.toHalfFloat(v);
      }
      data[at + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const map = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  map.mapping = THREE.EquirectangularReflectionMapping;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** The home planet seen from the Moon: seas, land, weather, a lit rim. */
function home(sun: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const toSun = uniform(sun);
  const p = normalize(positionLocal) as unknown as N;
  const day = smoothstep(-0.12, 0.4, dot(normalWorld, toSun)) as unknown as N;
  const look = normalize(cameraPosition.sub(positionWorld));
  const rim = pow(float(1).sub(saturate(dot(normalWorld, look))), 2.6);
  const continents = mx_fractal_noise_float(p.mul(1.7).add(3.1), 6) as unknown as N;
  const dry = mx_fractal_noise_float(p.mul(3.1).add(9), 4) as unknown as N;
  const land = smoothstep(0.02, 0.055, continents);
  const pole = smoothstep(0.8, 0.9, p.y.abs().add(continents.mul(0.12)));
  const drift = mx_fractal_noise_float(p.mul(2.2).add(20), 3) as unknown as N;
  const weather = mx_fractal_noise_float(p.mul(vec3(2.6, 4.4, 2.6)).add(drift.mul(1.4)), 6) as unknown as N;
  const soil = mix(vec3(0.1, 0.2, 0.05), vec3(0.42, 0.3, 0.14), smoothstep(-0.1, 0.25, dry));
  const sea = mix(vec3(0.01, 0.06, 0.17), vec3(0.02, 0.2, 0.3), smoothstep(-0.09, 0.03, continents));
  let c = mix(sea, soil, land) as unknown as N;
  c = mix(c, vec3(0.85, 0.9, 0.95), pole) as unknown as N;
  c = mix(c, vec3(1), smoothstep(0.06, 0.34, weather).mul(0.92)) as unknown as N;
  const ball = new THREE.MeshBasicNodeMaterial({ fog: false });
  ball.colorNode = c.mul(day.mul(1.25)).add(vec3(0.25, 0.55, 1).mul(rim).mul(day).mul(1.1));
  group.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), ball));
  // Air, spilling a little past the edge.
  const air = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const edge = pow(saturate(dot(normalWorld, look).negate().mul(2.4)), 2.2);
  air.colorNode = vec3(0.3, 0.6, 1).mul(edge).mul(smoothstep(-0.3, 0.5, dot(normalWorld, toSun))).mul(1.3);
  group.add(new THREE.Mesh(new THREE.SphereGeometry(1.12, 48, 30), air));
  return group;
}

/** Sky of the colony; it travels with the camera, out of anyone's reach. */
export function heavens(body: OffWorld, software: boolean): THREE.Group {
  const group = new THREE.Group();
  const sun = COLONY_SUN[body];
  if (body === 'mars') {
    // Fine dust: butterscotch low down, thinning to umber, and a cold blue
    // halo about a small sun.
    const dir = normalize(positionLocal) as unknown as N;
    const near = saturate(dot(dir, uniform(sun)));
    const climb = saturate(dir.y);
    let c = mix(vec3(0.86, 0.55, 0.35), vec3(0.33, 0.2, 0.15), pow(climb, 0.62)) as unknown as N;
    c = c.add(vec3(0.5, 0.42, 0.34).mul(pow(near, 5)).mul(0.5)) as N;
    c = c.add(vec3(0.55, 0.7, 0.9).mul(pow(near, 60)).mul(0.8)) as N;
    c = c.add(vec3(7, 6.8, 6.4).mul(smoothstep(0.99972, 0.99986, near))) as N;
    // High veils of ice cloud.
    const veil = mx_fractal_noise_float(dir.xz.div(dir.y.add(0.18)).mul(vec3(1.4, 4.2, 1).xy), 5) as unknown as N;
    c = c.add(vec3(0.5, 0.42, 0.4).mul(smoothstep(0.08, 0.5, veil)).mul(smoothstep(0.04, 0.35, climb)).mul(0.42)) as N;
    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
    mat.colorNode = c;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), mat);
    dome.renderOrder = -2;
    group.add(dome);
    return group;
  }
  const n = software ? 900 : 3200;
  const at = new Float32Array(n * 3);
  const tint = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i += 1) {
    // Half of them crowd into the river of the galaxy.
    const a = hash(i, 1) * Math.PI * 2;
    const band = i % 2 === 0;
    const v = new THREE.Vector3(Math.cos(a), band ? (hash(i, 2) + hash(i, 4) - 1) * 0.3 : hash(i, 2) * 2 - 1, Math.sin(a)).normalize();
    if (band) v.applyAxisAngle(new THREE.Vector3(1, 0, 0.3).normalize(), 0.9);
    v.y = Math.abs(v.y);
    v.multiplyScalar(4000).toArray(at, i * 3);
    c.setHSL(hash(i, 5) > 0.5 ? 0.6 : 0.09, 0.5, 0.75).multiplyScalar(0.18 + hash(i, 3) ** 5 * 1.6);
    c.toArray(tint, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  const stars = new THREE.Points(g, new THREE.PointsNodeMaterial({ vertexColors: true, sizeAttenuation: false, fog: false, depthWrite: false }));
  stars.renderOrder = -2;
  group.add(stars);
  const planet = home(sun);
  planet.scale.setScalar(250);
  planet.position.copy(new THREE.Vector3(-0.56, 0.135, -0.8).normalize().multiplyScalar(3400));
  planet.rotation.set(0.3, 1.1, 0.35);
  group.add(planet);
  return group;
}

// ---------------------------------------------------------------------------
// The land
// ---------------------------------------------------------------------------

function noise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const u = (x - xi) ** 2 * (3 - 2 * (x - xi));
  const v = (z - zi) ** 2 * (3 - 2 * (z - zi));
  const a = hash(xi, zi);
  const b = hash(xi + 1, zi);
  const c = hash(xi, zi + 1);
  const d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise(x, z) * amp;
    amp *= 0.5;
    x = x * 2.1 + 7.3;
    z = z * 2.1 + 3.9;
  }
  return sum;
}
const smooth = THREE.MathUtils.smoothstep;

/** Half the side of the land, and the level ground at its heart (metres). */
export const LAND = { half: 1900, flat: 236 };

export type Crater = { x: number; z: number; r: number };
export function scatterCraters(body: OffWorld): Crater[] {
  const out: Crater[] = [];
  const n = body === 'moon' ? 120 : 30;
  for (let i = 0; i < n; i += 1) {
    const a = hash(i, 3) * Math.PI * 2;
    const r = 9 + hash(i, 11) ** 4 * 95;
    const d = LAND.flat + 34 + r * 1.4 + hash(i, 7) ** 1.3 * 1250;
    const c = { x: Math.cos(a) * d, z: Math.sin(a) * d, r };
    // Not one on top of another: each keeps its rim.
    if (out.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > (o.r + c.r) * 1.25)) out.push(c);
  }
  return out;
}

/** Height of the land: level under the colony, worn massifs on the horizon
 *  of the Moon, terraced mesas on that of Mars. */
export function landHeight(body: OffWorld, x: number, z: number, craters: readonly Crater[]): number {
  const r = Math.hypot(x, z);
  const rise = smooth(r, LAND.flat, LAND.flat + 260);
  const far = smooth(r, 430, 1150);
  let h = (fbm(x * 0.006 + 11, z * 0.006 + 5) - 0.42) * 26 * rise + (fbm(x * 0.035, z * 0.035) - 0.47) * 4 * rise;
  if (body === 'moon') {
    const massif = fbm(x * 0.0021 + 4, z * 0.0021 + 8, 5);
    // Slopes broken by scree and gullies, or they would read as cloth.
    const rough = fbm(x * 0.017 + 2, z * 0.017 + 6, 4) - 0.45;
    h += smooth(massif, 0.4, 0.82) * (300 + rough * 190) * far + rough * 16 * far;
  } else {
    const m = fbm(x * 0.0024 + 14, z * 0.0024 + 2, 5) + (fbm(x * 0.02, z * 0.02) - 0.47) * 0.09;
    // Strata: steep risers, gentle treads.
    const k = smooth(m, 0.44, 0.7) * 4;
    const step = Math.floor(k) + smooth(k - Math.floor(k), 0.58, 0.98);
    h += (step * 46 + k * 9) * far;
    // Dunes marching across the plain.
    h += Math.abs(Math.sin(x * 0.03 + z * 0.012 + fbm(x * 0.01, z * 0.01) * 7)) * 3.2 * rise * (1 - far * 0.8);
  }
  for (const c of craters) {
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 1.9) h += (d < 1 ? (d * d * 1.25 - 1.02) * 0.24 : 0.055 * (1 - smooth(d, 1, 1.9))) * c.r;
  }
  return h + (fbm(x * 0.08, z * 0.08) - 0.47) * 0.3 * (1 - rise);
}
