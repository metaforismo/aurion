// Districts on the globe: each one laid out from its cell like a small town
// plan — streets, blocks, yards, fields — and filled in as it grows. The
// same handful of models, instanced, wear the colours of their nation.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  float,
  fract,
  max,
  min,
  mix,
  normalWorld,
  normalize,
  positionWorld,
  saturate,
  sin,
  smoothstep,
  step,
  uv,
  vec2,
  vec3,
  vertexColor,
  floor,
  fwidth,
} from 'three/tsl';
import {
  cellRandom,
  type District,
  type DistrictKind,
  type Planet,
  type World,
} from '@aurion/engine/genesis';

import {
  FABRIC,
  ROLE,
  blades,
  crane,
  fabric,
  landmark,
  rocket,
  ruin,
  turbines,
  type Fabric,
} from './architecture';
import type { Ground } from './ground';
import { R, dayAt, grainAt, mirrored, rgb, world as uniforms, type N } from './shared';

const Y = new THREE.Vector3(0, 1, 0);

type Style = { walls: string[]; roofs: string[] };
/** How each nation builds. */
export const STYLES: readonly Style[] = [
  {
    walls: ['#f3ecdd', '#e9dfcc', '#f7f3ea', '#e2d3ba'],
    roofs: ['#3f9c8d', '#2f8478', '#58ad9b', '#c99a4c'],
  },
  {
    walls: ['#f2f6f8', '#dde8ef', '#cfdde8', '#f7f3ea'],
    roofs: ['#3b6da0', '#4f83b4', '#2f5680', '#6fa0c4'],
  },
  {
    walls: ['#ecd3a8', '#dfbf90', '#f0dfc0', '#d3a878'],
    roofs: ['#c96f42', '#b45a36', '#dc8f58', '#e7b56a'],
  },
  {
    walls: ['#c79f7d', '#d8b797', '#ece2d3', '#b98d6c'],
    roofs: ['#a33d35', '#7f302d', '#4c5a66', '#b9574a'],
  },
];
export const NATION_COLORS = ['#f0bf62', '#5aa4e0', '#e8824a', '#c65a6a'] as const;
const styles = STYLES.map((s) => ({
  walls: s.walls.map((c) => new THREE.Color(c)),
  roofs: s.roofs.map((c) => new THREE.Color(c)),
}));

type Place = {
  what: Fabric;
  x: number;
  z: number;
  turn: number;
  size: number;
  tall: number;
  order: number;
};

