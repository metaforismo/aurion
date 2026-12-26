// The sky over the capital: deep blue overhead, pale at the horizon, drifting
// cumulus with lit tops and grey bellies, gold at dusk and ink at night. The
// haze that swallows the distance is the same colour as the sky's own edge,
// so the land has no end.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  Fn,
  dot,
  float,
  mix,
  mx_fractal_noise_float,
  normalize,
  positionLocal,
  pow,
  saturate,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';

import type { N } from '../world/shared';

import { night } from './night';

/** The colour the distance fades to by day. */
export const HAZE = new THREE.Color(0.47, 0.68, 0.88);

export type EarthSky = {
  dome: THREE.Mesh;
  /** Where the sun is, how golden the light, and seconds gone by. */
  sun: { value: THREE.Vector3 };
  gold: { value: number };
  time: { value: number };
};

export function earthSky(software: boolean): EarthSky {
  const sun = uniform(new THREE.Vector3(0, 1, 0));
  const gold = uniform(0);
  const time = uniform(0);
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
  const dir = normalize(positionLocal) as unknown as N;
  mat.colorNode = Fn(() => {
    const climb = saturate(dir.y) as unknown as N;
    const near = saturate(dot(dir, sun)) as unknown as N;
    const day = float(1).sub(night) as unknown as N;
    const edge = mix(vec3(HAZE.r, HAZE.g, HAZE.b), vec3(1, 0.62, 0.36), gold.mul(near.mul(0.6).add(0.35))) as unknown as N;
    let c = mix(edge, vec3(0.14, 0.4, 0.8), smoothstep(0, 0.32, climb)) as unknown as N;
    c = mix(c, vec3(0.08, 0.27, 0.66), smoothstep(0.35, 1, climb)) as unknown as N;
    c = c.add(vec3(1, 0.86, 0.62).mul(pow(near, 9)).mul(0.24)) as unknown as N;
    c = c.add(vec3(6, 5.6, 4.8).mul(smoothstep(0.99955, 0.99975, near))) as unknown as N;
    // Clouds on a flat ceiling, thinning out towards the horizon. A second
    // reading a step nearer the sun tells their lit side from their shade.
    const at = dir.xz.div(dir.y.add(0.09)).mul(0.42).add(vec2(time.mul(0.0028), 0)) as unknown as N;
    const oct = software ? 3 : 5;
    const thick = mx_fractal_noise_float(at, oct) as unknown as N;
    const lee = mx_fractal_noise_float(at.add(sun.xz.mul(0.13)), software ? 2 : 4) as unknown as N;
    const cover = smoothstep(-0.04, 0.24, thick).mul(smoothstep(0.015, 0.14, climb)) as unknown as N;
    const lit = saturate(thick.sub(lee).mul(2).add(0.62)) as unknown as N;
    const top = mix(vec3(1.02, 1, 0.97), vec3(1.05, 0.68, 0.46), gold) as unknown as N;
    const cloud = mix(vec3(0.6, 0.7, 0.82), top, lit) as unknown as N;
    c = mix(c, cloud, cover.mul(0.9)) as unknown as N;
    const dark = mix(vec3(0.03, 0.05, 0.095), vec3(0.008, 0.014, 0.036), smoothstep(0, 0.5, climb)).add(cover.mul(vec3(0.02, 0.026, 0.04)));
    return mix(dark, c, day);
  })();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5200, 48, 32), mat);
  dome.renderOrder = -2;
  dome.frustumCulled = false;
  return { dome, sun, gold, time };
}
