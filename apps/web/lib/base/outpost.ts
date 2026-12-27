// The architecture of the Moon and Mars: pale ceramic shells, brass ribs and
// bands, warm windows — the same hand that builds the living world, working
// without air. Everything is modelled in code, in metres.
//
// Local space: y up, the ground at 0. Colours are painted on vertices; how a
// surface shines (`finish`) and its size in metres (`uv`) go to the shader,
// which draws plating, solar cells and dust in place of textures.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { hash } from './geometry';

import type { BuildingKind } from './model';

/** What a surface is made of. */
export const FINISH = { shell: 0, metal: 1, glow: 2, matte: 3, solar: 4, leaf: 5 } as const;
export type Finish = keyof typeof FINISH;

const TONE = {
  shell: '#e9e4d8',
  shade: '#c3beb4',
  slate: '#5c6472',
  dark: '#2b303a',
  brass: '#c9974a',
  copper: '#b8694a',
  steel: '#8b95a3',
  lamp: '#ffc46a',
  ice: '#8fe0ff',
  ember: '#ff7a2e',
  red: '#ff4a36',
  soil: '#5b4230',
  ore: '#5a4b46',
  leaf: '#6f9c3f',
  sprout: '#a6b84a',
  water: '#3fa3b8',
  solar: '#16294f',
  paint: '#e0a23c',
} as const;
export type Tone = keyof typeof TONE;

/** Real edges on boxes: a thin chamfer catches the sun. */
function chamfered(w: number, h: number, d: number, c: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = w / 2;
  const z = d / 2;
  s.moveTo(-x + c, -z);
  s.lineTo(x - c, -z);
  s.lineTo(x, -z + c);
  s.lineTo(x, z - c);
  s.lineTo(x - c, z);
  s.lineTo(-x + c, z);
  s.lineTo(-x, z - c);
  s.lineTo(-x, -z + c);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth: h - c,
    bevelEnabled: true,
    bevelThickness: c,
    bevelSize: 0,
    bevelOffset: 0,
    bevelSegments: 1,
    curveSegments: 1,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, 0, 0);
}

