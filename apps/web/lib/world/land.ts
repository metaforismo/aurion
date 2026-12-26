// The land and the sea of a living planet.
//
// One fine icosphere, lifted by the same terrain the rules read, carries
// colour, climate and ash per vertex; the shader adds snow with the seasons,
// rock on slopes, grain, shore foam and the haze of distance. The mesh is
// cut in 80 patches so what is behind the horizon costs nothing.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  float,
  max,
  mix,
  normalLocal,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  saturate,
  sin,
  smoothstep,
  transformNormalToView,
  vec3,
  vertexColor,
} from 'three/tsl';
import { icosphere, type Planet } from '@aurion/engine/genesis';

import { makeGround, type Ground } from './ground';
import {
  R,
  RELIEF,
  dayAt,
  grainAt,
  mirrored,
  radiusAt,
  reliefAt,
  rgb,
  world,
  type N,
} from './shared';

const PATCH_LEVEL = 1; // 80 faces

/** Colours of the land, by warmth (rows) and rain (columns). */
const PALETTE = [
  // dry ............ wet
  ['#9d9c86', '#84937c', '#6c8a6c', '#5a7f63'], // cold
  ['#a59d63', '#88a055', '#5c9148', '#3f7d45'], // mild
  ['#c2a468', '#9aa558', '#619a45', '#338544'], // warm
  ['#d9b07a', '#b8a55c', '#6f9944', '#27763d'], // hot
].map((row) => row.map((h) => new THREE.Color(h)));

const SAND = new THREE.Color('#dcc592');
const ROCK = new THREE.Color('#8a7f74');
const HIGH_ROCK = new THREE.Color('#8f8b8c');

export function landColor(
  out: THREE.Color,
  height: number,
  warmth: number,
  rain: number,
  shore: number,
): THREE.Color {
  const r = Math.min(2.999, Math.max(0, warmth * 3.6 - 0.35));
  const c = Math.min(2.999, Math.max(0, (rain - 0.18) * 4.6));
  const r0 = Math.floor(r);
  const c0 = Math.floor(c);
  const a = PALETTE[r0]![c0]!;
  const b = PALETTE[r0]![Math.min(3, c0 + 1)]!;
  const d = PALETTE[Math.min(3, r0 + 1)]![c0]!;
  const e = PALETTE[Math.min(3, r0 + 1)]![Math.min(3, c0 + 1)]!;
  const u = c - c0;
  const v = r - r0;
  out.setRGB(
    (a.r * (1 - u) + b.r * u) * (1 - v) + (d.r * (1 - u) + e.r * u) * v,
    (a.g * (1 - u) + b.g * u) * (1 - v) + (d.g * (1 - u) + e.g * u) * v,
    (a.b * (1 - u) + b.b * u) * (1 - v) + (d.b * (1 - u) + e.b * u) * v,
  );
  if (shore > 0) out.lerp(SAND, shore * 0.85);
  if (height > 0.3) out.lerp(height > 0.5 ? HIGH_ROCK : ROCK, Math.min(1, (height - 0.3) * 4));
  return out;
}

export type Land = {
  group: THREE.Group;
  ground: Ground;
  /** Patches with their centres, for hiding what is over the horizon. */
  patches: { mesh: THREE.Mesh; center: THREE.Vector3; angle: number }[];
  /** Repaint the ash after the land has healed (one value per cell). */
  setAsh(perCell: Float32Array): void;
  /** Tint cells for a lens: rgb and strength per cell, or null to clear. */
  setLens(perCell: Float32Array | null): void;
  dispose(): void;
};

/** Haze between the eye and a point of the globe, for every material. */
export function hazeFactor(): N {
  const up = normalize(positionWorld);
  const view = normalize(cameraPosition.sub(positionWorld));
  const graze = pow(saturate(float(1).sub(up.dot(view))), 3.8);
  // Close by the air is clear; it thickens with the miles.
  const far = smoothstep(14, 150, cameraPosition.sub(positionWorld).length());
  return graze.mul(0.72).mul(far.mul(0.8).add(0.2)) as N;
}
export function hazeColor(): N {
  const up = normalize(positionWorld);
  const s = up.dot(world.sun);
  const day = mix(vec3(0.012, 0.018, 0.04), vec3(0.36, 0.6, 0.92), smoothstep(-0.1, 0.35, s));
  // Low sun: the limb turns copper before it goes dark.
  const ember = smoothstep(-0.22, 0.02, s).mul(smoothstep(0.3, 0.04, s));
  return mix(day, vec3(0.98, 0.46, 0.2), ember.mul(0.75)) as N;
}

