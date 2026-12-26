// The buildings of the living planet, modelled in code: homes, blocks and
// towers that fill a district as it grows, and one landmark for each
// vocation. Every surface has a role — wall, roof, metal, glass, light — so
// the same model wears the colours of whoever builds it, and its windows
// come on when the power reaches it.
//
// Local space: y up, the ground at 0; a floor is about 0.11.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DistrictKind } from '@aurion/engine/genesis';

/** What a surface is made of. Walls and roofs take the nation's colours. */
export const ROLE = { fixed: 0, wall: 1, roof: 2, light: 3, water: 4, glass: 5 } as const;
type Role = keyof typeof ROLE;

const C = {
  stone: '#cfc8ba',
  dark: '#4b4f58',
  metal: '#9aa3ad',
  steel: '#6d7884',
  glass: '#8fc4d8',
  white: '#eef0ee',
  gold: '#f0bf62',
  ember: '#ff8a3a',
  soil: '#7b5b3f',
  ore: '#8d6b58',
  leaf: '#5f9a44',
  panel: '#24478a',
  red: '#c9523b',
  violet: '#a07cff',
  water: '#4cc3d0',
  wood: '#8a6646',
};
type Tone = keyof typeof C;
const TAU = Math.PI * 2;

export class Kit {
  private readonly parts: THREE.BufferGeometry[] = [];
  /** Walls from here on are homes: small windows, shutters (see `uv`). */
  private bays = 40;
  homely(): this {
    this.bays = 240;
    return this;
  }

  add(g: THREE.BufferGeometry, role: Role, tone: Tone = 'white'): this {
    const out = g.index ? g.toNonIndexed() : g;
    const n = out.getAttribute('position').count;
    const c = new THREE.Color(C[tone]);
    const color = new Float32Array(n * 3);
    const roles = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      color.set([c.r, c.g, c.b], i * 3);
      roles[i] = ROLE[role];
    }
    out.setAttribute('color', new THREE.BufferAttribute(color, 3));
    out.setAttribute('role', new THREE.BufferAttribute(roles, 1));
    if (!out.getAttribute('uv'))
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.parts.push(out);
    return this;
  }

  /** A box standing on y; its walls carry floors and bays for the windows. */
  box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    role: Role = 'wall',
    tone: Tone = 'white',
    turn = 0,
  ): this {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const p = g.getAttribute('position');
    const nr = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i += 1) {
      const side = Math.abs(nr.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i);
      // Flat faces are marked so no window opens in a roof.
      if (Math.abs(nr.getY(i)) > 0.5) uv.setXY(i, -9, -9);
      else uv.setXY(i, side / 0.085 + this.bays, (p.getY(i) + h / 2) / 0.115);
    }
    if (turn) g.rotateY(turn);
    return this.add(g.translate(x, y + h / 2, z), role, tone);
  }

  cyl(
    r0: number,
    r1: number,
    h: number,
    x: number,
    y: number,
    z: number,
    role: Role = 'wall',
    tone: Tone = 'white',
    seg = 14,
    open = false,
  ): this {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open).toNonIndexed();
    const p = g.getAttribute('position');
    const nr = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i += 1) {
      if (Math.abs(nr.getY(i)) > 0.9) uv.setXY(i, -9, -9);
      else
        uv.setXY(
          i,
          uv.getX(i) * Math.max(3, Math.round((r0 * 6.28) / 0.085)) + 40,
          (p.getY(i) + h / 2) / 0.115,
        );
    }
    return this.add(g.translate(x, y + h / 2, z), role, tone);
  }

  dome(
    r: number,
    x: number,
    y: number,
    z: number,
    role: Role = 'roof',
    tone: Tone = 'white',
    squash = 1,
    seg = 16,
  ): this {
    const g = new THREE.SphereGeometry(
      r,
      seg,
      Math.ceil(seg / 3),
      0,
      Math.PI * 2,
      0,
      Math.PI / 2,
    ).scale(1, squash, 1);
    return this.add(g.translate(x, y, z), role, tone);
  }

  cone(
    r: number,
    h: number,
    x: number,
    y: number,
    z: number,
    role: Role = 'roof',
    tone: Tone = 'white',
    seg = 10,
  ): this {
    return this.add(new THREE.ConeGeometry(r, h, seg).translate(x, y + h / 2, z), role, tone);
  }

  /** A pitched roof over a w × d plan, ridge along x. */
  gable(
    w: number,
    d: number,
    h: number,
    x: number,
    y: number,
    z: number,
    role: Role = 'roof',
    tone: Tone = 'white',
    turn = 0,
  ): this {
    const s = new THREE.Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false })
      .translate(0, 0, -w / 2)
      .rotateY(Math.PI / 2);
    if (turn) g.rotateY(turn);
    return this.add(g.translate(x, y, z), role, tone);
  }

  ring(
    r: number,
    tube: number,
    x: number,
    y: number,
    z: number,
    role: Role = 'fixed',
    tone: Tone = 'metal',
    arc = Math.PI * 2,
    seg = 28,
  ): this {
    return this.add(
      new THREE.TorusGeometry(r, tube, 6, seg, arc).rotateX(Math.PI / 2).translate(x, y, z),
      role,
      tone,
    );
  }

  geo(g: THREE.BufferGeometry, role: Role, tone: Tone): this {
    return this.add(g, role, tone);
  }

  build(): THREE.BufferGeometry {
    for (const g of this.parts)
      for (const name of Object.keys(g.attributes))
        if (!['position', 'normal', 'uv', 'color', 'role'].includes(name)) g.deleteAttribute(name);
    return mergeGeometries(this.parts, false)!;
  }
}

