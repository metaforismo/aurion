// Where the drawn ground is: the land's own triangles, not the smooth
// function behind them, so nothing floats or sinks.
import { R, RELIEF } from './shared';

export type Ground = {
  /** Distance from the centre of the ground (or sea bed) along a direction. */
  radius(x: number, y: number, z: number): number;
  /** The same as a height: below 0 is sea. */
  height(x: number, y: number, z: number): number;
};

/** Reads the finest triangles of an icosphere whose children are contiguous. */
export function makeGround(
  unit: Float32Array,
  positions: Float32Array,
  faces: Uint32Array,
  level: number,
): Ground {
  // How far a direction lies inside triangle `f` of a level, by its worst edge.
  const corner = (f: number, depth: number, k: number) =>
    k === 0
      ? faces[f * 4 ** depth * 3]!
      : depth === 0
        ? faces[f * 3 + k]!
        : faces[(f * 4 + k) * 4 ** (depth - 1) * 3]!;
  const inside = (a: number, b: number, c: number, x: number, y: number, z: number): number => {
    const edge = (i: number, j: number) => {
      const ax = unit[i * 3]!;
      const ay = unit[i * 3 + 1]!;
      const az = unit[i * 3 + 2]!;
      const bx = unit[j * 3]!;
      const by = unit[j * 3 + 1]!;
      const bz = unit[j * 3 + 2]!;
      return (ay * bz - az * by) * x + (az * bx - ax * bz) * y + (ax * by - ay * bx) * z;
    };
    return Math.min(edge(a, b), edge(b, c), edge(c, a));
  };
  const radius = (x: number, y: number, z: number): number => {
    let face = 0;
    let best = -Infinity;
    for (let depth = level, from = 0, count = 20; ; depth -= 1) {
      best = -Infinity;
      for (let f = from; f < from + count; f += 1) {
        const v = inside(corner(f, depth, 0), corner(f, depth, 1), corner(f, depth, 2), x, y, z);
        if (v > best) {
          best = v;
          face = f;
        }
      }
      if (depth === 0) break;
      from = face * 4;
      count = 4;
    }
    // Where the ray meets the triangle's plane.
    const a = faces[face * 3]! * 3;
    const b = faces[face * 3 + 1]! * 3;
    const c = faces[face * 3 + 2]! * 3;
    const ux = positions[b]! - positions[a]!;
    const uy = positions[b + 1]! - positions[a + 1]!;
    const uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!;
    const vy = positions[c + 1]! - positions[a + 1]!;
    const vz = positions[c + 2]! - positions[a + 2]!;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(x, y, z) || 1;
    return (
      ((nx * positions[a]! + ny * positions[a + 1]! + nz * positions[a + 2]!) /
        (nx * x + ny * y + nz * z)) *
      len
    );
  };
  return {
    radius,
    height(x, y, z) {
      const r = radius(x, y, z) - R;
      return r >= 0.05 ? (r - 0.05) / RELIEF : (r - 0.05) / 3.4;
    },
  };
}