export async function buildLand(
  planet: Planet,
  level: number,
  tick: (done: number) => Promise<void>,
): Promise<Land> {
  const { positions: unit, faces } = icosphere(level);
  const n = unit.length / 3;
  const pos = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  // height, warmth, rain, cell-ash are what the shader reasons about.
  const climate = new Float32Array(n * 4);
  const tint = new Float32Array(n * 4);
  const height = new Float32Array(n);
  const t = planet.terrain;
  const c = new THREE.Color();
  for (let i = 0; i < n; i += 1) {
    const x = unit[i * 3]!;
    const y = unit[i * 3 + 1]!;
    const z = unit[i * 3 + 2]!;
    const h = t.height(x, y, z);
    height[i] = h;
    const r = radiusAt(h);
    pos[i * 3] = x * r;
    pos[i * 3 + 1] = y * r;
    pos[i * 3 + 2] = z * r;
    const w = t.warmth(y, h, x, z);
    const rain = h > -0.05 ? t.rain(x, y, z, h) : 0.5;
    landColor(c, h, w, rain, h < 0.014 ? 1 - Math.max(0, h) / 0.014 : 0);
    color[i * 3] = c.r;
    color[i * 3 + 1] = c.g;
    color[i * 3 + 2] = c.b;
    climate[i * 4] = h;
    climate[i * 4 + 1] = w;
    climate[i * 4 + 2] = rain;
    climate[i * 4 + 3] = h > 0 ? t.ash(x, y, z) : 0;
    if (i % 16000 === 0) await tick(i / n);
  }

  const shared = new THREE.BufferGeometry();
  shared.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  shared.setIndex(new THREE.BufferAttribute(faces, 1));
  shared.computeVertexNormals();
  shared.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const climateAttr = new THREE.BufferAttribute(climate, 4);
  shared.setAttribute('climate', climateAttr);
  const lensAttr = new THREE.BufferAttribute(tint, 4);
  shared.setAttribute('lens', lensAttr);

  // Which cell each vertex belongs to, so rules can repaint the land.
  const cellOf = new Uint16Array(n);
  {
    const { grid } = planet;
    const centers = grid.centers;
    let at = 0;
    for (let i = 0; i < n; i += 1) {
      const x = unit[i * 3]!;
      const y = unit[i * 3 + 1]!;
      const z = unit[i * 3 + 2]!;
      const dot = (k: number) =>
        centers[k * 3]! * x + centers[k * 3 + 1]! * y + centers[k * 3 + 2]! * z;
      let best = dot(at);
      for (;;) {
        let next = at;
        for (const k of grid.neighbors[at]!) {
          const d = dot(k);
          if (d > best) {
            best = d;
            next = k;
          }
        }
        if (next === at) break;
        at = next;
      }
      cellOf[i] = at;
    }
  }
  const ashStart = Float32Array.from({ length: n }, (_, i) => climate[i * 4 + 3]!);

  const material = landMaterial(level > 6);
  const sea = seaMaterial(level > 6);
  const group = new THREE.Group();
  const patches: Land['patches'] = [];
  const per = faces.length / (20 * 4 ** PATCH_LEVEL);

  // The sea floats at its own level over the same grid.
  const seaPos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 1) seaPos[i] = unit[i]! * R;
  const seaGeo = new THREE.BufferGeometry();
  seaGeo.setAttribute('position', new THREE.BufferAttribute(seaPos, 3));
  seaGeo.setAttribute('normal', new THREE.BufferAttribute(unit, 3));
  seaGeo.setAttribute('climate', climateAttr);
  seaGeo.setAttribute('lens', lensAttr);

  for (let f = 0; f < faces.length; f += per) {
    const index = faces.subarray(f, f + per);
    const center = new THREE.Vector3();
    let wet = false;
    let dry = false;
    for (let k = 0; k < index.length; k += 1) {
      const v = index[k]!;
      center.x += unit[v * 3]!;
      center.y += unit[v * 3 + 1]!;
      center.z += unit[v * 3 + 2]!;
      if (height[v]! < 0.03) wet = true;
      if (height[v]! > -0.2) dry = true;
    }
    center.normalize();
    let angle = 0;
    for (let k = 0; k < index.length; k += 7) {
      const v = index[k]!;
      angle = Math.max(
        angle,
        Math.acos(
          Math.min(
            1,
            unit[v * 3]! * center.x + unit[v * 3 + 1]! * center.y + unit[v * 3 + 2]! * center.z,
          ),
        ),
      );
    }
    const cut = (source: THREE.BufferGeometry, mat: THREE.Material, isSea: boolean) => {
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(source.attributes))
        g.setAttribute(name, a as THREE.BufferAttribute);
      g.setIndex(new THREE.BufferAttribute(index, 1));
      g.boundingSphere = new THREE.Sphere(
        center.clone().multiplyScalar(R),
        R * Math.sin(angle + 0.05) + RELIEF,
      );
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = !isSea;
      mesh.castShadow = false;
      if (isSea) mesh.renderOrder = 1;
      group.add(mesh);
      patches.push({ mesh, center, angle });
    };
    if (dry) cut(shared, material, false);
    if (wet) cut(seaGeo, sea, true);
  }

  return {
    group,
    ground: makeGround(unit, pos, faces, level),
    patches,
    setAsh(perCell) {
      for (let i = 0; i < n; i += 1) {
        const start = planet.ash[cellOf[i]!]!;
        const now = perCell[cellOf[i]!]!;
        climate[i * 4 + 3] = start > 0.01 ? ashStart[i]! * (now / start) : 0;
      }
      climateAttr.needsUpdate = true;
    },
    setLens(perCell) {
      if (perCell) {
        for (let i = 0; i < n; i += 1) {
          const k = cellOf[i]! * 4;
          tint[i * 4] = perCell[k]!;
          tint[i * 4 + 1] = perCell[k + 1]!;
          tint[i * 4 + 2] = perCell[k + 2]!;
          tint[i * 4 + 3] = perCell[k + 3]!;
        }
      }
      lensAttr.needsUpdate = true;
    },
    dispose() {
      for (const p of patches) p.mesh.geometry.dispose();
      shared.dispose();
      seaGeo.dispose();
      material.dispose();
      sea.dispose();
    },
  };
}