/** The plan of a district: where its buildings go and in what order they rise. */
function plan(kind: DistrictKind, level: number, cell: number): { places: Place[]; reach: number } {
  const rnd = (k: number) => cellRandom(cell, k, 401);
  const places: Place[] = [];
  const turn = rnd(1) * Math.PI;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const put = (
    what: Fabric,
    u: number,
    v: number,
    t: number,
    size: number,
    order: number,
    tall = 1,
  ) =>
    places.push({ what, x: u * c - v * s, z: u * s + v * c, turn: -turn + t, size, tall, order });
  let k = 10;
  const next = () => rnd((k += 1));

  if (kind === 'city') {
    const reach = [0, 2.75, 3.35, 3.95][level]!;
    const pitch = 0.43;
    const n = Math.ceil(reach / pitch);
    for (let i = -n; i <= n; i += 1) {
      for (let j = -n; j <= n; j += 1) {
        // Every fourth row is an avenue, every third a street.
        if ((i + 40) % 4 === 0 || (j + 40) % 5 === 0) continue;
        const u = i * pitch + (next() - 0.5) * 0.07;
        const v = j * pitch + (next() - 0.5) * 0.07;
        const r = Math.hypot(u, v);
        const edge = reach * (0.8 + next() * 0.3);
        if (r < 1.12 || r > edge) continue;
        const t = r / reach;
        if (next() < 0.06 + t * 0.12) {
          put('garden', u, v, next() * 6, 0.9 + next() * 0.3, t * 0.6);
          continue;
        }
        const pick = next();
        const heart = level * 0.13 + 0.16;
        let what: Fabric;
        if (t < heart && level > 1)
          what =
            pick < 0.24
              ? 'tower'
              : pick < 0.46
                ? 'prism'
                : pick < 0.62
                  ? 'terrace'
                  : pick < 0.72
                    ? 'spire'
                    : pick < 0.88
                      ? 'slab'
                      : 'court';
        else if (t < heart + 0.3)
          what =
            pick < 0.26
              ? 'block'
              : pick < 0.44
                ? 'slab'
                : pick < 0.64
                  ? 'court'
                  : pick < 0.86
                    ? 'row'
                    : level > 1
                      ? 'terrace'
                      : 'hall';
        else what = pick < 0.34 ? 'row' : pick < 0.72 ? 'house' : 'cottage';
        const quarter = Math.floor(next() * 4) * (Math.PI / 2);
        const tall =
          what === 'tower' ||
          what === 'spire' ||
          what === 'block' ||
          what === 'prism' ||
          what === 'slab'
            ? 0.72 + next() * 0.75 * (1.2 - t) + (level - 1) * 0.2
            : 0.9 + next() * 0.25;
        put(
          what,
          u,
          v,
          quarter,
          what === 'court' ? 0.92 : 1.06,
          Math.min(0.98, (t * 0.85 + next() * 0.16) ** 1.5),
          tall,
        );
      }
    }
    return { places, reach };
  }

  const reach = 2.4 + level * 0.42;
  const side = next() * Math.PI * 2;
  /**
   * Fill the blocks between the lanes, slot by slot: workshops round the
   * landmark, the workers' streets together on one side.
   */
  const blocks = (what: readonly Fabric[], clear: number, density: number, homes: number) => {
    const wide = 1.72;
    const deep = 2.15;
    for (let i = -3; i < 3; i += 1)
      for (let j = -2; j < 2; j += 1)
        for (let a = 0; a < 2; a += 1)
          for (let b = 0; b < 4; b += 1) {
            const u = i * wide + 0.53 + a * 0.66;
            const v = j * deep + 0.44 + b * 0.425;
            const r = Math.hypot(u, v);
            const edge = reach * (0.84 + next() * 0.22);
            const chance = next();
            const pick = next();
            const jitter = next() - 0.5;
            if (r < clear + 0.3 || r > edge) continue;
            const order = Math.min(0.97, ((r / reach) * 0.8 + next() * 0.18) ** 1.4);
            const from = Math.abs(((Math.atan2(v, u) - side + 9.42) % 6.28) - 3.14);
            if (from < homes && r > reach * 0.46) {
              const back = b % 2 ? Math.PI : 0;
              if (pick < 0.12) put('garden', u, v, pick * 40, 0.95, order);
              else if (pick < 0.5) put('row', u, v, back, 1.05, order);
              else
                for (const s of [-1, 1])
                  put(
                    pick < 0.78 ? 'house' : 'cottage',
                    u + s * 0.16,
                    v + jitter * 0.05,
                    back,
                    1.05,
                    order,
                  );
              continue;
            }
            if (chance > density) {
              if (chance > 0.93) put('garden', u, v, pick * 6, 0.9 + pick * 0.2, order);
              continue;
            }
            const kindOf = what[Math.floor(pick * what.length)]!;
            const small = kindOf === 'silo' || kindOf === 'tank' || kindOf === 'garden';
            if (small)
              for (const s of [-1, 1])
                put(kindOf, u + s * 0.17, v, pick * 6, kindOf === 'tank' ? 0.92 : 1, order);
            else
              put(
                kindOf,
                u,
                v + jitter * 0.03,
                b % 2 ? Math.PI : 0,
                1.02,
                order,
                kindOf === 'block' ? 0.8 + jitter * 0.6 : 1,
              );
          }
  };
  const ring = (n: number, what: readonly Fabric[], r0: number, r1: number, size = 1.1) => {
    for (let i = 0; i < n; i += 1) {
      const a = side + 1 + ((i + next() * 0.5) / n) * 4.4;
      const r = r0 + next() * (r1 - r0);
      // Aligned to the plan, as built things are.
      put(
        what[Math.floor(next() * what.length)]!,
        Math.cos(a) * r,
        Math.sin(a) * r,
        Math.floor(next() * 4) * (Math.PI / 2),
        size,
        0.1 + (i / n) * 0.85,
      );
    }
  };
  const more = level * 0.05;
  if (kind === 'farm')
    ring(7 + level * 5, ['silo', 'glasshouse', 'hall', 'house', 'cottage'], 1.5, reach, 1.05);
  else if (kind === 'forge')
    blocks(['shed', 'depot', 'pipes', 'stack', 'tank', 'crates', 'shed'], 0.98, 0.76 + more, 0.75);
  else if (kind === 'works')
    blocks(['depot', 'shed', 'crates', 'labs', 'depot', 'block', 'pipes'], 1.02, 0.76 + more, 0.8);
  else if (kind === 'mine')
    blocks(['shed', 'depot', 'crates', 'pipes', 'silo'], 1.2, 0.34 + more, 0.6);
  else if (kind === 'campus')
    blocks(['court', 'labs', 'row', 'labs', 'garden', 'block', 'court'], 0.95, 0.8 + more, 0.6);
  else if (kind === 'clinic')
    blocks(['court', 'row', 'garden', 'labs', 'court'], 1.05, 0.66 + more, 1.1);
  else if (kind === 'spring') blocks(['tank', 'pipes', 'garden', 'shed'], 1.3, 0.24 + more, 0.3);
  else if (kind === 'reactor')
    blocks(['pipes', 'tank', 'hall', 'depot', 'block'], 1.2, 0.52 + more, 0.45);
  else if (kind === 'harbor')
    blocks(['crates', 'depot', 'crates', 'hall', 'silo', 'depot'], 1.0, 0.82 + more, 0.6);
  else if (kind === 'spaceport')
    blocks(['hall', 'depot', 'tank', 'labs', 'block', 'pipes'], 1.35, 0.62 + more, 0.45);
  else if (kind === 'bastion')
    blocks(['row', 'hall', 'block', 'depot', 'crates'], 1.2, 0.6 + more, 0.5);
  else if (kind === 'grove') blocks(['garden', 'garden', 'garden', 'house'], 0.9, 0.3, 0.12);
  else if (kind === 'solar' || kind === 'wind')
    ring(5, ['house', 'depot', 'cottage'], reach * 0.8, reach, 1);
  return { places, reach };
}