export const FABRIC = [
  'cottage',
  'house',
  'row',
  'block',
  'court',
  'tower',
  'spire',
  'shed',
  'hall',
  'silo',
  'tank',
  'glasshouse',
  'prism',
  'terrace',
  'slab',
  'garden',
  'depot',
  'crates',
  'pipes',
  'stack',
  'labs',
] as const;
export type Fabric = (typeof FABRIC)[number];

/** The common buildings that make up the body of a district. */
export function fabric(kind: Fabric): THREE.BufferGeometry {
  const k = new Kit();
  switch (kind) {
    case 'cottage':
      return k
        .homely()
        .box(0.22, 0.12, 0.17, 0, 0, 0)
        .gable(0.255, 0.22, 0.12, 0, 0.115, 0)
        .box(0.03, 0.09, 0.03, 0.06, 0.17, 0.03, 'fixed', 'stone')
        .box(0.04, 0.075, 0.012, -0.045, 0, 0.088, 'fixed', 'wood')
        .box(0.07, 0.01, 0.035, -0.045, 0.082, 0.1, 'roof')
        .box(0.2, 0.022, 0.012, 0.01, 0, 0.17, 'fixed', 'leaf')
        .build();
    case 'house':
      return k
        .homely()
        .box(0.26, 0.2, 0.2, 0, 0, 0)
        .gable(0.295, 0.25, 0.14, 0, 0.195, 0)
        .box(0.14, 0.14, 0.14, 0.12, 0, 0.14)
        .gable(0.165, 0.19, 0.095, 0.12, 0.135, 0.14, 'roof', 'white', Math.PI / 2)
        .box(0.034, 0.14, 0.034, -0.08, 0.24, -0.03, 'fixed', 'stone')
        .box(0.05, 0.05, 0.05, 0.03, 0.25, 0.075)
        .gable(0.07, 0.065, 0.035, 0.03, 0.3, 0.075, 'roof', 'white', Math.PI / 2)
        .box(0.045, 0.085, 0.012, -0.07, 0, 0.103, 'fixed', 'wood')
        .box(0.16, 0.024, 0.014, -0.08, 0, 0.21, 'fixed', 'leaf')
        .build();
    case 'row': {
      k.homely().box(0.52, 0.26, 0.2, 0, 0, 0).gable(0.55, 0.25, 0.13, 0, 0.255, 0);
      for (const x of [-0.17, 0, 0.17])
        k.box(0.03, 0.11, 0.05, x + 0.085, 0.3, -0.02, 'fixed', 'stone')
          .box(0.05, 0.05, 0.05, x, 0.3, 0.075)
          .gable(0.07, 0.065, 0.035, x, 0.35, 0.075, 'roof', 'white', Math.PI / 2)
          .box(0.04, 0.085, 0.012, x - 0.04, 0, 0.103, 'fixed', 'wood')
          .box(0.012, 0.26, 0.012, x + 0.085, 0, 0.102, 'fixed', 'stone');
      return k.build();
    }
    case 'block':
      return k
        .box(0.34, 0.5, 0.3, 0, 0, 0)
        .box(0.365, 0.02, 0.325, 0, 0.115, 0, 'fixed', 'stone')
        .box(0.365, 0.035, 0.325, 0, 0.5, 0, 'roof')
        .box(0.31, 0.006, 0.27, 0, 0.532, 0, 'fixed', 'steel')
        .box(0.1, 0.07, 0.1, 0.07, 0.535, 0.03, 'wall')
        .box(0.06, 0.035, 0.05, -0.08, 0.535, 0.06, 'fixed', 'metal')
        .box(0.06, 0.035, 0.05, -0.08, 0.535, -0.04, 'fixed', 'metal')
        .cyl(0.034, 0.034, 0.055, 0.01, 0.55, -0.08, 'fixed', 'wood', 8)
        .cone(0.04, 0.025, 0.01, 0.605, -0.08, 'fixed', 'dark', 8)
        .build();
    case 'court': {
      for (const [x, z, w, d] of [
        [0, 0.17, 0.46, 0.12],
        [0, -0.17, 0.46, 0.12],
        [0.17, 0, 0.12, 0.24],
        [-0.17, 0, 0.12, 0.24],
      ] as const)
        k.box(w, 0.36, d, x, 0, z).gable(
          Math.max(w, d) + 0.02,
          Math.min(w, d) + 0.03,
          0.06,
          x,
          0.355,
          z,
          'roof',
          'white',
          w > d ? 0 : Math.PI / 2,
        );
      k.box(0.23, 0.012, 0.23, 0, 0, 0, 'fixed', 'leaf').cyl(
        0.035,
        0.035,
        0.03,
        0,
        0.01,
        0,
        'water',
        'water',
        8,
      );
      for (const [x, z] of [
        [0.07, 0.07],
        [-0.07, 0.06],
        [0.06, -0.075],
        [-0.075, -0.06],
      ] as const)
        k.add(new THREE.IcosahedronGeometry(0.036, 0).translate(x, 0.075, z), 'fixed', 'leaf');
      return k.build();
    }
    case 'tower': {
      k.box(0.38, 0.22, 0.34, 0, 0, 0)
        .box(0.4, 0.02, 0.36, 0, 0.22, 0, 'fixed', 'stone')
        .box(0.27, 0.95, 0.25, 0, 0.24, 0);
      // Piers up the corners and ledges every few floors.
      for (const x of [-0.135, 0.135])
        for (const z of [-0.125, 0.125]) k.box(0.022, 0.97, 0.022, x, 0.24, z, 'fixed', 'stone');
      for (const y of [0.54, 0.86]) k.box(0.288, 0.014, 0.268, 0, y, 0, 'fixed', 'stone');
      return k
        .box(0.3, 0.03, 0.28, 0, 1.19, 0, 'roof')
        .box(0.18, 0.14, 0.16, 0, 1.22, 0)
        .box(0.2, 0.02, 0.18, 0, 1.36, 0, 'roof')
        .box(0.05, 0.04, 0.05, 0.11, 1.22, 0.09, 'fixed', 'metal')
        .box(0.05, 0.04, 0.05, -0.11, 1.22, -0.08, 'fixed', 'metal')
        .cyl(0.008, 0.004, 0.24, 0.04, 1.38, 0, 'fixed', 'steel', 4)
        .build();
    }
    case 'spire':
      return k
        .cyl(0.24, 0.22, 0.3, 0, 0, 0, 'wall', 'white', 12)
        .cyl(0.235, 0.235, 0.025, 0, 0.3, 0, 'roof', 'white', 12)
        .cyl(0.17, 0.14, 1.1, 0, 0.32, 0, 'wall', 'white', 12)
        .cyl(0.175, 0.175, 0.02, 0, 0.72, 0, 'fixed', 'stone', 12)
        .cyl(0.165, 0.165, 0.02, 0, 1.06, 0, 'fixed', 'stone', 12)
        .cyl(0.14, 0.19, 0.06, 0, 1.4, 0, 'fixed', 'stone', 12)
        .cyl(0.19, 0.19, 0.03, 0, 1.46, 0, 'roof', 'white', 12)
        .cyl(0.1, 0.07, 0.3, 0, 1.49, 0, 'wall', 'white', 8)
        .cone(0.095, 0.34, 0, 1.78, 0, 'roof', 'white', 10)
        .cyl(0.008, 0.004, 0.12, 0, 2.1, 0, 'fixed', 'gold', 4)
        .build();
    case 'shed': {
      k.box(0.62, 0.2, 0.36, 0, 0, 0);
      for (let i = 0; i < 4; i += 1) {
        const s = new THREE.Shape();
        s.moveTo(0, 0);
        s.lineTo(0.155, 0);
        s.lineTo(0.155, 0.1);
        s.closePath();
        k.geo(
          new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false }).translate(
            -0.31 + i * 0.155,
            0.2,
            -0.18,
          ),
          'roof',
          'white',
        );
      }
      return k.build();
    }
    case 'hall':
      return k
        .box(0.5, 0.18, 0.3, 0, 0, 0, 'fixed', 'stone')
        .geo(
          new THREE.CylinderGeometry(0.17, 0.17, 0.5, 14, 1, false, 0, Math.PI)
            .rotateZ(Math.PI / 2)
            .rotateX(-Math.PI / 2)
            .scale(1, 0.7, 0.92)
            .translate(0, 0.18, 0),
          'roof',
          'white',
        )
        .build();
    case 'silo':
      return k
        .cyl(0.075, 0.075, 0.36, 0, 0, 0, 'fixed', 'metal', 10)
        .dome(0.075, 0, 0.36, 0, 'roof', 'white', 0.8, 10)
        .cyl(0.075, 0.075, 0.3, 0.17, 0, 0.02, 'fixed', 'metal', 10)
        .dome(0.075, 0.17, 0.3, 0.02, 'roof', 'white', 0.8, 10)
        .build();
    case 'tank':
      return k
        .cyl(0.17, 0.17, 0.17, 0, 0, 0, 'fixed', 'white', 16)
        .cyl(0.175, 0.175, 0.02, 0, 0.17, 0, 'roof', 'white', 16)
        .build();
    case 'prism': {
      // A glass tower that turns as it climbs.
      k.box(0.42, 0.12, 0.42, 0, 0, 0, 'fixed', 'stone');
      for (let i = 0; i < 7; i += 1)
        k.box(
          0.27 - i * 0.012,
          0.19,
          0.27 - i * 0.012,
          0,
          0.12 + i * 0.19,
          0,
          'glass',
          'glass',
          i * 0.09,
        );
      return k
        .box(0.22, 0.03, 0.22, 0, 1.45, 0, 'roof', 'white', 0.6)
        .cyl(0.012, 0.008, 0.4, 0, 1.48, 0, 'fixed', 'metal', 5)
        .cyl(0.02, 0.02, 0.03, 0, 1.88, 0, 'light', 'red', 6)
        .build();
    }
    case 'terrace':
      // Steps with gardens on every ledge.
      for (let i = 0; i < 4; i += 1) {
        const w = 0.42 - i * 0.085;
        k.box(w, 0.26, w, i * 0.018, i * 0.26, 0).box(
          w + 0.01,
          0.022,
          w + 0.01,
          i * 0.018,
          0.26 + i * 0.26,
          0,
          'fixed',
          'leaf',
        );
        if (i < 3)
          k.add(
            new THREE.IcosahedronGeometry(0.035, 0).translate(
              -w / 2 + 0.04,
              0.3 + i * 0.26,
              w / 2 - 0.04,
            ),
            'fixed',
            'leaf',
          ).add(
            new THREE.IcosahedronGeometry(0.03, 0).translate(
              -w / 2 + 0.04,
              0.3 + i * 0.26,
              -w / 2 + 0.05,
            ),
            'fixed',
            'leaf',
          );
      }
      return k.box(0.1, 0.1, 0.1, 0.06, 1.05, 0, 'roof').build();
    case 'slab': {
      k.box(0.44, 0.78, 0.17, 0, 0.06, 0)
        .box(0.47, 0.06, 0.21, 0, 0, 0, 'fixed', 'stone')
        .box(0.46, 0.03, 0.19, 0, 0.84, 0, 'roof')
        .box(0.05, 0.92, 0.2, 0.12, 0.06, 0, 'roof')
        .box(0.1, 0.07, 0.1, -0.1, 0.87, 0, 'fixed', 'metal')
        .box(0.05, 0.04, 0.05, 0.03, 0.87, 0.02, 'fixed', 'steel');
      for (let i = 1; i < 7; i += 1)
        for (const s of [-1, 1])
          k.box(0.27, 0.011, 0.045, -0.07, 0.06 + i * 0.115, s * 0.103, 'fixed', 'white').box(
            0.27,
            0.03,
            0.005,
            -0.07,
            0.07 + i * 0.115,
            s * 0.124,
            'fixed',
            'steel',
          );
      return k.build();
    }
    case 'garden': {
      k.cyl(0.21, 0.21, 0.014, 0, 0, 0, 'fixed', 'leaf', 10);
      for (const [x, z, r] of [
        [0.07, 0.05, 0.1],
        [-0.08, 0.06, 0.085],
        [0, -0.09, 0.095],
      ] as const)
        k.cyl(0.014, 0.012, 0.1, x, 0, z, 'fixed', 'wood', 4, true).add(
          new THREE.IcosahedronGeometry(r, 1).scale(1, 0.95, 1).translate(x, 0.1 + r * 0.85, z),
          'fixed',
          'leaf',
        );
      return k.build();
    }
    case 'depot': {
      // A long store with loading doors, lights in the roof and a lorry at the dock.
      k.box(0.6, 0.2, 0.3, 0, 0, -0.03, 'fixed', 'stone')
        .box(0.62, 0.05, 0.32, 0, 0.15, -0.03, 'roof')
        .gable(0.63, 0.33, 0.055, 0, 0.2, -0.03)
        .box(0.6, 0.02, 0.07, 0, 0, 0.155, 'fixed', 'steel');
      for (let i = 0; i < 4; i += 1)
        k.box(0.085, 0.11, 0.012, -0.21 + i * 0.14, 0.02, 0.122, 'fixed', i === 2 ? 'gold' : 'dark')
          .box(0.1, 0.012, 0.05, -0.21 + i * 0.14, 0.135, 0.145, 'roof')
          .box(0.05, 0.03, 0.05, -0.21 + i * 0.14, 0.232, -0.1, 'fixed', 'metal');
      return k
        .box(0.055, 0.06, 0.1, 0.07, 0.022, 0.2, 'fixed', 'white')
        .box(0.05, 0.05, 0.04, 0.07, 0.014, 0.272, 'fixed', 'red')
        .build();
    }
    case 'crates': {
      // Freight: containers in rows, stacked as they came.
      const tones: readonly Tone[] = ['red', 'panel', 'gold', 'white', 'ember', 'water', 'steel'];
      let n = 3;
      for (let row = 0; row < 3; row += 1)
        for (let bay = 0; bay < 3; bay += 1) {
          const tall = 1 + ((row * 5 + bay * 3 + 1) % 3);
          for (let i = 0; i < tall; i += 1) {
            n = (n * 5 + 3) % 37;
            const x = -0.2 + bay * 0.2;
            const z = -0.12 + row * 0.12;
            k.box(0.185, 0.066, 0.076, x, i * 0.068, z, 'fixed', tones[n % 7]!)
              .box(0.012, 0.062, 0.078, x + 0.088, i * 0.068, z, 'fixed', 'dark')
              .box(0.012, 0.062, 0.078, x - 0.088, i * 0.068, z, 'fixed', 'dark');
          }
        }
      return k.build();
    }
    case 'pipes': {
      // Pipework on a rack between two drums, with a walkway above.
      for (const x of [-0.26, -0.09, 0.09, 0.26])
        for (const z of [-0.05, 0.07]) k.box(0.014, 0.17, 0.014, x, 0, z, 'fixed', 'steel');
      ['metal', 'gold', 'white', 'red'].forEach((tone, i) =>
        k.geo(
          new THREE.CylinderGeometry(0.014, 0.014, 0.6, 6)
            .rotateZ(Math.PI / 2)
            .translate(0, 0.12 + (i % 2) * 0.05, -0.04 + i * 0.03),
          'fixed',
          tone as Tone,
        ),
      );
      k.box(0.58, 0.008, 0.05, 0, 0.2, 0.01, 'fixed', 'steel');
      for (const [x, r, h] of [
        [-0.2, 0.062, 0.2],
        [-0.05, 0.05, 0.28],
        [0.1, 0.062, 0.2],
        [0.23, 0.045, 0.34],
      ] as const)
        k.cyl(r, r, h, x, 0, -0.14, 'fixed', 'white', 12)
          .dome(r, x, h, -0.14, 'roof', 'white', 0.5, 12)
          .cyl(r + 0.004, r + 0.004, 0.012, x, h * 0.55, -0.14, 'fixed', 'steel', 12);
      return k.build();
    }
    case 'stack':
      // Boiler house: two flues and a ribbed drum.
      return k
        .box(0.4, 0.26, 0.26, -0.06, 0, 0)
        .box(0.42, 0.03, 0.28, -0.06, 0.26, 0, 'roof')
        .box(0.12, 0.08, 0.14, -0.14, 0.29, 0, 'fixed', 'metal')
        .cyl(0.045, 0.032, 0.72, 0.06, 0.2, -0.06, 'fixed', 'stone', 12)
        .cyl(0.037, 0.036, 0.05, 0.06, 0.78, -0.06, 'fixed', 'red', 12)
        .cyl(0.045, 0.032, 0.62, 0.06, 0.2, 0.07, 'fixed', 'stone', 12)
        .cyl(0.038, 0.037, 0.05, 0.06, 0.68, 0.07, 'fixed', 'red', 12)
        .cyl(0.085, 0.085, 0.24, 0.24, 0, 0, 'fixed', 'metal', 14)
        .cyl(0.089, 0.089, 0.014, 0.24, 0.08, 0, 'fixed', 'dark', 14)
        .cyl(0.089, 0.089, 0.014, 0.24, 0.16, 0, 'fixed', 'dark', 14)
        .dome(0.085, 0.24, 0.24, 0, 'roof', 'white', 0.5, 14)
        .build();
    case 'labs':
      // Glass and white decks, a garden on the roof and a dish.
      return k
        .box(0.56, 0.035, 0.32, 0, 0, 0, 'fixed', 'stone')
        .box(0.5, 0.13, 0.26, 0, 0.035, 0, 'glass', 'glass')
        .box(0.54, 0.02, 0.3, 0, 0.165, 0, 'fixed', 'white')
        .box(0.32, 0.12, 0.24, -0.07, 0.185, 0, 'glass', 'glass')
        .box(0.36, 0.02, 0.28, -0.07, 0.305, 0, 'fixed', 'white')
        .box(0.28, 0.008, 0.2, -0.07, 0.325, 0, 'fixed', 'leaf')
        .box(0.12, 0.008, 0.2, 0.18, 0.185, 0, 'fixed', 'leaf')
        .cyl(0.012, 0.012, 0.05, 0.02, 0.325, 0.03, 'fixed', 'steel', 6)
        .geo(
          new THREE.SphereGeometry(0.06, 12, 5, 0, TAU, 0, 1.1)
            .rotateX(Math.PI - 0.7)
            .translate(0.02, 0.43, 0.0),
          'fixed',
          'white',
        )
        .build();
    case 'glasshouse':
      return k
        .box(0.5, 0.05, 0.2, 0, 0, 0, 'fixed', 'stone')
        .geo(
          new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10, 1, false, 0, Math.PI)
            .rotateZ(Math.PI / 2)
            .rotateX(-Math.PI / 2)
            .translate(0, 0.05, 0),
          'light',
          'glass',
        )
        .build();
  }
}

