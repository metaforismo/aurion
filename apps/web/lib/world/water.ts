// Rivers: ribbons that wander from the hills to the sea along the courses
// the planet worked out, widening as they gather water.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { attribute, mix, normalize, positionWorld, sin, smoothstep, vec3 } from 'three/tsl';
import { cellRandom, type Planet } from '@aurion/engine/genesis';

import type { Ground } from './ground';
import { grainAt, rgb, world, type N } from './shared';

export type Rivers = {
  mesh: THREE.Mesh | null;
  near(dir: THREE.Vector3, reach: number): boolean;
  dispose(): void;
};

/** `courses` lays given rivers, hills to sea, instead of the planet's own. */
export function buildRivers(
  planet: Planet,
  land: Ground,
  courses?: readonly (readonly (readonly [number, number, number])[])[],
): Rivers {
  const { grid, terrain } = planet;
  const center = (cell: number) => new THREE.Vector3().fromArray(grid.centers, cell * 3);
  // Water keeps to the borders between cells, bank by bank, so that towns
  // (which grow round the middle of theirs) stand beside it and not on it.
  const bend = (course: readonly number[], i: number, bank: number) => {
    const v = center(course[i]!);
    const from = center(course[Math.max(0, i - 1)]!);
    const to = center(course[Math.min(course.length - 1, i + 1)]!);
    const side = new THREE.Vector3().crossVectors(v, to.sub(from)).normalize();
    const drift = (cellRandom(terrain.seed, course[i]!, 61) - 0.5) * 0.26;
    return v.addScaledVector(side, grid.spacing * bank * (0.52 + drift)).normalize();
  };
  const lay = (curve: THREE.CatmullRomCurve3, steps: number, flowAt: (t: number) => number) => {
    const base = pos.length / 3;
    let kept = 0;
    let length = 0;
    const last = new THREE.Vector3();
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const p = curve.getPoint(t).normalize();
      const h = land.height(p.x, p.y, p.z);
      // Out to sea: the river is over.
      if (h < -0.004) {
        if (t > 0.5) break;
        continue;
      }
      const f = flowAt(t);
      const width = (0.1 + f * 0.34) * Math.min(1, t * 6 + 0.25);
      const dir = curve.getTangent(t).normalize();
      const side = new THREE.Vector3().crossVectors(p, dir).normalize();
      const q = p.clone().multiplyScalar(100);
      length += kept > 0 ? q.distanceTo(last) : 0;
      last.copy(q);
      spine.push(p.clone());
      for (const s of [-1, 1]) {
        const e = q
          .clone()
          .addScaledVector(side, s * width)
          .normalize();
        const r = Math.max(land.radius(e.x, e.y, e.z), land.radius(p.x, p.y, p.z)) + 0.06;
        pos.push(e.x * r, e.y * r, e.z * r);
        nor.push(p.x, p.y, p.z);
        along.push(length, s, f);
      }
      if (kept > 0) {
        const a = base + (kept - 1) * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      kept += 1;
    }
  };
  // Each course starts where no river flows in, and stops where it joins one already drawn.
  const inflow = new Set<number>();
  for (let c = 0; c < grid.count; c += 1) if (planet.flow[c]! > 0) inflow.add(planet.river[c]!);
  const drawn = new Set<number>();
  const pos: number[] = [];
  const nor: number[] = [];
  const along: number[] = [];
  const idx: number[] = [];
  const spine: THREE.Vector3[] = [];
  const heads = (courses ? [] : [...Array(grid.count).keys()])
    .filter((c) => planet.flow[c]! > 0 && !inflow.has(c))
    .sort((a, b) => planet.height[b]! - planet.height[a]!);
  for (const head of heads) {
    const course = [head];
    let c = head;
    while (planet.flow[c]! > 0 && !drawn.has(c)) {
      drawn.add(c);
      c = planet.river[c]!;
      course.push(c);
    }
    // Brooks too short to wander would read as a stripe on the ground.
    if (course.length < 5) continue;
    const bank = cellRandom(terrain.seed, head, 62) < 0.5 ? -1 : 1;
    const curve = new THREE.CatmullRomCurve3(
      course.map((_, i) => bend(course, i, bank)),
      false,
      'centripetal',
    );
    lay(curve, course.length * 9, (t) =>
      Math.max(
        planet.flow[course[Math.min(course.length - 1, Math.floor(t * (course.length - 1)))]!]!,
        0.1,
      ),
    );
  }
  if (courses) {
    courses.forEach((course, n) => {
      // Between two known points the water still wanders.
      const pts: THREE.Vector3[] = [];
      course.forEach((p, i) => {
        const a = new THREE.Vector3(...p);
        const b = course[i + 1] ? new THREE.Vector3(...course[i + 1]!) : null;
        pts.push(a);
        if (!b) return;
        const span = a.angleTo(b);
        const bends = Math.floor(span / 0.022);
        const side = new THREE.Vector3().crossVectors(a, b).normalize();
        for (let k = 1; k <= bends; k += 1) {
          const t = k / (bends + 1);
          const sway = (cellRandom(n, i * 40 + k, 61) - 0.5) * 0.011 + (k % 2 ? 0.004 : -0.004);
          pts.push(a.clone().lerp(b, t).addScaledVector(side, sway).normalize());
        }
      });
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const long = Math.min(1, pts.length / 22);
      lay(curve, pts.length * 5, (t) => 0.25 + t * (0.3 + long * 0.55));
    });
  }
  const near = (dir: THREE.Vector3, reach: number) => {
    const cos = Math.cos(reach);
    return spine.some((p) => p.dot(dir) > cos);
  };
  if (idx.length === 0) return { mesh: null, near, dispose: () => undefined };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('course', new THREE.Float32BufferAttribute(along, 3));
  g.setIndex(idx);
  const m = new THREE.MeshStandardNodeMaterial({
    roughness: 0.25,
    metalness: 0,
    transparent: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
  });
  const course = attribute('course', 'vec3') as unknown as N;
  const up = normalize(positionWorld) as N;
  const ripple = grainAt(positionWorld.add(vec3(world.time.mul(0.25))) as N, up, 0.16).x;
  const glint = sin(course.x.mul(2.4).sub(world.time.mul(1.7)).add(ripple.mul(9)))
    .mul(0.5)
    .add(0.5);
  m.colorNode = mix(rgb(0x1d7fa0), rgb(0x54c4cc), glint.mul(0.35).add(ripple.mul(0.4)));
  m.opacityNode = smoothstep(1, 0.72, course.y.abs().add(ripple.sub(0.5).mul(0.25))).mul(
    0.94,
  ) as unknown as THREE.Node;
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 2;
  mesh.receiveShadow = true;
  return {
    mesh,
    near,
    dispose() {
      g.dispose();
      m.dispose();
    },
  };
}