/** Colour, windows and night for every building. */
function buildingMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0.02 });
  const role = attribute('role', 'float') as unknown as N;
  const wall = attribute('iWall', 'vec4') as unknown as N;
  const roof = attribute('iRoof', 'vec4') as unknown as N;
  const is = (v: number) => float(1).sub(step(0.5, role.sub(v).abs())) as unknown as N;
  const isWall = is(ROLE.wall);
  const isRoof = is(ROLE.roof);
  const isLight = is(ROLE.light);
  const isWater = is(ROLE.water);
  const isGlass = is(ROLE.glass);
  const up = normalize(positionWorld) as N;
  const night = float(1).sub(dayAt(up)) as unknown as N;
  const lit = wall.w;
  const base = vertexColor().rgb as unknown as N;

  // Every facade is drawn from its bays and floors (`uv`), and turns into its
  // own average once they are too small to see, so far towns do not flicker.
  const at = uv() as unknown as N;
  const cell = floor(at) as unknown as N;
  const f = fract(at) as unknown as N;
  const blur = max(fwidth(at.x), fwidth(at.y)).clamp(0.004, 1) as unknown as N;
  const seen = smoothstep(0.75, 0.3, blur) as unknown as N;
  const side = step(-1, at.y).mul(max(isWall, isGlass)) as unknown as N;
  const hash = fract(
    sin(cell.x.mul(12.9898).add(cell.y.mul(78.233)).add(roof.w.mul(437.1))).mul(43758.5453),
  ) as unknown as N;
  const own = fract(roof.w.mul(91.7)) as unknown as N;
  const node = (v: N | number) => (typeof v === 'number' ? float(v) : v) as N;
  const band = (v: N, lo: N | number, hi: N | number) =>
    smoothstep(node(lo).sub(blur), node(lo).add(blur), v).mul(
      smoothstep(node(hi).add(blur), node(hi).sub(blur), v),
    ) as unknown as N;
  // Homes have small windows with shutters; the rest builds in one of three
  // manners: punched openings, long strips, tall bays.
  const home = step(150, at.x) as unknown as N;
  const strip = step(0.66, own).mul(float(1).sub(home)) as unknown as N;
  const tallBay = step(0.33, own).mul(step(own, 0.66)).mul(float(1).sub(home)) as unknown as N;
  const half = float(0.25)
    .add(strip.mul(0.22))
    .sub(tallBay.mul(0.05))
    .sub(home.mul(0.07))
    .add(isGlass.mul(0.2)) as unknown as N;
  const sill = float(0.3).sub(tallBay.mul(0.14)).sub(isGlass.mul(0.2)).add(home.mul(0.06)) as N;
  const head = float(0.78).add(tallBay.mul(0.08)).add(isGlass.mul(0.18)) as unknown as N;
  const pane = band(f.x, float(0.5).sub(half) as N, float(0.5).add(half) as N)
    .mul(band(f.y, sill, head))
    .mul(side) as unknown as N;
  const frame = band(f.x, float(0.44).sub(half) as N, float(0.56).add(half) as N)
    .mul(band(f.y, sill.sub(0.07) as N, head.add(0.06) as N))
    .mul(side)
    .mul(float(1).sub(pane)) as unknown as N;
  // The street floor of the bigger buildings: shop windows under awnings.
  const street = step(at.y, 1)
    .mul(side)
    .mul(float(1).sub(home))
    .mul(float(1).sub(isGlass)) as unknown as N;
  const shop = band(f.x, 0.07, 0.93)
    .mul(band(f.y, 0.08, 0.66))
    .mul(street) as unknown as N;
  const awning = band(f.x, 0.03, 0.97)
    .mul(band(f.y, 0.68, 0.88))
    .mul(street)
    .mul(step(0.45, hash)) as unknown as N;
  const average = half.mul(2).mul(head.sub(sill)).mul(side) as unknown as N;
  const open = mix(average, mix(pane, shop, street), seen) as unknown as N;
  const awake = step(hash, 0.62).mul(lit);

  const slab = smoothstep(0.075, 0.02, f.y).mul(side).mul(seen).mul(float(1).sub(isGlass));
  let c = mix(base, wall.rgb, isWall) as N;
  c = mix(c, roof.rgb, isRoof) as N;
  // Pitched roofs are laid in courses of tiles; flat ones keep their gravel.
  const lean = normalWorld.dot(up) as unknown as N;
  const pitched = step(0.2, lean).mul(step(lean, 0.93)).mul(isRoof);
  const height = positionWorld.length().mul(46);
  const course = fract(height).sub(0.5).abs().mul(2);
  const tiles = mix(
    float(1),
    mix(float(0.72), float(1.1), course),
    smoothstep(0.7, 0.25, fwidth(height)),
  );
  c = c.mul(mix(float(1), tiles, pitched)) as N;
  // Weather, and the shade that gathers at the foot of a wall.
  const grime = grainAt(positionWorld as unknown as N, up, 0.6);
  const gravel = grainAt(positionWorld as unknown as N, up, 3.4);
  c = c
    .mul(mix(float(0.86), float(1.08), grime.x))
    .mul(mix(float(0.9), float(1.08), gravel.y)) as N;
  const foot = smoothstep(0, 1.6, at.y).mul(0.34).add(0.66);
  c = c.mul(mix(float(1), foot, side.mul(float(1).sub(isGlass)))) as N;
  c = mix(c, c.mul(0.66), slab) as N;
  c = mix(c, mix(c.mul(1.16), rgb(0x3e4a52), step(0.5, own).mul(0.6)), frame.mul(seen)) as N;
  // Shutters beside the windows of homes, in the colour of the roof.
  const shutter = band(f.x, 0.17, 0.83)
    .mul(band(f.y, sill, head))
    .mul(float(1).sub(pane))
    .mul(home)
    .mul(side)
    .mul(seen);
  c = mix(c, roof.rgb.mul(0.8), shutter) as N;
  c = mix(
    c,
    mix(roof.rgb, vec3(0.93, 0.9, 0.84), step(0.5, fract(f.x.mul(4)))),
    awning.mul(seen),
  ) as N;
  // Glass is dark and cool; what it shows is the sky (see below).
  const glass = mix(rgb(0x1d2c3a), rgb(0x2d5a70), max(isGlass, hash.mul(0.6)));
  c = mix(c, glass, open.mul(mix(float(0.92), float(1), isGlass))) as N;
  c = mix(c, rgb(0x2f9fb4), isWater) as N;
  // Winter whitens the roofs with the woods.
  const flat = smoothstep(0.25, 0.75, lean);
  const cold = smoothstep(0.84, 0.94, up.y.abs().sub(uniforms.season.mul(up.y).mul(0.13)));
  c = mix(c, rgb(0xf4f8fc), flat.mul(cold).mul(0.9)) as N;
  m.colorNode = c;
  // Rooms differ: lamp or screen, curtain half drawn, brighter by the ceiling.
  const glow = mix(rgb(0xff8a26), rgb(0xffcf8a), hash);
  const room = mix(float(1), smoothstep(0.1, 0.8, f.y).mul(0.7).add(0.5), seen);
  const lamps = glow
    .mul(open)
    .mul(mix(float(0.62), awake, seen))
    .mul(lit)
    .mul(room)
    .mul(night);
  const beacon = base.mul(isLight).mul(night.mul(2.4).add(0.18)).mul(lit.mul(0.92).add(0.08));
  const shine = mirrored(normalWorld as unknown as N, 0.2)
    .mul(max(open.mul(mix(float(0.75), float(1), isGlass)), isWater.mul(0.6)))
    .mul(mix(float(1), float(0.72).add(hash.mul(0.4)), seen));
  m.emissiveNode = lamps
    .mul(1.35)
    .add(beacon)
    .add(shine.mul(0.62))
    .mul(float(1).sub(uniforms.lens.mul(0.6)));
  m.roughnessNode = mix(mix(float(0.86), float(0.62), isRoof), float(0.16), max(open, isWater));
  return m;
}

const GROUND = { paving: 0, field: 1, soil: 2, park: 3, yard: 4 } as const;
const groundOf = (k: DistrictKind): number =>
  k === 'city' || k === 'campus' || k === 'clinic' || k === 'spaceport' || k === 'bastion'
    ? GROUND.paving
    : k === 'farm'
      ? GROUND.field
      : k === 'mine'
        ? GROUND.soil
        : k === 'grove' || k === 'wind' || k === 'spring'
          ? GROUND.park
          : GROUND.yard;

