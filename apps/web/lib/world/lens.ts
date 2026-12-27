// Colours a lens lays over each cell.
import { ownerOf, type Planet, type World } from '@aurion/engine/genesis';
import * as THREE from 'three/webgpu';

import { NATION_COLORS } from './settle';
import type { LensId } from './store';

const ramp = (stops: string[]) => {
  const cs = stops.map((s) => new THREE.Color(s));
  return (t: number): THREE.Color => {
    const x = Math.max(0, Math.min(0.9999, t)) * (cs.length - 1);
    const i = Math.floor(x);
    return cs[i]!.clone().lerp(cs[i + 1]!, x - i);
  };
};
const RAMPS = {
  light: ramp(['#141a2e', '#5a3d2a', '#d08a3a', '#ffe2a0']),
  water: ramp(['#3a2c22', '#6d6a35', '#58a04a', '#a4e07a']),
  riches: ramp(['#1c2130', '#5b4560', '#c0664a', '#ffc27a']),
  wind: ramp(['#1a2436', '#2f6a8a', '#7fc7c9', '#f6f0c8']),
};

export function lensData(id: LensId, world: World, planet: Planet): Float32Array | null {
  if (id === 'none') return null;
  const n = planet.grid.count;
  const out = new Float32Array(n * 4);
  const put = (c: number, color: THREE.Color, a: number) =>
    out.set([color.r, color.g, color.b, a], c * 4);
  if (id === 'powers') {
    const tints = NATION_COLORS.map((c) => new THREE.Color(c));
    for (let c = 0; c < n; c += 1) {
      const o = ownerOf(world, planet, c);
      if (o >= 0) put(c, tints[o]!, 0.85);
    }
  } else if (id === 'light') {
    const glow = new Float32Array(n);
    for (const d of world.districts) {
      if (d.built < 1) continue;
      const v = (0.35 + d.growth * 0.65) * d.power;
      glow[d.cell] = Math.max(glow[d.cell]!, v);
      for (const k of planet.grid.neighbors[d.cell]!) glow[k] = Math.max(glow[k]!, v * 0.45);
    }
    for (let c = 0; c < n; c += 1) put(c, RAMPS.light(glow[c]!), 0.9);
  } else if (id !== 'ways') {
    for (let c = 0; c < n; c += 1) {
      if (planet.height[c]! < 0) continue;
      const v =
        id === 'water'
          ? planet.fertile[c]! * (1 - planet.ash[c]! * (1 - (world.healed[c] ?? 0)))
          : id === 'riches'
            ? planet.ore[c]!
            : Math.max(planet.wind[c]!, planet.sun[c]!);
      put(c, RAMPS[id](v), 0.92);
    }
  }
  return out;
}
