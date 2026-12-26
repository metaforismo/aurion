// The small objects of the menus, modelled in code: brass, enamel, ivory and
// glass, the materials of an astrolabe. `build.mjs` bundles this file, renders
// each object once and saves the pictures in `public/art/emblems/`.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const PI = Math.PI;
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
const enamel = (color) =>
  phys({ color, roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 });
const M = {
  bowl: phys({ color: '#efe3cc', roughness: 0.4, side: THREE.DoubleSide }),
  brass: phys({ color: '#e3ab4c', metalness: 0.95, roughness: 0.26 }),
  gold: phys({ color: '#ffd277', metalness: 0.9, roughness: 0.2 }),
  bronze: phys({ color: '#a8703a', metalness: 0.85, roughness: 0.38 }),
  steel: phys({ color: '#b9c6d4', metalness: 0.9, roughness: 0.28 }),
  iron: phys({ color: '#59657a', metalness: 0.8, roughness: 0.42 }),
  dark: phys({ color: '#1b2438', metalness: 0.4, roughness: 0.45, clearcoat: 0.6 }),
  navy: enamel('#143a86'),
  sky: enamel('#1f7cc8'),
  teal: enamel('#0c8272'),
  red: enamel('#b5210f'),
  orange: enamel('#e0670f'),
  violet: enamel('#5a34c0'),
  tealCloth: phys({ color: '#0f8576', roughness: 0.6, side: THREE.DoubleSide }),
  redCloth: phys({ color: '#b52a1c', roughness: 0.6, side: THREE.DoubleSide }),
  green: enamel('#2f7f25'),
  leaf: phys({ color: '#5a9f24', roughness: 0.6 }),
  ivory: phys({ color: '#efdfc2', roughness: 0.42, clearcoat: 0.35 }),
  stone: phys({ color: '#bdae92', roughness: 0.75 }),
  wood: phys({ color: '#74431f', roughness: 0.6, clearcoat: 0.3 }),
  soil: phys({ color: '#8a5b3c', roughness: 0.9 }),
  rust: phys({ color: '#b4481f', roughness: 0.85 }),
  moon: phys({ color: '#a9a7a2', roughness: 0.92 }),
  glass: phys({
    color: '#bfe9ff',
    roughness: 0.06,
    metalness: 0,
    transparent: true,
    opacity: 0.36,
    clearcoat: 1,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
  lamp: phys({ color: '#ffc860', emissive: '#ff9d1e', emissiveIntensity: 0.75 }),
  aqua: phys({ color: '#25b7dc', emissive: '#0c8fc4', emissiveIntensity: 0.6, roughness: 0.2 }),
  ember: phys({ color: '#ff8a3a', emissive: '#ff4a0a', emissiveIntensity: 0.9 }),
  flare: phys({ color: '#a178ff', emissive: '#6a33ff', emissiveIntensity: 0.6 }),
};

class Kit {
  g = new THREE.Group();
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, M[mat]);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = mat !== 'glass';
    m.receiveShadow = mat !== 'glass';
    this.g.add(m);
    return this;
  }
  box(w, h, d, mat, x, y, z, rx, ry, rz, r = 0.03) {
    const q = Math.min(r, w / 2.2, h / 2.2, d / 2.2);
    const e = Math.min(0.045, q);
    const [a, b, c] = [w / 2 - e, h / 2 - e, Math.max(0.002, q - e)];
    const o = new THREE.Shape();
    o.moveTo(-a + c, -b);
    o.lineTo(a - c, -b).quadraticCurveTo(a, -b, a, -b + c);
    o.lineTo(a, b - c).quadraticCurveTo(a, b, a - c, b);
    o.lineTo(-a + c, b).quadraticCurveTo(-a, b, -a, b - c);
    o.lineTo(-a, -b + c).quadraticCurveTo(-a, -b, -a + c, -b);
    const g = new THREE.ExtrudeGeometry(o, {
      depth: d - e * 2,
      bevelEnabled: true,
      bevelSize: e,
      bevelThickness: e,
      bevelSegments: 4,
      curveSegments: 8,
    }).translate(0, 0, -(d / 2 - e));
    return this.add(g, mat, x, y, z, rx, ry, rz);
  }
  cyl(r0, r1, h, mat, x, y, z, rx, ry, rz, seg = 48) {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, seg), mat, x, y, z, rx, ry, rz);
  }
  sph(r, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
    return this.add(new THREE.SphereGeometry(r, 48, 32).scale(sx, sy, sz), mat, x, y, z);
  }
  tor(r, t, mat, x, y, z, rx, ry, rz, arc = PI * 2) {
    return this.add(new THREE.TorusGeometry(r, t, 18, 72, arc), mat, x, y, z, rx, ry, rz);
  }
  turn(points, mat, x, y, z, rx, ry, rz, seg = 64) {
    // Drawn from the bottom up, whichever way it was written: faces look out.
    if (points[0][1] > points.at(-1)[1]) points = [...points].reverse();
    const curve = new THREE.CatmullRomCurve3(points.map(([a, b]) => new THREE.Vector3(a, b, 0)));
    const v = curve.getPoints(48).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
    return this.add(new THREE.LatheGeometry(v, seg), mat, x, y, z, rx, ry, rz);
  }
  cut(pts, depth, mat, x, y, z, rx, ry, rz, bevel = 0.025) {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    return this.shape(s, depth, mat, x, y, z, rx, ry, rz, bevel);
  }
  shape(s, depth, mat, x, y, z, rx, ry, rz, bevel = 0.025) {
    const g = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 4,
      curveSegments: 32,
    }).translate(0, 0, -depth / 2);
    return this.add(g, mat, x, y, z, rx, ry, rz);
  }
  tube(pts, r, mat, closed = false) {
    const c = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p)),
      closed,
    );
    return this.add(new THREE.TubeGeometry(c, 90, r, 12, closed), mat);
  }
  /** Another kit's work, placed. */
  put(kit, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    kit.g.position.set(x, y, z);
    kit.g.rotation.set(rx, ry, rz);
    kit.g.scale.setScalar(s);
    this.g.add(kit.g);
    return this;
  }
}
const kit = (fn) => {
  const k = new Kit();
  fn(k);
  return k;
};
const ring = (n, fn, start = 0) => {
  for (let i = 0; i < n; i += 1) fn(start + (i / n) * PI * 2, i);
};
const gear = (r, teeth, hole) => {
  const s = new THREE.Shape();
  const n = teeth * 4;
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * PI * 2;
    const q = i % 4 === 1 || i % 4 === 2 ? r : r * 0.78;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
  }
  s.holes.push(new THREE.Path().absarc(0, 0, hole, 0, PI * 2, true));
  return s;
};
const star = (r, q, n = 5) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = PI / 2 + (i / (n * 2)) * PI * 2;
    return [Math.cos(a) * (i % 2 ? q : r), Math.sin(a) * (i % 2 ? q : r)];
  });
const crest = (w, h) => {
  const s = new THREE.Shape();
  s.moveTo(0, h);
  s.quadraticCurveTo(w * 0.55, h * 0.98, w, h * 0.74);
  s.quadraticCurveTo(w * 1.02, -h * 0.35, 0, -h);
  s.quadraticCurveTo(-w * 1.02, -h * 0.35, -w, h * 0.74);
  s.quadraticCurveTo(-w * 0.55, h * 0.98, 0, h);
  return s;
};
const rocketKit = (hull = 'ivory', trim = 'red') =>
  kit((k) => {
    k.turn(
      [
        [0, 1.25],
        [0.13, 1.02],
        [0.28, 0.6],
        [0.31, 0.1],
        [0.28, -0.42],
        [0.2, -0.62],
      ],
      hull,
    )
      .turn(
        [
          [0, 1.27],
          [0.07, 1.15],
          [0.14, 1.0],
          [0.185, 0.88],
        ],
        trim,
      )
      .cyl(0.2, 0.17, 0.14, 'iron', 0, -0.68, 0)
      .tor(0.305, 0.03, 'brass', 0, 0.02, 0, PI / 2)
      .tor(0.12, 0.035, 'brass', 0, 0.45, 0.27, -0.12)
      .sph(0.11, 'aqua', 0, 0.45, 0.24, 1, 1, 0.5);
    ring(
      3,
      (a) => {
        k.put(
          kit((f) =>
            f.cut(
              [
                [0.2, 0.08],
                [0.62, -0.52],
                [0.62, -0.84],
                [0.22, -0.5],
              ],
              0.05,
              trim,
            ),
          ),
          0,
          0,
          0,
          0,
          a,
          0,
        );
      },
      0.5,
    );
    k.turn(
      [
        [0.13, -0.72],
        [0.17, -0.9],
        [0.08, -1.15],
        [0, -1.35],
      ],
      'ember',
    );
  });
const planetKit = (mat, r = 0.72) => kit((k) => k.sph(r, mat));
const satKit = () =>
  kit((k) => {
    k.box(0.42, 0.56, 0.42, 'gold').cyl(0.08, 0.08, 1.9, 'steel', 0, 0, 0, 0, 0, PI / 2, 12);
    for (const s of [-1, 1]) {
      k.box(0.78, 0.5, 0.04, 'steel', s * 0.75, 0, 0);
      for (let i = 0; i < 3; i += 1)
        k.box(0.22, 0.42, 0.06, 'navy', s * (0.5 + i * 0.25), 0, 0, 0, 0, 0, 0.01);
    }
    k.turn(
      [
        [0, 0],
        [0.18, 0.04],
        [0.32, 0.16],
        [0.36, 0.24],
      ],
      'bowl',
      0,
      -0.3,
      0,
      PI,
    )
      .cyl(0.015, 0.015, 0.3, 'steel', 0, -0.42, 0)
      .sph(0.045, 'ember', 0, -0.58, 0);
  });
const dishKit = () =>
  kit((k) => {
    k.turn(
      [
        [0, 0],
        [0.35, 0.05],
        [0.66, 0.22],
        [0.86, 0.5],
      ],
      'bowl',
    )
      .tor(0.86, 0.03, 'brass', 0, 0.5, 0, PI / 2)
      .sph(0.08, 'ember', 0, 0.78, 0);
    ring(3, (a) =>
      k.tube(
        [
          [Math.cos(a) * 0.7, 0.3, Math.sin(a) * 0.7],
          [0, 0.78, 0],
        ],
        0.018,
        'steel',
      ),
    );
  });