export class Shell {
  private readonly solid: THREE.BufferGeometry[] = [];
  private readonly panes: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, tone: Tone, finish: Finish = 'shell'): this {
    this.solid.push(this.dress(g, tone, finish));
    return this;
  }

  /** Clear glass, drawn after everything else. */
  pane(g: THREE.BufferGeometry): this {
    this.panes.push(this.dress(g, 'shell', 'shell'));
    return this;
  }

  private dress(geo: THREE.BufferGeometry, tone: Tone, finish: Finish): THREE.BufferGeometry {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const n = g.getAttribute('position').count;
    const c = new THREE.Color(TONE[tone]);
    const color = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) color.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute(
      'finish',
      new THREE.BufferAttribute(new Float32Array(n).fill(FINISH[finish]), 1),
    );
    if (!g.getAttribute('uv'))
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    for (const name of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv', 'color', 'finish'].includes(name)) g.deleteAttribute(name);
    return g;
  }

  /** A box standing on y, turned about the vertical if asked. */
  box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    tone: Tone = 'shell',
    finish: Finish = 'shell',
    turn = 0,
  ): this {
    const big = Math.min(w, h, d) > 1.2;
    const g = big ? chamfered(w, h, d, 0.16) : new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const flat = g.index ? g.toNonIndexed() : g;
    const p = flat.getAttribute('position');
    const nr = flat.getAttribute('normal');
    const uv = flat.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i += 1) {
      if (Math.abs(nr.getY(i)) > 0.6) uv.setXY(i, p.getX(i), p.getZ(i));
      else uv.setXY(i, Math.abs(nr.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i), p.getY(i));
    }
    if (turn) flat.rotateY(turn);
    return this.add(flat.translate(x, big ? y : y + h / 2, z), tone, finish);
  }

  /** A box lying between two points: beams, struts, pipes. */
  beam(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    t: number,
    tone: Tone = 'steel',
    finish: Finish = 'metal',
    sides = 4,
  ): this {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const len = from.distanceTo(to);
    const g = new THREE.CylinderGeometry(t / 2, t / 2, len, sides, 1);
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        to.clone().sub(from).normalize(),
      ),
    );
    return this.add(g.translate(...from.add(to).multiplyScalar(0.5).toArray()), tone, finish);
  }

  cyl(
    r0: number,
    r1: number,
    h: number,
    x: number,
    y: number,
    z: number,
    tone: Tone = 'shell',
    finish: Finish = 'shell',
    seg = 28,
  ): this {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg).toNonIndexed();
    const p = g.getAttribute('position');
    const nr = g.getAttribute('normal');
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const around = Math.max(1, Math.round((Math.max(r0, r1) * 6.283) / 2.4)) * 2.4;
    for (let i = 0; i < p.count; i += 1) {
      if (Math.abs(nr.getY(i)) > 0.95) uv.setXY(i, p.getX(i), p.getZ(i));
      else uv.setXY(i, uv.getX(i) * around, p.getY(i) + h / 2);
    }
    return this.add(g.translate(x, y + h / 2, z), tone, finish);
  }

  /** A turned profile: points are [radius, height] from the bottom up. */
  lathe(
    points: readonly (readonly [number, number])[],
    x: number,
    y: number,
    z: number,
    tone: Tone = 'shell',
    finish: Finish = 'shell',
    seg = 32,
  ): this {
    const g = new THREE.LatheGeometry(
      points.map(([r, h]) => new THREE.Vector2(r, h)),
      seg,
    ).toNonIndexed();
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const p = g.getAttribute('position');
    const widest = Math.max(...points.map(([r]) => r));
    const around = Math.max(1, Math.round((widest * 6.283) / 2.4)) * 2.4;
    for (let i = 0; i < p.count; i += 1) uv.setXY(i, uv.getX(i) * around, p.getY(i));
    return this.add(g.translate(x, y, z), tone, finish);
  }

  dome(
    r: number,
    x: number,
    y: number,
    z: number,
    tone: Tone = 'shell',
    finish: Finish = 'shell',
    squash = 1,
    seg = 32,
  ): this {
    const points: [number, number][] = [];
    const n = Math.max(5, Math.round(seg / 4));
    for (let k = 0; k <= n; k += 1) {
      const a = (k / n) * (Math.PI / 2);
      points.push([Math.max(0.001, Math.cos(a) * r), Math.sin(a) * r * squash]);
    }
    return this.lathe(points, x, y, z, tone, finish, seg);
  }

  ring(
    r: number,
    t: number,
    x: number,
    y: number,
    z: number,
    tone: Tone = 'brass',
    finish: Finish = 'metal',
    seg = 40,
    sides = 6,
  ): this {
    return this.add(
      new THREE.TorusGeometry(r, t, sides, seg).rotateX(Math.PI / 2).translate(x, y, z),
      tone,
      finish,
    );
  }

  /** Ribs that run from the rim of a dome to its crown. */
  ribs(
    r: number,
    x: number,
    y: number,
    z: number,
    count: number,
    t = 0.16,
    squash = 1,
    tone: Tone = 'brass',
  ): this {
    for (let k = 0; k < count; k += 1) {
      const g = new THREE.TorusGeometry(r + t * 0.3, t, 4, 14, Math.PI / 2)
        .scale(1, squash, 1)
        .rotateY((k / count) * Math.PI * 2);
      this.add(g.translate(x, y, z), tone, 'metal');
    }
    return this;
  }

  /** A band of lit windows round a drum. */
  windows(
    r: number,
    y: number,
    count: number,
    w: number,
    h: number,
    x = 0,
    z = 0,
    tone: Tone = 'lamp',
    skip = 0,
  ): this {
    for (let k = 0; k < count; k += 1) {
      if (skip && k % skip === 0) continue;
      const a = (k / count) * Math.PI * 2;
      this.add(
        new THREE.BoxGeometry(0.16, h, w).rotateY(-a).translate(
          x + Math.cos(a) * r,
          y + h / 2,
          z + Math.sin(a) * r,
        ),
        tone,
        'glow',
      );
    }
    return this;
  }

  /** A pressurised module lying on its side along x, belted in brass. */
  module(len: number, r: number, x: number, y: number, z: number, turn = 0, glazed = false): this {
    const put = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, y, z);
    const profile: [number, number][] = [
      [0.001, -len / 2 - r * 0.42],
      [r * 0.55, -len / 2 - r * 0.32],
      [r * 0.88, -len / 2 - r * 0.1],
      [r, -len / 2 + 0.15],
      [r, len / 2 - 0.15],
      [r * 0.88, len / 2 + r * 0.1],
      [r * 0.55, len / 2 + r * 0.32],
      [0.001, len / 2 + r * 0.42],
    ];
    const hull = new THREE.LatheGeometry(
      profile.map(([a, b]) => new THREE.Vector2(a, b)),
      22,
    ).toNonIndexed();
    const uv = hull.getAttribute('uv') as THREE.BufferAttribute;
    const p = hull.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) uv.setXY(i, uv.getX(i) * 14.4, p.getY(i));
    this.add(put(hull.rotateZ(Math.PI / 2)), 'shell');
    for (const s of [-1, 0, 1])
      this.add(
        put(
          new THREE.TorusGeometry(r + 0.03, 0.11, 5, 22)
            .rotateY(Math.PI / 2)
            .translate((s * (len - 0.5)) / 2, 0, 0),
        ),
        'brass',
        'metal',
      );
    // Portholes along both flanks.
    const n = Math.max(2, Math.floor(len / 1.9));
    for (let k = 0; k < n; k += 1)
      for (const s of [-1, 1]) {
        const px = ((k + 0.5) / n - 0.5) * (len - 0.8);
        const lift = r * 0.28;
        const out = Math.sqrt(r * r - lift * lift);
        const wide = glazed ? 1.2 : 0.62;
        this.add(
          put(new THREE.BoxGeometry(wide, 0.62, 0.2).rotateX(-s * 0.28).translate(px, lift, s * out)),
          'lamp',
          'glow',
        );
        this.add(
          put(
            new THREE.BoxGeometry(wide + 0.26, 0.12, 0.34)
              .rotateX(-s * 0.28)
              .translate(px, lift + 0.4, s * (out - 0.03)),
          ),
          'brass',
          'metal',
        );
      }
    return this;
  }

  /** An airlock: a small porch with a lit door, facing +x before the turn. */
  airlock(x: number, z: number, turn: number, s = 1): this {
    const c = Math.cos(-turn);
    const q = Math.sin(-turn);
    const at = (dx: number, dz: number): [number, number] => [x + dx * c - dz * q, z + dx * q + dz * c];
    const [a, b] = at(0, 0);
    this.box(2.6 * s, 2.7 * s, 2.9 * s, a, 0, b, 'shell', 'shell', turn);
    const [d, e] = at(1.34 * s, 0);
    this.box(0.12, 1.9 * s, 1.15 * s, d, 0.2, e, 'lamp', 'glow', turn);
    const [f, g] = at(1.45 * s, 0);
    this.box(0.7, 0.16, 2.3 * s, f, 2.35 * s, g, 'brass', 'metal', turn);
    const [h, i] = at(2.1 * s, 0);
    this.box(1.8 * s, 0.14, 1.7 * s, h, 0, i, 'slate', 'metal', turn);
    return this;
  }

  /** A dish on a stalk. */
  dish(r: number, x: number, y: number, z: number, stalk: number, turn = 0, tilt = 0.7): this {
    this.cyl(0.14, 0.09, stalk, x, y, z, 'steel', 'metal', 6);
    const place = (g: THREE.BufferGeometry) =>
      g.rotateX(tilt).rotateY(turn).translate(x, y + stalk, z);
    this.add(
      place(
        new THREE.LatheGeometry(
          [0.02, 0.35, 0.65, 0.88, 1].map((k) => new THREE.Vector2(k * r, k * k * r * 0.34)),
          22,
        ),
      ),
      'shell',
    );
    this.add(place(new THREE.TorusGeometry(r, 0.05 + r * 0.02, 4, 22).rotateX(Math.PI / 2).translate(0, r * 0.34, 0)), 'brass', 'metal');
    for (let k = 0; k < 3; k += 1) {
      const a = (k / 3) * Math.PI * 2;
      this.add(
        place(
          new THREE.CylinderGeometry(0.03, 0.03, r * 0.9, 4)
            .rotateZ(-0.62)
            .translate(-r * 0.27, r * 0.6, 0)
            .rotateY(a),
        ),
        'steel',
        'metal',
      );
    }
    this.add(place(new THREE.SphereGeometry(0.1 + r * 0.05, 8, 6).translate(0, r * 0.95, 0)), 'lamp', 'glow');
    return this;
  }

  /** Something that grows: a small round crown. */
  bush(r: number, x: number, y: number, z: number, tone: Tone = 'leaf'): this {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) {
      const k =
        0.82 + 0.36 * hash(Math.round(p.getX(i) * 40) + x, Math.round(p.getZ(i) * 40 + p.getY(i) * 90) + z);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.86, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return this.add(g.translate(x, y + r * 0.6, z), tone, 'leaf');
  }

  /** A truss mast with crossed braces. */
  mast(h: number, half: number, top: number, x: number, y: number, z: number, tone: Tone = 'steel'): this {
    const n = Math.max(2, Math.round(h / (half * 2.6)));
    const legs = [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ] as const;
    const wide = (k: number) => half + (top - half) * (k / n);
    legs.forEach(([sx, sz], i) => {
      this.beam([x + sx * half, y, z + sz * half], [x + sx * top, y + h, z + sz * top], 0.2, tone);
      const [tx, tz] = legs[(i + 1) % 4]!;
      for (let k = 0; k < n; k += 1) {
        const a = wide(k);
        const b = wide(k + 1);
        this.beam([x + sx * a, y + (h * k) / n, z + sz * a], [x + tx * b, y + (h * (k + 1)) / n, z + tz * b], 0.1, tone);
      }
    });
    return this;
  }

  build(): { solid: THREE.BufferGeometry; glass: THREE.BufferGeometry | null } {
    return {
      solid: mergeGeometries(this.solid, false)!,
      glass: this.panes.length ? mergeGeometries(this.panes, false) : null,
    };
  }
}

