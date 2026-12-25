// Day and night over the capital. One number, 0 at midday and 1 at night,
// is shared by every material that changes after dark: windows, street
// lamps, headlights. The renderer moves it, together with the sun and sky.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { floor, hash, mix, positionWorld, smoothstep, step, texture, uniform, uv, vec3, vertexColor } from 'three/tsl';

/** 0 by day, 1 by night. */
export const night = uniform(0);

/**
 * Light from the windows of a facade: `panes` marks the glass of one tile of
 * `bays` × `floors`. Which rooms are lit, and how warmly, is drawn per
 * window and per building, so a repeated tile never repeats its lights.
 */
export function litWindows(panes: THREE.Texture, bays: number, floors: number, share: number) {
  const cell = floor(uv().x.mul(bays)).add(floor(uv().y.mul(floors)).mul(131));
  // Buildings stand on plots about 45 m apart.
  const plot = floor(positionWorld.x.div(45)).mul(37).add(floor(positionWorld.z.div(45)).mul(1009));
  const pick = hash(cell.add(plot).add(50000));
  const tone = hash(cell.mul(3).add(plot).add(90000));
  const on = step(pick, share);
  const colour = mix(vec3(1.0, 0.66, 0.34), vec3(0.82, 0.9, 1.0), smoothstep(0.55, 0.95, tone));
  return texture(panes).r.mul(on).mul(tone.mul(0.6).add(0.5)).mul(colour).mul(night.mul(1.15));
}

/** Pools of lamplight: additive, brightest at the centre, gone by day. */
export function lampPoolMaterial(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const d = uv().sub(0.5).length().mul(2);
  const fall = smoothstep(1, 0, d);
  m.colorNode = vec3(1.0, 0.74, 0.42).mul(fall.mul(fall)).mul(night.mul(0.55));
  return m;
}

/** A lamp's own bulb: dull glass by day, bright after dark. */
export function bulbMaterial(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial();
  m.colorNode = mix(vec3(0.62, 0.62, 0.58), vec3(1.6, 1.3, 0.85), night);
  return m;
}

/**
 * Headlight beams on the road and the red of the tail lights. The geometry
 * carries the colour; along u the light runs from the car (0) outwards (1).
 */
export function beamMaterial(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const across = uv().y.sub(0.5).abs().mul(2);
  const along = smoothstep(1, 0.05, uv().x);
  m.colorNode = vertexColor().rgb.mul(along.mul(smoothstep(1, 0, across))).mul(night);
  return m;
}
