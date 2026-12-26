// The planet's grid: the dual of a subdivided icosahedron. Every vertex of
// the icosphere is the centre of a cell — six-sided, bar twelve pentagons —
// so cells are nearly equal in size and there are no poles to work round.

export type Vec3 = readonly [number, number, number];

export type Grid = {
  /** Number of cells. */
  count: number;
  /** Unit vectors of the centres, xyz packed. */
  centers: Float32Array;
  /** Neighbours of each cell, in order round it. */
  neighbors: readonly (readonly number[])[];
  /** Corners of each cell (unit vectors), in the same turning order. */
  corners: readonly (readonly Vec3[])[];
  /** Mean angle between neighbouring centres, in radians. */
  spacing: number;
};

const norm = (x: number, y: number, z: number): Vec3 => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

/** Vertices and faces of an icosphere, `level` subdivisions deep. */
export function icosphere(level: number): { positions: Float32Array; faces: Uint32Array } {
  const t = (1 + Math.sqrt(5)) / 2;
  const verts: Vec3[] = (
    [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ] as Vec3[]
  ).map(([x, y, z]) => norm(x, y, z));
  let faces = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
    3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ];
  for (let s = 0; s < level; s += 1) {
    const mid = new Map<number, number>();
    const middle = (a: number, b: number) => {
      const key = a < b ? a * 1048576 + b : b * 1048576 + a;
      let i = mid.get(key);
      if (i === undefined) {
        const p = verts[a]!;
        const q = verts[b]!;
        i = verts.length;
        verts.push(norm(p[0] + q[0], p[1] + q[1], p[2] + q[2]));
        mid.set(key, i);
      }
      return i;
    };
    const next: number[] = [];
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i]!;
      const b = faces[i + 1]!;
      const c = faces[i + 2]!;
      const ab = middle(a, b);
      const bc = middle(b, c);
      const ca = middle(c, a);
      next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    faces = next;
  }
  const positions = new Float32Array(verts.length * 3);
  verts.forEach((v, i) => positions.set(v, i * 3));
  return { positions, faces: Uint32Array.from(faces) };
}

const cache = new Map<number, Grid>();

export function buildGrid(level = 4): Grid {
  const hit = cache.get(level);
  if (hit) return hit;
  const { positions, faces } = icosphere(level);
  const count = positions.length / 3;
  // For each vertex, the faces round it: following (next → prev) edges
  // walks them in turning order.
  const nextOf: Map<number, { to: number; face: number }>[] = Array.from({ length: count }, () => new Map());
  const mids: Vec3[] = [];
  for (let f = 0; f < faces.length; f += 3) {
    const v = [faces[f]!, faces[f + 1]!, faces[f + 2]!] as const;
    const p = (i: number, k: number) => positions[i * 3 + k]!;
    mids.push(norm(p(v[0], 0) + p(v[1], 0) + p(v[2], 0), p(v[0], 1) + p(v[1], 1) + p(v[2], 1), p(v[0], 2) + p(v[1], 2) + p(v[2], 2)));
    for (let k = 0; k < 3; k += 1) nextOf[v[k]!]!.set(v[(k + 1) % 3]!, { to: v[(k + 2) % 3]!, face: f / 3 });
  }
  const neighbors: number[][] = [];
  const corners: Vec3[][] = [];
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < count; i += 1) {
    const ring = nextOf[i]!;
    const start = ring.keys().next().value as number;
    const around: number[] = [];
    const cs: Vec3[] = [];
    let at = start;
    do {
      const step = ring.get(at)!;
      around.push(at);
      cs.push(mids[step.face]!);
      at = step.to;
    } while (at !== start && around.length < 8);
    neighbors.push(around);
    corners.push(cs);
    for (const n of around) {
      const d = positions[i * 3]! * positions[n * 3]! + positions[i * 3 + 1]! * positions[n * 3 + 1]! + positions[i * 3 + 2]! * positions[n * 3 + 2]!;
      sum += Math.acos(Math.min(1, d));
      pairs += 1;
    }
  }
  const grid: Grid = { count, centers: positions, neighbors, corners, spacing: sum / pairs };
  cache.set(level, grid);
  return grid;
}

export function cellCenter(grid: Grid, cell: number): Vec3 {
  return [grid.centers[cell * 3]!, grid.centers[cell * 3 + 1]!, grid.centers[cell * 3 + 2]!];
}

/** Angle between two cells' centres, in radians. */
export function arc(grid: Grid, a: number, b: number): number {
  const c = grid.centers;
  const d = c[a * 3]! * c[b * 3]! + c[a * 3 + 1]! * c[b * 3 + 1]! + c[a * 3 + 2]! * c[b * 3 + 2]!;
  return Math.acos(Math.max(-1, Math.min(1, d)));
}

/** The cell whose centre is nearest to a direction, walking the grid from a guess. */
export function cellAt(grid: Grid, dir: Vec3, guess = 0): number {
  const c = grid.centers;
  const dot = (i: number) => c[i * 3]! * dir[0] + c[i * 3 + 1]! * dir[1] + c[i * 3 + 2]! * dir[2];
  let at = guess;
  let best = dot(at);
  for (;;) {
    let next = at;
    for (const n of grid.neighbors[at]!) {
      const d = dot(n);
      if (d > best) {
        best = d;
        next = n;
      }
    }
    if (next === at) return at;
    at = next;
  }
}

/** Cells within `steps` moves of one, itself included, nearest first. */
export function cellsWithin(grid: Grid, from: number, steps: number): number[] {
  const seen = new Set([from]);
  let edge = [from];
  const out = [from];
  for (let s = 0; s < steps; s += 1) {
    const next: number[] = [];
    for (const c of edge) {
      for (const n of grid.neighbors[c]!) {
        if (seen.has(n)) continue;
        seen.add(n);
        next.push(n);
        out.push(n);
      }
    }
    edge = next;
  }
  return out;
}

/** Cheapest path between two cells; `cost` of entering a cell, Infinity to forbid. */
export function findPath(grid: Grid, from: number, to: number, cost: (cell: number, prev: number) => number, limit = 4000): number[] | null {
  const dist = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const heap: [number, number][] = [[0, from]];
  let steps = 0;
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= heap[i]![0]) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
        if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };
  while (heap.length > 0 && steps < limit) {
    const [, at] = pop();
    steps += 1;
    if (at === to) {
      const path = [to];
      let c = to;
      while (c !== from) {
        c = prev.get(c)!;
        path.push(c);
      }
      return path.reverse();
    }
    const base = dist.get(at)!;
    for (const n of grid.neighbors[at]!) {
      const step = n === to ? Math.min(cost(n, at), 50) : cost(n, at);
      if (!Number.isFinite(step)) continue;
      const d = base + step;
      if (d < (dist.get(n) ?? Infinity)) {
        dist.set(n, d);
        prev.set(n, at);
        push([d + arc(grid, n, to) / grid.spacing, n]);
      }
    }
  }
  return null;
}