/** The struts of a geodesic dome, and its panes. */
function geodesic(k: Shell, r: number, y: number, t: number): void {
  const ico = new THREE.IcosahedronGeometry(r, 3);
  const p = ico.getAttribute('position');
  const seen = new Set<string>();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const key = (a: THREE.Vector3) => `${a.x.toFixed(2)},${a.y.toFixed(2)},${a.z.toFixed(2)}`;
  const panes: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    v.forEach((q, n) => q.fromBufferAttribute(p, i + n));
    if ((v[0]!.y + v[1]!.y + v[2]!.y) / 3 < -r * 0.02) continue;
    for (const q of v) {
      q.y = Math.max(0, q.y);
      panes.push(q.x, q.y + y, q.z);
    }
    for (let e = 0; e < 3; e += 1) {
      const a = v[e]!;
      const b = v[(e + 1) % 3]!;
      const id = [key(a), key(b)].sort().join('|');
      if (seen.has(id)) continue;
      seen.add(id);
      k.beam([a.x, a.y + y, a.z], [b.x, b.y + y, b.z], t, 'shell', 'metal', 3);
    }
  }
  const glass = new THREE.BufferGeometry();
  glass.setAttribute('position', new THREE.Float32BufferAttribute(panes, 3));
  // Smooth normals: one bubble, not a cut stone.
  const n = panes.slice();
  for (let i = 0; i < n.length; i += 3) {
    const q = new THREE.Vector3(n[i]!, n[i + 1]! - y, n[i + 2]!).normalize();
    n[i] = q.x;
    n[i + 1] = q.y;
    n[i + 2] = q.z;
  }
  glass.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  k.pane(glass);
}

/** A glazed vault along x, with its ribs. */
function vault(k: Shell, len: number, r: number, x: number, y: number, z: number): void {
  k.pane(
    new THREE.CylinderGeometry(r, r, len, 20, 1, true, 0, Math.PI)
      .rotateZ(Math.PI / 2)
      .rotateX(-Math.PI / 2)
      .translate(x, y, z),
  );
  const n = Math.round(len / 2);
  for (let i = 0; i <= n; i += 1)
    k.add(
      new THREE.TorusGeometry(r, i % 3 === 0 ? 0.16 : 0.08, 4, 18, Math.PI)
        .rotateY(Math.PI / 2)
        .translate(x - len / 2 + (i * len) / n, y, z),
      i % 3 === 0 ? 'brass' : 'shell',
      'metal',
    );
  for (const a of [0.25, 0.5, 0.75]) {
    const h = Math.sin(a * Math.PI) * r;
    const d = Math.cos(a * Math.PI) * r;
    k.beam([x - len / 2, y + h, z + d], [x + len / 2, y + h, z + d], 0.1, 'shell');
  }
}

/** The foot every building stands on: a levelled plate with a lip. */
function plinth(k: Shell, r: number, h = 0.5, seg = 40): void {
  k.lathe(
    [
      [0.001, h],
      [r - 0.25, h],
      [r, h - 0.15],
      [r + 0.12, -1.2],
    ].reverse() as [number, number][],
    0,
    0,
    0,
    'shade',
    'shell',
    seg,
  );
}

export type Lamp = readonly [number, number, number];
export type Plan = {
  solid: THREE.BufferGeometry;
  glass: THREE.BufferGeometry | null;
  /** Footprint, and how tall: for the camera and the corridors. */
  radius: number;
  height: number;
  /** People live and work inside: corridors may join it to its neighbours. */
  sealed: boolean;
};

const DOOR = Math.PI; // Local -x looks at the hub.