/** Warmth of a place in the current season. */
export function seasonalWarmth(warmth: N, up: N): N {
  return warmth.add(world.season.mul(up.y).mul(0.24)) as N;
}

function landMaterial(fancy: boolean): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.94, metalness: 0 });
  const climate = attribute('climate', 'vec4') as unknown as N;
  const lens = attribute('lens', 'vec4') as unknown as N;
  const up = normalize(positionLocal) as N;
  const slope = saturate(float(1).sub(normalLocal.dot(up)).mul(5)) as N;
  const g = grainAt(positionLocal as N, up, 0.035);
  const fine = grainAt(positionLocal as N, up, 0.21);
  const tooth = grainAt(positionLocal as N, up, 0.85);

  let base = vertexColor().rgb as unknown as N;
  // Broad patches of light and dark, then a fine tooth.
  base = base
    .mul(mix(float(0.72), float(1.24), g.x))
    .mul(mix(float(0.84), float(1.14), fine.y))
    .mul(mix(float(0.86), float(1.12), tooth.x)) as N;
  const rock = mix(rgb(0x6f655c), rgb(0xa39a90), fine.x);
  base = mix(
    base,
    rock,
    smoothstep(0.34, 0.8, slope.add(fine.x.sub(0.5).mul(0.3))).mul(
      smoothstep(0.03, 0.09, climate.x),
    ),
  ) as N;

  // Heath, clover and dry grass in drifts, so no field of one colour.
  const drift = grainAt(positionLocal as N, up, 0.011);
  const green = smoothstep(0.02, 0.05, climate.x)
    .mul(smoothstep(0.3, 0.16, climate.x))
    .mul(smoothstep(0.3, 0.46, climate.z));
  base = mix(
    base,
    base.mul(vec3(0.66, 0.92, 0.74)),
    green.mul(smoothstep(0.46, 0.66, drift.x)).mul(0.9),
  ) as N;
  base = mix(
    base,
    base.mul(vec3(1.26, 1.12, 0.78)),
    green.mul(smoothstep(0.52, 0.7, drift.y)).mul(0.7),
  ) as N;
  base = mix(
    base,
    rgb(0xb8a0cc),
    green.mul(smoothstep(0.66, 0.74, fine.x.mul(0.55).add(drift.x.mul(0.5)))).mul(0.14),
  ) as N;

  // Deserts: pale sand seas, red stone and gravel plains, dunes in rows.
  const arid = smoothstep(0.34, 0.2, climate.z)
    .mul(smoothstep(0.008, 0.03, climate.x))
    .mul(smoothstep(0.34, 0.5, climate.y));
  const rust = smoothstep(0.5, 0.66, drift.x.mul(0.7).add(fine.y.mul(0.3)));
  const stony = smoothstep(0.52, 0.64, drift.y.mul(0.65).add(g.x.mul(0.35)));
  base = mix(base, rgb(0xb8643a).mul(fine.x.mul(0.5).add(0.72)), arid.mul(rust).mul(0.6)) as N;
  base = mix(base, rgb(0x7d6a56).mul(fine.y.mul(0.5).add(0.75)), arid.mul(stony).mul(0.6)) as N;
  const crest = sin(
    positionLocal.x.mul(1.9).add(positionLocal.y.mul(2.6)).add(g.y.mul(16)).add(drift.x.mul(22)),
  )
    .mul(0.5)
    .add(0.5);
  base = mix(
    base,
    rgb(0xf0d39a).mul(crest.mul(0.34).add(0.74)),
    arid.mul(float(1).sub(rust)).mul(float(1).sub(stony)).mul(0.62),
  ) as N;

  // Autumn and spring wash over the temperate belt.
  const warm = seasonalWarmth(climate.y as N, up);
  const turn = world.season.mul(up.y).negate();
  const temperate = smoothstep(0.24, 0.4, climate.y)
    .mul(smoothstep(0.76, 0.6, climate.y))
    .mul(smoothstep(0.3, 0.5, climate.z));
  base = mix(base, base.mul(vec3(1.35, 0.92, 0.55)), temperate.mul(saturate(turn.mul(1.6)))) as N;

  // Snow lies where it is cold now, first on the flat.
  const snow = smoothstep(0.235, 0.16, warm.add(g.x.sub(0.5).mul(0.12)).add(slope.mul(0.1)));
  base = mix(base, mix(rgb(0xdfe9f4), rgb(0xffffff), fine.x), snow) as N;

  // The ash of the Dark: violet-black, cracked, the cracks still faintly lit.
  const crack = smoothstep(0.075, 0.0, abs(grainAt(positionLocal as N, up, 0.09).y.sub(0.5)));
  const ash = smoothstep(0.12, 0.62, climate.w.add(g.y.sub(0.5).mul(0.35)));
  base = mix(
    base,
    mix(rgb(0x39323f), rgb(0x5a5058), fine.x).mul(float(1).sub(crack.mul(0.45))),
    ash,
  ) as N;

  // A lens lays its data over a quieter land.
  const grey = base.dot(vec3(0.3, 0.55, 0.15));
  base = mix(base, mix(vec3(grey).mul(0.5), lens.rgb, lens.a.mul(0.82)), world.lens) as N;

  // Whose land it is: a wash of the nation's colour that keeps the ground's own light.
  base = mix(
    base,
    lens.rgb.mul(grey.mul(1.5).add(0.1)).add(base.mul(0.12)),
    lens.a.mul(world.veil).mul(float(1).sub(world.lens)),
  ) as N;

  if (fancy) {
    // From close by: turf, stones and the small shadows between them.
    const near = smoothstep(62, 22, cameraPosition.sub(positionWorld).length());
    const turf = grainAt(positionLocal as N, up, 3.1);
    base = base.mul(
      mix(float(1), mix(float(0.66), float(1.3), turf.x), near.mul(float(1).sub(snow.mul(0.7)))),
    ) as N;
    const broad = reliefAt(positionLocal as N, up, 0.21);
    const small = reliefAt(positionLocal as N, up, 0.85);
    const tiny = reliefAt(positionLocal as N, up, 3.1);
    const rough = slope.mul(1.1).add(0.42).add(ash.mul(0.4)).sub(snow.mul(0.25));
    const tilt = broad
      .mul(0.75)
      .add(small.mul(0.55))
      .add(tiny.mul(near).mul(0.5))
      .mul(rough) as unknown as N;
    m.normalNode = transformNormalToView(normalize((normalLocal as N).sub(tilt)));
  }
  m.colorNode = base.mul(cloudShade(up));
  const pulse = sin(world.time.mul(0.7).add(g.x.mul(30)))
    .mul(0.5)
    .add(0.5);
  m.emissiveNode = rgb(0xff7a3c).mul(
    crack
      .mul(ash)
      .mul(float(1).sub(dayAt(up)))
      .mul(pulse.mul(0.35).add(0.12)),
  );
  m.roughnessNode = mix(float(0.95), float(0.62), snow);
  return m;
}