const planeKit = (hull, trim, stealth = false) =>
  kit((k) => {
    if (stealth) {
      k.cut(
        [
          [0, 0.7],
          [1.3, -0.35],
          [1.12, -0.52],
          [0.72, -0.22],
          [0.4, -0.56],
          [0, -0.26],
          [-0.4, -0.56],
          [-0.72, -0.22],
          [-1.12, -0.52],
          [-1.3, -0.35],
        ],
        0.07,
        hull,
        0,
        0,
        0,
        -PI / 2,
        0,
        0,
        0.05,
      ).sph(0.22, trim, 0, 0.08, -0.2, 0.8, 0.55, 1.5);
      return;
    }
    k.turn(
      [
        [0, 1.15],
        [0.07, 0.9],
        [0.16, 0.5],
        [0.18, -0.2],
        [0.14, -0.8],
        [0.09, -0.95],
      ],
      hull,
      0,
      0,
      0,
      -PI / 2,
    )
      .cut(
        [
          [0.1, 0.3],
          [1.0, -0.42],
          [1.0, -0.62],
          [0.1, -0.5],
        ],
        0.03,
        trim,
        0,
        0,
        0,
        -PI / 2,
      )
      .cut(
        [
          [-0.1, 0.3],
          [-1.0, -0.42],
          [-1.0, -0.62],
          [-0.1, -0.5],
        ],
        0.03,
        trim,
        0,
        0,
        0,
        -PI / 2,
      )
      .cut(
        [
          [0.05, -0.62],
          [0.48, -0.98],
          [0.48, -1.1],
          [0.05, -1.0],
        ],
        0.025,
        trim,
        0,
        0.02,
        0,
        -PI / 2,
      )
      .cut(
        [
          [-0.05, -0.62],
          [-0.48, -0.98],
          [-0.48, -1.1],
          [-0.05, -1.0],
        ],
        0.025,
        trim,
        0,
        0.02,
        0,
        -PI / 2,
      )
      .cut(
        [
          [0.5, 0.05],
          [0.98, 0.52],
          [1.14, 0.52],
          [1.0, 0.05],
        ],
        0.03,
        trim,
        0,
        0.08,
        0,
        0,
        -PI / 2,
      )
      .sph(0.13, 'aqua', 0, 0.12, -0.42, 0.75, 0.75, 1.8)
      .cyl(0.1, 0.08, 0.12, 'ember', 0, 0, 1.0, PI / 2);
  });
const treeOf = (k, x, z, s) =>
  k.cyl(0.03 * s, 0.03 * s, 0.2 * s, 'wood', x, 0.1 * s, z).sph(0.17 * s, 'leaf', x, 0.3 * s, z);