/** One building of a kind; homes and others come in a few variants. */
export function outpost(kind: BuildingKind, variant = 0): Plan {
  const k = new Shell();
  const done = (radius: number, height: number, sealed: boolean): Plan => ({
    ...k.build(),
    radius,
    height,
    sealed,
  });
  switch (kind) {
    case 'hub': {
      // The heart of the colony: a terraced drum under a ribbed cupola, and
      // over it the armillary rings of the nation that came this far.
      plinth(k, 16.2, 0.8, 56);
      k.cyl(14, 13.4, 4.2, 0, 0.8, 0, 'shell', 'shell', 56)
        .windows(13.78, 2.5, 44, 1.15, 1.3, 0, 0, 'lamp', 11)
        .ring(13.7, 0.2, 0, 5, 0, 'brass', 'metal', 64)
        .ring(14.1, 0.14, 0, 1.6, 0, 'brass', 'metal', 64)
        .cyl(13.5, 13.5, 0.3, 0, 5, 0, 'slate', 'metal', 56);
      for (let i = 0; i < 20; i += 1) {
        const a = (i / 20) * Math.PI * 2;
        k.bush(0.75 + hash(i, 4) * 0.35, Math.cos(a) * 12, 5.3, Math.sin(a) * 12, i % 3 ? 'leaf' : 'sprout');
      }
      k.cyl(10.4, 10, 3.4, 0, 5.2, 0, 'shell', 'shell', 48)
        .windows(10.2, 6.3, 32, 1.1, 1.4)
        .ring(10.2, 0.2, 0, 8.6, 0, 'brass', 'metal', 56)
        .dome(9.7, 0, 8.6, 0, 'shell', 'shell', 0.72, 48)
        .ribs(9.7, 0, 8.6, 0, 12, 0.17, 0.72)
        .windows(8.05, 12, 12, 1.5, 0.9)
        .cyl(2.8, 2.5, 1.6, 0, 15.2, 0, 'shell', 'shell', 24)
        .windows(2.72, 15.6, 10, 0.8, 0.8)
        .ring(2.8, 0.14, 0, 16.8, 0)
        .dome(2.5, 0, 16.8, 0, 'brass', 'metal', 0.5, 20)
        .cyl(0.22, 0.1, 9, 0, 17.8, 0, 'brass', 'metal', 8);
      for (const [r, tx, tz] of [
        [3.3, 0.45, 0],
        [2.7, -0.5, 0.7],
        [2.1, 1.35, 0.3],
      ] as const)
        k.add(
          new THREE.TorusGeometry(r, 0.1, 6, 48).rotateX(Math.PI / 2 + tx).rotateZ(tz).translate(0, 22.6, 0),
          'brass',
          'metal',
        );
      k.add(new THREE.SphereGeometry(0.75, 16, 12).translate(0, 22.6, 0), 'lamp', 'glow');
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        k.module(5.4, 1.9, Math.cos(a) * 16, 2.1, Math.sin(a) * 16, -a, true);
        k.airlock(Math.cos(a) * 20, Math.sin(a) * 20, -a);
      }
      k.dish(1.6, 6.5, 5.3, -9.6, 3.2, 0.6);
      return done(18, 26, true);
    }
    case 'pad': {
      plinth(k, 12.4, 0.55, 48);
      k.cyl(11.6, 11.6, 0.1, 0, 0.55, 0, 'slate', 'matte', 48)
        .ring(10.6, 0.09, 0, 0.66, 0, 'paint', 'matte', 60, 4)
        .ring(6.2, 0.09, 0, 0.66, 0, 'shell', 'matte', 48, 4)
        .ring(2.6, 0.07, 0, 0.66, 0, 'paint', 'matte', 32, 4);
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        k.box(3.2, 0.05, i % 3 ? 0.18 : 0.42, Math.cos(a) * 8.4, 0.65, Math.sin(a) * 8.4, i % 3 ? 'shell' : 'paint', 'matte', -a);
        k.cyl(0.24, 0.18, 0.35, Math.cos(a) * 11.9, 0.5, Math.sin(a) * 11.9, 'slate', 'metal', 8);
        k.add(new THREE.SphereGeometry(0.17, 8, 6).translate(Math.cos(a) * 11.9, 0.95, Math.sin(a) * 11.9), i % 3 ? 'lamp' : 'ice', 'glow');
      }
      // Service tower, tanks and the hoses between them.
      k.mast(13, 1.1, 1.1, 0, 0, -13.6, 'copper')
        .box(3.4, 0.3, 3.4, 0, 7, -13.6, 'slate', 'metal')
        .box(3.4, 0.3, 3.4, 0, 13, -13.6, 'slate', 'metal')
        .beam([0, 7.6, -12], [0, 7.6, -5.4], 0.7, 'shell', 'shell', 8)
        .box(1.5, 1.8, 1.2, 0, 6.8, -5, 'shell')
        .add(new THREE.SphereGeometry(0.28, 10, 8).translate(0, 13.9, -13.6), 'red', 'glow');
      for (const x of [-7.4, 7.4]) {
        k.add(new THREE.SphereGeometry(2.1, 24, 16).translate(x, 3.1, -13.2), 'shell')
          .ring(2.14, 0.1, x, 3.1, -13.2, 'brass', 'metal', 28)
          .beam([x, 1, -13.2], [x * 0.2, 1, -13.4], 0.22, 'copper');
        for (const a of [0.8, 2.4, 3.9, 5.5])
          k.beam([x + Math.cos(a) * 1.7, 2.4, -13.2 + Math.sin(a) * 1.7], [x + Math.cos(a) * 2.1, -0.4, -13.2 + Math.sin(a) * 2.1], 0.18);
      }
      return done(13, 5, false);
    }
    case 'tower':
      k.cyl(2.6, 2.4, 1.2, 0, -0.3, 0, 'shade', 'shell', 8)
        .box(2.6, 2.2, 2.2, 2.4, 0, 0.6, 'shell')
        .box(0.1, 0.8, 1.2, 3.75, 0.9, 0.6, 'lamp', 'glow')
        .mast(25, 1.25, 0.4, 0, 0.8, 0)
        .cyl(1.5, 1.5, 0.18, 0, 14, 0, 'slate', 'metal', 14)
        .ring(1.5, 0.05, 0, 15, 0, 'brass', 'metal', 18, 4)
        .cyl(1, 1, 0.16, 0, 21, 0, 'slate', 'metal', 12)
        .dish(1.9, 1.2, 14.2, 0, 0.9, 1.3, 0.9)
        .dish(1.4, -1.1, 14.2, 0.4, 0.7, -1.9, 0.8)
        .dish(1.0, 0.2, 21.2, 0.9, 0.5, 0.2, 1)
        .cyl(0.09, 0.03, 4.4, 0, 25.8, 0, 'steel', 'metal', 5)
        .add(new THREE.SphereGeometry(0.24, 8, 6).translate(0, 30.2, 0), 'red', 'glow');
      return done(4, 30, false);
    case 'housing': {
      // A hamlet: a round common house and its modules, under a berm of soil
      // that keeps the radiation out.
      plinth(k, 5.2, 0.45, 28);
      if (variant % 3 === 2) {
        // Two storeys with a glazed winter garden on top.
        k.cyl(4.3, 4.1, 5.6, 0, 0.45, 0, 'shell', 'shell', 32)
          .windows(4.26, 1.3, 14, 0.9, 1)
          .ring(4.25, 0.13, 0, 3.15, 0)
          .windows(4.2, 3.9, 14, 0.9, 1)
          .ring(4.15, 0.13, 0, 6.05, 0)
          .cyl(4.05, 4.05, 0.2, 0, 6, 0, 'slate', 'metal', 28);
        for (let i = 0; i < 7; i += 1) {
          const a = (i / 7) * 6.283;
          k.bush(0.6 + hash(i, 9) * 0.5, Math.cos(a) * 2.3, 6.2, Math.sin(a) * 2.3, i % 2 ? 'leaf' : 'sprout');
        }
        k.pane(new THREE.SphereGeometry(3.7, 28, 10, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.78, 1).translate(0, 6.2, 0)).ribs(3.7, 0, 6.2, 0, 8, 0.07, 0.78, 'shell');
      } else {
        k.cyl(4.2, 4.05, 2.9, 0, 0.45, 0, 'shell', 'shell', 32)
          .windows(4.18, 1.35, 16, 0.85, 1.05, 0, 0, 'lamp', 4)
          .ring(4.1, 0.13, 0, 3.35, 0)
          .dome(4, 0, 3.35, 0, 'shell', 'shell', 0.55, 32)
          .ribs(4, 0, 3.35, 0, 8, 0.09, 0.55)
          .cyl(1.05, 0.95, 0.7, 0, 5.4, 0, 'shell', 'shell', 16)
          .windows(1.02, 5.6, 6, 0.5, 0.36)
          .dome(0.98, 0, 6.1, 0, 'brass', 'metal', 0.5, 14);
      }
      const arms = variant % 3 === 1 ? [0.9, Math.PI / 2 + 0.75, -0.95] : variant % 3 === 2 ? [0.35, -1.5] : [0, 1.55, -1.55];
      for (const a of arms) {
        k.module(5.6, 1.7, Math.cos(a) * 7.6, 1.75, Math.sin(a) * 7.6, -a);
        // The berm: soil banked against the module.
        k.add(
          new THREE.SphereGeometry(1, 14, 8)
            .scale(4.1, 1.5, 2.9)
            .rotateY(-a)
            .translate(Math.cos(a) * 7.9, -0.45, Math.sin(a) * 7.9),
          'ore',
          'matte',
        );
      }
      k.airlock(-5.2, 0, DOOR);
      k.dish(0.8, 2.4, variant % 3 === 2 ? 6 : 4.7, -2.2, 1.5, variant);
      k.box(1.5, 1, 1, -4.4, 0, 4.6, 'copper', 'shell', 0.4).box(1, 0.8, 1, -5.9, 0, 4.1, 'slate', 'shell', 0.9);
      return done(11, variant % 3 === 2 ? 10 : 7, true);
    }
    case 'dome': {
      // A garden under glass, with a tower of homes at its middle.
      plinth(k, 14.8, 0.6, 56);
      k.cyl(14.2, 13.9, 2.6, 0, 0.6, 0, 'shell', 'shell', 56)
        .windows(14.12, 1.3, 40, 1.2, 1.1, 0, 0, 'lamp', 10)
        .ring(14, 0.24, 0, 3.2, 0, 'brass', 'metal', 72)
        .cyl(13.6, 13.6, 0.4, 0, 2.9, 0, 'soil', 'matte', 40);
      geodesic(k, 13.6, 3.2, 0.17);
      k.cyl(3, 2.7, 5, 0, 3.2, 0, 'shell', 'shell', 24)
        .windows(2.92, 4, 12, 0.7, 0.9)
        .windows(2.82, 6.2, 12, 0.7, 0.9)
        .cyl(3.5, 3.5, 0.28, 0, 8.2, 0, 'brass', 'metal', 24)
        .cyl(2, 1.8, 3.2, 0, 8.4, 0, 'shell', 'shell', 20)
        .windows(1.96, 9.3, 9, 0.6, 1)
        .dome(1.9, 0, 11.6, 0, 'brass', 'metal', 0.7, 18)
        .cyl(0.08, 0.04, 2, 0, 12.8, 0, 'brass', 'metal', 5);
      k.ring(5.2, 0.75, 0, 2.95, 0, 'shade', 'matte', 40, 4);
      k.add(new THREE.CylinderGeometry(2.2, 2.2, 0.14, 24).translate(7.6, 3.36, 3.4), 'water', 'metal').ring(2.25, 0.16, 7.6, 3.4, 3.4, 'shade', 'matte', 26);
      for (let i = 0; i < 46; i += 1) {
        const a = hash(i, 3) * 6.283;
        const r = 6.6 + hash(i, 8) * 5.6;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (Math.hypot(x - 7.6, z - 3.4) < 3) continue;
        const s = 0.5 + hash(i, 5) * 0.95;
        if (s > 0.95 && r < 10.5) k.beam([x, 3.2, z], [x, 3.2 + s * 1.5, z], 0.24, 'soil', 'matte', 5).bush(s, x, 3.2 + s * 1.1, z, i % 3 ? 'leaf' : 'sprout');
        else k.bush(s * 0.7, x, 3.1, z, i % 4 ? 'leaf' : 'sprout');
      }
      k.airlock(-15.4, 0, DOOR, 1.2);
      return done(15.4, 17, true);
    }
    case 'habitat': {
      // A tower of homes: drums that step back, each with its garden ledge.
      plinth(k, 9, 0.6, 44);
      let y = 0.6;
      [8, 6.8, 5.6, 4.4].forEach((r, i) => {
        const h = i === 0 ? 5.6 : 5;
        k.cyl(r, r - 0.25, h, 0, y, 0, 'shell', 'shell', 40);
        const n = Math.round(r * 3.2);
        k.windows(r - 0.02, y + 0.9, n, 0.95, 1.1, 0, 0, 'lamp', 5 + i).windows(r - 0.12, y + 3.1, n, 0.95, 1.1, 0, 0, 'lamp', 7 - i);
        k.ring(r - 0.08, 0.14, 0, y + 2.5, 0, 'brass', 'metal', 48);
        y += h;
        k.cyl(r + 0.35, r + 0.35, 0.32, 0, y - 0.2, 0, 'slate', 'metal', 40).ring(r + 0.35, 0.07, 0, y + 0.75, 0, 'brass', 'metal', 44, 4);
        if (i < 3)
          for (let j = 0; j < 11; j += 1) {
            const a = (j / 11) * 6.283 + i;
            k.bush(0.36 + hash(j, i) * 0.26, Math.cos(a) * (r - 0.35), y, Math.sin(a) * (r - 0.35), j % 3 ? 'leaf' : 'sprout');
          }
      });
      k.dome(3.9, 0, y, 0, 'shell', 'shell', 0.7, 28).ribs(3.9, 0, y, 0, 10, 0.1, 0.7).cyl(0.1, 0.04, 4.5, 0, y + 2.6, 0, 'brass', 'metal', 5).add(new THREE.SphereGeometry(0.2, 8, 6).translate(0, y + 7.1, 0), 'red', 'glow');
      k.airlock(-9.2, 0, DOOR, 1.15);
      return done(10, y + 4, true);
    }
    case 'lab': {
      // An observatory, its instrument hall and the quiet of the far side.
      plinth(k, 7.4, 0.5, 40);
      k.cyl(6.6, 6.4, 3.4, 0, 0.5, 0, 'shell', 'shell', 40)
        .windows(6.56, 1.5, 20, 0.95, 1, 0, 0, 'ice', 5)
        .ring(6.5, 0.18, 0, 3.9, 0, 'brass', 'metal', 48)
        .dome(6.2, 0, 3.95, 0, 'shell', 'shell', 1, 40)
        .ribs(6.2, 0, 3.95, 0, 6, 0.1);
      // The slit, and the telescope that looks through it.
      k.add(new THREE.TorusGeometry(6.28, 0.62, 4, 16, 1.05).rotateZ(0.42).translate(0, 3.95, 0), 'dark', 'matte');
      const aim = new THREE.CylinderGeometry(0.72, 0.62, 4.4, 18).rotateZ(-0.62).translate(4.5, 9.7, 0);
      k.add(aim, 'brass', 'metal').add(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 18).rotateZ(-0.62).translate(5.8, 11.5, 0), 'ice', 'glow');
      k.module(6.4, 1.8, 0, 1.9, 9.2, Math.PI / 2, true).module(6.4, 1.8, 0, 1.9, -9.2, Math.PI / 2, true);
      for (let i = 0; i < 4; i += 1) k.dish(1.35, 8.6, 0, -5.2 + i * 3.5, 1.9, 1.57, 0.8);
      k.airlock(-7.6, 0, DOOR);
      return done(11.5, 12, true);
    }
    case 'mine': {
      // The pit steps down inside its own spoil; the headframe stands over it.
      k.lathe(
        [
          [12.6, -0.8],
          [10.6, 2.2],
          [9.4, 2.5],
          [8.5, 2.1],
          [8.4, 1.2],
          [6.6, 1.1],
          [6.5, 0.45],
          [4.6, 0.4],
          [4.5, 0.12],
          [0.001, 0.1],
        ],
        0,
        0,
        0,
        'ore',
        'matte',
        30,
      );
      k.cyl(2.2, 2.2, 0.1, 0, 0.12, 0, 'dark', 'matte', 20);
      const top = 15;
      for (const [x, z] of [
        [2.6, 2.6],
        [2.6, -2.6],
        [-2.6, -2.6],
        [-2.6, 2.6],
      ] as const)
        k.beam([x * 1.5, 0.3, z * 1.5], [x * 0.45, top, z * 0.45], 0.42, 'paint');
      for (const y of [4, 8, 12]) {
        const w = 3.9 - (y / top) * 2.7;
        for (const [a, b] of [
          [[w, w], [w, -w]],
          [[w, -w], [-w, -w]],
          [[-w, -w], [-w, w]],
          [[-w, w], [w, w]],
        ] as const)
          k.beam([a[0], y, a[1]], [b[0], y, b[1]], 0.2, 'paint');
      }
      k.add(new THREE.TorusGeometry(1.7, 0.16, 6, 28).translate(0, top + 1.2, 0), 'steel', 'metal');
      for (let i = 0; i < 4; i += 1)
        k.add(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 4).rotateZ((i / 4) * Math.PI).translate(0, top + 1.2, 0), 'steel', 'metal');
      k.beam([1.6, top + 1.6, 0], [14.2, 4.6, 0], 0.09, 'dark').beam([0, top, 0], [0, 0.4, 0], 0.1, 'dark');
      // Winding house, hopper, conveyor and what it leaves behind.
      k.box(5, 4.4, 5, 14.6, 0, 0, 'shell').box(5.4, 0.35, 5.4, 14.6, 4.4, 0, 'brass', 'metal').box(0.12, 1, 3.2, 12.06, 2.2, 0, 'lamp', 'glow').box(3.2, 1, 0.12, 14.6, 2.2, 2.54, 'lamp', 'glow');
      k.beam([-2, 5.4, 1.5], [-11.6, 7.4, 8.4], 0.9, 'slate').beam([-7, 0, 5], [-7, 6.4, 5], 0.3).beam([-11.4, 0, 8.4], [-11.4, 7.2, 8.4], 0.3);
      k.cyl(3.6, 0.1, 4.6, -12.2, -0.2, 9, 'ore', 'matte', 14).cyl(2.6, 0.1, 3, -8.6, -0.2, 12, 'ore', 'matte', 12);
      k.add(new THREE.SphereGeometry(0.3, 8, 6).translate(0, top + 3.3, 0), 'lamp', 'glow');
      return done(14, 16, false);
    }
    case 'foundry': {
      plinth(k, 12.5, 0.35, 8);
      k.box(15, 6.4, 10, 0, 0.3, 0);
      for (let i = 0; i < 5; i += 1) {
        const s = new THREE.Shape();
        s.moveTo(0, 0);
        s.lineTo(3, 0);
        s.lineTo(3, 2.1);
        s.closePath();
        k.add(new THREE.ExtrudeGeometry(s, { depth: 10, bevelEnabled: false }).translate(-7.5 + i * 3, 6.7, -5), 'slate', 'metal');
        k.box(0.1, 1.5, 9.2, -4.47 + i * 3, 6.9, 0, 'lamp', 'glow');
      }
      for (let i = 0; i < 6; i += 1) k.box(1.4, 1.5, 0.14, -6 + i * 2.4, 3.6, 5.05, 'lamp', 'glow').box(0.34, 6.4, 0.34, -7.2 + i * 2.88, 0.3, 5.1, 'brass', 'metal');
      // The mouth of the furnace, open towards the yard.
      k.box(4.6, 3.8, 0.2, 2, 0.35, -5.1, 'ember', 'glow').box(5.4, 0.5, 0.8, 2, 4.2, -5.2, 'brass', 'metal');
      for (const [x, h] of [
        [-5, 17],
        [-1.6, 14],
      ] as const) {
        k.lathe([[1.7, 0], [1.15, 4], [0.95, h - 1], [1.2, h]], x, 0.3, -7.6, 'shell', 'shell', 20)
          .ring(1.22, 0.12, x, h + 0.3, -7.6)
          .ring(1.05, 0.1, x, h * 0.62, -7.6)
          .cyl(0.85, 0.85, 0.1, x, h + 0.28, -7.6, 'ember', 'glow', 16)
          .beam([x, 3, -7.6], [x, 3, -5], 0.9, 'copper', 'metal', 8);
      }
      // A crane over the yard, ingots waiting for the train.
      for (const z of [-3.6, 3.6]) k.beam([8.4, 0, z], [8.4, 5.8, z], 0.4, 'paint').beam([15.6, 0, z], [15.6, 5.8, z], 0.4, 'paint').beam([8.2, 5.9, z], [15.8, 5.9, z], 0.45, 'paint');
      k.box(0.6, 0.6, 7.6, 12.4, 5.9, 0, 'paint', 'metal').beam([12.4, 5.9, 0.6], [12.4, 3, 0.6], 0.07, 'dark').box(1.4, 0.5, 1.4, 12.4, 2.5, 0.6, 'dark', 'metal');
      for (let i = 0; i < 9; i += 1) k.box(1.7, 0.45, 0.8, 10 + (i % 3) * 2, 0.1 + Math.floor(i / 6) * 0.5, -1.6 + (Math.floor(i / 3) % 2) * 1.6, i % 4 ? 'steel' : 'brass', 'metal');
      k.airlock(-8.4, 0, DOOR, 1.1);
      return done(13.5, 18, false);
    }
    case 'solar': {
      // Two rows of trackers that lean to the sun together.
      for (const z of [-5.6, 5.6])
        for (let i = 0; i < 4; i += 1) {
          const x = -10.2 + i * 6.8;
          const lean = (g: THREE.BufferGeometry) => g.rotateX(0.62).translate(x, 3.5, z);
          const cells = new THREE.BoxGeometry(6.1, 0.1, 5.4).toNonIndexed();
          const p = cells.getAttribute('position');
          const uv = cells.getAttribute('uv') as THREE.BufferAttribute;
          for (let v = 0; v < p.count; v += 1) uv.setXY(v, p.getX(v) + 3.05, p.getZ(v) + 2.7);
          k.add(lean(cells), 'solar', 'solar');
          for (const s of [-1, 1]) k.add(lean(new THREE.BoxGeometry(6.3, 0.2, 0.16).translate(0, 0, s * 2.74)), 'brass', 'metal').add(lean(new THREE.BoxGeometry(0.16, 0.2, 5.6).translate(s * 3.08, 0, 0)), 'shell', 'metal');
          k.add(lean(new THREE.CylinderGeometry(0.14, 0.14, 6.6, 6).rotateZ(Math.PI / 2).translate(0, -0.25, 0)), 'steel', 'metal');
          k.cyl(0.24, 0.18, 3.4, x, 0, z, 'steel', 'metal', 8).cyl(0.75, 0.6, 0.4, x, -0.1, z, 'shade', 'shell', 10);
        }
      k.box(2.6, 1.9, 1.8, 0, 0, 0).box(2.8, 0.18, 2, 0, 1.9, 0, 'brass', 'metal').box(0.8, 0.5, 0.1, 0, 0.9, 0.92, 'ice', 'glow');
      k.beam([-10.2, 0.2, 0], [10.2, 0.2, 0], 0.26, 'copper');
      return done(13, 6, false);
    }
    case 'greenhouse': {
      for (const z of [-5, 5]) {
        k.box(21, 0.9, 8.4, 0, -0.3, z, 'shade', 'shell');
        vault(k, 20, 4, 0, 0.6, z);
        for (const x of [-10.1, 10.1])
          k.add(new THREE.CylinderGeometry(4.05, 4.05, 0.5, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(x, 0.6, z), 'shell');
        for (let r = 0; r < 4; r += 1) {
          const dz = -2.55 + r * 1.7;
          k.box(18.6, 0.4, 1.15, 0, 0.55, z + dz, 'soil', 'matte');
          for (let i = 0; i < 17; i += 1)
            k.bush(0.4 + hash(i, r + z) * 0.24, -8.8 + i * 1.1, 0.85, z + dz, (r + (i >> 2)) % 3 ? 'leaf' : 'sprout');
        }
        for (let i = 0; i < 4; i += 1) k.box(2.8, 0.08, 0.16, -7.5 + i * 5, 4, z, 'lamp', 'glow');
      }
      k.cyl(2.7, 2.6, 4.2, -11.6, 0, 0, 'shell', 'shell', 24).windows(2.68, 2, 9, 0.8, 0.9, -11.6, 0).ring(2.65, 0.12, -11.6, 4.2, 0).dome(2.6, -11.6, 4.2, 0, 'shell', 'shell', 0.6, 22);
      k.cyl(1.3, 1.3, 5.6, 12.2, 0, 0, 'shell', 'shell', 18).dome(1.3, 12.2, 5.6, 0, 'copper', 'metal', 0.7, 16).ring(1.33, 0.08, 12.2, 2.8, 0);
      k.airlock(-15, 0, DOOR);
      return done(13.5, 6, true);
    }
    case 'extractor': {
      // A drill under a tripod, with spheres of helium cooling beside it.
      plinth(k, 6.4, 0.45, 6);
      const top = 17;
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * 6.283;
        k.beam([Math.cos(a) * 5.4, 0.3, Math.sin(a) * 5.4], [Math.cos(a) * 0.7, top, Math.sin(a) * 0.7], 0.5, 'shell', 'metal', 6);
        const b = ((i + 1) / 3) * 6.283;
        for (const y of [5, 10]) {
          const w = 5.4 - (y / top) * 4.7;
          k.beam([Math.cos(a) * w, y, Math.sin(a) * w], [Math.cos(b) * w, y, Math.sin(b) * w], 0.2, 'brass');
        }
      }
      k.cyl(0.5, 0.5, 15, 0, 0.6, 0, 'steel', 'metal', 14).cyl(1.5, 1.1, 2.6, 0, 9.4, 0, 'copper', 'metal', 18).cyl(1.8, 1.8, 0.5, 0, 0.5, 0, 'brass', 'metal', 20).ring(1.55, 0.14, 0, 9.6, 0).cyl(1.1, 1.1, 0.5, 0, top - 0.2, 0, 'brass', 'metal', 12);
      k.add(new THREE.SphereGeometry(0.3, 8, 6).translate(0, top + 0.8, 0), 'ice', 'glow');
      for (const [x, z] of [
        [9.4, 3.2],
        [9.4, -3.2],
        [6, -8.4],
      ] as const) {
        k.add(new THREE.SphereGeometry(2.5, 28, 18).translate(x, 3.5, z), 'shell').ring(2.54, 0.12, x, 3.5, z, 'brass', 'metal', 32).cyl(1.7, 1.5, 1.2, x, 0, z, 'slate', 'metal', 16);
        k.beam([x, 1.4, z], [0, 1.4, 0], 0.26, 'copper', 'metal', 6);
        k.add(new THREE.SphereGeometry(0.16, 8, 6).translate(x, 6.2, z), 'ice', 'glow');
      }
      k.box(3.4, 2.8, 4, -7.4, 0, 3, 'shell').box(3.7, 0.24, 4.3, -7.4, 2.8, 3, 'brass', 'metal').box(0.1, 0.9, 2.4, -9.14, 1.3, 3, 'lamp', 'glow');
      return done(11.5, 18, false);
    }
    case 'driver': {
      // The mass driver: a rail that throws cargo off the world.
      const tilt = 0.27;
      const at = (s: number): [number, number, number] => [s * Math.cos(tilt) - 11, 2.2 + s * Math.sin(tilt), 0];
      const len = 62;
      for (const dz of [-0.9, 0.9]) {
        const a = at(0);
        const b = at(len);
        k.beam([a[0], a[1], dz], [b[0], b[1], dz], 0.5, 'steel');
        k.beam([a[0], a[1] - 1.3, dz], [b[0], b[1] - 1.3, dz], 0.24, 'brass');
      }
      for (let s = 1; s < len; s += 3) {
        const [x, y] = at(s);
        k.add(new THREE.TorusGeometry(2, s % 9 === 1 ? 0.34 : 0.17, 6, 22).rotateY(Math.PI / 2).rotateZ(tilt).translate(x, y, 0), s % 9 === 1 ? 'shell' : 'brass', 'metal');
        if (s % 9 === 1) k.add(new THREE.TorusGeometry(1.7, 0.06, 4, 22).rotateY(Math.PI / 2).rotateZ(tilt).translate(x, y, 0), 'ice', 'glow');
        if (s % 12 === 1 && s > 1) {
          k.beam([x, -0.5, -2.6], [x, y - 1.8, -0.6], 0.42, 'shell', 'metal', 6).beam([x, -0.5, 2.6], [x, y - 1.8, 0.6], 0.42, 'shell', 'metal', 6);
          if (y > 7) k.beam([x, y * 0.45, -1.7], [x, y * 0.45, 1.7], 0.2, 'brass');
        }
      }
      k.box(8, 5.4, 8, -13.6, 0, 0).box(8.4, 0.4, 8.4, -13.6, 5.4, 0, 'brass', 'metal').box(5.6, 1.1, 0.12, -13.6, 2.8, 4.04, 'lamp', 'glow').box(5.6, 1.1, 0.12, -13.6, 2.8, -4.04, 'lamp', 'glow').dome(2.4, -13.6, 5.8, 0, 'shell', 'shell', 0.7, 24);
      const tip = at(len);
      k.add(new THREE.SphereGeometry(0.4, 10, 8).translate(tip[0], tip[1] + 2.6, 0), 'red', 'glow');
      return done(14, 10, false);
    }
    case 'plant': {
      // Industry on Mars: cooling towers, a turbine hall, coloured pipework.
      plinth(k, 13.6, 0.35, 8);
      k.box(14, 6, 8, 1, 0.3, 4.6);
      k.add(new THREE.CylinderGeometry(4, 4, 14, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.5, 1).translate(1, 6.3, 4.6), 'slate', 'metal');
      for (let i = 0; i < 6; i += 1) k.box(1.3, 2.6, 0.14, -4.6 + i * 2.25, 2, 8.65, 'lamp', 'glow').box(0.3, 6, 0.3, -5.7 + i * 2.25, 0.3, 8.65, 'brass', 'metal');
      for (const x of [-6, 4])
        k.lathe([[4.4, 0], [3.5, 4], [3, 8], [3.1, 11], [3.6, 13.4], [3.3, 13.4], [2.8, 11]], x, 0.3, -6, 'shell', 'shell', 32).ring(3.62, 0.14, x, 13.7, -6, 'brass', 'metal', 36).ring(4.05, 0.12, x, 2, -6, 'brass', 'metal', 36);
      for (const [y, t] of [
        [1.2, 'copper'],
        [2.1, 'paint'],
        [3, 'copper'],
      ] as const)
        k.beam([-6, y, -1.9], [9.6, y, -1.9], 0.42, t, 'metal', 8).beam([9.6, y, -1.9], [9.6, y, 3], 0.42, t, 'metal', 8);
      k.cyl(1.5, 1.5, 6, 11.6, 0, 6, 'shell', 'shell', 20).dome(1.5, 11.6, 6, 6, 'brass', 'metal', 0.6, 16);
      k.airlock(-7.4, 4.6, DOOR);
      return done(13.5, 14, false);
    }
    case 'processor': {
      // It breathes for the planet: a tall throat between brass rings.
      plinth(k, 9.6, 0.6, 40);
      k.lathe([[8.6, 0], [7.4, 2.6], [4.6, 5], [3.3, 9], [2.9, 16], [3.1, 21], [4.3, 25], [5, 26.4], [4.4, 26.4], [3, 22]], 0, 0.6, 0, 'shell', 'shell', 40);
      for (const [r, y] of [
        [7.7, 2.4],
        [3.5, 9],
        [3, 16],
        [5.05, 27],
      ] as const)
        k.ring(r + 0.05, 0.22, 0, y + 0.4, 0, 'brass', 'metal', 44);
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * 6.283;
        k.add(new THREE.BoxGeometry(5.4, 9, 0.3).translate(-1, 4.5, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, 0)).translate(5.4, 0.6, 0).rotateY(-a).scale(1, 0.72, 1), 'shade');
        k.box(0.12, 7, 0.5, Math.cos(a + 0.52) * 3.05, 9.5, Math.sin(a + 0.52) * 3.05, 'ice', 'glow', -a - 0.52);
      }
      k.windows(8, 1.3, 26, 0.9, 0.9).cyl(3.4, 3.4, 0.2, 0, 25.6, 0, 'ice', 'glow', 28);
      k.airlock(-9.8, 0, DOOR, 1.1);
      return done(10.5, 27, false);
    }
    case 'site':
    default: {
      // Work under way: a slab, ribs going up, scaffolding and stores.
      plinth(k, 10, 0.4, 36);
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * 6.283;
        const up = i < 8 ? 1 : 0.45;
        k.add(new THREE.TorusGeometry(8, 0.17, 5, 12, (Math.PI / 2) * up).rotateY(-a).translate(0, 0.4, 0), i < 8 ? 'brass' : 'copper', 'metal');
      }
      k.ring(8, 0.24, 0, 0.55, 0).cyl(2.2, 2.2, 3.2, 0, 0.4, 0, 'shell', 'shell', 20).ring(2.2, 0.12, 0, 3.6, 0);
      for (let i = 0; i < 5; i += 1) {
        const a = 4.1 + i * 0.32;
        const [x, z] = [Math.cos(a) * 9, Math.sin(a) * 9];
        k.beam([x, 0.4, z], [x, 6.4, z], 0.14, 'paint');
        if (i) for (const y of [2.4, 4.4, 6.2]) k.beam([x, y, z], [Math.cos(a - 0.32) * 9, y, Math.sin(a - 0.32) * 9], 0.12, 'paint');
      }
      for (let i = 0; i < 5; i += 1) k.box(1.9, 1.3, 1.3, 3.6 + (i % 3) * 2.1 - (i > 2 ? 1 : 0), 0.4 + (i > 2 ? 1.3 : 0), 4.6, i % 2 ? 'copper' : 'shell');
      k.beam([-5, 0.4, 3], [-5, 4.6, 3], 0.14).add(new THREE.BoxGeometry(1.1, 0.4, 0.3).translate(-5, 4.7, 3), 'lamp', 'glow');
      return done(11, 9, false);
    }
  }
}

