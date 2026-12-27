// What the capital is built with: one material for every wall, roof, dome and
// terrace, and a builder that collects them all into a single mesh. Windows,
// tiles and stone courses are drawn by the shader, so they are crisp from a
// doorstep and calm from the sky; what has depth — piers, cornices, domes,
// balconies — is modelled.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  Fn,
  attribute,
  float,
  floor,
  fract,
  fwidth,
  hash as hash1,
  max,
  mix,
  mx_noise_float,
  normalWorld,
  positionWorld,
  saturate,
  smoothstep,
  step,
  uniform,
  uv,
  vec3,
  vertexColor,
} from 'three/tsl';

import type { N } from '../world/shared';

import { hash } from './geometry';
import { night } from './night';

/**
 * How a surface is finished. From `home` on, uv counts bays across and
 * floors up; before it, uv is in metres.
 */
export const FINISH = {
  stone: 0,
  metal: 1,
  lamp: 2,
  tiles: 3,
  leaf: 4,
  water: 5,
  home: 6,
  office: 7,
  curtain: 8,
  shop: 9,
  works: 10,
} as const;
export type Finish = keyof typeof FINISH;

/** Width of a bay and height of a floor of each kind of window, in metres. */
export const CELL: Record<'home' | 'office' | 'curtain' | 'shop' | 'works', readonly [number, number]> = {
  home: [3, 3.2],
  office: [2.5, 3.8],
  curtain: [2.2, 3.8],
  shop: [4, 5.2],
  works: [5, 6],
};

/** How a nation builds: pale walls, one colour for its roofs, brass about it. */
export type Look = { walls: readonly string[]; roofs: readonly string[]; glass: string; shutter: string };
export const LOOKS: readonly Look[] = [
  { walls: ['#f3ecdd', '#e9dfcc', '#f7f3ea', '#e6d3b4'], roofs: ['#3f9c8d', '#2f8478', '#58ad9b'], glass: '#2b6f78', shutter: '#3a8478' },
  { walls: ['#f2f3f2', '#dfe6ea', '#f5efe2', '#d3dee6'], roofs: ['#3b6da0', '#4f83b4', '#2f5680'], glass: '#2d5f8c', shutter: '#466f96' },
  { walls: ['#e9dabf', '#dcc8a4', '#efe6d4', '#cdb08c'], roofs: ['#c96f42', '#b45a36', '#dc8f58'], glass: '#35717c', shutter: '#4c7f7a' },
  { walls: ['#e6d6c2', '#d6bca0', '#ece4d6', '#c39a7c'], roofs: ['#a33d35', '#8b3a34', '#b9574a'], glass: '#3b6472', shutter: '#5f6b62' },
];
export const BRASS = '#c9974a';
export const LEAD = '#5c6472';

export function lookOf(seed: string): Look {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return LOOKS[h % LOOKS.length]!;
}

type Paint = THREE.Color;
const paints = new Map<string, Paint>();
const paint = (hex: string): Paint => {
  let c = paints.get(hex);
  if (!c) paints.set(hex, (c = new THREE.Color(hex)));
  return c;
};

/** Collects the whole town into one geometry. */
export class Masonry {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uvs: number[] = [];
  private readonly col: number[] = [];
  private readonly fin: number[] = [];

  /** Corners counter-clockwise as seen from the front. */
  quad(p: readonly (readonly [number, number, number])[], t: readonly (readonly [number, number])[], color: string, finish: Finish): this {
    this.tri([p[0]!, p[1]!, p[2]!], [t[0]!, t[1]!, t[2]!], color, finish);
    return this.tri([p[0]!, p[2]!, p[3]!], [t[0]!, t[2]!, t[3]!], color, finish);
  }

  tri(p: readonly (readonly [number, number, number])[], t: readonly (readonly [number, number])[], color: string, finish: Finish): this {
    const [a, b, c] = p as unknown as [readonly number[], readonly number[], readonly number[]];
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!;
    const vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    const q = paint(color);
    for (let i = 0; i < 3; i += 1) {
      this.pos.push(p[i]![0], p[i]![1], p[i]![2]);
      this.nor.push(nx / l, ny / l, nz / l);
      this.uvs.push(t[i]![0], t[i]![1]);
      this.col.push(q.r, q.g, q.b);
      this.fin.push(FINISH[finish]);
    }
    return this;
  }