/** What lies between the buildings: streets, fields, yards, lawns. */
function groundMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    roughness: 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  });
  const plot = attribute('plot', 'vec4') as unknown as N; // x, z, reach, ground kind
  const state = attribute('state', 'vec4') as unknown as N; // growth, lit, built, seed
  const up = normalize(positionWorld) as N;
  const night = float(1).sub(dayAt(up));
  const is = (v: number) => float(1).sub(step(0.5, plot.w.sub(v).abs())) as unknown as N;
  const g = grainAt(positionWorld as unknown as N, up, 0.3);
  const fine = grainAt(positionWorld as unknown as N, up, 1.1);
  const p = vec2(plot.x, plot.y) as unknown as N;
  const r = p.length().div(plot.z) as unknown as N;
  const grown = min(1, state.x.mul(0.75).add(0.3)) as unknown as N;
  const spread = smoothstep(grown, grown.sub(0.24), r.add(g.x.sub(0.5).mul(0.42)));

  // Streets of a town: blocks of warm stone between darker lanes.
  const pitch = 0.43;
  const a = fract(p.x.div(pitch * 4).add(0.5))
    .sub(0.5)
    .abs();
  const b = fract(p.y.div(pitch * 5).add(0.5))
    .sub(0.5)
    .abs();
  const lane = max(smoothstep(0.115, 0.085, a), smoothstep(0.095, 0.07, b)) as unknown as N;
  const kerb = max(smoothstep(0.15, 0.13, a), smoothstep(0.124, 0.108, b)).mul(
    float(1).sub(lane),
  ) as unknown as N;
  const dash = max(
    smoothstep(0.011, 0.006, a).mul(step(0.5, fract(p.y.mul(3.2)))),
    smoothstep(0.009, 0.005, b).mul(step(0.5, fract(p.x.mul(3.2)))),
  ) as unknown as N;
  const plaza = smoothstep(1.1, 1.0, p.length());
  const garden = step(0.62, grainAt(positionWorld as unknown as N, up, 0.12).y);
  let paving = mix(
    mix(rgb(0xb7ab94), rgb(0x7f9a58), garden.mul(0.8)),
    rgb(0x5d5f66),
    lane.mul(0.9),
  ) as N;
  paving = mix(paving, rgb(0xd8cfbd), kerb.mul(0.7)) as N;
  paving = mix(paving, rgb(0xe9e2d2), dash.mul(0.75)) as N;
  // Flagstones round the Lantern.
  const flags = max(
    smoothstep(0.44, 0.5, fract(p.x.mul(5)).sub(0.5).abs()),
    smoothstep(0.44, 0.5, fract(p.y.mul(5)).sub(0.5).abs()),
  );
  paving = mix(paving, rgb(0xd9cdb2).mul(float(1).sub(flags.mul(0.22))), plaza) as N;

  // Fields: strips of different crops, ploughed in different directions.
  const q = vec2(
    p.x.div(1.15).add(sin(p.y.mul(0.8)).mul(0.12)),
    p.y.div(0.82).add(sin(p.x.mul(0.7)).mul(0.14)),
  ) as unknown as N;
  const id = floor(q) as unknown as N;
  const h1 = fract(
    sin(id.x.mul(127.1).add(id.y.mul(311.7)).add(state.w.mul(91))).mul(43758.5),
  ) as unknown as N;
  const h2 = fract(h1.mul(57.3)) as unknown as N;
  const fq = fract(q) as unknown as N;
  const hedge = max(
    max(smoothstep(0.055, 0.02, fq.x), smoothstep(0.945, 0.98, fq.x)),
    max(smoothstep(0.07, 0.03, fq.y), smoothstep(0.93, 0.97, fq.y)),
  ) as unknown as N;
  const rows = sin(mix(p.x, p.y, step(0.5, h2)).mul(46))
    .mul(0.5)
    .add(0.5);
  const ripe = saturate(uniforms.season.mul(up.y).mul(1.6).add(0.45));
  let crop = mix(rgb(0x7fae3e), rgb(0xe3b944), step(0.42, h1).mul(ripe)) as N;
  crop = mix(crop, rgb(0x8f73c4), step(0.8, h1).mul(ripe)) as N;
  crop = mix(crop, rgb(0x4f8f3a), step(0.9, h1)) as N;
  crop = mix(rgb(0x8a6a48), crop, saturate(ripe.mul(1.8).add(h2.sub(0.4)))) as N;
  crop = mix(crop.mul(rows.mul(0.24).add(0.84)), rgb(0x4d7a35), hedge) as N;

  // Bare earth in terraces round a mine; packed yards round workshops.
  const terrace = smoothstep(0.35, 0.65, fract(r.mul(7).add(g.y.mul(0.5))));
  const soil = mix(rgb(0x7a5a44), rgb(0xb08d6c), terrace.mul(0.6).add(fine.x.mul(0.4)));
  const yard = mix(mix(rgb(0x8d8778), rgb(0xa79f8d), fine.x), rgb(0x5d5f66), lane.mul(0.6));
  const park = mix(rgb(0x6fa045), rgb(0x9bbf5a), g.y);

  let c = paving
    .mul(is(GROUND.paving))
    .add(crop.mul(is(GROUND.field)))
    .add(soil.mul(is(GROUND.soil)))
    .add(park.mul(is(GROUND.park)))
    .add(yard.mul(is(GROUND.yard))) as N;
  c = c.mul(mix(float(0.86), float(1.12), fine.x)) as N;
  const cold = smoothstep(0.84, 0.94, up.y.abs().sub(uniforms.season.mul(up.y).mul(0.13)));
  c = mix(c, rgb(0xe9f0f6), cold.mul(0.7)) as N;
  m.colorNode = c;
  const strength = is(GROUND.paving)
    .mul(1)
    .add(is(GROUND.yard).mul(0.95))
    .add(is(GROUND.soil).mul(0.3))
    .add(is(GROUND.field).mul(1))
    .add(is(GROUND.park).mul(0.35)) as unknown as N;
  // Breaking ground: bare soil first.
  m.opacityNode = spread
    .mul(strength)
    .mul(max(state.z, 0.25))
    .mul(float(1).sub(uniforms.lens.mul(0.75)));
  // The pool of light a town makes at night — what shows from orbit.
  const lamps = smoothstep(
    0.55,
    0.95,
    fract(p.x.mul(2.3))
      .sub(0.5)
      .abs()
      .mul(2)
      .mul(fract(p.y.mul(2.3)).sub(0.5).abs().mul(2)),
  );
  const pool = smoothstep(1, 0.05, r).mul(0.62).add(lane.mul(0.34)).add(lamps.mul(1.1));
  const bright = is(GROUND.paving)
    .add(is(GROUND.yard).mul(0.6))
    .add(is(GROUND.soil).mul(0.25))
    .add(is(GROUND.field).mul(0.12))
    .add(is(GROUND.park).mul(0.12)) as unknown as N;
  m.emissiveNode = rgb(0xffa648)
    .mul(pool)
    .mul(bright)
    .mul(night)
    .mul(state.y)
    .mul(state.x.mul(0.7).add(0.3))
    .mul(0.85);
  return m;
}