/** Set by the sky once its clouds exist; plain light until then. */
let shade: ((up: N) => N) | null = null;
export function setCloudShade(fn: ((up: N) => N) | null): void {
  shade = fn;
}
function cloudShade(up: N): N {
  return shade ? shade(up) : (float(1) as unknown as N);
}

function seaMaterial(fancy: boolean): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, metalness: 0 });
  const climate = attribute('climate', 'vec4') as unknown as N;
  const lens = attribute('lens', 'vec4') as unknown as N;
  const up = normalize(positionLocal) as N;
  const depth = saturate(climate.x.negate()) as N;
  const slow = grainAt(
    positionLocal.add(vec3(world.time.mul(0.22), world.time.mul(0.1), 0)) as N,
    up,
    0.05,
  );
  const quick = grainAt(
    positionLocal.sub(vec3(world.time.mul(0.3), 0, world.time.mul(0.24))) as N,
    up,
    0.13,
  );

  const shallow = rgb(0x3fc0b4);
  const middle = rgb(0x1a7fa6);
  const deep = rgb(0x0b3a66);
  let c = mix(shallow, middle, smoothstep(0.0, 0.16, depth)) as N;
  c = mix(c, deep, smoothstep(0.12, 0.72, depth.add(slow.x.sub(0.5).mul(0.2)))) as N;
  c = c.mul(mix(float(0.88), float(1.14), quick.x)) as N;
  // Foam: two lines breathing along the shore.
  const wave = sin(depth.mul(150).sub(world.time.mul(0.9)).add(slow.y.mul(9)));
  const foam = smoothstep(0.55, 1, wave)
    .mul(smoothstep(0.055, 0.004, depth))
    .mul(smoothstep(0.32, 0.62, quick.y));
  c = mix(c, vec3(0.93, 0.98, 1), foam.mul(0.75)) as N;
  // Pack ice towards the poles, breaking up in summer.
  const warm = seasonalWarmth(climate.y as N, up);
  const floes = smoothstep(
    0.1,
    0.03,
    warm.add(
      grainAt(positionLocal as N, up, 0.075)
        .x.sub(0.5)
        .mul(0.2),
    ),
  );
  c = mix(c, rgb(0xe8f2f8), floes) as N;
  c = mix(c, mix(vec3(0.02, 0.04, 0.07), lens.rgb, lens.a.mul(0.6)), world.lens.mul(0.8)) as N;

  m.colorNode = c.mul(cloudShade(up));
  m.opacityNode = max(smoothstep(-0.012, 0.03, climate.x.negate()), floes);
  m.roughnessNode = mix(float(0.3).add(quick.y.mul(0.2)), float(0.8), max(floes, foam));
  if (!fancy) {
    // Ripples: tilt the normal by the noise's difference.
    const tilt = vec3(quick.x.sub(0.5), slow.y.sub(0.5), quick.y.sub(0.5)).mul(0.22);
    m.normalNode = transformNormalToView(normalize((normalLocal as N).add(tilt)));
    return m;
  }
  // Swell, waves and ripples, each going its own way.
  const t = world.time;
  const calm = float(1).sub(floes);
  const swell = reliefAt(positionLocal.add(vec3(t.mul(0.2), 0, t.mul(0.12))) as N, up, 0.07);
  const waves = reliefAt(positionLocal.sub(vec3(t.mul(0.16), t.mul(0.1), 0)) as N, up, 0.31);
  const ripples = reliefAt(positionLocal.add(vec3(0, t.mul(0.12), t.mul(0.15))) as N, up, 1.3);
  const lift = swell.mul(0.16).add(waves.mul(0.2)).add(ripples.mul(0.16)).mul(calm);
  const face = normalize((normalLocal as N).sub(lift)) as N;
  m.normalNode = transformNormalToView(face);
  m.roughnessNode = mix(float(0.24), float(0.85), max(floes, foam));
  // Light nets on the sand where the water is thin.
  const net = smoothstep(0.09, 0, abs(waves.x.add(ripples.z.mul(0.5))));
  const thin = smoothstep(0.07, 0.01, depth).mul(smoothstep(0, 0.006, depth));
  m.colorNode = c
    .add(vec3(0.5, 0.75, 0.6).mul(net).mul(thin).mul(0.35))
    .mul(cloudShade(up)) as unknown as THREE.Node;
  m.emissiveNode = mirrored(face, 0.03)
    .mul(0.5)
    .mul(calm)
    .mul(float(1).sub(foam))
    .mul(float(1).sub(world.lens.mul(0.8))) as unknown as THREE.Node;
  return m;
}