  /** Four walls. Windowed finishes get a whole number of bays on each side. */
  walls(x: number, z: number, w: number, d: number, y0: number, y1: number, color: string, finish: Finish = 'stone'): this {
    const cell = finish in CELL ? CELL[finish as keyof typeof CELL] : null;
    const c: [number, number][] = [
      [x - w / 2, z + d / 2],
      [x + w / 2, z + d / 2],
      [x + w / 2, z - d / 2],
      [x - w / 2, z - d / 2],
    ];
    const floors = cell ? Math.max(1, Math.round((y1 - y0) / cell[1])) : 0;
    for (let k = 0; k < 4; k += 1) {
      const [ax, az] = c[k]!;
      const [bx, bz] = c[(k + 1) % 4]!;
      const len = Math.hypot(bx - ax, bz - az);
      // Each side starts its count elsewhere, so that no two are lit alike.
      const from = cell ? k * 40 : 0;
      const to = from + (cell ? Math.max(1, Math.round(len / cell[0])) : len);
      const v0 = cell ? 0 : y0;
      const v1 = cell ? floors : y1;
      this.quad(
        [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]],
        [[from, v0], [to, v0], [to, v1], [from, v1]],
        color,
        finish,
      );
    }
    return this;
  }

  flat(x: number, z: number, w: number, d: number, y: number, color: string, finish: Finish = 'stone'): this {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    return this.quad(
      [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]],
      [[x0, z1], [x1, z1], [x1, z0], [x0, z0]],
      color,
      finish,
    );
  }

  /** Walls and a top, and an underside when it hangs in the air. */
  box(x: number, z: number, w: number, d: number, y0: number, y1: number, color: string, finish: Finish = 'stone', under = false): this {
    this.walls(x, z, w, d, y0, y1, color, finish).flat(x, z, w, d, y1, color, finish);
    if (under) {
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
      this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], color, finish);
    }
    return this;
  }

  /** A low wall round the edge of a deck. */
  rim(x: number, z: number, w: number, d: number, y: number, h: number, t: number, color: string, finish: Finish = 'stone'): this {
    for (const s of [-1, 1]) {
      this.box(x, z + (s * (d - t)) / 2, w, t, y, y + h, color, finish);
      this.box(x + (s * (w - t)) / 2, z, t, d - 2 * t, y, y + h, color, finish);
    }
    return this;
  }

  /** A roof that slopes in from all four eaves to a ridge or a deck above. */
  slopes(x: number, z: number, w: number, d: number, y: number, w1: number, d1: number, y1: number, color: string, finish: Finish = 'tiles'): this {
    const lo = [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]] as const;
    const hi = [[x - w1 / 2, z + d1 / 2], [x + w1 / 2, z + d1 / 2], [x + w1 / 2, z - d1 / 2], [x - w1 / 2, z - d1 / 2]] as const;
    for (let k = 0; k < 4; k += 1) {
      const a = lo[k]!, b = lo[(k + 1) % 4]!, c = hi[(k + 1) % 4]!, e = hi[k]!;
      const along = k % 2 === 0 ? 0 : 1;
      const run = Math.hypot(y1 - y, along ? (w - w1) / 2 : (d - d1) / 2);
      const t = (p: readonly [number, number], v: number): [number, number] => [p[along]!, v];
      const p0: [number, number, number] = [a[0], y, a[1]];
      const p1: [number, number, number] = [b[0], y, b[1]];
      const p2: [number, number, number] = [c[0], y1, c[1]];
      const p3: [number, number, number] = [e[0], y1, e[1]];
      const flatTop = Math.hypot(c[0] - e[0], c[1] - e[1]) < 0.01;
      if (flatTop) this.tri([p0, p1, p2], [t(a, 0), t(b, 0), t(c, run)], color, finish);
      else this.quad([p0, p1, p2, p3], [t(a, 0), t(b, 0), t(c, run), t(e, run)], color, finish);
    }
    if (w1 > 0.2 && d1 > 0.2) this.flat(x, z, w1, d1, y1, color, 'stone');
    return this;
  }

  /** Two slopes and two gables; the ridge runs along x, or z when `turned`. */
  gable(x: number, z: number, w: number, d: number, y: number, rise: number, roof: string, wall: string, turned = false): this {
    const o = 0.55;
    const at = (a: number, h: number, b: number): [number, number, number] => (turned ? [x - b, h, z + a] : [x + a, h, z + b]);
    const l = (turned ? d : w) / 2;
    const s = (turned ? w : d) / 2;
    const drop = (o * rise) / s;
    const run = Math.hypot(s + o, rise + drop);
    for (const k of [1, -1]) {
      const p = [at(-l - o, y - drop, k * (s + o)), at(l + o, y - drop, k * (s + o)), at(l + o, y + rise, 0), at(-l - o, y + rise, 0)] as const;
      const t: [number, number][] = [[-l - o, 0], [l + o, 0], [l + o, run], [-l - o, run]];
      if (k > 0) this.quad(p, t, roof, 'tiles');
      else this.quad([p[1], p[0], p[3], p[2]], [t[1]!, t[0]!, t[3]!, t[2]!], roof, 'tiles');
      const e = [at(k * l, y, k * s), at(k * l, y, -k * s), at(k * l, y + rise, 0)] as const;
      this.tri(e, [[s, y], [-s, y], [0, y + rise]], wall, 'stone');
    }
    return this;
  }

  /** A turned form: [radius, height] from the bottom up. */
  turned(points: readonly (readonly [number, number])[], x: number, y: number, z: number, color: string, finish: Finish = 'stone', seg = 32): this {
    const g = new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.001), h)), seg);
    const wide = Math.max(...points.map(([r]) => r)) * 6.283;
    const t = g.getAttribute('uv') as THREE.BufferAttribute;
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) t.setXY(i, t.getX(i) * wide, p.getY(i));
    return this.put(g.translate(x, y, z), color, finish);
  }

  /** A drum whose windows go all the way round. */
  drum(r: number, x: number, z: number, y0: number, y1: number, color: string, finish: Finish = 'stone', seg = 36): this {
    const cell = finish in CELL ? CELL[finish as keyof typeof CELL] : null;
    const round = Math.PI * 2 * r;
    const bays = cell ? Math.max(6, Math.round(round / cell[0])) : round;
    const v1 = cell ? Math.max(1, Math.round((y1 - y0) / cell[1])) : y1 - y0;
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg, 1, true).translate(x, (y0 + y1) / 2, z);
    const t = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < t.count; i += 1) t.setXY(i, t.getX(i) * bays, t.getY(i) * v1);
    return this.put(g, color, finish);
  }

  disc(r: number, x: number, z: number, y: number, color: string, finish: Finish = 'stone', seg = 36): this {
    const g = new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2).translate(x, y, z);
    const p = g.getAttribute('position');
    const t = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i += 1) t.setXY(i, p.getX(i), p.getZ(i));
    return this.put(g, color, finish);
  }

  /** A ribbed dome with a lantern on it. */
  dome(r: number, x: number, y: number, z: number, color: string, squash = 1, ribs = 12, lantern = true): this {
    const n = 9;
    const arc = Array.from({ length: n + 1 }, (_, k) => {
      const a = (k / n) * (Math.PI / 2);
      return [Math.cos(a) * r, Math.sin(a) * r * squash] as const;
    });
    this.turned(arc, x, y, z, color, 'tiles', 40);
    this.ring(r + 0.12, 0.05 * r + 0.12, x, y + 0.1, z);
    for (let k = 0; k < ribs; k += 1) {
      const g = new THREE.TorusGeometry(r + 0.05, 0.05 + r * 0.014, 4, 12, Math.PI / 2).scale(1, squash, 1).rotateY((k / ribs) * Math.PI * 2);
      this.put(g.translate(x, y, z), BRASS, 'metal');
    }
    if (lantern) {
      const s = Math.max(0.5, r * 0.2);
      const top = y + r * squash;
      this.turned([[s * 1.25, -0.15 * s], [s * 1.25, 0.2 * s], [s * 0.9, 0.3 * s]], x, top, z, BRASS, 'metal', 16);
      this.turned([[s * 0.72, 0], [s * 0.72, 1.5 * s]], x, top + 0.3 * s, z, '#ffd58a', 'lamp', 12);
      this.turned([[s * 1.1, 0], [s * 1.02, 0.2 * s], [s * 0.4, 0.9 * s], [0.1 * s, 1.3 * s], [0.06 * s, 3 * s], [0, 3 * s]], x, top + 1.8 * s, z, BRASS, 'metal', 16);
    }
    return this;
  }

  ring(r: number, t: number, x: number, y: number, z: number, color = BRASS, finish: Finish = 'metal', seg = 40): this {
    return this.put(new THREE.TorusGeometry(r, t, 6, seg).rotateX(Math.PI / 2).translate(x, y, z), color, finish);
  }

  column(x: number, z: number, r: number, y0: number, y1: number, color: string): this {
    const h = y1 - y0;
    return this.turned([[r * 1.45, 0], [r * 1.45, 0.35], [r * 1.05, 0.55], [r * 0.86, h - 0.9], [r * 1.35, h - 0.35], [r * 1.35, h]], x, y0, z, color, 'stone', 14);
  }

  /** Clipped greenery: something round that grows. */
  bush(r: number, x: number, y: number, z: number, color = '#6f9c3f'): this {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) {
      const k = 0.84 + 0.3 * hash(Math.round(p.getX(i) * 40) + x, Math.round(p.getZ(i) * 40 + p.getY(i) * 90) + z);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k);
    }
    // Shaded as one soft mass, not as facets.
    const n = g.getAttribute('normal');
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 1) {
      v.fromBufferAttribute(p, i).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
    return this.put(g.translate(x, y + r * 0.5, z), color, 'leaf');
  }

  put(geo: THREE.BufferGeometry, color: string, finish: Finish): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const t = g.getAttribute('uv');
    const c = paint(color);
    for (let i = 0; i < p.count; i += 1) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.uvs.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0);
      this.col.push(c.r, c.g, c.b);
      this.fin.push(FINISH[finish]);
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('finish', new THREE.Float32BufferAttribute(this.fin, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------------------
// Material
// ---------------------------------------------------------------------------

/**
 * The one material of the town. `look` sets the glass and the shutters. With
 * `plain`, colour and finish are the same all over, for geometry that does
 * not carry its own.
 */
export function masonryMaterial(look: Look, plain?: { color: string; finish: Finish }): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial();
  mat.userData.shared = true;
  const finish = (plain ? float(FINISH[plain.finish]) : attribute('finish', 'float')) as unknown as N;
  const m = uv() as unknown as N;
  const base = (plain ? uniform(new THREE.Color(plain.color)) : (vertexColor(0) as unknown as { rgb: N }).rgb) as unknown as N;
  const is = (f: Finish) => step(finish.sub(FINISH[f]).abs(), 0.5) as unknown as N;
  const windowed = step(FINISH.home - 0.5, finish) as unknown as N;
  const glassy = uniform(new THREE.Color(look.glass));
  const shutter = uniform(new THREE.Color(look.shutter));

  // How much of a cell a pixel covers: detail fades to its average with it.
  const blur = fwidth(m) as unknown as N;
  const cell = floor(m) as unknown as N;
  const f = fract(m) as unknown as N;
  const wx = saturate(blur.x.mul(0.75)).add(0.004) as unknown as N;
  const wy = saturate(blur.y.mul(0.75)).add(0.004) as unknown as N;
  const band = (v: N, a: N | number, b: N | number, w: N) =>
    smoothstep(float(a as number).sub(w), float(a as number).add(w), v).mul(
      float(1).sub(smoothstep(float(b as number).sub(w), float(b as number).add(w), v)),
    ) as unknown as N;
  const pick = (home: number, office: number, curtain: number, shop: number, works: number) =>
    is('home').mul(home).add(is('office').mul(office)).add(is('curtain').mul(curtain)).add(is('shop').mul(shop)).add(is('works').mul(works)) as unknown as N;
  const l = pick(0.33, 0.17, 0.045, 0.08, 0.16);
  const r = float(1).sub(l) as unknown as N;
  const lo = pick(0.27, 0.2, 0.2, 0.05, 0.42);
  const hi = pick(0.8, 0.86, 0.97, 0.74, 0.84);
  const opening = band(f.x as unknown as N, l, r, wx).mul(band(f.y as unknown as N, lo, hi, wy)).mul(windowed) as unknown as N;
  const surround = band(f.x as unknown as N, l.sub(0.045), r.add(0.045), wx).mul(band(f.y as unknown as N, lo.sub(0.05), hi.add(0.035), wy)).mul(windowed) as unknown as N;
  // Glazing bars: one down the middle, one across near the top.
  const bar = float(1)
    .sub(smoothstep(0.012, wx.add(0.02), f.x.sub(0.5).abs()))
    .mul(smoothstep(0.5, 0.12, blur.x));
  const transom = float(1)
    .sub(smoothstep(0.01, wy.add(0.016), f.y.sub(hi.sub(0.17)).abs()))
    .mul(smoothstep(0.5, 0.12, blur.y));
  const bars = saturate(max(bar, transom)).mul(float(1).sub(is('curtain').mul(0.4))) as unknown as N;
  const pane = opening.mul(float(1).sub(bars)) as unknown as N;
  // Which room this is, told apart from the same room next door.
  const plot = floor(positionWorld.x.div(45)).mul(37).add(floor(positionWorld.z.div(45)).mul(1009));
  const room = cell.x.add(cell.y.mul(131)).add(plot);
  const chance = hash1(room.add(50000)) as unknown as N;
  const tone = hash1(room.mul(3).add(90000)) as unknown as N;

  mat.colorNode = Fn(() => {
    // Stone: long courses, each block a shade apart, seen only from near.
    const near = smoothstep(0.35, 0.08, blur.y) as unknown as N;
    const course = floor(m.y.div(0.9));
    const shift = fract(course.mul(0.5)).mul(1);
    const block = floor(m.x.div(2).add(shift));
    const fired = hash1(block.mul(13.7).add(course.mul(91.3)).add(9000)).sub(0.5).mul(0.075);
    const joint = float(1).sub(smoothstep(0.012, 0.05, fract(m.y.div(0.9)).mul(0.9))).mul(0.16);
    const stone = float(1).add(fired.sub(joint).mul(near));
    // Tiles: overlapping rows, light on the lip and dark beneath it.
    const row = m.y.div(0.75);
    const lap = fract(row);
    const tileNear = smoothstep(0.55, 0.12, blur.y) as unknown as N;
    const shade = hash1(floor(m.x.div(0.8).add(floor(row).mul(0.5))).mul(7.3).add(floor(row).mul(57)).add(4000)).sub(0.5).mul(0.16);
    const tile = float(1).add(shade.add(lap.mul(-0.26)).add(0.1).mul(tileNear));
    const wear = mx_noise_float(positionWorld.mul(vec3(0.09, 0.05, 0.09))).mul(0.06) as unknown as N;
    const green = mx_noise_float(positionWorld.xz.mul(2.3)).mul(0.2).add(mx_noise_float(positionWorld.xz.mul(0.13)).mul(0.12)).add(1) as unknown as N;
    let c = base.mul(mix(float(1), stone, is('stone'))).mul(mix(float(1), tile, is('tiles'))).mul(mix(float(1), green, is('leaf'))) as unknown as N;
    c = c.mul(wear.add(1)) as unknown as N;
    // Walls with windows: a pale line at every floor, shutters on homes.
    const storey = float(1).sub(smoothstep(0.02, 0.05, f.y)).mul(smoothstep(0.6, 0.15, blur.y)).mul(windowed);
    c = mix(c, c.mul(1.1).add(0.03), storey) as unknown as N;
    const leafL = band(f.x as unknown as N, l.sub(0.17), l.sub(0.03), wx);
    const leafR = band(f.x as unknown as N, r.add(0.03), r.add(0.17), wx);
    const shutters = leafL.add(leafR).mul(band(f.y as unknown as N, lo, hi, wy)).mul(is('home')).mul(step(0.3, hash1(plot.add(777))));
    c = mix(c, shutter.mul(0.85), saturate(shutters)) as unknown as N;
    const frame = mix(vec3(0.93, 0.9, 0.82), vec3(0.58, 0.4, 0.17), saturate(is('curtain').add(is('shop')).add(is('office'))));
    c = mix(c, frame, surround) as unknown as N;
    // Glass: the sky in the upper panes, curtains here and there, the
    // shadow of the lintel along the top.
    const height = saturate(f.y.sub(lo).div(hi.sub(lo))) as unknown as N;
    const deep = glassy.mul(mix(float(0.42), float(1.05), height.mul(height))).mul(tone.mul(0.4).add(0.8));
    const drawn = step(0.7, chance).mul(step(float(1).sub(tone.mul(0.7)), height)).mul(is('home').add(is('office').mul(0.6)));
    const seen = mix(deep, vec3(0.72, 0.64, 0.5), drawn.mul(0.75));
    const lintel = smoothstep(0.86, 1, height).mul(0.5).mul(float(1).sub(is('curtain')));
    c = mix(c, seen.mul(float(1).sub(lintel)), pane) as unknown as N;
    // Dirt gathers at the foot of a wall.
    const foot = smoothstep(2.2, 0, positionWorld.y).mul(0.14).mul(float(1).sub(is('leaf'))).mul(float(1).sub(normalWorld.y.abs()));
    return c.mul(float(1).sub(foot));
  })();
  const metal = is('metal');
  mat.roughnessNode = mix(mix(float(0.82), float(0.32), metal), float(0.5), is('tiles')).sub(pane.mul(0.72)).sub(is('water').mul(0.76));
  mat.metalnessNode = metal.mul(0.85).add(pane.mul(mix(float(0.12), float(0.5), is('curtain')))).add(is('tiles').mul(0.12));
  const share = is('home').mul(0.42).add(is('office').mul(0.34)).add(is('curtain').mul(0.36)).add(is('shop').mul(0.9)).add(is('works').mul(0.5));
  const glow = mix(vec3(1, 0.52, 0.19), vec3(1, 0.76, 0.47), tone);
  mat.emissiveNode = pane
    .mul(step(chance, share))
    .mul(glow)
    .mul(tone.mul(0.7).add(0.55))
    .mul(night)
    .mul(1.2)
    .add(base.mul(is('lamp')).mul(mix(float(0.5), float(2.2), night)));
  return mat;
}

// ---------------------------------------------------------------------------
// Facades for the national works
// ---------------------------------------------------------------------------

/** A wall material and how many metres one unit of its uv is worth. */
export type Facade = { material: THREE.Material; tileW: number; tileH: number };

const FACADES = {
  glass: ['curtain', () => '#e4ebe8'],
  lab: ['office', () => '#f5f0e4'],
  office: ['office', (l: Look) => l.walls[1]!],
  hall: ['office', (l: Look) => l.walls[0]!],
  college: ['home', (l: Look) => l.walls[3]!],
  shed: ['works', (l: Look) => l.walls[1]!],
  shop: ['shop', (l: Look) => l.walls[0]!],
  home: ['home', (l: Look) => l.walls[2]!],
} as const satisfies Record<string, readonly [keyof typeof CELL, (l: Look) => string]>;
export type Facades = Record<keyof typeof FACADES, Facade>;

export function facadesOf(look: Look): Facades {
  return Object.fromEntries(
    Object.entries(FACADES).map(([name, [finish, color]]) => [
      name,
      { material: masonryMaterial(look, { color: color(look), finish }), tileW: CELL[finish][0], tileH: CELL[finish][1] },
    ]),
  ) as unknown as Facades;
}
