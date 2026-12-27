// Marks laid on the globe for the player: the outline of a chosen cell, the
// cells a settlement could go to, a route being planned, and the weather of
// disasters.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  attribute,
  float,
  fract,
  length,
  mix,
  normalLocal,
  normalize,
  positionLocal,
  positionWorld,
  cameraPosition,
  sin,
  smoothstep,
  step,
  atan,
  uv,
} from 'three/tsl';
import type { Hazard, Planet } from '@aurion/engine/genesis';

import type { Ground } from './ground';
import { R, dayAt, grainAt, rgb, world as uniforms, type N } from './shared';

export type Overlay = {
  group: THREE.Group;
  select(cell: number | null): void;
  hover(cell: number | null, ok?: boolean): void;
  route(path: readonly number[] | null): void;
  hazards(list: readonly Hazard[]): void;
  update(camera: THREE.Vector3): void;
  dispose(): void;
};

export function buildOverlay(planet: Planet, land: Ground): Overlay {
  const { grid } = planet;
  const group = new THREE.Group();

  const lineMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -20,
    fog: false,
  });
  {
    const e = attribute('edge', 'vec4') as unknown as N; // across, along, style, -
    const w = e.x.abs();
    const run = smoothstep(
      0.35,
      1,
      sin(e.y.mul(Math.PI * 2).sub(uniforms.time.mul(1.6)))
        .mul(0.5)
        .add(0.5),
    );
    const gold = mix(rgb(0xffcf70), rgb(0xfff3d2), run);
    const soft = rgb(0xffffff);
    const red = rgb(0xff6a55);
    const is = (v: number) => float(1).sub(step(0.5, e.z.sub(v).abs())) as unknown as N;
    lineMat.colorNode = gold
      .mul(is(0))
      .add(soft.mul(is(1)))
      .add(red.mul(is(2)))
      .add(rgb(0xffd98a).mul(is(3)));
    const core = smoothstep(0.42, 0.18, w);
    const halo = smoothstep(1, 0, w).mul(0.42);
    const dashed = step(0.42, fract(e.y.mul(24).sub(uniforms.time.mul(0.9))));
    lineMat.opacityNode = core
      .mul(0.95)
      .add(halo)
      .mul(
        is(0)
          .mul(run.mul(0.35).add(0.75))
          .add(is(1).mul(0.5))
          .add(is(2).mul(0.75))
          .add(is(3).mul(dashed).mul(0.95)),
      );
  }

  /** A ribbon through points of the globe, laid on whatever is there. */
  const ribbon = (
    points: THREE.Vector3[],
    half: number,
    style: number,
    closed: boolean,
  ): THREE.Mesh => {
    const n = points.length;
    const pos: number[] = [];
    const edge: number[] = [];
    const idx: number[] = [];
    const side = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (let i = 0; i < n; i += 1) {
      const p = points[i]!;
      dir
        .copy(points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!)
        .sub(points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]!);
      side.crossVectors(p, dir).normalize();
      for (const s of [-1, 1]) {
        const e = p
          .clone()
          .addScaledVector(side, (s * half) / R)
          .normalize();
        const r = Math.max(land.radius(e.x, e.y, e.z), R) + 0.12;
        pos.push(e.x * r, e.y * r, e.z * r);
        edge.push(s, i / (n - (closed ? 0 : 1)), style, 0);
      }
    }
    for (let i = 0; i < (closed ? n : n - 1); i += 1) {
      const a = i * 2;
      const b = ((i + 1) % n) * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, lineMat);
    m.renderOrder = 7;
    m.frustumCulled = false;
    return m;
  };

  /** The outline of a cell, its corners softened. */
  const outline = (cell: number, shrink: number): THREE.Vector3[] => {
    const c = new THREE.Vector3().fromArray(grid.centers, cell * 3);
    const corners = grid.corners[cell]!.map((k) =>
      new THREE.Vector3(k[0], k[1], k[2]).lerp(c, shrink),
    );
    return new THREE.CatmullRomCurve3(corners, true, 'catmullrom', 0.28)
      .getPoints(72)
      .slice(0, -1)
      .map((p) => p.normalize());
  };

  let selected: THREE.Mesh | null = null;
  let hovered: THREE.Mesh | null = null;
  let hoveredCell: number | null = null;
  let path: THREE.Mesh | null = null;
  const swap = (old: THREE.Mesh | null, next: THREE.Mesh | null): THREE.Mesh | null => {
    if (old) {
      group.remove(old);
      old.geometry.dispose();
    }
    if (next) group.add(next);
    return next;
  };

  // Disasters: a spiral of cloud, a column of ash, a ring that runs outward.
  const stormMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  {
    const p = uv().sub(0.5).mul(2) as unknown as N;
    const r = length(p);
    const a = atan(p.y, p.x);
    const arms = sin(a.mul(3).add(r.mul(9)).sub(uniforms.time.mul(1.3)))
      .mul(0.5)
      .add(0.5);
    const rough = grainAt(positionLocal.mul(6) as unknown as N, normalLocal as unknown as N, 0.5).x;
    const day = dayAt(normalize(positionWorld) as N)
      .mul(0.8)
      .add(0.2);
    stormMat.colorNode = mix(rgb(0x5d6b80), rgb(0xf4f7fb), arms.mul(0.7).add(rough.mul(0.3))).mul(
      day,
    );
    stormMat.opacityNode = smoothstep(1, 0.55, r)
      .mul(smoothstep(0.05, 0.16, r))
      .mul(smoothstep(0.2, 0.7, arms.add(rough.sub(0.4)).add(float(0.6).sub(r))))
      .mul(0.92);
  }
  const ringMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  {
    const r = length(uv().sub(0.5).mul(2) as unknown as N);
    const wave = fract(r.mul(2.4).sub(uniforms.time.mul(0.6)));
    ringMat.colorNode = rgb(0xff6a3c);
    ringMat.opacityNode = smoothstep(0.82, 1, wave)
      .mul(smoothstep(1, 0.4, r))
      .mul(0.75);
  }
  const plumeMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  {
    const up = normalize(positionWorld) as N;
    const h = uv().y;
    const n = grainAt(positionWorld.sub(up.mul(uniforms.time.mul(0.9))) as unknown as N, up, 0.13);
    const facing = normalize(cameraPosition.sub(positionWorld)).dot(normalize(normalLocal)).abs();
    plumeMat.colorNode = mix(
      rgb(0xff7a30).mul(2),
      mix(rgb(0x2f2a2c), rgb(0x847b78), n.x),
      smoothstep(0.0, 0.22, h),
    ).mul(dayAt(up).mul(0.7).add(0.3));
    plumeMat.opacityNode = smoothstep(1, 0.45, h.add(n.y.sub(0.5).mul(0.7))).mul(
      smoothstep(0.0, 0.5, facing).mul(0.5).add(0.45),
    );
  }
  const disc = new THREE.PlaneGeometry(2, 2, 24, 24);
  const plume = new THREE.CylinderGeometry(1.9, 0.35, 5.2, 24, 10, true).translate(0, 2.6, 0);
  let marks: { mesh: THREE.Object3D; key: string }[] = [];

  return {
    group,
    select(cell) {
      selected = swap(selected, cell === null ? null : ribbon(outline(cell, 0.06), 0.2, 0, true));
    },
    hover(cell, ok = true) {
      if (cell === hoveredCell) return;
      hoveredCell = cell;
      hovered = swap(
        hovered,
        cell === null ? null : ribbon(outline(cell, 0.1), 0.1, ok ? 1 : 2, true),
      );
    },
    route(cells) {
      if (!cells || cells.length < 2) {
        path = swap(path, null);
        return;
      }
      const curve = new THREE.CatmullRomCurve3(
        cells.map((c) => new THREE.Vector3().fromArray(grid.centers, c * 3)),
        false,
        'centripetal',
      );
      path = swap(
        path,
        ribbon(
          curve.getPoints(cells.length * 12).map((p) => p.normalize()),
          0.2,
          3,
          false,
        ),
      );
    },
    hazards(list) {
      const want = new Map(list.map((h) => [`${h.kind}${h.cell}${h.from}`, h]));
      marks = marks.filter((m) => {
        if (want.has(m.key)) return true;
        group.remove(m.mesh);
        return false;
      });
      for (const [key, h] of want) {
        if (marks.some((m) => m.key === key)) continue;
        const up = new THREE.Vector3().fromArray(grid.centers, h.cell * 3);
        const holder = new THREE.Group();
        const size = h.reach * R;
        if (h.kind === 'storm') {
          const m = new THREE.Mesh(disc, stormMat);
          m.scale.setScalar(size * 0.95);
          m.position.copy(up).multiplyScalar(R + 4.6);
          m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up);
          m.renderOrder = 15;
          holder.add(m);
        } else {
          const ground = Math.max(R, land.radius(up.x, up.y, up.z));
          if (h.kind === 'eruption' || h.kind === 'fire') {
            const m = new THREE.Mesh(plume, plumeMat);
            m.scale.setScalar(h.kind === 'fire' ? 0.42 : 1);
            m.position.copy(up).multiplyScalar(ground - 0.1);
            m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
            m.renderOrder = 14;
            holder.add(m);
          }
          if (h.kind !== 'fire') {
            const m = new THREE.Mesh(disc, ringMat);
            m.scale.setScalar(Math.min(size, 9));
            m.position.copy(up).multiplyScalar(ground + 1.1);
            m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up);
            m.renderOrder = 13;
            holder.add(m);
          }
        }
        group.add(holder);
        marks.push({ mesh: holder, key });
      }
    },
    update() {},
    dispose() {
      swap(selected, null);
      swap(hovered, null);
      swap(path, null);
      for (const g of [disc, plume]) g.dispose();
      for (const m of [lineMat, stormMat, ringMat, plumeMat]) m.dispose();
    },
  };
}