const around = (
  n: number,
  r: number,
  fn: (x: number, z: number, a: number, i: number) => void,
  start = 0,
) => {
  for (let i = 0; i < n; i += 1) {
    const a = start + (i / n) * TAU;
    fn(Math.cos(a) * r, Math.sin(a) * r, a, i);
  }
};

/** Hyperboloid of a cooling tower. */
const flare = (h: number, r: number) =>
  new THREE.LatheGeometry(
    Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return new THREE.Vector2(
        r * (0.62 + 0.38 * Math.sqrt(1 + ((t - 0.7) * 2.3) ** 2) - 0.12),
        t * h,
      );
    }),
    20,
  );

/** The building a district is known by; `level` 1–3 adds to it. */
export function landmark(kind: DistrictKind, level: number): THREE.BufferGeometry {
  const k = new Kit();
  switch (kind) {
    case 'city': {
      // The Lantern: every city keeps a light at its heart.
      k.cyl(0.8, 0.76, 0.12, 0, 0, 0, 'fixed', 'stone', 24)
        .cyl(0.58, 0.54, 0.34, 0, 0.12, 0, 'wall', 'white', 20)
        .cyl(0.6, 0.6, 0.04, 0, 0.46, 0, 'roof', 'white', 20);
      const h = 0.9 + level * 0.42;
      k.cyl(0.26, 0.17, h, 0, 0.5, 0, 'wall', 'white', 14).cyl(
        0.26,
        0.26,
        0.05,
        0,
        0.5 + h,
        0,
        'roof',
        'white',
        14,
      );
      k.cyl(0.15, 0.15, 0.26, 0, 0.55 + h, 0, 'light', 'gold', 12).cone(
        0.24,
        0.24,
        0,
        0.81 + h,
        0,
        'roof',
        'white',
        12,
      );
      around(6, 0.5, (x, z) =>
        k
          .cyl(0.03, 0.03, 0.34, x, 0.5, z, 'fixed', 'stone', 6)
          .dome(0.05, x, 0.84, z, 'light', 'gold', 1, 8),
      );
      if (level > 1)
        around(
          4,
          0.98,
          (x, z, a) =>
            k
              .box(0.42, 0.3, 0.2, x, 0, z, 'wall', 'white', -a + Math.PI / 2)
              .gable(0.45, 0.24, 0.13, x, 0.3, z, 'roof', 'white', -a + Math.PI / 2),
          0.4,
        );
      if (level > 2) k.ring(0.42, 0.035, 0, 0.5 + h * 0.62, 0, 'light', 'gold');
      return k.build();
    }
    case 'farm':
      k.box(0.6, 0.26, 0.34, 0, 0, 0, 'fixed', 'red').gable(0.66, 0.42, 0.22, 0, 0.26, 0);
      for (let i = 0; i < 1 + level; i += 1)
        k.cyl(
          0.13,
          0.13,
          0.62 - i * 0.07,
          0.5 + (i % 2) * 0.28,
          0,
          -0.12 + Math.floor(i / 2) * 0.3,
          'fixed',
          'metal',
          12,
        ).dome(
          0.13,
          0.5 + (i % 2) * 0.28,
          0.62 - i * 0.07,
          -0.12 + Math.floor(i / 2) * 0.3,
          'roof',
          'white',
          0.7,
          12,
        );
      for (let i = 0; i < level; i += 1)
        k.geo(
          new THREE.CylinderGeometry(0.13, 0.13, 0.8, 12, 1, false, 0, Math.PI)
            .rotateZ(Math.PI / 2)
            .rotateX(-Math.PI / 2)
            .translate(-0.05, 0.02, 0.48 + i * 0.32),
          'light',
          'glass',
        );
      return k.build();
    case 'spring': {
      around(
        2 + level,
        0.62,
        (x, z) =>
          k
            .cyl(0.32, 0.32, 0.14, x, 0, z, 'fixed', 'white', 22)
            .cyl(0.28, 0.28, 0.01, x, 0.135, z, 'water', 'water', 22)
            .cyl(0.03, 0.03, 0.24, x, 0, z, 'fixed', 'metal', 6),
        0.5,
      );
      k.cyl(0.24, 0.2, 0.5, 0, 0, 0, 'wall', 'white', 14).dome(
        0.21,
        0,
        0.5,
        0,
        'roof',
        'white',
        0.7,
      );
      for (let i = 0; i < 6; i += 1)
        k.box(0.07, 0.42, 0.12, -0.9 - i * 0.24, 0, 0, 'fixed', 'stone')
          .box(0.26, 0.06, 0.15, -0.9 - i * 0.24, 0.42, 0, 'fixed', 'stone')
          .box(0.26, 0.012, 0.09, -0.9 - i * 0.24, 0.48, 0, 'water', 'water');
      return k.build();
    }
    case 'mine': {
      // Headframe, wheel, belt and spoil heaps round the pit.
      for (const s of [-1, 1])
        k.geo(
          new THREE.CylinderGeometry(0.035, 0.05, 1.15, 6)
            .rotateZ(s * 0.24)
            .translate(s * 0.13, 0.56, 0.12),
          'fixed',
          'red',
        ).geo(
          new THREE.CylinderGeometry(0.035, 0.05, 1.15, 6)
            .rotateZ(s * 0.24)
            .translate(s * 0.13, 0.56, -0.12),
          'fixed',
          'red',
        );
      k.geo(new THREE.TorusGeometry(0.2, 0.03, 6, 20).translate(0, 1.2, 0), 'fixed', 'dark').box(
        0.5,
        0.05,
        0.36,
        0,
        1.0,
        0,
        'fixed',
        'steel',
      );
      k.box(0.6, 0.34, 0.44, 0.62, 0, 0.1).box(0.64, 0.04, 0.48, 0.62, 0.34, 0.1, 'roof');
      k.geo(
        new THREE.BoxGeometry(1.1, 0.05, 0.12).rotateZ(-0.32).translate(-0.68, 0.36, 0.1),
        'fixed',
        'steel',
      );
      k.cone(0.42, 0.34, -1.18, 0, 0.1, 'fixed', 'ore', 9).cone(
        0.32,
        0.24,
        -0.9,
        0,
        0.6,
        'fixed',
        'soil',
        8,
      );
      if (level > 1)
        k.cone(0.36, 0.3, 0.4, 0, -0.8, 'fixed', 'ore', 9)
          .box(0.4, 0.24, 0.3, 0.95, 0, -0.5, 'wall')
          .box(0.42, 0.03, 0.32, 0.95, 0.24, -0.5, 'roof');
      return k.build();
    }
    case 'forge': {
      k.box(1.1, 0.42, 0.56, 0, 0, 0.32).gable(1.14, 0.62, 0.24, 0, 0.42, 0.32);
      for (let i = 0; i < 1 + level; i += 1) {
        const x = -0.6 + i * 0.44;
        k.cyl(0.2, 0.14, 0.62, x, 0, -0.4, 'fixed', 'dark', 14)
          .cyl(0.13, 0.13, 0.05, x, 0.62, -0.4, 'light', 'ember', 12)
          .ring(0.18, 0.02, x, 0.3, -0.4, 'fixed', 'metal');
      }
      for (const x of [-0.36, 0.36])
        k.cyl(0.06, 0.045, 1.35, x, 0, 0.66, 'fixed', 'red', 10).cyl(
          0.05,
          0.05,
          0.04,
          x,
          1.35,
          0.66,
          'fixed',
          'white',
          10,
        );
      return k.build();
    }
    case 'works': {
      for (let i = 0; i < 1 + level; i += 1) {
        const z = -0.55 + i * 0.42;
        k.box(1.2, 0.26, 0.36, 0, 0, z);
        for (let j = 0; j < 6; j += 1)
          k.geo(
            new THREE.CylinderGeometry(0.1, 0.1, 0.36, 3)
              .rotateX(Math.PI / 2)
              .rotateZ(0.52)
              .translate(-0.5 + j * 0.2, 0.3, z),
            'roof',
            'white',
          );
      }
      k.cyl(0.26, 0.26, 0.3, 0.95, 0, -0.2, 'wall', 'white', 16).dome(
        0.27,
        0.95,
        0.3,
        -0.2,
        'light',
        'glass',
        0.7,
      );
      k.box(0.05, 0.6, 0.05, -0.9, 0, -0.5, 'fixed', 'gold')
        .box(0.05, 0.6, 0.05, -0.9, 0, 0.5, 'fixed', 'gold')
        .box(0.07, 0.06, 1.1, -0.9, 0.6, 0, 'fixed', 'gold');
      return k.build();
    }
    case 'wind':
      // Towers only: the blades turn and are drawn apart.
      k.box(0.3, 0.16, 0.22, 0.2, 0, 0.16).gable(0.33, 0.26, 0.1, 0.2, 0.16, 0.16);
      for (const [x, z] of turbines(level))
        k.cyl(0.05, 0.025, 1.5, x, 0, z, 'fixed', 'white', 8).box(
          0.07,
          0.07,
          0.16,
          x,
          1.48,
          z,
          'fixed',
          'white',
        );
      return k.build();
    case 'solar': {
      k.cyl(0.13, 0.07, 1.25, 0, 0, 0, 'wall', 'white', 12)
        .cyl(0.11, 0.11, 0.16, 0, 1.25, 0, 'light', 'gold', 12)
        .cone(0.12, 0.1, 0, 1.41, 0, 'roof', 'white', 12);
      for (let r = 0; r < 2 + level; r += 1) {
        around(
          10 + r * 6,
          0.62 + r * 0.42,
          (x, z, a) =>
            k
              .geo(
                new THREE.BoxGeometry(0.2, 0.012, 0.15)
                  .rotateX(-0.55)
                  .rotateY(-a - Math.PI / 2)
                  .translate(x, 0.13, z),
                'fixed',
                'panel',
              )
              .geo(
                new THREE.CylinderGeometry(0.01, 0.01, 0.12, 4).translate(x, 0.06, z),
                'fixed',
                'metal',
              ),
          r * 0.2,
        );
      }
      return k.build();
    }
    case 'reactor':
      k.cyl(0.36, 0.36, 0.4, -0.35, 0, -0.1, 'fixed', 'white', 24)
        .dome(0.36, -0.35, 0.4, -0.1, 'fixed', 'white', 0.8, 24)
        .ring(0.37, 0.025, -0.35, 0.4, -0.1, 'light', 'glass');
      k.box(0.7, 0.32, 0.36, 0.3, 0, 0.55).box(0.74, 0.03, 0.4, 0.3, 0.32, 0.55, 'roof');
      for (let i = 0; i < 1 + Math.min(2, level); i += 1)
        k.geo(
          flare(1.05, 0.34).translate(
            0.5 - (i === 2 ? 1.35 : 0),
            0,
            -0.5 + (i === 1 ? 0.0 : 0) - (i === 1 ? 0.78 : 0) + (i === 2 ? -0.35 : 0),
          ),
          'fixed',
          'stone',
        );
      return k.build();
    case 'campus':
      k.box(1.0, 0.34, 0.24, 0, 0, -0.5).gable(1.04, 0.28, 0.14, 0, 0.34, -0.5);
      for (const s of [-1, 1])
        k.box(0.24, 0.28, 0.72, s * 0.5, 0, 0.02).box(
          0.26,
          0.03,
          0.74,
          s * 0.5,
          0.28,
          0.02,
          'roof',
        );
      k.cyl(0.2, 0.2, 0.55, 0, 0, -0.5, 'wall', 'white', 14)
        .dome(0.22, 0, 0.55, -0.5, 'roof', 'white', 1, 18)
        .cyl(0.02, 0.02, 0.2, 0, 0.76, -0.5, 'light', 'gold', 6);
      k.box(0.5, 0.02, 0.5, 0, 0, 0.05, 'fixed', 'leaf');
      if (level > 1)
        k.box(0.26, 0.95, 0.26, 0.9, 0, -0.35, 'glass', 'glass').box(
          0.28,
          0.03,
          0.28,
          0.9,
          0.95,
          -0.35,
          'roof',
        );
      if (level > 2)
        k.cyl(0.26, 0.24, 0.24, -0.95, 0, -0.3, 'fixed', 'white', 16).dome(
          0.25,
          -0.95,
          0.24,
          -0.3,
          'fixed',
          'metal',
          1,
          16,
        );
      return k.build();
    case 'clinic': {
      const h = 0.3 + level * 0.14;
      k.box(1.1, h, 0.32, 0, 0, 0, 'wall')
        .box(0.32, h, 1.1, 0, 0, 0, 'wall')
        .box(1.12, 0.03, 0.34, 0, h, 0, 'fixed', 'leaf')
        .box(0.34, 0.03, 1.12, 0, h, 0, 'fixed', 'leaf');
      k.cyl(0.2, 0.2, 0.05, 0, h + 0.02, 0, 'fixed', 'white', 18)
        .box(0.2, 0.02, 0.05, 0, h + 0.07, 0, 'fixed', 'red')
        .box(0.05, 0.02, 0.2, 0, h + 0.07, 0, 'fixed', 'red');
      return k.build();
    }
    case 'grove':
      k.cyl(0.34, 0.34, 0.06, 0, 0, 0, 'fixed', 'stone', 20);
      around(8, 0.28, (x, z) => k.cyl(0.022, 0.022, 0.32, x, 0.06, z, 'fixed', 'wood', 6));
      k.cone(0.42, 0.24, 0, 0.38, 0, 'roof', 'white', 8).dome(
        0.06,
        0,
        0.1,
        0,
        'light',
        'gold',
        1,
        8,
      );
      k.cyl(0.42, 0.42, 0.02, 0.95, 0, 0.4, 'water', 'water', 20).cyl(
        0.3,
        0.3,
        0.02,
        -0.8,
        0,
        -0.55,
        'water',
        'water',
        18,
      );
      return k.build();
    case 'harbor': {
      k.box(1.7, 0.09, 0.4, 0, 0, 0, 'fixed', 'stone');
      for (let i = 0; i < 2 + level; i += 1)
        k.box(0.12, 0.07, 0.62, -0.72 + i * 0.44, 0, 0.45, 'fixed', 'wood');
      for (let i = 0; i < 1 + level; i += 1) {
        const x = -0.55 + i * 0.5;
        k.box(0.04, 0.62, 0.04, x, 0.09, 0.1, 'fixed', 'gold')
          .box(0.04, 0.62, 0.04, x + 0.16, 0.09, 0.1, 'fixed', 'gold')
          .box(0.24, 0.05, 0.06, x + 0.08, 0.7, 0.1, 'fixed', 'gold')
          .box(0.05, 0.05, 0.66, x + 0.08, 0.74, 0.28, 'fixed', 'gold');
      }
      k.cyl(0.1, 0.07, 0.85, 0.95, 0, -0.1, 'fixed', 'white', 12)
        .cyl(0.07, 0.07, 0.1, 0.95, 0.85, -0.1, 'light', 'gold', 10)
        .cone(0.1, 0.1, 0.95, 0.95, -0.1, 'roof', 'white', 10);
      for (let i = 0; i < 9; i += 1)
        k.box(
          0.16,
          0.07,
          0.07,
          -0.7 + (i % 3) * 0.18,
          0.09 + Math.floor(i / 3) * 0.07,
          -0.08,
          'fixed',
          (['red', 'panel', 'gold'] as const)[i % 3]!,
        );
      return k.build();
    }
    case 'spaceport': {
      k.cyl(0.7, 0.7, 0.05, 0, 0, 0, 'fixed', 'dark', 28).ring(
        0.6,
        0.02,
        0,
        0.055,
        0,
        'light',
        'gold',
      );
      k.box(0.12, 1.9, 0.12, -0.34, 0.05, 0, 'fixed', 'red');
      for (let i = 1; i < 5; i += 1) k.box(0.3, 0.03, 0.06, -0.2, i * 0.4, 0, 'fixed', 'steel');
      k.box(0.9, 0.42, 0.5, 1.15, 0, 0.45).geo(
        new THREE.CylinderGeometry(0.28, 0.28, 0.92, 16, 1, false, 0, Math.PI)
          .rotateZ(Math.PI / 2)
          .rotateX(-Math.PI / 2)
          .scale(1, 0.6, 0.94)
          .translate(1.15, 0.42, 0.45),
        'roof',
        'white',
      );
      k.cyl(0.06, 0.06, 0.8, 1.1, 0, -0.5, 'wall', 'white', 10).cyl(
        0.13,
        0.15,
        0.13,
        1.1,
        0.8,
        -0.5,
        'light',
        'glass',
        12,
      );
      around(3, 0.98, (x, z) => k.dome(0.15, x, 0.05, z, 'fixed', 'white', 1.6, 12), 2.2);
      return k.build();
    }
    case 'bastion': {
      // A star of five points, a keep, and an ear to the sky.
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * TAU;
        const r = i % 2 ? 0.72 : 1.12;
        if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      s.closePath();
      k.geo(
        new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }).rotateX(-Math.PI / 2),
        'fixed',
        'stone',
      );
      k.box(0.6, 0.3, 0.6, 0, 0.2, 0).box(0.64, 0.05, 0.64, 0, 0.5, 0, 'roof');
      around(5, 0.98, (x, z) =>
        k
          .cyl(0.09, 0.09, 0.22, x, 0.2, z, 'fixed', 'dark', 10)
          .dome(0.09, x, 0.42, z, 'roof', 'white', 0.8, 10),
      );
      k.cyl(0.04, 0.04, 0.4, 0, 0.55, 0, 'fixed', 'steel', 8).geo(
        new THREE.SphereGeometry(0.28, 18, 6, 0, TAU, 0, 0.9)
          .rotateX(-2.2)
          .translate(0, 1.08, 0.12),
        'fixed',
        'white',
      );
      if (level > 1)
        around(
          4,
          0.42,
          (x, z) =>
            k
              .cyl(0.05, 0.05, 0.5, x, 0.5, z, 'wall', 'white', 8)
              .cone(0.08, 0.12, x, 1, z, 'roof', 'white', 8),
          0.785,
        );
      return k.build();
    }
  }
}