/** name → [model, turn of the object, tilt] */
export const EMBLEMS = {
  coins: (k) => {
    const stack = (n, x, z, wob) => {
      for (let i = 0; i < n; i += 1)
        k.cyl(
          0.42,
          0.42,
          0.11,
          i % 2 ? 'gold' : 'brass',
          x + Math.sin(i * wob) * 0.03,
          i * 0.125,
          z,
        ).tor(0.4, 0.028, 'gold', x + Math.sin(i * wob) * 0.03, i * 0.125 + 0.055, z, PI / 2);
    };
    stack(7, -0.32, -0.2, 2.1);
    stack(4, 0.5, 0.05, 1.4);
    k.put(
      kit((c) =>
        c
          .cyl(0.42, 0.42, 0.11, 'brass', 0, 0, 0, PI / 2)
          .tor(0.4, 0.03, 'gold', 0, 0, 0.055)
          .cut(star(0.25, 0.11), 0.04, 'gold', 0, 0, 0.06),
      ),
      -0.08,
      0.36,
      0.62,
      -0.28,
      0.2,
      0.1,
    );
  },
  flask: (k) => {
    k.turn(
      [
        [0.17, 1.05],
        [0.15, 0.95],
        [0.15, 0.5],
        [0.3, 0.22],
        [0.68, -0.5],
        [0.66, -0.68],
        [0, -0.72],
      ],
      'glass',
    )
      .turn(
        [
          [0, 0.02],
          [0.33, 0.0],
          [0.4, -0.12],
          [0.62, -0.52],
          [0.58, -0.64],
          [0, -0.67],
        ],
        'aqua',
      )
      .tor(0.18, 0.045, 'brass', 0, 1.05, 0, PI / 2)
      .tor(0.17, 0.03, 'brass', 0, 0.5, 0, PI / 2)
      .cyl(0.72, 0.62, 0.1, 'brass', 0, -0.78, 0);
    for (const [x, y, z, r] of [
      [0.05, 0.2, 0, 0.07],
      [-0.07, 0.42, 0.03, 0.05],
      [0.04, 0.66, 0, 0.04],
      [0.02, 1.25, 0, 0.07],
      [-0.12, 1.42, 0, 0.045],
    ])
      k.sph(r, 'aqua', x, y, z);
  },
  shield: (k) => {
    k.shape(crest(0.8, 0.98), 0.1, 'brass', 0, 0, 0, 0, 0, 0, 0.05)
      .shape(crest(0.66, 0.82), 0.1, 'navy', 0, 0, 0.06, 0, 0, 0, 0.03)
      .cut(star(0.42, 0.17), 0.08, 'gold', 0, 0.1, 0.16);
    for (const s of [-1, 1])
      k.put(
        kit((w) =>
          w
            .cut(
              [
                [0, 1.5],
                [0.07, 1.36],
                [0.07, 0.1],
                [-0.07, 0.1],
                [-0.07, 1.36],
              ],
              0.03,
              'steel',
            )
            .box(0.4, 0.09, 0.12, 'brass', 0, 0.06, 0)
            .cyl(0.05, 0.05, 0.3, 'wood', 0, -0.12, 0)
            .sph(0.08, 'gold', 0, -0.3, 0),
        ),
        s * 0.72,
        -0.86,
        -0.16,
        0,
        0,
        s * 0.72,
      );
  },
  spyglass: (k) =>
    k
      .cyl(0.3, 0.26, 0.62, 'brass', -0.62, 0, 0, 0, 0, PI / 2)
      .cyl(0.24, 0.24, 0.62, 'navy', 0, 0, 0, 0, 0, PI / 2)
      .cyl(0.18, 0.18, 0.55, 'brass', 0.52, 0, 0, 0, 0, PI / 2)
      .cyl(0.2, 0.2, 0.1, 'gold', 0.82, 0, 0, 0, 0, PI / 2)
      .tor(0.31, 0.045, 'gold', -0.93, 0, 0, 0, PI / 2)
      .tor(0.26, 0.035, 'gold', -0.31, 0, 0, 0, PI / 2)
      .tor(0.24, 0.03, 'gold', 0.3, 0, 0, 0, PI / 2)
      .cyl(0.27, 0.27, 0.03, 'aqua', -0.93, 0, 0, 0, 0, PI / 2),
  flags: (k) => {
    for (const [s, m] of [
      [-1, 'teal'],
      [1, 'red'],
    ])
      k.put(
        kit((f) => {
          const g = new THREE.PlaneGeometry(0.95, 0.6, 30, 10);
          const p = g.getAttribute('position');
          for (let i = 0; i < p.count; i += 1) p.setZ(i, Math.sin((p.getX(i) + 0.5) * 5) * 0.08);
          g.computeVertexNormals();
          f.cyl(0.035, 0.035, 2.0, 'wood', 0, 0, 0)
            .sph(0.085, 'gold', 0, 1.05, 0)
            .add(g, `${m}Cloth`, s * 0.5, 0.65, 0)
            .cut(star(0.13, 0.055), 0.03, 'gold', s * 0.42, 0.65, 0.11);
        }),
        s * 0.1,
        0,
        s * 0.06,
        0,
        0,
        -s * 0.36,
      );
    k.cyl(0.42, 0.34, 0.16, 'brass', 0, -0.98, 0).tor(0.4, 0.03, 'gold', 0, -1.0, 0, PI / 2);
  },
  temple: (k) => {
    k.box(2.0, 0.12, 1.2, 'stone', 0, -0.72, 0)
      .box(1.8, 0.12, 1.05, 'ivory', 0, -0.6, 0)
      .box(1.8, 0.14, 1.05, 'ivory', 0, 0.42, 0)
      .box(1.45, 0.86, 0.7, 'stone', 0, -0.1, 0)
      .cut(
        [
          [-1.0, 0],
          [1.0, 0],
          [0, 0.5],
        ],
        1.0,
        'ivory',
        0,
        0.5,
        0,
      )
      .cut(
        [
          [-0.7, 0],
          [0.7, 0],
          [0, 0.34],
        ],
        1.02,
        'brass',
        0,
        0.56,
        0.05,
      );
    for (let i = 0; i < 5; i += 1)
      for (const z of [-0.42, 0.42])
        k.cyl(0.09, 0.075, 0.86, 'ivory', -0.72 + i * 0.36, -0.1, z).box(
          0.22,
          0.06,
          0.22,
          'brass',
          -0.72 + i * 0.36,
          0.33,
          z,
        );
    k.cyl(0.02, 0.02, 0.4, 'gold', 0, 1.15, 0).cut(
      [
        [0, 0],
        [0.34, 0.1],
        [0, 0.2],
      ],
      0.02,
      'red',
      0.02,
      1.14,
      0,
    );
  },
  globe: (k) => {
    k.sph(0.7, 'sky')
      .tor(0.88, 0.045, 'brass', 0, 0, 0, 0, 0, 0.4)
      .tor(0.715, 0.014, 'gold', 0, 0, 0, PI / 2)
      .tor(0.715, 0.014, 'gold', 0, 0, 0, 0, PI / 4)
      .tor(0.715, 0.014, 'gold', 0, 0, 0, 0, -PI / 4);
    for (const [a, b, r] of [
      [0.4, 0.5, 0.34],
      [0.9, -0.2, 0.28],
      [2.2, 0.3, 0.36],
      [3.6, 0.1, 0.4],
      [5.2, 0.6, 0.26],
      [5.4, -0.3, 0.3],
    ])
      k.sph(
        r,
        'leaf',
        Math.cos(a) * Math.cos(b) * 0.46,
        Math.sin(b) * 0.46,
        Math.sin(a) * Math.cos(b) * 0.46,
        1,
        0.9,
        1,
      );
    k.cyl(0.05, 0.05, 0.3, 'brass', 0, -0.98, 0)
      .cyl(0.5, 0.36, 0.14, 'wood', 0, -1.16, 0)
      .tor(0.44, 0.03, 'brass', 0, -1.1, 0, PI / 2);
  },
  orbit: (k) => {
    k.sph(0.56, 'navy')
      .tor(0.9, 0.05, 'gold', 0, 0, 0, PI / 2 - 0.28, 0.25)
      .tor(1.05, 0.02, 'brass', 0, 0, 0, PI / 2 - 0.28, 0.25)
      .put(rocketKit(), 0.75, 0.62, 0.42, 0.2, 0, -0.75, 0.42)
      .sph(0.1, 'moon', -0.86, -0.42, 0.42);
    for (const [y, r] of [
      [0.2, 0.525],
      [-0.05, 0.562],
      [-0.28, 0.488],
    ])
      k.tor(r, 0.014, 'sky', 0, y, 0, PI / 2);
  },
  crane: (k) => {
    k.cyl(0.62, 0.54, 0.14, 'stone', 0, -1.0, 0);
    for (const [x, z] of [
      [-0.11, -0.11],
      [0.11, -0.11],
      [-0.11, 0.11],
      [0.11, 0.11],
    ])
      k.box(0.05, 1.7, 0.05, 'orange', x, -0.1, z);
    for (let i = 0; i < 6; i += 1) k.box(0.24, 0.035, 0.24, 'orange', 0, -0.8 + i * 0.28, 0);
    k.box(0.3, 0.26, 0.3, 'ivory', 0, 0.82, 0)
      .box(0.2, 0.12, 0.05, 'aqua', 0.05, 0.84, 0.15)
      .box(1.75, 0.09, 0.12, 'orange', 0.42, 1.02, 0)
      .box(0.32, 0.26, 0.24, 'iron', -0.48, 0.95, 0)
      .tube(
        [
          [0, 1.32, 0],
          [0.7, 1.16, 0],
          [1.25, 1.05, 0],
        ],
        0.014,
        'steel',
      )
      .tube(
        [
          [0, 1.32, 0],
          [-0.45, 1.06, 0],
        ],
        0.014,
        'steel',
      )
      .box(0.06, 0.34, 0.06, 'orange', 0, 1.18, 0)
      .cyl(0.012, 0.012, 0.75, 'steel', 1.0, 0.62, 0)
      .box(0.42, 0.28, 0.3, 'teal', 1.0, 0.14, 0)
      .box(0.44, 0.05, 0.32, 'brass', 1.0, 0.14, 0);
  },
  heart: (k) => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.85);
    s.bezierCurveTo(-1.25, 0.0, -0.95, 0.95, -0.42, 0.9);
    s.bezierCurveTo(-0.15, 0.88, 0, 0.65, 0, 0.5);
    s.bezierCurveTo(0, 0.65, 0.15, 0.88, 0.42, 0.9);
    s.bezierCurveTo(0.95, 0.95, 1.25, 0.0, 0, -0.85);
    k.shape(s, 0.16, 'red', 0, 0, 0, 0, 0, 0, 0.16).shape(
      s,
      0.12,
      'brass',
      0,
      0,
      -0.1,
      0,
      0,
      0,
      0.2,
    );
  },
  sun: (k) => {
    k.sph(0.46, 'lamp').tor(0.62, 0.05, 'brass');
    ring(12, (a, i) =>
      k.put(
        kit((r) =>
          r.cut(
            i % 2
              ? [
                  [-0.07, 0],
                  [0.07, 0],
                  [0, 0.26],
                ]
              : [
                  [-0.1, 0],
                  [0.1, 0],
                  [0, 0.44],
                ],
            0.06,
            'gold',
          ),
        ),
        Math.cos(a) * 0.7,
        Math.sin(a) * 0.7,
        0,
        0,
        0,
        a - PI / 2,
      ),
    );
  },
  trophy: (k) => {
    k.turn(
      [
        [0.55, 0.85],
        [0.54, 0.5],
        [0.4, 0.12],
        [0.12, -0.1],
        [0.08, -0.3],
        [0.1, -0.45],
        [0.34, -0.55],
      ],
      'gold',
    )
      .turn(
        [
          [0, 0.3],
          [0.3, 0.42],
          [0.5, 0.8],
        ],
        'brass',
      )
      .tor(0.55, 0.035, 'brass', 0, 0.85, 0, PI / 2)
      .tor(0.27, 0.05, 'brass', 0.58, 0.45, 0)
      .tor(0.27, 0.05, 'brass', -0.58, 0.45, 0)
      .box(0.86, 0.3, 0.86, 'wood', 0, -0.74, 0)
      .box(0.44, 0.14, 0.03, 'gold', 0, -0.74, 0.44)
      .cut(star(0.2, 0.09), 0.05, 'ivory', 0, 0.42, 0.5);
  },
  hourglass: (k) => {
    k.turn(
      [
        [0.45, 0.7],
        [0.44, 0.45],
        [0.06, 0],
        [0.44, -0.45],
        [0.45, -0.7],
      ],
      'glass',
    )
      .turn(
        [
          [0, 0.3],
          [0.32, 0.32],
          [0.18, 0.14],
          [0.03, 0],
        ],
        'lamp',
      )
      .turn(
        [
          [0, -0.22],
          [0.2, -0.45],
          [0.41, -0.62],
          [0, -0.68],
        ],
        'lamp',
      )
      .cyl(0.58, 0.58, 0.12, 'brass', 0, 0.76, 0)
      .cyl(0.58, 0.58, 0.12, 'brass', 0, -0.76, 0);
    ring(3, (a) => k.cyl(0.045, 0.045, 1.45, 'wood', Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5), 0.5);
  },
  gears: (k) =>
    k
      .shape(gear(0.72, 11, 0.24), 0.2, 'brass', -0.2, 0.18, 0)
      .shape(gear(0.46, 8, 0.15), 0.2, 'steel', 0.72, -0.42, 0.04, 0, 0, 0.22)
      .tor(0.3, 0.05, 'gold', -0.2, 0.18, 0.12)
      .cyl(0.13, 0.13, 0.34, 'iron', -0.2, 0.18, 0, PI / 2)
      .cyl(0.09, 0.09, 0.32, 'iron', 0.72, -0.42, 0.04, PI / 2),
  chip: (k) => {
    k.box(1.3, 0.12, 1.3, 'teal')
      .box(0.8, 0.12, 0.8, 'dark', 0, 0.1, 0)
      .box(0.42, 0.05, 0.42, 'aqua', 0, 0.17, 0);
    for (let i = 0; i < 6; i += 1)
      for (const s of [-1, 1])
        k.box(0.09, 0.05, 0.3, 'gold', -0.5 + i * 0.2, 0, s * 0.72).box(
          0.3,
          0.05,
          0.09,
          'gold',
          s * 0.72,
          0,
          -0.5 + i * 0.2,
        );
    for (const [x, z] of [
      [-0.54, -0.54],
      [0.54, 0.54],
      [0.54, -0.54],
      [-0.54, 0.54],
    ])
      k.cyl(0.05, 0.05, 0.08, 'gold', x, 0.06, z);
  },
  atom: (k) => {
    for (const a of [0, PI / 3, -PI / 3])
      k.put(
        kit((r) =>
          r
            .add(new THREE.TorusGeometry(0.95, 0.035, 16, 90).scale(1, 0.38, 1), 'brass')
            .sph(0.1, 'aqua', 0.95, 0, 0),
        ),
        0,
        0,
        0,
        0,
        0,
        a + 0.3,
      );
    for (const [x, y, z, m] of [
      [0.1, 0.08, 0.08, 'red'],
      [-0.12, 0.05, 0.06, 'ivory'],
      [0, -0.12, 0.08, 'red'],
      [0.02, 0.05, -0.12, 'ivory'],
      [0.12, -0.08, -0.05, 'ivory'],
      [-0.1, -0.1, -0.08, 'red'],
      [0, 0.17, -0.02, 'ivory'],
    ])
      k.sph(0.15, m, x, y, z);
  },
  reactor: (k) => {
    k.cyl(1.0, 0.95, 0.1, 'stone', 0, -0.72, 0);
    const tower = (x, z, s) =>
      k
        .turn(
          [
            [0.5 * s, 0],
            [0.36 * s, 0.45 * s],
            [0.3 * s, 0.85 * s],
            [0.34 * s, 1.2 * s],
          ],
          'ivory',
          x,
          -0.68,
          z,
        )
        .tor(0.34 * s, 0.03, 'red', x, -0.68 + 1.2 * s, z, PI / 2)
        .sph(0.24 * s, 'ivory', x + 0.04, -0.4 + 1.32 * s, z)
        .sph(0.18 * s, 'ivory', x + 0.2, -0.3 + 1.42 * s, z);
    tower(-0.4, -0.3, 1);
    tower(0.42, -0.42, 0.8);
    k.cyl(0.3, 0.3, 0.42, 'ivory', 0.2, -0.46, 0.42)
      .sph(0.3, 'steel', 0.2, -0.25, 0.42, 1, 0.8, 1)
      .tor(0.305, 0.025, 'aqua', 0.2, -0.3, 0.42, PI / 2)
      .box(0.4, 0.26, 0.34, 'navy', -0.45, -0.54, 0.5);
  },
  tokamak: (k) => {
    k.tor(0.62, 0.2, 'flare', 0, 0, 0, PI / 2)
      .cyl(0.16, 0.16, 1.05, 'brass')
      .cyl(0.95, 0.95, 0.12, 'iron', 0, -0.62, 0)
      .cyl(0.4, 0.3, 0.12, 'steel', 0, 0.55, 0);
    ring(10, (a) =>
      k.put(
        kit((c) => c.tor(0.32, 0.055, 'steel', 0.62, 0, 0)),
        0,
        0,
        0,
        0,
        a,
        0,
      ),
    );
  },
  satellite: (k) => k.put(satKit(), 0, 0, 0, 0.35, 0.45, 0.35),
  constellation: (k) => {
    k.sph(0.5, 'navy')
      .tor(0.515, 0.012, 'sky', 0, 0, 0, PI / 2)
      .tor(0.515, 0.012, 'sky');
    for (const [r, a] of [
      [0.4, 0],
      [-0.7, 1.2],
    ])
      k.tor(0.95, 0.015, 'gold', 0, 0, 0, PI / 2 + r, a);
    k.put(satKit(), 0.7, 0.62, 0.3, 0.3, 0.4, 0.3, 0.34)
      .put(satKit(), -0.86, 0.14, 0.35, 0.3, -0.4, -0.5, 0.34)
      .put(satKit(), 0.3, -0.8, 0.42, 0.2, 0.2, 0.8, 0.34);
  },
  weather: (k) => {
    k.sph(0.36, 'lamp', 0.42, 0.4, -0.2);
    for (const [x, y, r] of [
      [-0.42, -0.1, 0.36],
      [0, 0.08, 0.46],
      [0.44, -0.12, 0.34],
      [0, -0.2, 0.38],
    ])
      k.sph(r, 'ivory', x, y, 0, 1, 0.9, 0.9);
    for (const x of [-0.42, -0.05, 0.32])
      k.turn(
        [
          [0, 0.17],
          [0.07, 0],
          [0.05, -0.07],
          [0, -0.09],
        ],
        'aqua',
        x,
        -0.78 + (x === -0.05 ? -0.14 : 0),
        0.1,
      );
  },
  rocket: (k) => k.put(rocketKit(), 0, 0, 0, 0.12, 0, -0.5),
  shuttle: (k) => {
    k.put(
      kit((s) =>
        s
          .cyl(0.26, 0.26, 1.35, 'orange', 0, -0.1, -0.3)
          .sph(0.26, 'orange', 0, 0.575, -0.3, 1, 1.4, 1)
          .turn(
            [
              [0, 0.95],
              [0.15, 0.78],
              [0.21, 0.45],
              [0.21, -0.75],
              [0.15, -0.8],
            ],
            'ivory',
            0,
            0,
            0.08,
          )
          .turn(
            [
              [0, 0.96],
              [0.1, 0.86],
              [0.155, 0.75],
            ],
            'dark',
            0,
            0,
            0.08,
          )
          .cut(
            [
              [0.1, 0.1],
              [0.62, -0.62],
              [0.62, -0.8],
              [0.1, -0.8],
            ],
            0.04,
            'ivory',
            0,
            0,
            0.0,
          )
          .cut(
            [
              [-0.1, 0.1],
              [-0.62, -0.62],
              [-0.62, -0.8],
              [-0.1, -0.8],
            ],
            0.04,
            'ivory',
            0,
            0,
            0.0,
          )
          .cut(
            [
              [0.2, -0.4],
              [0.5, -0.8],
              [0.2, -0.8],
            ],
            0.04,
            'dark',
            0,
            0,
            0.05,
            0,
            -PI / 2,
          )
          .cyl(0.1, 0.08, 0.16, 'iron', -0.1, -0.88, 0.1)
          .cyl(0.1, 0.08, 0.16, 'iron', 0.1, -0.88, 0.1)
          .turn(
            [
              [0.09, -0.95],
              [0.12, -1.05],
              [0, -1.35],
            ],
            'ember',
            -0.1,
            0,
            0.1,
          )
          .turn(
            [
              [0.09, -0.95],
              [0.12, -1.05],
              [0, -1.35],
            ],
            'ember',
            0.1,
            0,
            0.1,
          )
          .cyl(0.09, 0.09, 1.2, 'ivory', -0.42, -0.15, -0.3)
          .cyl(0.09, 0.09, 1.2, 'ivory', 0.42, -0.15, -0.3)
          .sph(0.09, 'red', -0.42, 0.45, -0.3, 1, 1.8, 1)
          .sph(0.09, 'red', 0.42, 0.45, -0.3, 1, 1.8, 1),
      ),
      0,
      0,
      0,
      0.1,
      0.45,
      -0.3,
    );
  },
  station: (k) => {
    k.cyl(0.18, 0.18, 1.5, 'ivory', 0, 0, 0, 0, 0, PI / 2)
      .cyl(0.2, 0.2, 0.1, 'brass', 0.35, 0, 0, 0, 0, PI / 2)
      .cyl(0.2, 0.2, 0.1, 'brass', -0.35, 0, 0, 0, 0, PI / 2)
      .cyl(0.15, 0.15, 0.9, 'steel', 0, 0, 0.3, PI / 2)
      .sph(0.2, 'aqua', 0, 0, 0.8, 1, 1, 0.6)
      .tor(0.7, 0.08, 'ivory', 0, 0, 0, 0, PI / 2)
      .tor(0.7, 0.03, 'lamp', 0.075, 0, 0, 0, PI / 2);
    for (const s of [-1, 1])
      for (const y of [-1, 1])
        k.box(0.05, 0.62, 0.36, 'navy', s * 0.95, y * 0.52, 0).box(
          0.03,
          0.66,
          0.4,
          'gold',
          s * 0.94,
          y * 0.52,
          0,
        );
  },
  dish: (k) => {
    k.put(dishKit(), 0.05, 0.2, 0, 0.75, 0, -0.35)
      .cyl(0.09, 0.09, 0.7, 'steel', 0, -0.25, -0.05)
      .cyl(0.42, 0.3, 0.3, 'navy', 0, -0.72, -0.05)
      .tor(0.4, 0.03, 'brass', 0, -0.85, -0.05, PI / 2);
  },
  telescope: (k) => {
    k.put(
      kit((t) =>
        t
          .cyl(0.32, 0.32, 1.35, 'ivory')
          .cyl(0.35, 0.35, 0.14, 'brass', 0, 0.68, 0)
          .cyl(0.35, 0.35, 0.1, 'brass', 0, -0.2, 0)
          .cyl(0.29, 0.29, 0.05, 'aqua', 0, 0.75, 0)
          .cyl(0.13, 0.13, 0.3, 'iron', 0, -0.8, 0),
      ),
      0,
      0.35,
      0,
      0.35,
      0,
      -0.75,
    );
    ring(
      3,
      (a) =>
        k.tube(
          [
            [0, 0.1, 0],
            [Math.cos(a) * 0.62, -0.95, Math.sin(a) * 0.62],
          ],
          0.045,
          'wood',
        ),
      0.4,
    );
    k.sph(0.13, 'brass', 0, 0.08, 0);
  },
  moonlander: (k) => {
    k.sph(1.0, 'moon', 0, -1.35, 0, 1.15, 0.8, 1.15)
      .box(0.6, 0.3, 0.6, 'gold', 0, -0.12, 0, 0, PI / 4)
      .cyl(0.34, 0.26, 0.4, 'ivory', 0, 0.24, 0, 0, 0, 0, 8)
      .sph(0.16, 'aqua', 0.12, 0.3, 0.26, 1, 0.8, 0.5)
      .cyl(0.02, 0.02, 0.4, 'steel', -0.1, 0.62, 0)
      .turn(
        [
          [0, 0],
          [0.12, 0.04],
          [0.16, 0.1],
        ],
        'steel',
        -0.1,
        0.8,
        0,
        0.5,
      );
    ring(
      4,
      (a) =>
        k
          .tube(
            [
              [Math.cos(a) * 0.3, -0.1, Math.sin(a) * 0.3],
              [Math.cos(a) * 0.68, -0.58, Math.sin(a) * 0.68],
            ],
            0.03,
            'brass',
          )
          .cyl(0.12, 0.12, 0.04, 'brass', Math.cos(a) * 0.68, -0.6, Math.sin(a) * 0.68),
      PI / 4,
    );
  },
  moonbase: (k) => {
    k.cyl(1.1, 1.02, 0.16, 'moon', 0, -0.5, 0)
      .sph(0.5, 'glass', -0.15, -0.42, 0)
      .tor(0.5, 0.04, 'brass', -0.15, -0.42, 0, PI / 2)
      .cyl(0.3, 0.3, 0.1, 'leaf', -0.15, -0.4, 0)
      .box(0.24, 0.3, 0.24, 'ivory', -0.15, -0.25, 0)
      .cyl(0.17, 0.17, 0.5, 'ivory', 0.62, -0.28, 0.2, 0, 0.5, PI / 2)
      .cyl(0.02, 0.02, 0.8, 'steel', 0.6, 0.0, -0.45)
      .put(dishKit(), 0.6, 0.38, -0.45, 0.6, 0, -0.3, 0.24);
    treeOf(k, -0.3, 0.12, 0.7);
    treeOf(k, 0.02, -0.16, 0.6);
    for (const x of [-0.7, -0.45]) k.box(0.2, 0.02, 0.3, 'navy', x, -0.28, 0.68, 0.5);
  },
  marsbase: (k) => {
    k.cyl(1.1, 1.02, 0.16, 'rust', 0, -0.5, 0)
      .put(rocketKit('steel', 'orange'), 0.48, 0.24, -0.25, 0, 0, 0, 0.62)
      .sph(0.36, 'ivory', -0.42, -0.44, 0.1)
      .tor(0.36, 0.03, 'orange', -0.42, -0.42, 0.1, PI / 2)
      .sph(0.09, 'lamp', -0.42, -0.28, 0.4)
      .cyl(0.2, 0.2, 0.56, 'ivory', 0.1, -0.36, 0.55, 0, 0, PI / 2)
      .cyl(0.205, 0.205, 0.06, 'orange', 0.1, -0.36, 0.55, 0, 0, PI / 2)
      .sph(0.2, 'rust', -0.75, -0.42, -0.45, 1.2, 0.8, 1)
      .sph(0.12, 'rust', 0.86, -0.42, 0.35);
  },
  mars: (k) => {
    k.put(planetKit('rust', 0.8))
      .tor(1.05, 0.02, 'gold', 0, 0, 0, PI / 2 - 0.35, 0.2)
      .sph(0.09, 'moon', 0.95, 0.38, 0.25);
    for (const [a, b, r] of [
      [1.2, 0.2, 0.2],
      [1.9, -0.4, 0.13],
      [0.7, -0.15, 0.1],
      [1.5, 0.62, 0.12],
    ])
      k.tor(
        r,
        0.025,
        'bronze',
        Math.cos(a) * Math.cos(b) * 0.79,
        Math.sin(b) * 0.79,
        Math.sin(a) * Math.cos(b) * 0.79,
        -b,
        PI / 2 - a,
        0,
      );
    k.sph(0.3, 'ivory', 0, 0.72, 0, 1, 0.32, 1);
  },
  drop: (k) =>
    k
      .turn(
        [
          [0, 1.05],
          [0.12, 0.75],
          [0.42, 0.22],
          [0.56, -0.25],
          [0.4, -0.62],
          [0, -0.75],
        ],
        'aqua',
      )
      .tor(0.62, 0.05, 'brass', 0, -0.55, 0, PI / 2)
      .tor(0.84, 0.03, 'brass', 0, -0.68, 0, PI / 2),
  wheat: (k) => {
    for (const [x, t] of [
      [-0.3, 0.3],
      [0, 0],
      [0.3, -0.3],
    ])
      k.put(
        kit((w) => {
          w.cyl(0.03, 0.03, 1.5, 'brass', 0, -0.25, 0).sph(0.1, 'gold', 0, 1.02, 0, 0.8, 1.7, 0.8);
          for (let i = 0; i < 5; i += 1)
            for (const s of [-1, 1])
              w.put(
                kit((l) => l.sph(0.1, 'gold', 0, 0.12, 0, 0.75, 1.7, 0.75)),
                s * 0.05,
                0.28 + i * 0.16,
                0,
                0,
                0,
                -s * 0.6,
              );
        }),
        x,
        0,
        0,
        0,
        0,
        t,
      );
    k.tor(0.17, 0.07, 'red', 0, -0.42, 0, PI / 2);
  },
  turbine: (k) => {
    k.cyl(0.62, 0.56, 0.12, 'green', 0, -1.05, 0)
      .cyl(0.075, 0.045, 1.6, 'ivory', 0, -0.25, 0)
      .box(0.14, 0.14, 0.34, 'ivory', 0, 0.55, 0.02)
      .sph(0.1, 'red', 0, 0.55, 0.22);
    ring(
      3,
      (a) =>
        k.put(
          kit((b) =>
            b.cut(
              [
                [-0.05, 0.05],
                [0.07, 0.12],
                [0.03, 0.85],
                [-0.02, 0.85],
              ],
              0.02,
              'ivory',
            ),
          ),
          0,
          0.55,
          0.22,
          0,
          0,
          a,
        ),
      0.3,
    );
    treeOf(k, 0.35, 0.2, 0.9);
    k.g.children.slice(-2).forEach((m) => (m.position.y -= 1.0));
  },
  solar: (k) => {
    k.put(
      kit((p) => {
        p.box(1.7, 0.06, 1.1, 'steel');
        for (let i = 0; i < 4; i += 1)
          for (let j = 0; j < 3; j += 1)
            p.box(
              0.38,
              0.05,
              0.32,
              'navy',
              -0.61 + i * 0.405,
              0.03,
              -0.35 + j * 0.35,
              0,
              0,
              0,
              0.01,
            );
      }),
      0,
      0.05,
      0,
      0.62,
    )
      .cyl(0.06, 0.06, 0.7, 'steel', 0, -0.38, -0.08)
      .box(0.8, 0.08, 0.5, 'brass', 0, -0.74, -0.08)
      .sph(0.24, 'lamp', 0.8, 0.8, -0.35);
  },
  leafcycle: (k) => {
    for (let i = 0; i < 3; i += 1)
      k.put(
        kit((l) =>
          l.tor(0.72, 0.1, 'green', 0, 0, 0, 0, 0, 0, 1.5).cut(
            [
              [-0.22, 0],
              [0.22, 0],
              [0, 0.34],
            ],
            0.14,
            'green',
            0.72 * Math.cos(1.5),
            0.72 * Math.sin(1.5),
            0,
            0,
            0,
            1.5,
          ),
        ),
        0,
        0,
        0,
        0,
        0,
        (i / 3) * PI * 2,
      );
    k.sph(0.22, 'leaf', -0.06, 0, 0, 0.8, 1.5, 0.5).cyl(
      0.02,
      0.02,
      0.4,
      'brass',
      0.1,
      -0.24,
      0.05,
      0,
      0,
      0.5,
    );
  },
  bolt: (k) =>
    k
      .cut(
        [
          [0.12, 1.0],
          [-0.52, -0.08],
          [-0.08, -0.08],
          [-0.2, -1.0],
          [0.52, 0.22],
          [0.06, 0.22],
          [0.36, 1.0],
        ],
        0.16,
        'gold',
        0,
        0,
        0.05,
      )
      .tor(0.92, 0.06, 'navy', 0, 0, -0.1)
      .tor(0.92, 0.03, 'brass', 0, 0, -0.02),
  factory: (k) => {
    k.box(1.7, 0.1, 1.1, 'stone', 0, -0.62, 0).box(1.4, 0.5, 0.8, 'ivory', 0, -0.32, 0);
    for (let i = 0; i < 3; i += 1)
      k.cut(
        [
          [0, 0],
          [0.45, 0],
          [0.45, 0.32],
        ],
        0.78,
        'teal',
        -0.68 + i * 0.46,
        -0.05,
        0,
      );
    for (const x of [-0.5, -0.17, 0.17, 0.5]) k.box(0.2, 0.18, 0.03, 'lamp', x, -0.3, 0.41);
    k.cyl(0.11, 0.08, 1.0, 'red', 0.5, 0.35, -0.24)
      .cyl(0.11, 0.08, 0.8, 'red', 0.18, 0.28, -0.24)
      .tor(0.085, 0.02, 'ivory', 0.5, 0.7, -0.24, PI / 2)
      .sph(0.13, 'ivory', 0.55, 1.0, -0.24)
      .sph(0.18, 'ivory', 0.7, 1.2, -0.24);
  },
  robotarm: (k) => {
    k.cyl(0.48, 0.42, 0.2, 'iron', -0.3, -0.85, 0)
      .cyl(0.28, 0.24, 0.24, 'orange', -0.3, -0.64, 0)
      .sph(0.19, 'steel', -0.3, -0.42, 0);
    k.put(
      kit((a) => a.box(0.22, 0.95, 0.2, 'orange', 0, 0.45, 0)),
      -0.3,
      -0.42,
      0,
      0,
      0,
      0.28,
    )
      .sph(0.17, 'steel', -0.57, 0.5, 0)
      .put(
        kit((a) => a.box(0.18, 0.95, 0.17, 'orange', 0, 0.45, 0)),
        -0.57,
        0.5,
        0,
        0,
        0,
        -1.25,
      )
      .sph(0.13, 'steel', 0.32, 0.8, 0)
      .box(0.12, 0.3, 0.12, 'iron', 0.32, 0.6, 0)
      .box(0.05, 0.24, 0.1, 'steel', 0.22, 0.36, 0)
      .box(0.05, 0.24, 0.1, 'steel', 0.42, 0.36, 0)
      .box(0.24, 0.24, 0.24, 'aqua', 0.32, 0.14, 0)
      .box(0.7, 0.1, 0.5, 'iron', 0.4, -0.05, 0);
  },
  helix: (k) => {
    const a = [],
      b = [];
    for (let i = 0; i <= 24; i += 1) {
      const t = (i / 24) * PI * 3;
      a.push([Math.cos(t) * 0.4, -1 + i / 12, Math.sin(t) * 0.4]);
      b.push([-Math.cos(t) * 0.4, -1 + i / 12, -Math.sin(t) * 0.4]);
    }
    k.tube(a, 0.075, 'teal').tube(b, 0.075, 'gold');
    for (let i = 1; i < 24; i += 2)
      k.tube([a[i], [0, a[i][1], 0], b[i]], 0.032, i % 4 === 1 ? 'red' : 'ivory');
  },
  medical: (k) => {
    k.box(1.5, 1.05, 0.55, 'ivory', 0, -0.15, 0, 0, 0, 0, 0.12)
      .box(1.52, 0.08, 0.57, 'brass', 0, 0.12, 0)
      .tor(0.26, 0.05, 'brass', 0, 0.4, 0, 0, 0, 0, PI)
      .box(0.2, 0.62, 0.08, 'red', 0, -0.2, 0.28)
      .box(0.62, 0.2, 0.08, 'red', 0, -0.2, 0.28);
  },
  book: (k) => {
    for (const s of [-1, 1])
      k.put(
        kit((b) =>
          b
            .box(0.86, 0.07, 1.15, 'navy', s * 0.44, -0.06, 0)
            .box(0.78, 0.14, 1.05, 'ivory', s * 0.41, 0.03, 0),
        ),
        0,
        0,
        0,
        0,
        0,
        s * 0.16,
      );
    k.cyl(0.05, 0.05, 1.16, 'brass', 0, -0.05, 0, PI / 2);
    for (let i = 0; i < 4; i += 1)
      k.put(
        kit((l) => l.box(0.52, 0.01, 0.035, 'bronze')),
        0.44,
        0.185,
        -0.3 + i * 0.18,
        0,
        0,
        0.16,
      );
    k.put(
      kit((c) =>
        c
          .box(0.85, 0.05, 0.85, 'dark', 0, 0.2, 0)
          .cyl(0.3, 0.26, 0.2, 'dark')
          .tube(
            [
              [0, 0.23, 0],
              [0.4, 0.25, 0.2],
              [0.42, -0.1, 0.22],
            ],
            0.02,
            'gold',
          ),
      ),
      -0.42,
      0.42,
      -0.1,
      0.1,
      0.5,
      0.1,
      0.72,
    );
  },
  train: (k) => {
    k.box(2.1, 0.06, 0.7, 'stone', 0, -0.52, 0)
      .turn(
        [
          [0, 1.0],
          [0.16, 0.86],
          [0.27, 0.55],
          [0.3, 0.1],
          [0.3, -0.9],
        ],
        'ivory',
        0,
        -0.12,
        0,
        0,
        0,
        -PI / 2,
      )
      .box(1.0, 0.13, 0.62, 'aqua', -0.35, 0.0, 0)
      .box(1.72, 0.07, 0.625, 'red', -0.1, -0.2, 0)
      .sph(0.16, 'dark', 0.62, 0.0, 0, 1.5, 0.75, 1.15);
    for (const z of [-0.2, 0.2]) k.box(2.1, 0.05, 0.06, 'steel', 0, -0.45, z);
  },
  car: (k) => {
    k.box(1.7, 0.36, 0.78, 'red', 0, -0.2, 0, 0, 0, 0, 0.14)
      .cut(
        [
          [-0.6, 0],
          [0.52, 0],
          [0.26, 0.38],
          [-0.38, 0.38],
        ],
        0.6,
        'dark',
        0,
        -0.04,
        0,
        0,
        0,
        0,
        0.05,
      )
      .box(0.64, 0.07, 0.62, 'red', -0.06, 0.38, 0);
    for (const x of [-0.52, 0.54])
      for (const z of [-0.38, 0.38])
        k.cyl(0.21, 0.21, 0.14, 'dark', x, -0.36, z, PI / 2).cyl(
          0.11,
          0.11,
          0.16,
          'steel',
          x,
          -0.36,
          z,
          PI / 2,
        );
    for (const z of [-0.26, 0.26]) k.sph(0.08, 'lamp', 0.84, -0.16, z);
    k.box(0.05, 0.08, 0.7, 'gold', 0.86, -0.3, 0);
  },
  tv: (k) =>
    k
      .box(1.5, 1.05, 0.6, 'wood', 0, 0, 0, 0, 0, 0, 0.12)
      .box(0.98, 0.76, 0.08, 'aqua', -0.18, 0, 0.3, 0, 0, 0, 0.1)
      .tor(0.09, 0.03, 'gold', 0.54, 0.24, 0.32)
      .tor(0.09, 0.03, 'gold', 0.54, -0.04, 0.32)
      .box(0.2, 0.2, 0.03, 'brass', 0.54, -0.32, 0.3)
      .tube(
        [
          [0, 0.5, 0],
          [-0.42, 1.15, 0],
        ],
        0.02,
        'steel',
      )
      .tube(
        [
          [0, 0.5, 0],
          [0.42, 1.15, 0],
        ],
        0.02,
        'steel',
      )
      .sph(0.05, 'red', -0.42, 1.15, 0)
      .sph(0.05, 'red', 0.42, 1.15, 0)
      .cyl(0.04, 0.04, 0.3, 'brass', -0.5, -0.62, 0)
      .cyl(0.04, 0.04, 0.3, 'brass', 0.5, -0.62, 0),
  computer: (k) => {
    k.box(1.4, 0.95, 0.12, 'iron', 0, 0.25, -0.2)
      .box(1.24, 0.78, 0.05, 'dark', 0, 0.26, -0.12)
      .cyl(0.07, 0.07, 0.3, 'steel', 0, -0.34, -0.2)
      .box(0.7, 0.06, 0.4, 'steel', 0, -0.5, -0.15)
      .box(1.2, 0.07, 0.42, 'ivory', 0, -0.5, 0.46, 0.08);
    for (let i = 0; i < 4; i += 1)
      k.box(
        0.3 + ((i * 37) % 5) * 0.12,
        0.055,
        0.02,
        i % 2 ? 'aqua' : 'lamp',
        -0.32 + ((i * 37) % 5) * 0.06,
        0.48 - i * 0.14,
        -0.09,
      );
    for (let i = 0; i < 8; i += 1)
      for (let j = 0; j < 3; j += 1)
        k.box(0.1, 0.04, 0.09, 'iron', -0.48 + i * 0.137, -0.45, 0.36 + j * 0.11, 0.08, 0, 0, 0.01);
  },
  servers: (k) => {
    for (const [x, z] of [
      [-0.55, 0],
      [0.02, 0.05],
      [0.59, 0.1],
    ]) {
      k.box(0.5, 1.5, 0.6, 'dark', x, 0, z);
      for (let i = 0; i < 6; i += 1)
        k.box(0.4, 0.13, 0.03, 'iron', x, -0.58 + i * 0.23, z + 0.3)
          .sph(0.025, i % 3 ? 'aqua' : 'lamp', x + 0.14, -0.58 + i * 0.23, z + 0.33)
          .sph(0.025, 'aqua', x + 0.07, -0.58 + i * 0.23, z + 0.33);
    }
    k.box(1.9, 0.08, 0.9, 'brass', 0.02, -0.8, 0.05);
  },
  barrel: (k) => {
    const b = (x, y, z, m, r = 0) =>
      k.put(
        kit((c) =>
          c
            .cyl(0.34, 0.34, 0.92, m)
            .tor(0.345, 0.03, 'steel', 0, 0.2, 0, PI / 2)
            .tor(0.345, 0.03, 'steel', 0, -0.2, 0, PI / 2)
            .tor(0.33, 0.035, 'steel', 0, 0.45, 0, PI / 2)
            .cyl(0.06, 0.06, 0.05, 'brass', 0.14, 0.48, 0),
        ),
        x,
        y,
        z,
        0,
        r,
        0,
      );
    b(-0.38, -0.3, 0, 'navy');
    b(0.38, -0.3, 0.06, 'orange', 1);
    b(0, -0.3, 0.6, 'teal', 2);
    k.turn(
      [
        [0, 0.36],
        [0.05, 0.22],
        [0.16, 0.02],
        [0.18, -0.1],
        [0, -0.22],
      ],
      'dark',
      0,
      0.75,
      0.15,
    );
  },
  tank: (k) => {
    k.box(1.7, 0.3, 0.78, 'green', 0, -0.18, 0, 0, 0, 0, 0.08)
      .cyl(0.42, 0.34, 0.28, 'green', -0.08, 0.12, 0)
      .cyl(0.06, 0.06, 1.1, 'iron', 0.72, 0.15, 0, 0, 0, PI / 2 - 0.06)
      .cyl(0.085, 0.085, 0.16, 'iron', 1.22, 0.18, 0, 0, 0, PI / 2 - 0.06)
      .cyl(0.15, 0.15, 0.08, 'brass', -0.2, 0.3, 0.05)
      .cut(star(0.12, 0.05), 0.03, 'gold', -0.05, 0.12, 0.4);
    for (const z of [-0.45, 0.45]) {
      k.box(1.8, 0.34, 0.24, 'dark', 0, -0.38, z, 0, 0, 0, 0.16);
      for (let i = 0; i < 5; i += 1)
        k.cyl(0.12, 0.12, 0.27, 'steel', -0.64 + i * 0.32, -0.4, z, PI / 2);
    }
  },
  cannon: (k) => {
    k.put(
      kit((c) =>
        c
          .turn(
            [
              [0.24, -0.55],
              [0.23, -0.2],
              [0.17, 0.4],
              [0.15, 1.0],
              [0.19, 1.06],
              [0.17, 1.12],
            ],
            'iron',
          )
          .tor(0.24, 0.03, 'brass', 0, -0.2, 0, PI / 2)
          .tor(0.175, 0.025, 'brass', 0, 0.4, 0, PI / 2)
          .sph(0.1, 'brass', 0, -0.66, 0),
      ),
      0,
      0.05,
      0,
      0,
      0,
      -1.05,
    );
    for (const z of [-0.36, 0.36]) {
      k.tor(0.42, 0.06, 'wood', 0, -0.12, z).cyl(0.1, 0.1, 0.12, 'brass', 0, -0.12, z, PI / 2);
      ring(8, (a) =>
        k.box(
          0.05,
          0.38,
          0.05,
          'wood',
          Math.cos(a) * 0.2,
          -0.12 + Math.sin(a) * 0.2,
          z,
          0,
          0,
          a - PI / 2,
        ),
      );
    }
    k.box(1.1, 0.12, 0.18, 'wood', -0.5, -0.26, 0, 0, 0, 0.28);
    k.sph(0.14, 'iron', 0.62, -0.44, 0.4)
      .sph(0.14, 'iron', 0.86, -0.44, 0.2)
      .sph(0.14, 'iron', 0.75, -0.22, 0.3);
  },
  jet: (k) => k.put(planeKit('steel', 'navy'), 0, 0, 0, 0.5, 0.75, 0.25),
  stealth: (k) => k.put(planeKit('dark', 'iron', true), 0, 0, 0, 0.55, 0.5, 0.12),
  airliner: (k) => k.put(planeKit('ivory', 'teal'), 0, 0, 0, 0.45, 0.75, 0.25),
  warship: (k) => {
    k.cut(
      [
        [-1.2, 0.18],
        [1.3, 0.24],
        [1.02, -0.2],
        [-1.05, -0.2],
      ],
      0.4,
      'iron',
      0,
      -0.35,
      0,
      0,
      0,
      0,
      0.06,
    )
      .cut(
        [
          [-1.1, -0.18],
          [1.03, -0.18],
          [0.98, -0.26],
          [-1.05, -0.26],
        ],
        0.41,
        'red',
        0,
        -0.35,
        0,
        0,
        0,
        0,
        0.055,
      )
      .box(0.7, 0.26, 0.34, 'steel', -0.1, 0.0, 0)
      .box(0.42, 0.24, 0.28, 'steel', -0.05, 0.24, 0)
      .box(0.44, 0.06, 0.3, 'aqua', -0.04, 0.27, 0)
      .cyl(0.03, 0.03, 0.7, 'steel', -0.12, 0.66, 0)
      .box(0.03, 0.03, 0.4, 'steel', -0.12, 0.74, 0)
      .cyl(0.13, 0.1, 0.3, 'iron', -0.4, 0.25, 0)
      .cyl(0.13, 0.11, 0.14, 'steel', 0.55, -0.04, 0)
      .cyl(0.03, 0.03, 0.45, 'iron', 0.8, 0.02, 0.05, 0, 0, PI / 2 - 0.12)
      .cyl(0.03, 0.03, 0.45, 'iron', 0.8, 0.02, -0.05, 0, 0, PI / 2 - 0.12)
      .cyl(0.11, 0.1, 0.12, 'steel', -0.82, -0.08, 0);
    k.box(2.5, 0.05, 0.9, 'aqua', 0.02, -0.52, 0);
  },
  carrier: (k) => {
    k.cut(
      [
        [-1.2, 0.2],
        [1.3, 0.2],
        [1.0, -0.2],
        [-1.05, -0.2],
      ],
      0.42,
      'iron',
      0,
      -0.35,
      0,
      0,
      0,
      0,
      0.06,
    )
      .box(2.65, 0.07, 0.74, 'dark', 0.02, -0.1, 0)
      .box(2.2, 0.075, 0.03, 'ivory', 0, -0.098, 0.05, 0, 0.06)
      .box(0.42, 0.34, 0.17, 'steel', -0.2, 0.1, -0.29)
      .cyl(0.025, 0.025, 0.4, 'steel', -0.2, 0.45, -0.29)
      .box(0.43, 0.06, 0.18, 'aqua', -0.2, 0.17, -0.29);
    k.put(planeKit('steel', 'navy'), 0.6, 0.02, 0.12, 0, -PI / 2, 0, 0.3)
      .put(planeKit('steel', 'navy'), -0.75, 0.02, 0.14, 0, -PI / 2 + 0.5, 0, 0.27)
      .box(2.8, 0.05, 1.0, 'aqua', 0.02, -0.52, 0);
  },
  submarine: (k) => {
    k.turn(
      [
        [0, 1.25],
        [0.2, 1.1],
        [0.3, 0.7],
        [0.3, -0.5],
        [0.16, -1.0],
        [0.05, -1.15],
      ],
      'dark',
      0,
      0,
      0,
      0,
      0,
      -PI / 2,
    )
      .cut(
        [
          [-0.2, 0],
          [0.28, 0],
          [0.2, 0.32],
          [-0.14, 0.32],
        ],
        0.12,
        'dark',
        0.2,
        0.26,
        0,
      )
      .cyl(0.02, 0.02, 0.3, 'brass', 0.2, 0.72, 0)
      .box(0.05, 0.05, 0.12, 'brass', 0.2, 0.87, 0.03)
      .cut(
        [
          [-0.1, -0.42],
          [0.08, -0.42],
          [0.12, 0.42],
          [-0.1, 0.42],
        ],
        0.03,
        'dark',
        -0.98,
        0,
        0,
      )
      .box(0.2, 0.03, 0.85, 'dark', -0.98, 0, 0)
      .tor(0.31, 0.02, 'brass', 0.62, 0, 0, 0, PI / 2);
    ring(5, (a) =>
      k.box(0.03, 0.26, 0.09, 'brass', -1.17, Math.cos(a) * 0.14, Math.sin(a) * 0.14, a, 0.5),
    );
  },
  missile: (k) => {
    k.put(
      kit((m) => {
        m.turn(
          [
            [0, 1.25],
            [0.09, 1.0],
            [0.17, 0.72],
            [0.17, -0.85],
          ],
          'ivory',
        )
          .turn(
            [
              [0, 1.27],
              [0.06, 1.1],
              [0.115, 0.95],
            ],
            'red',
          )
          .tor(0.175, 0.025, 'red', 0, 0.4, 0, PI / 2)
          .turn(
            [
              [0.12, -0.86],
              [0.16, -1.02],
              [0, -1.45],
            ],
            'ember',
          );
        ring(
          4,
          (a) =>
            m.put(
              kit((f) =>
                f.cut(
                  [
                    [0.15, -0.4],
                    [0.45, -0.78],
                    [0.45, -0.92],
                    [0.15, -0.85],
                  ],
                  0.03,
                  'red',
                ),
              ),
              0,
              0,
              0,
              0,
              a,
              0,
            ),
          0.78,
        );
      }),
      0,
      0,
      0,
      0.15,
      0,
      -0.72,
    );
  },
  warhead: (k) =>
    k
      .turn(
        [
          [0, 1.0],
          [0.2, 0.92],
          [0.42, 0.5],
          [0.42, 0],
          [0.22, -0.55],
          [0.2, -0.7],
        ],
        'iron',
        0,
        0,
        0,
        0,
        0,
        PI,
      )
      .tor(0.425, 0.04, 'gold', 0, -0.2, 0, PI / 2)
      .box(0.05, 0.42, 0.95, 'gold', 0, 0.75, 0)
      .box(0.95, 0.42, 0.05, 'gold', 0, 0.75, 0)
      .tor(0.45, 0.04, 'gold', 0, 0.92, 0, PI / 2),
  dome: (k) => {
    k.cyl(1.0, 0.94, 0.14, 'stone', 0, -0.58, 0)
      .sph(0.86, 'glass', 0, -0.52, 0)
      .tor(0.86, 0.04, 'brass', 0, -0.5, 0, PI / 2)
      .box(0.3, 0.55, 0.3, 'ivory', -0.12, -0.24, -0.06)
      .box(0.24, 0.35, 0.24, 'teal', 0.3, -0.34, 0.12);
    k.put(
      kit((m) =>
        m.turn(
          [
            [0, 0.5],
            [0.05, 0.35],
            [0.08, 0.1],
            [0.08, -0.35],
          ],
          'red',
        ),
      ),
      0.75,
      0.82,
      0,
      0,
      0,
      2.3,
    ).cut(star(0.24, 0.1, 6), 0.05, 'ember', 0.52, 0.56, 0.1);
  },
  drone: (k) => {
    k.box(0.52, 0.2, 0.62, 'dark', 0, 0, 0, 0, 0, 0, 0.09).sph(0.13, 'aqua', 0, -0.06, 0.32);
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      k.tube(
        [
          [0, 0.02, 0],
          [x * 0.68, 0.06, z * 0.56],
        ],
        0.045,
        'iron',
      )
        .cyl(0.07, 0.07, 0.18, 'brass', x * 0.68, 0.1, z * 0.56)
        .tor(0.34, 0.025, 'orange', x * 0.68, 0.18, z * 0.56, PI / 2)
        .box(0.62, 0.015, 0.06, 'steel', x * 0.68, 0.2, z * 0.56, 0, x * z * 0.6, 0);
    k.box(0.5, 0.03, 0.04, 'steel', 0, -0.26, 0.2).box(0.5, 0.03, 0.04, 'steel', 0, -0.26, -0.2);
  },
  robot: (k) => {
    k.box(0.72, 0.56, 0.6, 'ivory', 0, 0.45, 0, 0, 0, 0, 0.14)
      .box(0.56, 0.24, 0.06, 'dark', 0, 0.48, 0.29, 0, 0, 0, 0.08)
      .sph(0.065, 'aqua', -0.13, 0.48, 0.32)
      .sph(0.065, 'aqua', 0.13, 0.48, 0.32)
      .cyl(0.02, 0.02, 0.22, 'steel', 0, 0.82, 0)
      .sph(0.06, 'ember', 0, 0.95, 0)
      .cyl(0.12, 0.12, 0.1, 'iron', 0, 0.12, 0)
      .box(0.82, 0.62, 0.54, 'teal', 0, -0.25, 0, 0, 0, 0, 0.14)
      .cut(star(0.13, 0.055), 0.03, 'gold', 0, -0.2, 0.28);
    for (const s of [-1, 1])
      k.sph(0.13, 'iron', s * 0.5, -0.08, 0)
        .box(0.14, 0.48, 0.16, 'ivory', s * 0.56, -0.36, 0.02)
        .box(0.2, 0.32, 0.22, 'ivory', s * 0.2, -0.72, 0)
        .box(0.26, 0.1, 0.34, 'iron', s * 0.2, -0.9, 0.05);
  },
  command: (k) => {
    k.box(1.7, 0.12, 1.2, 'wood', 0, -0.45, 0).box(1.55, 0.04, 1.05, 'teal', 0, -0.38, 0);
    for (const [x, z, r] of [
      [-0.42, -0.1, 0.24],
      [0.3, 0.18, 0.3],
      [0.42, -0.32, 0.16],
    ])
      k.cyl(r, r, 0.03, 'leaf', x, -0.35, z);
    for (const [x, z, m] of [
      [-0.42, -0.1, 'red'],
      [0.32, 0.2, 'gold'],
      [0.45, -0.3, 'red'],
    ])
      k.cyl(0.012, 0.012, 0.42, 'steel', x, -0.14, z).cut(
        [
          [0, 0],
          [0.26, 0.08],
          [0, 0.17],
        ],
        0.02,
        m,
        x,
        -0.1,
        z,
      );
    k.cut(star(0.3, 0.12), 0.09, 'gold', 0, 0.48, 0).tor(0.4, 0.035, 'brass', 0, 0.48, 0);
    for (const x of [-0.7, 0.7])
      for (const z of [-0.46, 0.46]) k.cyl(0.04, 0.05, 0.3, 'wood', x, -0.64, z);
  },
  helmet: (k) =>
    k
      .sph(0.75, 'green', 0, 0, 0, 1, 0.92, 1.1)
      .cyl(0.9, 0.82, 0.12, 'green', 0, -0.32, 0.02)
      .box(1.05, 0.26, 0.3, 'dark', 0, 0.16, 0.7, -0.35, 0, 0, 0.12)
      .box(0.42, 0.16, 0.08, 'aqua', -0.24, 0.18, 0.86, -0.35, 0, 0, 0.06)
      .box(0.42, 0.16, 0.08, 'aqua', 0.24, 0.18, 0.86, -0.35, 0, 0, 0.06)
      .tube(
        [
          [-0.72, -0.3, 0.1],
          [-0.4, -0.78, 0.35],
          [0, -0.92, 0.45],
          [0.4, -0.78, 0.35],
          [0.72, -0.3, 0.1],
        ],
        0.04,
        'wood',
      )
      .cut(star(0.14, 0.06), 0.04, 'gold', 0, 0.5, 0.62, -0.6),
  lock: (k) =>
    k
      .box(1.15, 0.95, 0.42, 'brass', 0, -0.3, 0, 0, 0, 0, 0.12)
      .box(0.96, 0.76, 0.44, 'navy', 0, -0.3, 0, 0, 0, 0, 0.1)
      .tor(0.36, 0.095, 'steel', 0, 0.26, 0, 0, 0, 0, PI)
      .cyl(0.095, 0.095, 0.2, 'steel', -0.36, 0.2, 0)
      .cyl(0.095, 0.095, 0.2, 'steel', 0.36, 0.2, 0)
      .cyl(0.13, 0.13, 0.06, 'gold', 0, -0.22, 0.22, PI / 2)
      .box(0.09, 0.3, 0.06, 'gold', 0, -0.4, 0.22),
  key: (k) => {
    k.put(
      kit((g) =>
        g
          .tor(0.34, 0.09, 'gold', 0, 0.7, 0)
          .cyl(0.075, 0.075, 1.4, 'brass', 0, -0.32, 0)
          .tor(0.09, 0.04, 'gold', 0, 0.3, 0, PI / 2)
          .box(0.34, 0.12, 0.1, 'brass', 0.18, -0.88, 0)
          .box(0.24, 0.12, 0.1, 'brass', 0.14, -0.64, 0)
          .sph(0.14, 'flare', 0, 0.7, 0),
      ),
      0,
      0,
      0,
      0,
      0.3,
      -0.7,
    );
  },
  cipher: (k) => {
    k.cyl(0.9, 0.9, 0.16, 'wood', 0, 0, 0, PI / 2)
      .tor(0.88, 0.05, 'brass', 0, 0, 0.08)
      .cyl(0.62, 0.62, 0.1, 'navy', 0, 0, 0.1, PI / 2)
      .tor(0.62, 0.035, 'gold', 0, 0, 0.15)
      .cyl(0.16, 0.16, 0.12, 'gold', 0, 0, 0.17, PI / 2)
      .cut(
        [
          [-0.05, 0],
          [0.05, 0],
          [0, 0.5],
        ],
        0.03,
        'gold',
        0,
        0.1,
        0.2,
      );
    ring(16, (a, i) =>
      k
        .box(
          0.055,
          0.13,
          0.04,
          'gold',
          Math.cos(a) * 0.76,
          Math.sin(a) * 0.76,
          0.09,
          0,
          0,
          a - PI / 2,
        )
        .sph(0.03, i % 3 ? 'ivory' : 'aqua', Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0.16),
    );
  },
  agent: (k) =>
    k
      .turn(
        [
          [0.92, -0.02],
          [0.8, 0.0],
          [0.5, 0.06],
          [0.44, 0.12],
        ],
        'dark',
        0,
        0.28,
        0,
      )
      .turn(
        [
          [0, 0.55],
          [0.2, 0.54],
          [0.36, 0.42],
          [0.45, 0.08],
        ],
        'dark',
        0,
        0.3,
        0,
      )
      .tor(0.44, 0.055, 'red', 0, 0.42, 0, PI / 2)
      .sph(0.4, 'ivory', 0, 0.0, 0, 0.9, 1.1, 0.95)
      .box(0.34, 0.16, 0.08, 'dark', -0.17, 0.06, 0.36, 0, -0.3, 0, 0.06)
      .box(0.34, 0.16, 0.08, 'dark', 0.17, 0.06, 0.36, 0, 0.3, 0, 0.06)
      .turn(
        [
          [0.24, 0.1],
          [0.45, -0.1],
          [0.72, -0.35],
          [0.78, -0.62],
        ],
        'bronze',
        0,
        -0.35,
        0,
      )
      .cut(
        [
          [-0.3, 0],
          [0.3, 0],
          [0, -0.5],
        ],
        0.1,
        'ivory',
        0,
        -0.4,
        0.44,
      )
      .cut(
        [
          [-0.08, 0],
          [0.08, 0],
          [0.04, -0.42],
          [-0.04, -0.42],
        ],
        0.06,
        'red',
        0,
        -0.44,
        0.54,
      ),
  megaphone: (k) =>
    k.put(
      kit((m) =>
        m
          .turn(
            [
              [0.14, -0.55],
              [0.17, -0.2],
              [0.3, 0.25],
              [0.62, 0.72],
            ],
            'red',
          )
          .tor(0.62, 0.05, 'gold', 0, 0.72, 0, PI / 2)
          .turn(
            [
              [0, 0.1],
              [0.24, 0.3],
              [0.56, 0.7],
            ],
            'bowl',
          )
          .cyl(0.16, 0.16, 0.3, 'dark', 0, -0.68, 0)
          .tor(0.2, 0.045, 'brass', 0.26, -0.25, 0),
      ),
      -0.05,
      0,
      0,
      0.35,
      0,
      -1.15,
    ),
  mask: (k) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.28);
    s.quadraticCurveTo(0.6, 0.62, 1.05, 0.42);
    s.quadraticCurveTo(1.0, -0.3, 0.45, -0.42);
    s.quadraticCurveTo(0.14, -0.42, 0, -0.12);
    s.quadraticCurveTo(-0.14, -0.42, -0.45, -0.42);
    s.quadraticCurveTo(-1.0, -0.3, -1.05, 0.42);
    s.quadraticCurveTo(-0.6, 0.62, 0, 0.28);
    for (const x of [-0.48, 0.48])
      s.holes.push(
        new THREE.Path().absellipse(x, 0.04, 0.25, 0.15, 0, PI * 2, true, -Math.sign(x) * -0.25),
      );
    k.shape(s, 0.08, 'violet', 0, 0.05, 0, 0, 0, 0, 0.05)
      .shape(s, 0.04, 'gold', 0, 0.05, -0.07, 0, 0, 0, 0.085)
      .sph(0.09, 'flare', 0, 0.36, 0.08)
      .tube(
        [
          [-1.0, 0.3, 0],
          [-1.25, -0.2, -0.2],
          [-1.1, -0.85, -0.1],
        ],
        0.03,
        'red',
      )
      .tube(
        [
          [1.0, 0.3, 0],
          [1.25, -0.2, -0.2],
          [1.1, -0.85, -0.1],
        ],
        0.03,
        'red',
      );
  },
  network: (k) => {
    const n = [
      [0, 0, 0, 0.24, 'gold'],
      [-0.8, 0.45, 0.1, 0.15, 'aqua'],
      [0.78, 0.55, -0.1, 0.17, 'red'],
      [-0.6, -0.62, 0.2, 0.16, 'violet'],
      [0.62, -0.6, 0.15, 0.15, 'aqua'],
      [0.02, 0.92, 0, 0.13, 'ivory'],
      [0.05, -0.98, 0, 0.12, 'ivory'],
    ];
    for (const [x, y, z, r, m] of n) {
      k.sph(r, m, x, y, z);
      if (x || y)
        k.tube(
          [
            [0, 0, 0],
            [x / 2, y / 2 + 0.05, z / 2],
            [x, y, z],
          ],
          0.03,
          'brass',
        );
    }
    for (const [a, b] of [
      [1, 5],
      [5, 2],
      [2, 4],
      [4, 6],
      [6, 3],
      [3, 1],
    ])
      k.tube(
        [n[a].slice(0, 3), n[b].slice(0, 3)].flatMap((p, i) =>
          i ? [p] : [p, p.map((v, j) => (v + n[b][j]) / 2)],
        ),
        0.018,
        'steel',
      );
  },
  radar: (k) => {
    k.cyl(0.95, 0.88, 0.2, 'dark', 0, -0.2, 0)
      .cyl(0.8, 0.8, 0.04, 'teal', 0, -0.08, 0)
      .tor(0.82, 0.045, 'brass', 0, -0.08, 0, PI / 2)
      .tor(0.52, 0.012, 'aqua', 0, -0.05, 0, PI / 2)
      .tor(0.26, 0.012, 'aqua', 0, -0.05, 0, PI / 2);
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.absarc(0, 0, 0.76, 0.3, 1.2, false);
    k.shape(s, 0.02, 'aqua', 0, -0.045, 0, -PI / 2, 0, 0, 0);
    k.sph(0.055, 'ember', 0.42, -0.02, -0.12)
      .sph(0.055, 'ember', -0.32, -0.02, -0.34)
      .sph(0.045, 'lamp', -0.12, -0.02, 0.44)
      .put(dishKit(), 0, 0.42, 0, 0.9, 0, -0.4, 0.42)
      .cyl(0.05, 0.05, 0.42, 'steel', 0, 0.16, 0);
  },
  laurels: (k) => {
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i += 1) {
        const a = -1.35 + i * 0.36;
        k.put(
          kit((l) => l.sph(0.13, 'gold', 0, 0.1, 0, 0.62, 1.6, 0.4)),
          s * Math.cos(a) * 0.8,
          Math.sin(a) * 0.8,
          0,
          0,
          0,
          s * (a - 0.3),
        );
      }
    k.cut(star(0.42, 0.18), 0.1, 'red', 0, 0.02, 0).box(0.3, 0.1, 0.1, 'red', 0, -0.85, 0.05);
  },
  scales: (k) => {
    k.cyl(0.46, 0.38, 0.12, 'wood', 0, -0.95, 0)
      .cyl(0.05, 0.05, 1.7, 'brass', 0, -0.1, 0)
      .sph(0.1, 'gold', 0, 0.82, 0)
      .put(
        kit((b) => b.box(1.7, 0.06, 0.08, 'brass')),
        0,
        0.62,
        0,
        0,
        0,
        0.1,
      );
    for (const [x, y] of [
      [-0.82, 0.54],
      [0.82, 0.7],
    ]) {
      for (const s of [-1, 1])
        k.tube(
          [
            [x, y, 0],
            [x + s * 0.32, y - 0.75, 0],
          ],
          0.012,
          'steel',
        );
      k.turn(
        [
          [0, -0.16],
          [0.22, -0.12],
          [0.36, 0],
        ],
        'gold',
        x,
        y - 0.75,
        0,
      );
    }
    k.cyl(0.13, 0.13, 0.12, 'gold', -0.82, -0.22, 0).sph(0.12, 'aqua', 0.82, 0.0, 0);
  },
  pouch: (k) =>
    k
      .box(1.45, 0.95, 0.4, 'wood', 0, -0.15, 0, 0, 0, 0, 0.14)
      .cut(
        [
          [-0.74, 0],
          [0.74, 0],
          [0.44, -0.52],
          [-0.44, -0.52],
        ],
        0.06,
        'bronze',
        0,
        0.32,
        0.22,
      )
      .box(0.24, 0.24, 0.1, 'gold', 0, -0.18, 0.28)
      .tor(0.28, 0.05, 'bronze', 0, 0.34, 0, 0, 0, 0, PI)
      .cut(star(0.08, 0.035), 0.03, 'red', 0, -0.18, 0.34)
      .box(0.8, 0.5, 0.03, 'ivory', 0.14, 0.42, -0.06, 0, 0, 0.14),
  crystal: (k) => {
    k.cyl(0.8, 0.7, 0.14, 'brass', 0, -0.72, 0);
    for (const [x, z, h, r, t] of [
      [0, 0, 1.5, 0.28, 0],
      [-0.36, 0.12, 0.95, 0.2, 0.3],
      [0.38, 0.05, 1.05, 0.2, -0.28],
      [0.1, 0.36, 0.7, 0.16, -0.05],
      [-0.12, -0.32, 0.8, 0.17, 0.12],
    ])
      k.put(
        kit((c) =>
          c
            .cyl(r * 0.8, r, h * 0.7, 'flare', 0, h * 0.35, 0, 0, 0, 0, 6)
            .cyl(r, 0.01, h * 0.3, 'flare', 0, h * 0.85, 0, 0, 0, 0, 6),
        ),
        x,
        -0.7,
        z,
        0,
        0,
        t,
      );
  },
  pickaxe: (k) => {
    k.put(
      kit((p) =>
        p
          .cyl(0.07, 0.055, 1.8, 'wood')
          .cut(
            [
              [-0.85, -0.22],
              [-0.4, 0.12],
              [0, 0.2],
              [0.4, 0.12],
              [0.85, -0.22],
              [0.36, -0.04],
              [0, 0.02],
              [-0.36, -0.04],
            ],
            0.1,
            'steel',
            0,
            0.72,
            0,
          )
          .box(0.2, 0.24, 0.2, 'brass', 0, 0.82, 0),
      ),
      0.08,
      0.05,
      0,
      0,
      0,
      -0.6,
    );
    k.sph(0.36, 'soil', -0.35, -0.72, 0.1, 1.2, 0.7, 1)
      .sph(0.24, 'soil', 0.15, -0.8, 0.2, 1.1, 0.7, 1)
      .sph(0.12, 'gold', -0.3, -0.5, 0.34)
      .sph(0.08, 'gold', -0.08, -0.62, 0.38)
      .sph(0.09, 'gold', -0.6, -0.62, 0.3);
  },
  city: (k) => {
    k.cyl(1.05, 1.0, 0.12, 'stone', 0, -0.72, 0);
    for (const [x, z, h, m] of [
      [-0.45, -0.3, 1.05, 'navy'],
      [0.02, -0.38, 1.5, 'ivory'],
      [0.45, -0.2, 1.15, 'teal'],
      [-0.55, 0.28, 0.55, 'ivory'],
      [0.5, 0.35, 0.6, 'red'],
      [-0.05, 0.12, 0.8, 'gold'],
    ]) {
      k.box(0.34, h, 0.34, m, x, -0.66 + h / 2, z);
      for (let i = 0; i < Math.floor(h / 0.19) - 1; i += 1)
        k.box(0.2, 0.05, 0.02, 'lamp', x, -0.5 + i * 0.19, z + 0.17, 0, 0, 0, 0.005);
    }
    k.cyl(0.015, 0.015, 0.4, 'gold', 0.02, 1.0, -0.38);
    treeOf(k, 0.2, 0.55, 0.8);
    treeOf(k, -0.25, 0.6, 0.7);
    k.g.children.slice(-4).forEach((m) => (m.position.y -= 0.66));
  },
  elevator: (k) => {
    k.sph(0.95, 'sky', 0, -1.45, 0)
      .cyl(0.02, 0.02, 2.4, 'gold', 0, 0.4, 0)
      .cyl(0.12, 0.12, 0.26, 'ivory', 0, 0.22, 0)
      .tor(0.125, 0.02, 'red', 0, 0.22, 0, PI / 2)
      .cyl(0.36, 0.36, 0.12, 'ivory', 0, 1.35, 0)
      .tor(0.5, 0.05, 'steel', 0, 1.35, 0, PI / 2)
      .cyl(0.26, 0.2, 0.18, 'brass', 0, -0.52, 0)
      .sph(0.1, 'lamp', 0, 1.5, 0);
    k.box(0.9, 0.03, 0.26, 'navy', -0.72, 1.35, 0)
      .box(0.9, 0.03, 0.26, 'navy', 0.72, 1.35, 0)
      .sph(0.34, 'leaf', 0.3, -0.75, 0.4, 1, 0.5, 1)
      .sph(0.3, 'leaf', -0.45, -0.85, 0.35, 1, 0.5, 1);
  },
  sphere: (k) => {
    k.sph(0.42, 'lamp')
      .tor(0.72, 0.07, 'brass', 0, 0, 0, 0.4, 0.3)
      .tor(0.86, 0.06, 'steel', 0, 0, 0, 1.2, -0.4)
      .tor(1.0, 0.05, 'navy', 0, 0, 0, 1.9, 0.5);
    ring(8, (a) =>
      k.put(
        kit((p) => p.box(0.2, 0.2, 0.05, 'gold', Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0, 0, 0, a)),
        0,
        0,
        0,
        1.9,
        0.5,
        0,
      ),
    );
  },
  gasgiant: (k) => {
    k.sph(0.68, 'orange')
      .tor(1.0, 0.09, 'brass', 0, 0, 0, PI / 2 - 0.3, 0.22)
      .tor(1.2, 0.03, 'gold', 0, 0, 0, PI / 2 - 0.3, 0.22)
      .sph(0.12, 'moon', 0.85, 0.65, 0.2);
    for (const [y, r] of [
      [0.28, 0.622],
      [0.05, 0.682],
      [-0.2, 0.652],
      [-0.42, 0.537],
    ])
      k.tor(r, 0.03, 'ivory', 0, y, 0, PI / 2);
  },
  asteroid: (k) => {
    const g = new THREE.IcosahedronGeometry(0.72, 5);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const s = 1 + Math.sin(x * 5 + y * 3) * 0.08 + Math.sin(z * 7 - y * 4) * 0.06;
      p.setXYZ(i, x * s * 1.2, y * s * 0.9, z * s);
    }
    g.computeVertexNormals();
    k.add(g, 'moon')
      .cyl(0.03, 0.03, 0.5, 'steel', 0.1, 0.85, 0)
      .box(0.34, 0.14, 0.3, 'orange', 0.1, 0.72, 0)
      .sph(0.13, 'aqua', -0.5, 0.35, 0.5)
      .sph(0.1, 'aqua', 0.5, 0.0, 0.62)
      .sph(0.09, 'gold', -0.1, -0.2, 0.72)
      .box(0.7, 0.02, 0.24, 'navy', 0.1, 1.1, 0);
  },
  starship: (k) => {
    k.put(
      kit((s) => {
        s.cyl(0.1, 0.1, 2.0, 'steel')
          .tor(0.42, 0.08, 'ivory', 0, 0.35, 0, PI / 2)
          .tor(0.42, 0.03, 'lamp', 0, 0.43, 0, PI / 2)
          .turn(
            [
              [0, 1.3],
              [0.14, 1.15],
              [0.22, 0.9],
              [0.18, 0.75],
            ],
            'ivory',
          )
          .cyl(0.24, 0.3, 0.4, 'iron', 0, -0.85, 0)
          .turn(
            [
              [0.2, -1.05],
              [0.26, -1.2],
              [0, -1.7],
            ],
            'flare',
          );
        ring(4, (a) => {
          s.tube(
            [
              [0, 0.35, 0],
              [Math.cos(a) * 0.42, 0.35, Math.sin(a) * 0.42],
            ],
            0.03,
            'steel',
          ).sph(0.15, 'aqua', Math.cos(a) * 0.24, -0.35, Math.sin(a) * 0.24);
        });
      }),
      0,
      0,
      0,
      0.35,
      0,
      -0.85,
    );
  },
  handshake: (k) => {
    k.put(
      kit((h) =>
        h
          .box(0.72, 0.34, 0.34, 'navy', -0.95, 0, 0)
          .box(0.14, 0.38, 0.38, 'gold', -0.55, 0, 0)
          .box(0.72, 0.34, 0.34, 'red', 0.95, 0, 0)
          .box(0.14, 0.38, 0.38, 'gold', 0.55, 0, 0)
          .box(0.75, 0.3, 0.22, 'ivory', -0.12, 0, -0.08, 0, 0, -0.12, 0.12)
          .box(0.75, 0.3, 0.22, 'ivory', 0.12, 0, 0.08, 0, 0, 0.12, 0.12)
          .box(0.16, 0.34, 0.14, 'ivory', -0.15, 0.17, 0.02, 0, 0, -0.5, 0.06)
          .box(0.16, 0.34, 0.14, 'ivory', 0.15, 0.17, 0.05, 0, 0, 0.5, 0.06),
      ),
      0,
      0,
      0,
      0,
      0,
      0.1,
    );
    for (let i = 0; i < 4; i += 1)
      k.box(0.1, 0.26, 0.12, 'ivory', -0.24 + i * 0.12, -0.03, 0.2, 0, 0, 0.12, 0.05);
  },
};