/** Four metres of pressurised corridor along x, resting on its saddles. */
export function corridor(): Plan {
  const k = new Shell();
  const tube = new THREE.CylinderGeometry(1.25, 1.25, 4.02, 18, 1, true).toNonIndexed();
  const uv = tube.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * 7.2, uv.getY(i) * 4);
  k.add(tube.rotateZ(Math.PI / 2).translate(0, 1.55, 0), 'shell');
  k.add(new THREE.TorusGeometry(1.29, 0.1, 5, 18).rotateY(Math.PI / 2).translate(-2, 1.55, 0), 'brass', 'metal');
  k.box(0.7, 0.8, 2.2, 0, -0.4, 0, 'slate', 'metal');
  for (const s of [-1, 1]) k.add(new THREE.BoxGeometry(1.5, 0.5, 0.16).rotateX(-s * 0.3).translate(0, 1.95, s * 1.2), 'lamp', 'glow');
  return { ...k.build(), radius: 2, height: 3, sealed: true };
}

/** A lamp by the road. */
export function roadLamp(): Plan {
  const k = new Shell();
  k.cyl(0.34, 0.26, 0.4, 0, -0.1, 0, 'slate', 'metal', 8)
    .cyl(0.09, 0.07, 4.4, 0, 0.3, 0, 'steel', 'metal', 6)
    .beam([0, 4.6, 0], [0, 4.85, 1.2], 0.12, 'brass')
    .box(0.5, 0.1, 0.9, 0, 4.78, 1.3, 'brass', 'metal')
    .box(0.36, 0.08, 0.7, 0, 4.7, 1.3, 'lamp', 'glow');
  return { ...k.build(), radius: 0.5, height: 5, sealed: false };
}

