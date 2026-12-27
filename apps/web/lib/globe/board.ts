// The political board laid on the living Earth: the faint net of zones, each
// nation's border on its own side of the line, and the arcs that tie
// capitals together in war, alliance and secrecy.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  float,
  fract,
  mix,
  normalize,
  positionWorld,
  saturate,
  sin,
  smoothstep,
  step,
} from 'three/tsl';
import type { Planet } from '@aurion/engine/genesis';

import type { Ground } from '../world/ground';
import { R, dayAt, world as uniforms, type N } from '../world/shared';
import type { Zones } from './earth';

/** How one nation's land is drawn. Colours are css hex, alphas 0..1. */
export type ZonePaint = {
  fill: string;
  fillAlpha: number;
  line: string;
  lineAlpha: number;
  /** Thickness of the border, 0..1. */
  weight: number;
  /** Runs the border along the coast too, and lets it breathe. */
  bright?: boolean;
  dashed?: boolean;
};
export type BoardArc = {
  from: THREE.Vector3;
  to: THREE.Vector3;
  color: string;
  kind: 'war' | 'pact' | 'agent';
};

export type Board = {
  group: THREE.Group;
  paint(paints: ReadonlyMap<string, ZonePaint>): Float32Array;
  arcs(list: readonly BoardArc[]): void;
  dispose(): void;
};

/** Widest a border can be, in scene units. */
const BAND = 1.15;

/** Normals straight up, for geometry that lies on the globe. */
function upward(pos: readonly number[]): THREE.Float32BufferAttribute {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const l = Math.hypot(pos[i]!, pos[i + 1]!, pos[i + 2]!) || 1;
    for (let k = 0; k < 3; k += 1) out[i + k] = pos[i + k]! / l;
  }
  return new THREE.Float32BufferAttribute(out, 3);
}

/** Outline of a set of cells as closed loops of corners, land on the left. */
export function loopsOf(
  planet: Planet,
  owner: readonly string[],
  iso: string,
  cells: readonly number[],
): { p: THREE.Vector3; shore: boolean }[][] {
  const { grid } = planet;
  const key = (c: readonly number[]) =>
    `${Math.round(c[0]! * 4e4)},${Math.round(c[1]! * 4e4)},${Math.round(c[2]! * 4e4)}`;
  type Edge = { a: readonly number[]; b: readonly number[]; shore: boolean };
  const from = new Map<string, Edge[]>();
  for (const cell of cells) {
    const ring = grid.corners[cell]!;
    const n = ring.length;
    for (let i = 0; i < n; i += 1) {
      const a = ring[i]!;
      const b = ring[(i + 1) % n]!;
      // The neighbour across an edge is the one both corners are nearest to.
      let other = -1;
      let best = -Infinity;
      for (const k of grid.neighbors[cell]!) {
        const d =
          (a[0] + b[0]) * grid.centers[k * 3]! +
          (a[1] + b[1]) * grid.centers[k * 3 + 1]! +
          (a[2] + b[2]) * grid.centers[k * 3 + 2]!;
        if (d > best) {
          best = d;
          other = k;
        }
      }
      if (owner[other] === iso) continue;
      const e: Edge = { a, b, shore: owner[other] === '' };
      from.set(key(a), [...(from.get(key(a)) ?? []), e]);
    }
  }
  const loops: { p: THREE.Vector3; shore: boolean }[][] = [];
  for (const start of from.values()) {
    while (start.length > 0) {
      const loop: { p: THREE.Vector3; shore: boolean }[] = [];
      let e: Edge | undefined = start.pop();
      while (e) {
        loop.push({ p: new THREE.Vector3(...(e.a as [number, number, number])), shore: e.shore });
        e = from.get(key(e.b))?.pop();
      }
      if (loop.length > 2) loops.push(loop);
    }
  }
  return loops;
}