/** Where the turbines of a wind farm stand. */
export function turbines(level: number): [number, number][] {
  const spots: [number, number][] = [
    [-0.5, -0.9],
    [0.8, -0.7],
    [-1.5, 0.1],
    [0.1, 1.2],
    [1.6, 0.4],
    [-0.9, 1.5],
    [2.1, -0.9],
    [-2.1, -1.0],
    [1.1, 1.9],
    [-0.2, -2.1],
    [-2.4, 0.9],
    [2.5, 1.2],
  ];
  return spots.slice(0, 3 + level * 3);
}

export function blades(): THREE.BufferGeometry {
  const k = new Kit();
  for (let i = 0; i < 3; i += 1)
    k.geo(
      new THREE.BoxGeometry(0.035, 0.62, 0.012).translate(0, 0.33, 0).rotateZ((i / 3) * TAU),
      'fixed',
      'white',
    );
  return k.geo(new THREE.SphereGeometry(0.04, 8, 6), 'fixed', 'metal').build();
}

export function rocket(): THREE.BufferGeometry {
  const k = new Kit();
  k.cyl(0.11, 0.11, 1.1, 0, 0.12, 0, 'fixed', 'white', 14)
    .cone(0.11, 0.3, 0, 1.22, 0, 'fixed', 'red', 14)
    .cyl(0.1, 0.07, 0.1, 0, 0.03, 0, 'fixed', 'dark', 12);
  around(3, 0.14, (x, z) =>
    k
      .cyl(0.045, 0.045, 0.62, x, 0.08, z, 'fixed', 'metal', 8)
      .cone(0.045, 0.12, x, 0.7, z, 'fixed', 'red', 8),
  );
  return k.build();
}