/** The supply ship: legs, belly, cabin, all in one turned shape. */
export function lander(): Plan {
  const k = new Shell();
  k.lathe([[0.001, 2.2], [1.9, 2.2], [2.5, 2.9], [2.6, 5], [2.3, 8], [1.6, 10.6], [0.75, 12.2], [0.001, 12.8]], 0, 0, 0, 'shell', 'shell', 32)
    .ring(2.56, 0.13, 0, 3, 0, 'brass', 'metal', 36)
    .ring(2.62, 0.13, 0, 5, 0, 'brass', 'metal', 36)
    .ring(1.63, 0.1, 0, 10.6, 0, 'brass', 'metal', 28)
    .windows(2.24, 8.4, 8, 0.7, 0.8)
    .lathe([[1.15, 0.9], [0.8, 1.7], [0.55, 2.3]], 0, 0, 0, 'dark', 'metal', 20);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * 6.283 + 0.785;
    const c = Math.cos(a);
    const s = Math.sin(a);
    k.beam([c * 2.4, 4.4, s * 2.4], [c * 4.1, 0.15, s * 4.1], 0.26, 'shell', 'metal', 6)
      .beam([c * 1.7, 2.3, s * 1.7], [c * 3.7, 1.1, s * 3.7], 0.16, 'steel')
      .cyl(0.7, 0.6, 0.18, c * 4.1, 0, s * 4.1, 'slate', 'metal', 12);
  }
  return { ...k.build(), radius: 4, height: 13, sealed: false };
}