const canvas = document.querySelector('canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;

/** Draw one object, filling a square of `size` pixels. */
window.draw = (name, size) => {
  renderer.setSize(size, size, false);
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentIntensity = 0.62;
  const k = new Kit();
  EMBLEMS[name](k);
  scene.add(k.g);
  const key = new THREE.DirectionalLight('#fff0d2', 3.0);
  key.position.set(-3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
  key.shadow.radius = 5;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight('#7fb2ff', 2.6);
  rim.position.set(4, 2, -4);
  const fill = new THREE.DirectionalLight('#ffb56b', 0.7);
  fill.position.set(3, -2, 3);
  scene.add(key, rim, fill);
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 50);
  const dir = new THREE.Vector3(0.42, 0.42, 1).normalize();
  k.g.updateMatrixWorld(true);
  // Fit: project every vertex, then slide and pull back until it fills the frame.
  const pts = [];
  k.g.traverse((m) => {
    if (!m.isMesh) return;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += Math.ceil(p.count / 400))
      pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  });
  const target = new THREE.Vector3();
  let dist = 8;
  for (let n = 0; n < 12; n += 1) {
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    const b = new THREE.Box2();
    for (const p of pts) {
      const q = p.clone().project(camera);
      b.expandByPoint(new THREE.Vector2(q.x, q.y));
    }
    const c = b.getCenter(new THREE.Vector2());
    const s = b.getSize(new THREE.Vector2());
    const h = Math.tan((11 * PI) / 180) * dist;
    target.add(new THREE.Vector3(c.x * h, c.y * h, 0).applyQuaternion(camera.quaternion));
    dist *= Math.max(s.x, s.y) / 1.88;
  }
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);
  renderer.render(scene, camera);
};
window.names = Object.keys(EMBLEMS);
window.ready = true;