/** What is left of the old world: a broken ring, still faintly awake. */
export function ruin(): THREE.BufferGeometry {
  const k = new Kit();
  k.geo(
    new THREE.TorusGeometry(1.35, 0.13, 8, 40, Math.PI * 1.32).rotateZ(0.35).translate(0, 0.62, 0),
    'fixed',
    'dark',
  );
  k.geo(
    new THREE.TorusGeometry(1.35, 0.03, 6, 40, Math.PI * 1.28)
      .rotateZ(0.42)
      .translate(0, 0.62, 0.13),
    'light',
    'violet',
  );
  around(9, 1.9, (x, z, a, i) =>
    k.box(
      0.2 + (i % 3) * 0.08,
      0.3 + ((i * 7) % 5) * 0.16,
      0.2,
      x,
      -0.05,
      z,
      'fixed',
      'dark',
      a + i,
    ),
  );
  k.geo(
    new THREE.OctahedronGeometry(0.2).scale(0.8, 1.7, 0.8).translate(0, 0.75, 0),
    'light',
    'violet',
  );
  return k.build();
}

export function crane(): THREE.BufferGeometry {
  const k = new Kit();
  return k
    .box(0.05, 1.3, 0.05, 0, 0, 0, 'fixed', 'gold')
    .box(0.95, 0.04, 0.04, 0.25, 1.3, 0, 'fixed', 'gold')
    .box(0.14, 0.1, 0.08, -0.2, 1.22, 0, 'fixed', 'dark')
    .box(0.012, 0.5, 0.012, 0.6, 0.82, 0, 'fixed', 'dark')
    .box(0.09, 0.06, 0.09, 0.6, 0.76, 0, 'fixed', 'stone')
    .build();
}