/** A pressurised rover with six wheels; it drives towards +x. */
export function rover(): THREE.BufferGeometry {
  const k = new Shell();
  k.box(4, 1.3, 2.1, 0, 0.85, 0).box(2.3, 1, 1.9, 0.5, 2.1, 0).box(0.1, 0.62, 1.6, 1.68, 2.3, 0, 'ice', 'glow');
  for (const s of [-1, 1]) {
    k.box(1.5, 0.5, 0.08, 0.5, 2.35, s * 0.97, 'lamp', 'glow').box(4.1, 0.12, 0.1, 0, 1.4, s * 1.07, 'brass', 'metal');
    for (const x of [-1.45, 0, 1.45]) k.add(new THREE.CylinderGeometry(0.58, 0.58, 0.42, 14).rotateX(Math.PI / 2).translate(x, 0.58, s * 1.2), 'dark', 'matte').add(new THREE.CylinderGeometry(0.26, 0.26, 0.46, 8).rotateX(Math.PI / 2).translate(x, 0.58, s * 1.2), 'brass', 'metal');
    k.add(new THREE.SphereGeometry(0.13, 6, 5).translate(2.05, 1.2, s * 0.7), 'lamp', 'glow');
  }
  k.box(1.2, 0.8, 1.7, -1.3, 2.1, 0, 'copper').cyl(0.03, 0.02, 1.8, -0.4, 3.1, 0.7, 'steel', 'metal', 4);
  return k.build().solid;
}

