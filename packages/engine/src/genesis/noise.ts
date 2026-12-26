// Seeded gradient noise in three dimensions, sampled on the sphere. The
// engine and the renderer share it, so the coast the player sees is the
// coast the rules know about.

/** 32-bit hash of a string: turns a world's name into numbers. */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small fast generator (mulberry32), 0..1. */
export function randomFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Repeatable 0..1 for a pair of integers under a seed. */
export function cellRandom(seed: number, a: number, b = 0): number {
  let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const GRAD = [
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
] as const;

export class Noise3 {
  private readonly perm = new Uint8Array(512);
  constructor(seed: number) {
    const rnd = randomFrom(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i += 1) p[i] = i;
    for (let i = 255; i > 0; i -= 1) {
      const j = Math.floor(rnd() * (i + 1));
      const t = p[i]!;
      p[i] = p[j]!;
      p[j] = t;
    }
    for (let i = 0; i < 512; i += 1) this.perm[i] = p[i & 255]!;
  }

  /** Gradient noise, about -1..1. */
  at(x: number, y: number, z: number): number {
    const P = this.perm;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const xf = x - xi;
    const yf = y - yi;
    const zf = z - zi;
    const X = xi & 255;
    const Y = yi & 255;
    const Z = zi & 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const w = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
    const g = (h: number, a: number, b: number, c: number) => {
      const i = (h % 12) * 3;
      return GRAD[i]! * a + GRAD[i + 1]! * b + GRAD[i + 2]! * c;
    };
    const A = P[X]! + Y;
    const B = P[X + 1]! + Y;
    const AA = P[A]! + Z;
    const AB = P[A + 1]! + Z;
    const BA = P[B]! + Z;
    const BB = P[B + 1]! + Z;
    const x1 = g(P[AA]!, xf, yf, zf) * (1 - u) + g(P[BA]!, xf - 1, yf, zf) * u;
    const x2 = g(P[AB]!, xf, yf - 1, zf) * (1 - u) + g(P[BB]!, xf - 1, yf - 1, zf) * u;
    const x3 = g(P[AA + 1]!, xf, yf, zf - 1) * (1 - u) + g(P[BA + 1]!, xf - 1, yf, zf - 1) * u;
    const x4 = g(P[AB + 1]!, xf, yf - 1, zf - 1) * (1 - u) + g(P[BB + 1]!, xf - 1, yf - 1, zf - 1) * u;
    const y1 = x1 * (1 - v) + x2 * v;
    const y2 = x3 * (1 - v) + x4 * v;
    return y1 * (1 - w) + y2 * w;
  }

  /** Layered noise: `octaves` of detail, each twice as fine and half as strong. */
  fbm(x: number, y: number, z: number, octaves: number, gain = 0.5): number {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let f = 1;
    for (let i = 0; i < octaves; i += 1) {
      sum += this.at(x * f + i * 17.3, y * f - i * 9.1, z * f + i * 4.7) * amp;
      norm += amp;
      amp *= gain;
      f *= 2.03;
    }
    return sum / norm;
  }

  /** Ridged noise: sharp crests, for mountain chains. 0..1. */
  ridged(x: number, y: number, z: number, octaves: number): number {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let f = 1;
    let prev = 1;
    for (let i = 0; i < octaves; i += 1) {
      const n = 1 - Math.abs(this.at(x * f + i * 11.7, y * f + i * 3.3, z * f - i * 7.9)) * 1.7;
      const r = n > 0 ? n * n : 0;
      sum += r * amp * prev;
      norm += amp;
      prev = r;
      amp *= 0.5;
      f *= 2.1;
    }
    return sum / norm;
  }
}