type Built = {
  key: string;
  d: District;
  dir: THREE.Vector3;
  frame: THREE.Matrix4;
  reach: number;
  places: {
    what: Fabric;
    m: THREE.Matrix4;
    order: number;
    wall: THREE.Color;
    roof: THREE.Color;
    seed: number;
    born: number;
    blocked: boolean;
  }[];
  landmark: THREE.Matrix4;
  ground: THREE.Mesh;
  radius: number;
  born: number;
};

/** One model drawn many times, growing its buffers as needed. */
class Herd {
  mesh: THREE.InstancedMesh;
  private room = 0;
  n = 0;
  constructor(
    private readonly geometry: THREE.BufferGeometry,
    private readonly material: THREE.Material,
    private readonly group: THREE.Group,
    room = 32,
  ) {
    this.mesh = this.make(room);
  }
  private make(room: number): THREE.InstancedMesh {
    const g = this.geometry.clone();
    g.setAttribute('iWall', new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4));
    g.setAttribute('iRoof', new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4));
    const mesh = new THREE.InstancedMesh(g, this.material, room);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.room = room;
    this.group.add(mesh);
    return mesh;
  }
  begin(): void {
    this.n = 0;
  }
  push(m: THREE.Matrix4, wall: THREE.Color, roof: THREE.Color, lit: number, seed: number): void {
    if (this.n + 2 >= this.room) {
      const old = this.mesh;
      const next = this.make(this.room * 2);
      (next.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
      for (const k of ['iWall', 'iRoof'])
        ((next.geometry.getAttribute(k) as THREE.BufferAttribute).array as Float32Array).set(
          (old.geometry.getAttribute(k) as THREE.BufferAttribute).array as Float32Array,
        );
      this.group.remove(old);
      old.geometry.dispose();
      old.dispose();
      this.mesh = next;
    }
    const i = this.n;
    m.toArray(this.mesh.instanceMatrix.array as Float32Array, i * 16);
    const w = (this.mesh.geometry.getAttribute('iWall') as THREE.BufferAttribute)
      .array as Float32Array;
    const r = (this.mesh.geometry.getAttribute('iRoof') as THREE.BufferAttribute)
      .array as Float32Array;
    w[i * 4] = wall.r;
    w[i * 4 + 1] = wall.g;
    w[i * 4 + 2] = wall.b;
    w[i * 4 + 3] = lit;
    r[i * 4] = roof.r;
    r[i * 4 + 1] = roof.g;
    r[i * 4 + 2] = roof.b;
    r[i * 4 + 3] = seed;
    this.n += 1;
  }
  end(): void {
    const n = this.n;
    // Never a lone instance: pad with one of no size.
    if (n === 1) {
      (this.mesh.instanceMatrix.array as Float32Array).fill(0, 16, 32);
      this.mesh.count = 2;
    } else this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    (this.mesh.geometry.getAttribute('iWall') as THREE.BufferAttribute).needsUpdate = true;
    (this.mesh.geometry.getAttribute('iRoof') as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.geometry.dispose();
  }
}

export type Settlements = {
  group: THREE.Group;
  sync(world: World): void;
  /** Points of the roads through each cell: houses keep clear of them. */
  setRoads(lines: ReadonlyMap<number, readonly THREE.Vector3[]>): void;
  /** Share of each cell that is built over, for the woods to step back. */
  clearings(): Map<number, number>;
  update(camera: THREE.Vector3, altitude: number, dt: number): void;
  launch(cell: number): void;
  dispose(): void;
};

/** `scale` shrinks towns to the size of their map: the Atlas packs real countries close. */
export function buildSettlements(
  planet: Planet,
  land: Ground,
  detail: number,
  scale = 1,
): Settlements {
  const { grid } = planet;
  const group = new THREE.Group();
  const material = buildingMaterial();
  const groundMat = groundMaterial();
  const herds = new Map<string, Herd>();
  const herd = (key: string, make: () => THREE.BufferGeometry, room = 8): Herd => {
    let h = herds.get(key);
    if (!h) {
      h = new Herd(make(), material, group, room);
      herds.set(key, h);
    }
    return h;
  };
  for (const f of FABRIC) herd(f, () => fabric(f), 64);

  const all = new Map<number, Built>();
  let state: World | null = null;
  let clock = 0;
  let stale = true;
  let restless = 0;
  const packedAt = new THREE.Vector3();
  let packedAltitude = 0;

  // Smoke and steam: soft puffs that climb, spread and thin out.
  const puffMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  {
    const tone = attribute('iPuff', 'vec4') as unknown as N;
    const up = normalize(positionWorld) as N;
    puffMat.colorNode = tone.rgb.mul(dayAt(up).mul(0.85).add(0.15));
    puffMat.opacityNode = tone.w.mul(
      smoothstep(0.12, 0.95, normalWorld.dot(normalize(cameraPosition.sub(positionWorld)))).pow(
        1.6,
      ),
    );
  }
  const PUFFS = Math.round(260 * detail) + 8;
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  puffGeo.setAttribute('iPuff', new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4));
  const puffs = new THREE.InstancedMesh(puffGeo, puffMat, PUFFS);
  puffs.frustumCulled = false;
  puffs.renderOrder = 8;
  group.add(puffs);

  const rocketMesh = new THREE.Mesh(rocket(), material);
  const flights: { d: Built; t: number }[] = [];
  const whiteWall = new THREE.Color('#ffffff');
  const M = new THREE.Matrix4();
  const S = new THREE.Matrix4();
  const V = new THREE.Vector3();
  const P = new THREE.Vector3();
  const Q = new THREE.Quaternion();
  const Q2 = new THREE.Quaternion();

  const frameOf = (cell: number) => {
    const dir = new THREE.Vector3().fromArray(grid.centers, cell * 3);
    const e1 = new THREE.Vector3()
      .crossVectors(Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : Y, dir)
      .normalize();
    const e2 = new THREE.Vector3().crossVectors(e1, dir);
    return { dir, e1, e2 };
  };

  const place = (
    f: ReturnType<typeof frameOf>,
    x: number,
    z: number,
    turn: number,
    size: number,
    tall: number,
    sink = 0.03,
  ): { m: THREE.Matrix4; h: number } => {
    P.copy(f.dir)
      .addScaledVector(f.e1, x / R)
      .addScaledVector(f.e2, z / R)
      .normalize();
    const h = land.height(P.x, P.y, P.z);
    Q.setFromUnitVectors(Y, P).multiply(Q2.setFromAxisAngle(Y, turn));
    return {
      m: new THREE.Matrix4().compose(
        P.clone().multiplyScalar(land.radius(P.x, P.y, P.z) - sink),
        Q,
        new THREE.Vector3(size, size * tall, size),
      ),
      h,
    };
  };

  /** A sheet of ground draped over the land under the district. */
  const drape = (
    f: ReturnType<typeof frameOf>,
    kind: DistrictKind,
    reach: number,
    cell: number,
  ): THREE.Mesh => {
    const rings = 13;
    const seg = 34;
    const n = 1 + rings * seg;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const plot = new Float32Array(n * 4);
    const st = new Float32Array(n * 4);
    const idx: number[] = [];
    // The plan's own axes, so streets run between the houses.
    const turn = cellRandom(cell, 1, 401) * Math.PI;
    const far = reach * 1.12;
    for (let i = 0; i < n; i += 1) {
      const ring = i === 0 ? 0 : Math.floor((i - 1) / seg) + 1;
      const a = i === 0 ? 0 : ((i - 1) % seg) * ((Math.PI * 2) / seg);
      const x = (Math.cos(a) * ring * far) / rings;
      const z = (Math.sin(a) * ring * far) / rings;
      P.copy(f.dir)
        .addScaledVector(f.e1, x / R)
        .addScaledVector(f.e2, z / R)
        .normalize();
      const h = land.height(P.x, P.y, P.z);
      const r = land.radius(P.x, P.y, P.z) + 0.05;
      pos.set([P.x * r, P.y * r, P.z * r], i * 3);
      nor.set([P.x, P.y, P.z], i * 3);
      plot.set(
        [
          (x * Math.cos(turn) + z * Math.sin(turn)) / scale,
          (-x * Math.sin(turn) + z * Math.cos(turn)) / scale,
          h < 0.004 ? 0.01 : reach / scale,
          groundOf(kind),
        ],
        i * 4,
      );
      st.set([0.3, 1, 1, cellRandom(cell, 3, 9)], i * 4);
    }
    for (let k = 0; k < seg; k += 1) idx.push(0, 1 + ((k + 1) % seg), 1 + k);
    for (let r = 0; r < rings - 1; r += 1) {
      for (let k = 0; k < seg; k += 1) {
        const a = 1 + r * seg + k;
        const b = 1 + r * seg + ((k + 1) % seg);
        idx.push(a, b, a + seg, b, b + seg, a + seg);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('plot', new THREE.BufferAttribute(plot, 4));
    g.setAttribute('state', new THREE.BufferAttribute(st, 4));
    g.setIndex(idx);
    // Winding follows the frame's handedness.
    const A = new THREE.Vector3().fromArray(pos, idx[0]! * 3);
    const B = new THREE.Vector3().fromArray(pos, idx[1]! * 3).sub(A);
    const C = new THREE.Vector3().fromArray(pos, idx[2]! * 3).sub(A);
    if (B.cross(C).dot(A) < 0) g.setIndex(idx.map((_, i) => idx[i - (i % 3) + (2 - (i % 3))]!));
    const mesh = new THREE.Mesh(g, groundMat);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    group.add(mesh);
    return mesh;
  };

  const build = (d: District, first: boolean): Built => {
    const f = frameOf(d.cell);
    const { places, reach: full } = plan(d.kind, d.level, d.cell);
    const reach = full * scale;
    const style = styles[d.nation % styles.length]!;
    const out: Built['places'] = [];
    places.forEach((p, i) => {
      const { m, h } = place(f, p.x * scale, p.z * scale, p.turn, p.size * scale, p.tall);
      if (h < 0.007 || h > 0.75) return;
      const r = (k: number) => cellRandom(d.cell, i, k);
      const roof =
        p.what === 'tower' || p.what === 'spire' || r(61) < 0.8
          ? style.roofs[Math.floor(r(62) * 3)]!
          : style.roofs[3]!;
      out.push({
        what: p.what,
        m,
        order: p.order,
        wall: style.walls[Math.floor(r(63) * style.walls.length)]!,
        roof,
        seed: r(64),
        born: -1,
        blocked: false,
      });
    });
    const shore = d.kind === 'harbor' ? seaward(f) : null;
    const turn = shore ? shore.turn : cellRandom(d.cell, 5, 401) * Math.PI * 2;
    const size = d.kind === 'city' ? 0.98 : d.kind === 'wind' ? 1.15 : 1.12;
    return {
      key: `${d.kind}${d.level}${d.nation}`,
      d,
      dir: f.dir,
      reach,
      places: out,
      landmark: place(f, shore?.x ?? 0, shore?.z ?? 0, turn, (shore ? 1.35 : size) * scale, 1, 0.05)
        .m,
      frame: place(f, 0, 0, 0, scale, 1).m,
      ground: drape(f, d.kind, reach, d.cell),
      radius: reach / R,
      born: first ? -100 : clock,
    };
  };

  /** Which way the sea lies from a harbour. */
  const seaward = (f: ReturnType<typeof frameOf>): { turn: number; x: number; z: number } => {
    let best = 0;
    let low = Infinity;
    for (let k = 0; k < 16; k += 1) {
      const a = (k / 16) * Math.PI * 2;
      let sum = 0;
      for (const r of [2, 3.5, 5]) {
        P.copy(f.dir)
          .addScaledVector(f.e1, (Math.cos(a) * r) / R)
          .addScaledVector(f.e2, (Math.sin(a) * r) / R)
          .normalize();
        sum += land.height(P.x, P.y, P.z);
      }
      if (sum < low) {
        low = sum;
        best = a;
      }
    }
    // Walk that way until the ground gives out: that is where the quay goes.
    let r = 0.4;
    for (; r < 4.6; r += 0.12) {
      P.copy(f.dir)
        .addScaledVector(f.e1, (Math.cos(best) * r) / R)
        .addScaledVector(f.e2, (Math.sin(best) * r) / R)
        .normalize();
      if (land.height(P.x, P.y, P.z) < 0.008) break;
    }
    return {
      turn: Math.PI / 2 - best,
      x: Math.cos(best) * (r - 0.25),
      z: Math.sin(best) * (r - 0.25),
    };
  };

  let roads: ReadonlyMap<number, readonly THREE.Vector3[]> = new Map();
  const block = (b: Built) => {
    const lines = roads.get(b.d.cell) ?? [];
    for (const p of b.places) {
      V.setFromMatrixPosition(p.m);
      p.blocked = lines.some((q) => q.distanceToSquared(V) < 0.16 * scale);
    }
  };

  const push = (
    h: Herd,
    m: THREE.Matrix4,
    wall: THREE.Color,
    roof: THREE.Color,
    lit: number,
    seed: number,
    rise: number,
  ) => {
    if (rise >= 1) h.push(m, wall, roof, lit, seed);
    else h.push(M.copy(m).multiply(S.makeScale(1, Math.max(0.02, rise), 1)), wall, roof, lit, seed);
  };

  const ruinHerd = herd('ruin', ruin, 10);
  const craneHerd = herd('crane', crane, 16);
  const bladeHerd = herd('blades', blades, 32);
  const visible: Built[] = [];

  const pack = (camera: THREE.Vector3, altitude: number) => {
    const eye = V.copy(camera).normalize().clone();
    const horizon = Math.acos(Math.min(1, R / Math.max(R + 0.1, camera.length()))) + 0.1;
    for (const h of herds.values()) if (h !== bladeHerd) h.begin();
    visible.length = 0;
    restless = 0;
    for (const b of all.values()) {
      const a = b.dir.angleTo(eye);
      const seen = a < horizon;
      b.ground.visible = seen;
      if (!seen) continue;
      visible.push(b);
      const { d } = b;
      const lit = d.built < 1 ? 0 : THREE.MathUtils.smoothstep(d.power, 0.35, 0.95);
      const style = styles[d.nation % styles.length]!;
      const pop = Math.min(1, (clock - b.born) / 0.9);
      if (d.travel <= 0) {
        const raised = d.built < 1 ? Math.max(0.04, d.built) : pop < 1 ? pop : 1;
        push(
          herd(`${d.kind}${d.level}`, () => landmark(d.kind, d.level)),
          b.landmark,
          style.walls[0]!,
          style.roofs[0]!,
          lit,
          0.3,
          raised,
        );
      }
      if (d.built < 1 || d.upgrade > 0) {
        for (let k = 0; k < 3; k += 1) {
          const t = cellRandom(d.cell, k, 71) * 6.28 + k * 2.1;
          M.copy(b.frame)
            .multiply(S.makeTranslation(Math.cos(t) * 1.25, 0, Math.sin(t) * 1.25))
            .multiply(S.makeRotationY(t + clock * 0.12));
          craneHerd.push(M, whiteWall, whiteWall, 1, 0);
        }
        restless += 1;
      }
      if (d.built < 1) continue;
      // From high up only the bigger half is worth drawing.
      const thin = altitude > 165 ? 2 : 1;
      for (let i = 0; i < b.places.length; i += 1) {
        const p = b.places[i]!;
        if (p.blocked || p.order > d.growth + 0.02) {
          p.born = -1;
          continue;
        }
        if (p.born < 0) p.born = b.born < 0 ? -100 : clock;
        if (thin > 1 && (p.what === 'cottage' || p.what === 'house')) continue;
        const rise = Math.min(1, (clock - p.born) / 0.8);
        if (rise < 1) restless += 1;
        push(herds.get(p.what)!, p.m, p.wall, p.roof, lit, p.seed, rise);
      }
      if (pop < 1) restless += 1;
    }
    if (state) {
      for (const r of state.ruins) {
        if (r.stage === 'hidden') continue;
        const f = frameOf(r.cell);
        if (f.dir.angleTo(eye) > horizon) continue;
        ruinHerd.push(place(f, 0, 0, r.cell, 1.25, 1).m, whiteWall, whiteWall, 1, 0);
        if (r.stage === 'digging') {
          M.copy(place(f, 1.4, 0.8, clock * 0.15, 1.1, 1).m);
          craneHerd.push(M, whiteWall, whiteWall, 1, 0);
          restless += 1;
        }
      }
    }
    for (const h of herds.values()) if (h !== bladeHerd) h.end();
    packedAt.copy(camera);
    packedAltitude = altitude;
    stale = false;
  };

  const stacks = (
    b: Built,
  ): {
    x: number;
    y: number;
    z: number;
    size: number;
    tone: [number, number, number];
    pace: number;
  }[] => {
    const { kind, level } = b.d;
    if (kind === 'forge')
      return [-0.36, 0.36].map((x) => ({
        x,
        y: 1.4,
        z: 0.66,
        size: 0.16,
        tone: [0.42, 0.4, 0.42] as [number, number, number],
        pace: 0.34,
      }));
    if (kind === 'reactor')
      return [
        { x: 0.5, y: 1.05, z: -0.5, size: 0.3, tone: [0.96, 0.97, 1], pace: 0.24 },
        ...(level > 1
          ? [
              {
                x: 0.5,
                y: 1.05,
                z: -1.28,
                size: 0.3,
                tone: [0.96, 0.97, 1] as [number, number, number],
                pace: 0.21,
              },
            ]
          : []),
      ];
    if (kind === 'mine')
      return [{ x: -1.18, y: 0.3, z: 0.1, size: 0.18, tone: [0.72, 0.62, 0.52], pace: 0.4 }];
    if (kind === 'works')
      return [{ x: 0.95, y: 0.5, z: -0.2, size: 0.12, tone: [0.9, 0.92, 0.95], pace: 0.4 }];
    return [];
  };

  return {
    group,
    sync(next) {
      const first = state === null;
      state = next;
      const seen = new Set<number>();
      for (const d of next.districts) {
        seen.add(d.cell);
        const was = all.get(d.cell);
        const key = `${d.kind}${d.level}${d.nation}`;
        if (was && was.key === key) was.d = d;
        else {
          if (was) {
            group.remove(was.ground);
            was.ground.geometry.dispose();
          }
          const b = build(d, first);
          block(b);
          all.set(d.cell, b);
        }
        const b = all.get(d.cell)!;
        const st = b.ground.geometry.getAttribute('state') as THREE.BufferAttribute;
        const arr = st.array as Float32Array;
        const lit = d.built < 1 ? 0 : THREE.MathUtils.smoothstep(d.power, 0.35, 0.95);
        const built = d.travel > 0 ? 0 : d.built;
        if (Math.abs(arr[0]! - d.growth) > 0.004 || arr[1] !== lit || arr[2] !== built) {
          for (let i = 0; i < arr.length; i += 4) {
            arr[i] = d.growth;
            arr[i + 1] = lit;
            arr[i + 2] = built;
          }
          st.needsUpdate = true;
        }
      }
      for (const [cell, b] of all) {
        if (seen.has(cell)) continue;
        group.remove(b.ground);
        b.ground.geometry.dispose();
        all.delete(cell);
      }
      stale = true;
    },
    setRoads(lines) {
      roads = lines;
      for (const b of all.values()) block(b);
      stale = true;
    },
    clearings() {
      const out = new Map<number, number>();
      for (const b of all.values()) {
        if (b.d.travel > 0 && b.d.built < 0.01) continue;
        const wide = b.reach / (grid.spacing * 0.58 * R);
        const dense = b.d.kind === 'grove' ? 0.28 : b.d.kind === 'wind' ? 0.4 : 1;
        // In steps, so the woods are not recounted every week.
        out.set(
          b.d.cell,
          Math.round(wide * dense * Math.min(1, 0.42 + b.d.growth * 0.62) * 12) / 12,
        );
      }
      for (const r of state?.ruins ?? []) if (r.stage !== 'hidden') out.set(r.cell, 0.5);
      return out;
    },
    launch(cell) {
      const b = all.get(cell);
      if (b) flights.push({ d: b, t: 0 });
    },
    update(camera, altitude, dt) {
      clock += dt;
      if (
        stale ||
        restless > 0 ||
        packedAt.distanceTo(camera) > 5 ||
        Math.abs(packedAltitude - altitude) > 12
      )
        pack(camera, altitude);

      // Turbines and smoke are the only things that move here every frame.
      bladeHerd.begin();
      let n = 0;
      const tone = (puffGeo.getAttribute('iPuff') as THREE.BufferAttribute).array as Float32Array;
      const near = altitude < 175;
      for (const b of visible) {
        const { d } = b;
        if (d.built < 1) continue;
        if (d.kind === 'wind' && near) {
          for (const [i, [x, z]] of turbines(d.level).entries()) {
            M.copy(b.landmark)
              .multiply(S.makeTranslation(x, 1.515, z + 0.1))
              .multiply(S.makeRotationZ(clock * (1.1 + (i % 3) * 0.17) * (0.35 + d.staff) + i));
            bladeHerd.push(M, whiteWall, whiteWall, 1, 0);
          }
        }
        if (!near) continue;
        for (const s of stacks(b)) {
          for (let k = 0; k < 7 && n < PUFFS; k += 1) {
            const t = (clock * s.pace * 0.55 + k / 7) % 1;
            const size = s.size * (0.6 + t * 2.4) * scale;
            V.set(
              s.x + t * t * 1.5,
              s.y + t * 1.9,
              s.z + Math.sin(k * 3 + clock * 0.2) * 0.08 * t,
            ).applyMatrix4(b.landmark);
            M.makeScale(size, size, size).setPosition(V);
            M.toArray(puffs.instanceMatrix.array as Float32Array, n * 16);
            tone[n * 4] = s.tone[0];
            tone[n * 4 + 1] = s.tone[1];
            tone[n * 4 + 2] = s.tone[2];
            tone[n * 4 + 3] =
              Math.min(1, t * 7) * (1 - t) ** 1.4 * 0.5 * Math.min(1, d.staff * 1.3);
            n += 1;
          }
        }
      }
      // Launches: a climb, a plume, gone.
      for (const f of flights) {
        f.t += dt;
        const lift = Math.max(0, f.t - 1.2) ** 2.1 * 1.5;
        rocketMesh.matrixAutoUpdate = false;
        rocketMesh.matrix.copy(f.d.landmark).multiply(S.makeTranslation(0, lift + 0.05, 0));
        for (let k = 0; k < 34 && n < PUFFS; k += 1) {
          const y = Math.max(0, lift - k * Math.max(0.12, lift * 0.028));
          const age = k / 34;
          const size = (0.1 + age * 0.75 + (y === 0 ? age * 0.9 : 0)) * scale;
          const a = k * 2.4;
          V.set(Math.cos(a) * age * 0.5, y, Math.sin(a) * age * 0.5).applyMatrix4(f.d.landmark);
          M.makeScale(size, size, size).setPosition(V);
          M.toArray(puffs.instanceMatrix.array as Float32Array, n * 16);
          tone.set(
            k < 5
              ? [2.6, 1.5, 0.6, 0.95]
              : [0.98, 0.95, 0.92, 0.5 * (1 - age) * Math.min(1, Math.max(0, 9 - f.t) / 3)],
            n * 4,
          );
          n += 1;
        }
      }
      while (flights[0] && flights[0].t > 9) flights.shift();
      const flying = flights.length > 0;
      if (flying && !rocketMesh.parent) group.add(rocketMesh);
      else if (!flying && rocketMesh.parent) group.remove(rocketMesh);
      bladeHerd.end();
      if (n === 1) (puffs.instanceMatrix.array as Float32Array).fill(0, 16, 32);
      puffs.count = n === 1 ? 2 : n;
      puffs.visible = n > 0;
      puffs.instanceMatrix.needsUpdate = true;
      (puffGeo.getAttribute('iPuff') as THREE.BufferAttribute).needsUpdate = true;
    },
    dispose() {
      for (const h of herds.values()) h.dispose();
      for (const b of all.values()) b.ground.geometry.dispose();
      puffGeo.dispose();
      puffs.dispose();
      puffMat.dispose();
      rocketMesh.geometry.dispose();
      material.dispose();
      groundMat.dispose();
    },
  };
}