/** Someone in a suit, 1.8 m tall. The suit takes the colour of the crew. */
export function astronaut(): THREE.BufferGeometry {
  const k = new Shell();
  const limb = (r: number, h: number, x: number, y: number, z: number, lean = 0) =>
    k.add(new THREE.CapsuleGeometry(r, h, 3, 8).rotateX(lean).translate(x, y, z), 'shell', 'matte');
  limb(0.14, 0.5, -0.15, 0.4, 0.05, -0.12);
  limb(0.14, 0.5, 0.15, 0.4, -0.05, 0.12);
  limb(0.27, 0.32, 0, 1.08, 0);
  limb(0.1, 0.42, -0.36, 1.1, -0.04, 0.25);
  limb(0.1, 0.42, 0.36, 1.1, 0.06, -0.25);
  k.add(new THREE.SphereGeometry(0.25, 12, 9).translate(0, 1.62, 0), 'shell', 'matte')
    .add(new THREE.SphereGeometry(0.21, 10, 8).scale(1, 0.8, 0.7).translate(0, 1.63, 0.12), 'brass', 'metal')
    .box(0.42, 0.56, 0.2, 0, 0.86, -0.3, 'shade', 'matte')
    .box(0.12, 0.06, 0.04, 0, 1.12, 0.27, 'lamp', 'glow');
  return k.build().solid;
}