export function buildBoard(planet: Planet, land: Ground, zones: Zones, fine: boolean): Board {
  const { grid } = planet;
  const group = new THREE.Group();
  const up = normalize(positionWorld) as N;
  const distance = cameraPosition.sub(positionWorld).length();
  const lie = (p: THREE.Vector3, lift: number) =>
    Math.max(land.radius(p.x, p.y, p.z), R + 0.06) + lift;

  // The net of zones: hairlines between cells of the same country.
  const netMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -12,
    color: 0xfff6dc,
  });
  {
    const e = attribute('edge', 'float') as unknown as N;
    netMat.opacityNode = smoothstep(1, 0.2, e.abs())
      .mul(dayAt(up).mul(0.17).add(0.09))
      .mul(smoothstep(24, 60, distance)) as unknown as THREE.Node;
  }
  const netPos: number[] = [];
  const netEdge: number[] = [];
  const netIdx: number[] = [];
  {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const side = new THREE.Vector3();
    const p = new THREE.Vector3();
    const e = new THREE.Vector3();
    const parts = fine ? 5 : 3;
    for (let cell = 0; cell < grid.count; cell += 1) {
      if (!zones.iso[cell]) continue;
      const ring = grid.corners[cell]!;
      for (let i = 0; i < ring.length; i += 1) {
        a.set(...(ring[i]! as [number, number, number]));
        b.set(...(ring[(i + 1) % ring.length]! as [number, number, number]));
        // Each edge once: from the cell on its left, unless that one is not land.
        const across = p.copy(a).add(b);
        let other = -1;
        let best = -Infinity;
        for (const k of grid.neighbors[cell]!) {
          const d =
            across.x * grid.centers[k * 3]! +
            across.y * grid.centers[k * 3 + 1]! +
            across.z * grid.centers[k * 3 + 2]!;
          if (d > best) {
            best = d;
            other = k;
          }
        }
        if (zones.iso[other] !== zones.iso[cell] || other < cell) continue;
        side
          .crossVectors(a, e.copy(b).sub(a))
          .normalize()
          .multiplyScalar(0.085 / R);
        const base = netPos.length / 3;
        for (let s = 0; s <= parts; s += 1) {
          p.copy(a)
            .lerp(b, s / parts)
            .normalize();
          const dry = land.radius(p.x, p.y, p.z) > R - 0.02;
          const r = lie(p, 0.07);
          for (const k of [-1, 1]) {
            e.copy(p).addScaledVector(side, k).normalize().multiplyScalar(r);
            netPos.push(e.x, e.y, e.z);
            netEdge.push(k);
          }
          if (s > 0 && dry) {
            const q = base + (s - 1) * 2;
            netIdx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
          }
        }
      }
    }
  }
  const netGeo = new THREE.BufferGeometry();
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(netPos, 3));
  netGeo.setAttribute('edge', new THREE.Float32BufferAttribute(netEdge, 1));
  netGeo.setAttribute('normal', upward(netPos));
  netGeo.setIndex(netIdx);
  const net = new THREE.Mesh(netGeo, netMat);
  net.renderOrder = 4;
  net.frustumCulled = false;
  group.add(net);

  // Borders: one band inside each nation's edge, painted by its colours.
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
    const e = attribute('edge', 'vec3') as unknown as N; // across 0..1, along, shore
    const tone = attribute('tone', 'vec4') as unknown as N;
    const style = attribute('style', 'vec2') as unknown as N; // weight, 0 plain 1 bright 2 dashed
    const w = style.x.mul(0.3).add(0.03);
    const bright = step(0.5, style.y).mul(float(1).sub(step(1.5, style.y)));
    const dashed = step(1.5, style.y);
    const core = smoothstep(w, w.mul(0.62), e.x);
    const glow = saturate(float(1).sub(e.x))
      .pow(2.2)
      .mul(mix(float(0.24), float(0.62), bright));
    const run = sin(e.y.mul(0.55).sub(uniforms.time.mul(1.5)))
      .mul(0.5)
      .add(0.5)
      .pow(3);
    const shown = float(1).sub(e.z.mul(float(1).sub(bright)));
    const cut = mix(float(1), step(0.45, fract(e.y.mul(0.8).sub(uniforms.time.mul(0.25)))), dashed);
    lineMat.colorNode = tone.rgb.mul(
      dayAt(up).mul(0.35).add(0.75).add(run.mul(bright).mul(0.6)),
    ) as unknown as THREE.Node;
    lineMat.opacityNode = saturate(core.mul(0.95).mul(cut).add(glow))
      .mul(tone.w)
      .mul(shown) as unknown as THREE.Node;
  }
  const pos: number[] = [];
  const edge: number[] = [];
  const idx: number[] = [];
  const ranges = new Map<string, [number, number]>();
  for (const [iso, cells] of zones.cells) {
    const start = pos.length / 3;
    for (const loop of loopsOf(planet, zones.iso, iso, cells)) {
      // Corners cut twice: the hexagon stays readable, its points go soft.
      let pts = loop;
      for (let pass = 0; pass < 2; pass += 1) {
        const next: typeof pts = [];
        pts.forEach((q, i) => {
          const r = pts[(i + 1) % pts.length]!;
          next.push({ p: q.p.clone().lerp(r.p, 0.22).normalize(), shore: q.shore });
          next.push({ p: q.p.clone().lerp(r.p, 0.78).normalize(), shore: q.shore });
        });
        pts = next;
      }
      // Short steps, so the band follows the ground.
      const line: typeof pts = [];
      pts.forEach((q, i) => {
        const r = pts[(i + 1) % pts.length]!;
        const n = Math.max(1, Math.ceil((q.p.angleTo(r.p) * R) / (fine ? 0.5 : 1.2)));
        for (let k = 0; k < n; k += 1)
          line.push({
            p: q.p
              .clone()
              .lerp(r.p, k / n)
              .normalize(),
            shore: q.shore,
          });
      });
      const m = line.length;
      const base = pos.length / 3;
      const across = fine ? [0, 0.34, 1] : [0, 1];
      let along = 0;
      const dir = new THREE.Vector3();
      const inward = new THREE.Vector3();
      const v = new THREE.Vector3();
      for (let i = 0; i <= m; i += 1) {
        const q = line[i % m]!;
        dir.copy(line[(i + 1) % m]!.p).sub(line[(i - 1 + m) % m]!.p);
        inward.crossVectors(q.p, dir).normalize();
        // Out over the water a common border fades: the coast speaks for itself.
        const wet = land.radius(q.p.x, q.p.y, q.p.z) < R;
        if (i > 0) along += q.p.angleTo(line[i - 1]!.p) * R;
        for (const a of across) {
          v.copy(q.p)
            .addScaledVector(inward, (a * BAND + 0.03) / R)
            .normalize();
          v.multiplyScalar(lie(v, 0.17));
          pos.push(v.x, v.y, v.z);
          edge.push(a, along, q.shore || wet ? 1 : 0);
        }
        if (i > 0) {
          const s = across.length;
          for (let k = 0; k < s - 1; k += 1) {
            const p = base + (i - 1) * s + k;
            idx.push(p, p + 1, p + s, p + 1, p + s + 1, p + s);
          }
        }
      }
    }
    ranges.set(iso, [start, pos.length / 3]);
  }
  const lineGeo = new THREE.BufferGeometry();
  const count = pos.length / 3;
  const tones = new Float32Array(count * 4);
  const styles = new Float32Array(count * 2);
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  lineGeo.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 3));
  const toneAttr = new THREE.BufferAttribute(tones, 4);
  const styleAttr = new THREE.BufferAttribute(styles, 2);
  lineGeo.setAttribute('tone', toneAttr);
  lineGeo.setAttribute('style', styleAttr);
  lineGeo.setAttribute('normal', upward(pos));
  lineGeo.setIndex(idx);
  const lines = new THREE.Mesh(lineGeo, lineMat);
  lines.renderOrder = 5;
  lines.frustumCulled = false;
  group.add(lines);

  // Arcs over the globe.
  const arcMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  {
    const at = attribute('run', 'vec3') as unknown as N; // along (units), share 0..1, kind
    const tone = attribute('tone', 'vec3') as unknown as N;
    const is = (v: number) => float(1).sub(step(0.5, at.z.sub(v).abs())) as unknown as N;
    const flow = fract(at.x.mul(0.09).sub(uniforms.time.mul(0.35)));
    const pulse = smoothstep(0.55, 1, flow);
    const dash = step(0.5, fract(at.x.mul(0.55).sub(uniforms.time.mul(0.6))));
    arcMat.colorNode = tone.mul(pulse.mul(1.6).add(0.9)) as unknown as THREE.Node;
    arcMat.opacityNode = smoothstep(0, 0.04, at.y)
      .mul(smoothstep(1, 0.96, at.y))
      .mul(
        is(0)
          .mul(dash.mul(0.95))
          .add(is(1).mul(0.7))
          .add(is(2).mul(dash.mul(0.6).add(0.1))),
      ) as unknown as THREE.Node;
  }
  let arcs: THREE.Mesh[] = [];

  return {
    group,
    paint(paints) {
      const c = new THREE.Color();
      const f = new THREE.Color();
      const cells = new Float32Array(grid.count * 4);
      for (const [iso, [a, b]] of ranges) {
        const p = paints.get(iso);
        c.set(p?.line ?? '#f4e9cf');
        const style = p?.bright ? 1 : p?.dashed ? 2 : 0;
        for (let i = a; i < b; i += 1) {
          tones.set([c.r, c.g, c.b, p?.lineAlpha ?? 0.3], i * 4);
          styles[i * 2] = p?.weight ?? 0.08;
          styles[i * 2 + 1] = style;
        }
        if (!p || p.fillAlpha <= 0) continue;
        f.set(p.fill);
        for (const cell of zones.cells.get(iso)!) cells.set([f.r, f.g, f.b, p.fillAlpha], cell * 4);
      }
      toneAttr.needsUpdate = true;
      styleAttr.needsUpdate = true;
      return cells;
    },
    arcs(list) {
      for (const m of arcs) {
        group.remove(m);
        m.geometry.dispose();
      }
      arcs = list.map(({ from, to, color, kind }) => {
        const angle = from.angleTo(to);
        const pts = Array.from({ length: 33 }, (_, i) => {
          const t = i / 32;
          const s = Math.sin(angle) || 1;
          const p = from
            .clone()
            .multiplyScalar(Math.sin((1 - t) * angle) / s)
            .addScaledVector(to, Math.sin(t * angle) / s);
          return p.multiplyScalar(R + 1.6 + Math.sin(t * Math.PI) * Math.min(26, angle * R * 0.2));
        });
        const curve = new THREE.CatmullRomCurve3(pts);
        const segments = 96;
        const g = new THREE.TubeGeometry(curve, segments, kind === 'war' ? 0.2 : 0.14, 6);
        const n = g.getAttribute('position').count;
        const run = new Float32Array(n * 3);
        const tone = new Float32Array(n * 3);
        const c = new THREE.Color(color);
        const length = curve.getLength();
        const k = { war: 0, pact: 1, agent: 2 }[kind];
        for (let i = 0; i < n; i += 1) {
          const t = Math.floor(i / 7) / segments;
          run.set([t * length, t, k], i * 3);
          tone.set([c.r, c.g, c.b], i * 3);
        }
        g.setAttribute('run', new THREE.BufferAttribute(run, 3));
        g.setAttribute('tone', new THREE.BufferAttribute(tone, 3));
        const m = new THREE.Mesh(g, arcMat);
        m.renderOrder = 16;
        m.frustumCulled = false;
        group.add(m);
        return m;
      });
    },
    dispose() {
      for (const m of arcs) m.geometry.dispose();
      netGeo.dispose();
      lineGeo.dispose();
      netMat.dispose();
      lineMat.dispose();
      arcMat.dispose();
    },
  };
}
