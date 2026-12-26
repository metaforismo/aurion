// What every part of the world renderer agrees on: scale, light and the few
// numbers that change every frame.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  float,
  fract,
  mix,
  normalize,
  positionWorld,
  pow,
  reflect,
  saturate,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  type ShaderNodeObject,
} from 'three/tsl';
import { randomFrom } from '@aurion/engine/genesis';

/** Radius of the sea, in scene units. A cell is about 8 units across. */
export const R = 100;
/** Height of the highest peaks above the sea, in scene units. */
export const RELIEF = 6.2;

/** Distance from the planet's centre of a point at `height` (0 sea, 1 peaks). */
export const radiusAt = (height: number) =>
  R + (height >= 0 ? 0.05 + height * RELIEF : height * 3.4);

export type N = ShaderNodeObject<THREE.Node>;

/** Uniforms shared by land, sea, sky, trees and buildings. */
export const world = {
  /** Towards the sun. */
  sun: uniform(new THREE.Vector3(1, 0.2, 0.3).normalize()),
  /** Seconds, for waves, clouds and lights. */
  time: uniform(0),
  /** -1 southern summer .. 1 northern summer. */
  season: uniform(0),
  /** Turns of the cloud layer since the start. */
  drift: uniform(0),
  /** 0 the plain world, 1 a lens is on: colours step back for the data. */
  lens: uniform(0),
  /** 1 while cells wear their nation's colour over the plain world (Atlas). */
  veil: uniform(0),
};

/** Tiling grey noise in two channels, for everything that must not look flat. */
let grainTexture: THREE.DataTexture | null = null;
export function grain(): THREE.DataTexture {
  if (grainTexture) return grainTexture;
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  const rnd = randomFrom(77);
  const layers = [8, 16, 32, 64].map((cells) => ({
    cells,
    v: Float32Array.from({ length: cells * cells * 2 }, () => rnd()),
  }));
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const out = [0, 0];
      let amp = 0.5;
      for (const { cells, v } of layers) {
        const fx = (x / S) * cells;
        const fy = (y / S) * cells;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const tx = smooth(fx - x0);
        const ty = smooth(fy - y0);
        for (let ch = 0; ch < 2; ch += 1) {
          const at = (i: number, j: number) =>
            v[(((j + cells) % cells) * cells + ((i + cells) % cells)) * 2 + ch]!;
          out[ch]! +=
            amp *
            ((at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) +
              (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty);
        }
        amp *= 0.5;
      }
      const i = (y * S + x) * 4;
      data[i] = Math.min(255, (out[0]! / 0.9375) * 255);
      data[i + 1] = Math.min(255, (out[1]! / 0.9375) * 255);
      data[i + 2] = Math.floor(rnd() * 256);
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  grainTexture = t;
  return t;
}

/** The grain wrapped round a point from three sides, so it never stretches. */
export function grainAt(p: N, n: N, scale: number): N {
  const w = n.abs().pow(4);
  const s = w.x.add(w.y).add(w.z);
  const tex = grain();
  const q = p.mul(scale);
  return texture(tex, vec2(q.y, q.z))
    .mul(w.x)
    .add(texture(tex, vec2(q.z, q.x)).mul(w.y))
    .add(texture(tex, vec2(q.x, q.y)).mul(w.z))
    .div(s) as N;
}

/** The slopes of the grain, for surfaces that must catch the light unevenly. */
let slopeTexture: THREE.DataTexture | null = null;
function slopes(): THREE.DataTexture {
  if (slopeTexture) return slopeTexture;
  const src = grain().image.data as Uint8Array;
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  const h = (x: number, y: number) => src[(((y + S) % S) * S + ((x + S) % S)) * 4]!;
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const i = (y * S + x) * 4;
      data[i] = Math.max(0, Math.min(255, 128 + (h(x + 1, y) - h(x - 1, y)) * 3.2));
      data[i + 1] = Math.max(0, Math.min(255, 128 + (h(x, y + 1) - h(x, y - 1)) * 3.2));
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  slopeTexture = t;
  return t;
}

/** How a surface tilts at a point: take it away from the normal. */
export function reliefAt(p: N, n: N, scale: number): N {
  const w = n.abs().pow(4);
  const s = w.x.add(w.y).add(w.z);
  const tex = slopes();
  const q = p.mul(scale);
  const a = texture(tex, vec2(q.y, q.z)).rg.sub(0.502);
  const b = texture(tex, vec2(q.z, q.x)).rg.sub(0.502);
  const c = texture(tex, vec2(q.x, q.y)).rg.sub(0.502);
  return vec3(
    b.y.mul(w.y).add(c.x.mul(w.z)),
    a.x.mul(w.x).add(c.y.mul(w.z)),
    a.y.mul(w.x).add(b.x.mul(w.y)),
  )
    .div(s)
    .mul(2) as unknown as N;
}

/** What a shiny surface sees: sky, a low bright horizon, drifting cloud, the
 *  ground below. Already dimmed by night and by looking straight at it. */
export function mirrored(normal: N, least = 0.12): N {
  const up = normalize(positionWorld) as N;
  const view = normalize(cameraPosition.sub(positionWorld)) as N;
  const r = reflect(view.negate(), normal) as N;
  const lift = r.dot(up);
  const s = up.dot(world.sun);
  const day = smoothstep(-0.12, 0.2, s);
  const ember = smoothstep(-0.2, 0.02, s).mul(smoothstep(0.32, 0.05, s));
  let sky = mix(vec3(0.74, 0.88, 1), vec3(0.2, 0.44, 0.86), smoothstep(0, 0.75, lift)) as N;
  const puff = texture(
    grain(),
    vec2(fract(r.x.mul(0.35).add(world.drift.mul(20))), r.z.mul(0.35)),
  ).r;
  sky = mix(sky, vec3(1), smoothstep(0.52, 0.72, puff).mul(0.6)) as N;
  sky = mix(sky, vec3(1, 0.62, 0.36), ember.mul(0.75)) as N;
  const land = vec3(0.16, 0.2, 0.17);
  const seen = mix(land, sky, smoothstep(-0.18, 0.06, lift));
  const edge = pow(saturate(float(1).sub(normal.dot(view))), 4);
  // The sun itself, small and hot.
  const sun = pow(saturate(r.dot(world.sun)), 420).mul(9);
  return seen
    .add(vec3(1, 0.9, 0.7).mul(sun))
    .mul(edge.mul(1 - least).add(least))
    .mul(day.mul(0.97).add(0.03)) as unknown as N;
}

/** 1 where the sun is up over a point of the globe, 0 at night, soft between. */
export function dayAt(up: N): N {
  return smoothstep(-0.12, 0.16, up.dot(world.sun)) as N;
}

export const rgb = (hex: number) => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};
