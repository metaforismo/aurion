// The architecture of the capital. The same hand that builds the living world
// and the colonies: pale stone, one colour of roof for the whole nation,
// brass on every edge that catches the sun, gardens on the terraces.
//
// Everything is in metres and goes into one `Masonry`; `plant` asks for a
// real tree where a terrace or a court wants one.
//
// DOM/WebGL only.
import type { Lot } from './city';
import { hash } from './geometry';
import { BRASS, CELL, LEAD, type Finish, type Look, type Masonry } from './masonry';

export type Site = {
  m: Masonry;
  look: Look;
  /** Height of the pavement. */
  ground: number;
  plant: (x: number, y: number, z: number, size: number) => void;
};

const PAVE = '#d8cdb8';
const LAWN = '#648a3e';

/** A number of 0..1 that belongs to this building. */
const of = (lot: Lot, k: number) => hash(lot.x * 1.31 + k * 17.7, lot.z * 0.77 - k * 5.3);
const choose = <T,>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))]!;
/** A height made of whole floors. */
const storeys = (h: number, kind: keyof typeof CELL) => Math.max(1, Math.round(h / CELL[kind][1])) * CELL[kind][1];

/** A ledge that runs round a building, with a brass line under it. */
function cornice(m: Masonry, x: number, z: number, w: number, d: number, y: number, color: string, out = 0.7, h = 0.9, brass = true): void {
  if (brass) m.box(x, z, w + out, d + out, y - 0.28, y, BRASS, 'metal', true);
  m.box(x, z, w + out * 2, d + out * 2, y, y + h, color, 'stone', true);
}

/** A flat roof people use: paving, lawn, clipped bushes, a tree or two. */
function garden(s: Site, x: number, z: number, w: number, d: number, y: number, r: number, wall: string): void {
  const { m } = s;
  m.flat(x, z, w, d, y + 0.02, PAVE);
  m.rim(x, z, w, d, y, 0.95, 0.35, wall);
  if (w < 7 || d < 7) return;
  const lw = w - 3.6;
  const ld = d - 3.6;
  m.box(x, z, lw, ld, y, y + 0.4, LAWN, 'leaf');
  // A path across, a hedge about it, and beds in the corners.
  m.box(x, z, lw, 1.5, y + 0.1, y + 0.44, PAVE);
  if (r > 0.5) m.box(x, z, 1.5, ld, y + 0.1, y + 0.445, PAVE);
  const n = Math.min(18, Math.round((lw + ld) / 4));
  for (let k = 0; k < n; k += 1) {
    const a = (k / n) * Math.PI * 2 + r * 6;
    const px = x + Math.max(-1, Math.min(1, Math.cos(a) * 1.35)) * (lw / 2 - 1);
    const pz = z + Math.max(-1, Math.min(1, Math.sin(a) * 1.35)) * (ld / 2 - 1);
    if (k % 4 === 0) s.plant(px, y + 0.4, pz, 0.5 + hash(px, pz) * 0.25);
    else m.bush(0.7 + hash(pz, px) * 0.6, px, y + 0.4, pz, k % 2 ? '#6f9440' : '#4f7a35');
  }
}

/** Plain deck with the plant that keeps a building going. */
function deck(m: Masonry, x: number, z: number, w: number, d: number, y: number, r: number, wall: string): void {
  m.flat(x, z, w, d, y + 0.02, '#b9ae9c');
  m.rim(x, z, w, d, y, 0.9, 0.35, wall);
  const n = 2 + Math.floor(r * 3);
  for (let k = 0; k < n; k += 1) {
    const px = x + (hash(x + k * 3, z) - 0.5) * (w - 8);
    const pz = z + (hash(z + k * 7, x) - 0.5) * (d - 8);
    m.box(px, pz, 3.2, 2.2, y, y + 1.6, '#c3beb4');
    m.turned([[0.72, 0], [0.72, 0.25], [0.55, 0.25]], px, y + 1.6, pz, LEAD, 'metal', 12);
  }
}

/** Ribs up the face of a tower, every other bay. */
function piers(m: Masonry, x: number, z: number, w: number, d: number, y0: number, y1: number, color: string, bay: number, every: number, out = 0.55): void {
  const nx = Math.max(1, Math.round(w / bay));
  const nz = Math.max(1, Math.round(d / bay));
  for (const s of [-1, 1]) {
    for (let k = every; k < nx; k += every) m.box(x - w / 2 + (k * w) / nx, z + s * (d / 2 + out / 2 - 0.05), 0.62, out, y0, y1, color);
    for (let k = every; k < nz; k += every) m.box(x + s * (w / 2 + out / 2 - 0.05), z - d / 2 + (k * d) / nz, out, 0.62, y0, y1, color);
  }
}
function corners(m: Masonry, x: number, z: number, w: number, d: number, y0: number, y1: number, color: string, t = 2): void {
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(x + (a * (w - t * 0.7)) / 2, z + (b * (d - t * 0.7)) / 2, t, t, y0, y1, color);
}

/** Ground floor of shops, with awnings in the colour of the roofs. */
function shops(s: Site, lot: Lot, w: number, d: number, wall: string, roof: string): number {
  const { m, ground } = s;
  const top = ground + CELL.shop[1];
  m.walls(lot.x, lot.z, w, d, ground, top, wall, 'shop');
  const awn = (x: number, z: number, along: boolean, side: number) => {
    const a = 1.7;
    const y1 = ground + 3.95;
    const y0 = y1 - 0.75;
    const hw = 1.55;
    const p: [number, number, number][] = along
      ? [[x - hw * side, y0, z + side * a], [x + hw * side, y0, z + side * a], [x + hw * side, y1, z], [x - hw * side, y1, z]]
      : [[x + side * a, y0, z + hw * side], [x + side * a, y0, z - hw * side], [x, y1, z - hw * side], [x, y1, z + hw * side]];
    m.quad(p, [[0, 0], [3, 0], [3, 1.8], [0, 1.8]], roof, 'tiles');
    m.quad([p[3]!, p[2]!, p[1]!, p[0]!], [[0, 0], [3, 0], [3, 1], [0, 1]], roof, 'stone');
  };
  const nx = Math.round(w / CELL.shop[0]);
  const nz = Math.round(d / CELL.shop[0]);
  for (const side of [-1, 1]) {
    for (let k = 0; k < nx; k += 1) if (hash(lot.x + k, lot.z * side) < 0.62) awn(lot.x - w / 2 + ((k + 0.5) * w) / nx, lot.z + (side * d) / 2, true, side);
    for (let k = 0; k < nz; k += 1) if (hash(lot.z + k, lot.x * side + 3) < 0.62) awn(lot.x + (side * w) / 2, lot.z - d / 2 + ((k + 0.5) * d) / nz, false, side);
  }
  cornice(m, lot.x, lot.z, w, d, top, wall, 0.45, 0.5);
  return top + 0.5;
}

/** What a tower wears on its head. Returns its highest point. */
function crown(s: Site, x: number, z: number, w: number, y: number, kind: number, wall: string, roof: string, tall: boolean): number {
  const { m } = s;
  if (kind === 0) {
    // A temple of light, then a dome.
    const r = w * 0.36;
    m.drum(r + 0.8, x, z, y, y + 1.2, wall).disc(r + 0.8, x, z, y + 1.2, wall);
    for (let k = 0; k < 10; k += 1) {
      const a = (k / 10) * Math.PI * 2;
      m.column(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.5, y + 1.2, y + 7, wall);
    }
    m.drum(r * 0.72, x, z, y + 1.2, y + 7, '#ffd58a', 'curtain');
    m.turned([[r + 0.9, 0], [r + 1.1, 0.4], [r + 1.1, 1], [r * 0.9, 1.1]], x, y + 7, z, wall);
    m.dome(r * 0.96, x, y + 8, z, roof, 1.05, 12);
    return y + 8 + r * 1.9;
  }
  if (kind === 1) {
    // A steep roof with a spire.
    const h = w * (tall ? 1.25 : 0.8);
    m.slopes(x, z, w + 1.2, w + 1.2, y, w * 0.2, w * 0.2, y + h, roof);
    corners(m, x, z, w + 1.4, w + 1.4, y, y + 3.4, wall, 1.8);
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.slopes(x + (a * (w + 0.1)) / 2, z + (b * (w + 0.1)) / 2, 2, 2, y + 3.4, 0, 0, y + 6.4, BRASS, 'metal');
    m.box(x, z, w * 0.22, w * 0.22, y + h, y + h + 2.4, '#ffd58a', 'lamp');
    m.slopes(x, z, w * 0.3, w * 0.3, y + h + 2.4, 0.2, 0.2, y + h + 6, BRASS, 'metal');
    m.turned([[0.32, 0], [0.12, 12], [0, 16]], x, y + h + 5.6, z, BRASS, 'metal', 8);
    return y + h + 20;
  }
  if (kind === 2) {
    // Steps, like a ziggurat, with a needle.
    let k = w * 0.86;
    let at = y;
    for (let i = 0; i < 4; i += 1) {
      m.box(x, z, k, k, at, at + 2.7, i % 2 ? roof : wall);
      m.box(x, z, k + 0.5, k + 0.5, at + 2.7, at + 3.05, BRASS, 'metal', true);
      at += 3.05;
      k *= 0.72;
    }
    m.turned([[0.7, 0], [0.45, 3], [0.7, 3.4], [0.3, 4], [0.14, 16], [0, 20]], x, at, z, BRASS, 'metal', 10);
    m.turned([[0.01, 0], [0.9, 0.7], [0.01, 1.4]], x, at + 5, z, '#ffd58a', 'lamp', 10);
    return at + 20;
  }
  // A round pavilion under a wide brim, garden about it.
  const r = w * 0.3;
  m.drum(r, x, z, y, y + 5, wall, 'curtain');
  m.turned([[r, 0], [r + 2.2, 0.5], [r + 2.2, 1], [r * 0.5, 2.6], [0, 3]], x, y + 5, z, roof, 'tiles');
  m.ring(r + 2.2, 0.16, x, y + 5.7, z);
  m.turned([[0.2, 0], [0.08, 6]], x, y + 7.8, z, BRASS, 'metal', 8);
  return y + 14;
}

function tower(s: Site, lot: Lot): number {
  const { m, look } = s;
  const wall = choose(look.walls, of(lot, 1));
  const roof = choose(look.roofs, of(lot, 2));
  const kind = Math.floor(of(lot, 3) * 4);
  const { x, z } = lot;
  let y = shops(s, lot, lot.w + 4, lot.d + 4, wall, roof);
  const pod = storeys(7.6, 'office');
  m.walls(x, z, lot.w + 3, lot.d + 3, y, y + pod, wall, 'office');
  y += pod;
  cornice(m, x, z, lot.w + 3, lot.d + 3, y, wall);
  garden(s, x, z, lot.w + 4.4, lot.d + 4.4, y + 0.9, of(lot, 4), wall);
  y += 0.9;
  const rise = Math.max(20, lot.h - (y - s.ground));
  const tall = lot.h > 95;

  if (kind === 2) {
    // Round, all glass, belted with stone and brass.
    const r0 = Math.min(lot.w, lot.d) / 2 - 1;
    const tiers = tall ? 3 : 2;
    let r = r0;
    for (let t = 0; t < tiers; t += 1) {
      const h = storeys((rise / tiers) * [1.35, 0.95, 0.7][t]!, 'curtain');
      m.drum(r, x, z, y, y + h, '#dfe8e6', 'curtain', 44);
      for (let b = 1; b * 4 * CELL.curtain[1] < h - 2; b += 1) {
        const by = y + b * 4 * CELL.curtain[1];
        m.turned([[r, -0.55], [r + 0.75, -0.45], [r + 0.75, 0.45], [r, 0.55]], x, by, z, wall, 'stone', 44);
        m.ring(r + 0.78, 0.13, x, by, z);
      }
      for (let k = 0; k < 8; k += 1) {
        const a = ((k + 0.5) / 8) * Math.PI * 2;
        m.box(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.9, 0.9, y, y + h + 1, wall);
      }
      y += h;
      m.turned([[r, 0], [r + 1.1, 0.3], [r + 1.1, 1.2], [r + 0.7, 1.2], [r + 0.7, 0.7], [0, 0.7]], x, y, z, wall, 'stone', 44);
      if (t < tiers - 1) {
        m.turned([[r + 0.6, 0], [r + 0.6, 0.35], [r * 0.7, 0.35]], x, y + 0.7, z, LAWN, 'leaf');
        for (let k = 0; k < 9; k += 1) {
          const a = (k / 9) * Math.PI * 2;
          m.bush(0.9, x + Math.cos(a) * (r - 0.6), y + 0.9, z + Math.sin(a) * (r - 0.6));
        }
      }
      y += 0.7;
      r *= 0.76;
    }
    r /= 0.76;
    m.dome(r * 0.82, x, y, z, roof, 0.9, 14);
    return y + r * 1.7;
  }

  if (kind === 3) {
    // Stacked boxes, each turned aside to leave the other a garden.
    const tiers = tall ? 4 : 3;
    let w = lot.w;
    let d = lot.d;
    for (let t = 0; t < tiers; t += 1) {
      const h = storeys(rise / tiers, 'curtain');
      const side = t % 2 ? 1 : -1;
      const ox = side * (lot.w - w) * 0.42;
      const oz = -side * (lot.d - d) * 0.42;
      m.walls(x + ox, z + oz, w, d, y, y + h, '#e4ebe8', 'curtain');
      corners(m, x + ox, z + oz, w + 0.5, d + 0.5, y, y + h, wall, 1.7);
      for (let b = 1; b * 5 * CELL.curtain[1] < h - 4; b += 1) m.box(x + ox, z + oz, w + 0.9, d + 0.9, y + b * 5 * CELL.curtain[1] - 0.4, y + b * 5 * CELL.curtain[1] + 0.4, wall, 'stone', true);
      y += h;
      cornice(m, x + ox, z + oz, w, d, y, wall, 0.8);
      garden(s, x + ox, z + oz, w + 1.6, d + 1.6, y + 0.9, of(lot, 20 + t), wall);
      y += 0.9;
      if (t < tiers - 1) {
        w *= 0.84;
        d *= 0.84;
      } else {
        return crown(s, x + ox, z + oz, Math.min(w, d) * 0.7, y, 3, wall, roof, tall);
      }
    }
  }

  // Stone and piers, stepping in as it climbs.
  const tiers = tall ? 4 : lot.h > 60 ? 3 : 2;
  const shares = [0.46, 0.27, 0.17, 0.1].slice(0, tiers);
  const sum = shares.reduce((a, b) => a + b, 0);
  let w = lot.w - 1;
  let d = lot.d - 1;
  const face: Finish = kind === 1 ? 'curtain' : 'office';
  for (let t = 0; t < tiers; t += 1) {
    const h = storeys((rise * shares[t]!) / sum, 'office');
    m.walls(x, z, w, d, y, y + h, kind === 1 ? '#e4ebe8' : wall, face);
    corners(m, x, z, w + 0.6, d + 0.6, y, y + h + (t < tiers - 1 ? 1.6 : 0), wall, 2.4);
    piers(m, x, z, w, d, y, y + h, wall, CELL[face][0], 2);
    y += h;
    cornice(m, x, z, w, d, y, wall, 0.75, 1);
    y += 1;
    if (t < tiers - 1) {
      garden(s, x, z, w + 1.4, d + 1.4, y - 0.1, of(lot, 30 + t), wall);
      w *= 0.8;
      d *= 0.8;
    }
  }
  return crown(s, x, z, Math.min(w, d), y, choose([0, 1, 2], of(lot, 5)), wall, roof, tall);
}

/** Dormers along the two long sides of a mansard. */
function dormers(m: Masonry, x: number, z: number, w: number, d: number, y: number, wall: string, roof: string): void {
  const nx = Math.floor((w - 4) / 4.6);
  const nz = Math.floor((d - 4) / 4.6);
  const one = (px: number, pz: number, along: boolean) => {
    m.box(px, pz, along ? 1.7 : 2.4, along ? 2.4 : 1.7, y, y + 2, wall);
    const o = 1.24;
    for (const s of [-1, 1]) {
      const g = along ? ([px, pz + s * o, 1.15, 0.06] as const) : ([px + s * o, pz, 0.06, 1.15] as const);
      m.box(g[0], g[1], g[2], g[3], y + 0.45, y + 1.65, '#33525c', 'water');
    }
    m.gable(px, pz, along ? 1.7 : 2.4, along ? 2.4 : 1.7, y + 2, 0.8, roof, wall, along);
  };
  for (const s of [-1, 1]) {
    for (let k = 0; k < nx; k += 1) one(x - w / 2 + 2 + ((k + 0.5) * (w - 4)) / nx, z + s * (d / 2 - 1.1), true);
    for (let k = 0; k < nz; k += 1) one(x + s * (w / 2 - 1.1), z - d / 2 + 2 + ((k + 0.5) * (d - 4)) / nz, false);
  }
}

/** Homes over shops round a court, under a mansard or a hipped roof. */
function apartments(s: Site, lot: Lot): number {
  const { m, look } = s;
  const wall = choose(look.walls, of(lot, 1));
  const roof = choose(look.roofs, of(lot, 2));
  const { x, z, w, d } = lot;
  let y = s.ground;
  if (lot.rand < 0.6) y = shops(s, lot, w, d, wall, roof);
  else {
    m.box(x, z, w + 0.5, d + 0.5, y, y + 1, '#c9bda6');
    y += 1;
  }
  const y0 = y;
  const top = y + storeys(Math.max(9, lot.h - (y - s.ground)), 'home');
  m.walls(x, z, w, d, y, top, wall, 'home');
  corners(m, x, z, w + 0.25, d + 0.25, y, top, '#f7f1e4', 1.3);
  // Balconies on all sides, in stacks.
  const nx = Math.max(1, Math.round(w / CELL.home[0]));
  const nz = Math.max(1, Math.round(d / CELL.home[0]));
  const step = 3 + Math.floor(of(lot, 6) * 2);
  for (let f = 1; y0 + f * CELL.home[1] < top - 1; f += 1) {
    const by = y0 + f * CELL.home[1] + 0.55;
    for (const side of [-1, 1]) {
      for (let k = 1; k < nx - 1; k += step) {
        const px = x - w / 2 + ((k + 0.5) * w) / nx;
        m.box(px, z + side * (d / 2 + 0.55), 2.7, 1.1, by - 0.2, by, '#f1e9da', 'stone', true);
        m.rim(px, z + side * (d / 2 + 0.55), 2.7, 1.1, by, 0.85, 0.07, LEAD, 'metal');
        if (hash(px + f, z) < 0.4) m.bush(0.32, px + 0.8, by + 0.5, z + side * (d / 2 + 0.9), hash(px, f) < 0.4 ? '#c7566a' : '#64893a');
      }
      for (let k = 1; k < nz - 1; k += step) {
        const pz = z - d / 2 + ((k + 0.5) * d) / nz;
        m.box(x + side * (w / 2 + 0.55), pz, 1.1, 2.7, by - 0.2, by, '#f1e9da', 'stone', true);
        m.rim(x + side * (w / 2 + 0.55), pz, 1.1, 2.7, by, 0.85, 0.07, LEAD, 'metal');
      }
    }
  }
  cornice(m, x, z, w, d, top, '#f1e9da', 0.6, 0.7, false);
  const ry = top + 0.7;
  const kind = of(lot, 7);
  if (kind < 0.62) {
    // Mansard with a garden on its deck, or a full hip.
    const hip = kind < 0.24;
    const in1 = 5.2;
    m.slopes(x, z, w + 0.8, d + 0.8, ry, w - in1, d - in1, ry + 3.6, roof);
    dormers(m, x, z, w, d, ry + 0.35, '#f1e9da', roof);
    if (hip) {
      const t = Math.min(w, d) - in1;
      m.slopes(x, z, w - in1, d - in1, ry + 3.6, w - in1 - t * 0.98, d - in1 - t * 0.98, ry + 3.6 + t * 0.26, roof);
    } else garden(s, x, z, w - in1, d - in1, ry + 3.6, of(lot, 8), '#f1e9da');
    // Corner turret.
    if (of(lot, 9) < 0.45) {
      const cx = x + (of(lot, 10) < 0.5 ? -1 : 1) * (w / 2 - 1);
      const cz = z + (of(lot, 11) < 0.5 ? -1 : 1) * (d / 2 - 1);
      m.drum(3, cx, cz, y0, ry + 1.6, wall, 'home', 20);
      m.ring(3.15, 0.2, cx, ry + 1.6, cz);
      m.turned([[3.5, 0], [3.1, 0.7], [2.2, 3.2], [1.1, 5.2], [0.3, 7], [0.08, 9], [0, 10]], cx, ry + 1.6, cz, roof, 'tiles', 20);
    }
    for (const k of [-1, 1]) m.box(x + k * w * 0.28, z + (of(lot, 12) - 0.5) * d * 0.4, 1.1, 2, ry + 2, ry + 6.6, '#d6c3a6');
    return ry + 8;
  }
  garden(s, x, z, w + 1.2, d + 1.2, ry, of(lot, 8), '#f1e9da');
  m.walls(x - w * 0.18, z, 8, 8, ry, ry + 3.2, wall, 'home');
  m.slopes(x - w * 0.18, z, 9, 9, ry + 3.2, 0.4, 0.4, ry + 5.4, roof);
  return ry + 5;
}

function offices(s: Site, lot: Lot): number {
  const { m, look } = s;
  const wall = choose(look.walls, of(lot, 1));
  const roof = choose(look.roofs, of(lot, 2));
  const { x, z, w, d } = lot;
  let y = shops(s, lot, w, d, wall, roof);
  const glass = of(lot, 3) < 0.4;
  const top = y + storeys(Math.max(11, lot.h * 0.72), 'office');
  const face: Finish = glass ? 'curtain' : 'office';
  m.walls(x, z, w, d, y, top, glass ? '#e4ebe8' : wall, face);
  corners(m, x, z, w + 0.5, d + 0.5, y, top, wall, 2);
  piers(m, x, z, w, d, y, top, wall, CELL[face][0], glass ? 3 : 2, 0.45);
  cornice(m, x, z, w, d, top, wall);
  y = top + 0.9;
  if (of(lot, 4) < 0.5) {
    // A set-back attic among gardens, with a dome or a hipped roof.
    garden(s, x, z, w + 1.4, d + 1.4, y, of(lot, 5), wall);
    const aw = w * 0.56;
    const ad = d * 0.56;
    const h = storeys(lot.h * 0.28, 'office');
    m.walls(x, z, aw, ad, y, y + h, wall, 'office');
    cornice(m, x, z, aw, ad, y + h, wall, 0.5, 0.6);
    y += h + 0.6;
    if (of(lot, 6) < 0.5) {
      m.dome(Math.min(aw, ad) * 0.38, x, y, z, roof, 0.75, 10);
      return y + aw * 0.6;
    }
    m.slopes(x, z, aw + 1, ad + 1, y, aw * 0.5, ad * 0.5, y + 4, roof);
    return y + 6;
  }
  // A long glass vault over the atrium.
  deck(m, x, z, w + 1.2, d + 1.2, y, of(lot, 5), wall);
  const r = Math.min(w, d) * 0.2;
  const along = w * 0.66;
  const g = 14;
  for (let k = 0; k < g; k += 1) {
    const a0 = (k / g) * Math.PI;
    const a1 = ((k + 1) / g) * Math.PI;
    const p = (a: number, sx: number): [number, number, number] => [x + (sx * along) / 2, y + 0.6 + Math.sin(a) * r, z + Math.cos(a) * r];
    m.quad([p(a0, -1), p(a0, 1), p(a1, 1), p(a1, -1)], [[0, k], [Math.round(along / 2.4), k], [Math.round(along / 2.4), k + 1], [0, k + 1]], '#e4ebe8', 'curtain');
  }
  m.rim(x, z, along + 0.8, r * 2 + 0.8, y, 1, 0.5, wall);
  for (const sx of [-1, 1]) m.box(x + (sx * along) / 2, z, 0.5, r * 1.9, y, y + r * 0.75, wall);
  return y + r + 2;
}

function house(s: Site, lot: Lot): number {
  const { m, look, ground } = s;
  const wall = choose(look.walls, of(lot, 1));
  const roof = choose(look.roofs, of(lot, 2));
  const { x, z, w, d } = lot;
  const h = lot.h > 7 ? CELL.home[1] * 2 : CELL.home[1] * (of(lot, 3) < 0.45 ? 2 : 1);
  m.box(x, z, w + 0.4, d + 0.4, ground, ground + 0.45, '#c9bda6');
  const y = ground + 0.45;
  m.walls(x, z, w, d, y, y + h, wall, 'home');
  corners(m, x, z, w + 0.12, d + 0.12, y, y + h, '#f7f1e4', 0.5);
  const turned = d > w;
  const rise = Math.min(w, d) * 0.42;
  if (of(lot, 4) < 0.35) m.slopes(x, z, w + 1.3, d + 1.3, y + h - 0.1, Math.max(0, w - d) + 0.3, Math.max(0, d - w) + 0.3, y + h + rise, roof);
  else m.gable(x, z, w, d, y + h, rise, roof, wall, turned);
  m.box(x + w * 0.27, z - d * 0.2, 0.85, 0.85, y + h, y + h + rise + 1.1, '#d6c3a6');
  // A wing with its own roof, a porch, and the path to the gate.
  const side = of(lot, 5) < 0.5 ? -1 : 1;
  if (of(lot, 6) < 0.6) {
    const wx = x + side * (w / 2 + 1.6);
    m.walls(wx, z + 0.6, 3.4, d * 0.55, ground, ground + 3, wall, 'home');
    m.gable(wx, z + 0.6, 3.4, d * 0.55, ground + 3, 1.3, roof, wall, true);
  }
  const front = z + d / 2 + 1;
  m.box(x - side * w * 0.2, front, 2.8, 2, ground, ground + 0.4, '#d8cdb8');
  for (const k of [-1, 1]) m.box(x - side * w * 0.2 + k * 1.2, front + 0.8, 0.18, 0.18, ground + 0.4, ground + 2.7, '#f7f1e4');
  m.slopes(x - side * w * 0.2, front, 3.3, 2.6, ground + 2.7, 1.4, 0.4, ground + 3.6, roof);
  // A low hedge round the plot.
  for (const k of [-1, 1]) m.box(x + k * (w / 2 + 3.1), z, 0.7, d + 5.4, ground, ground + 0.95, '#4f7a35', 'leaf');
  return y + h + rise + 1;
}

function factory(s: Site, lot: Lot): number {
  const { m, look, ground } = s;
  const wall = choose(look.walls, 0.8 + of(lot, 1) * 0.2);
  const roof = choose(look.roofs, of(lot, 2));
  const { x, z, w, d } = lot;
  const top = ground + CELL.works[1] * Math.max(1, Math.round(lot.h / CELL.works[1]));
  m.walls(x, z, w, d, ground, top, wall, 'works');
  piers(m, x, z, w, d, ground, top, '#d6c3a6', CELL.works[0], 1, 0.7);
  cornice(m, x, z, w, d, top, '#f1e9da', 0.5, 0.7);
  const y = top + 0.7;
  const n = Math.max(3, Math.round(w / 8));
  const t = w / n;
  for (let k = 0; k < n; k += 1) {
    // Saw teeth: a long slope of roof, a face of north light.
    const x0 = x - w / 2 + k * t;
    const x1 = x0 + t;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    const h = y + 3.6;
    m.quad([[x0, y, z1], [x1, h, z1], [x1, h, z0], [x0, y, z0]], [[z1, 0], [z1, t], [z0, t], [z0, 0]], roof, 'tiles');
    m.quad([[x1, y, z1], [x1, y, z0], [x1, h, z0], [x1, h, z1]], [[0, 0], [Math.round(d / 2.4), 0], [Math.round(d / 2.4), 1], [0, 1]], '#e4ebe8', 'curtain');
    m.tri([[x0, y, z1], [x1, y, z1], [x1, h, z1]], [[0, 0], [t, 0], [t, 3.6]], wall, 'stone');
    m.tri([[x1, y, z0], [x0, y, z0], [x1, h, z0]], [[0, 0], [t, 0], [0, 3.6]], wall, 'stone');
  }
  // Chimneys banded in brass, a tank on legs, pipes along the back.
  const back = z - d / 2 - 4;
  for (let k = 0; k < 2; k += 1) {
    const cx = x - w / 2 + 7 + k * 8;
    const h = 30 - k * 6;
    m.turned([[2.4, 0], [2.4, 1.4], [1.7, 1.8], [1.25, h - 1.6], [1.6, h - 1.2], [1.6, h], [1.1, h]], cx, ground, back, wall, 'stone', 18);
    m.ring(1.5, 0.14, cx, ground + h * 0.55, back);
    m.ring(1.65, 0.18, cx, ground + h - 0.6, back);
  }
  const tx = x + w / 2 - 7;
  m.turned([[4, 0], [4, 9], [3.6, 10.4], [2, 11.6], [0, 12]], tx, ground, back - 0.5, '#ece7da', 'metal', 28);
  for (const h of [2, 5.5, 9]) m.ring(4.05, 0.14, tx, ground + h, back - 0.5);
  for (const h of [3, 4]) m.box(x + 4, back + 1.6, w * 0.45, 0.45, ground + h, ground + h + 0.45, BRASS, 'metal', true);
  return top + 6;
}

function warehouse(s: Site, lot: Lot): number {
  const { m, look, ground } = s;
  const wall = choose(look.walls, of(lot, 1));
  const roof = choose(look.roofs, of(lot, 2));
  const { x, z, w, d } = lot;
  const top = ground + Math.max(6, lot.h);
  m.walls(x, z, w, d, ground, top, wall, 'works');
  piers(m, x, z, w, d, ground, top, '#e6dac4', CELL.works[0], 1, 0.6);
  cornice(m, x, z, w, d, top, '#f1e9da', 0.4, 0.5, false);
  // Barrel vaults side by side.
  const n = Math.max(2, Math.round(w / 14));
  const r = w / n / 2;
  const seg = 10;
  for (let k = 0; k < n; k += 1) {
    const cx = x - w / 2 + (k + 0.5) * r * 2;
    for (let j = 0; j < seg; j += 1) {
      const a = (j / seg) * Math.PI;
      const b = ((j + 1) / seg) * Math.PI;
      const p = (q: number, sz: number): [number, number, number] => [cx - Math.cos(q) * r, top + 0.5 + Math.sin(q) * r * 0.62, z + (sz * d) / 2];
      m.quad([p(a, 1), p(b, 1), p(b, -1), p(a, -1)], [[-d / 2, a * r], [-d / 2, b * r], [d / 2, b * r], [d / 2, a * r]], roof, 'tiles');
      for (const sz of [-1, 1]) {
        const c: [number, number, number] = [cx, top + 0.5, z + (sz * d) / 2];
        const tri = sz > 0 ? [c, p(b, sz), p(a, sz)] : [c, p(a, sz), p(b, sz)];
        m.tri(tri, [[0, 0], [1, 0], [1, 1]], '#e4ebe8', 'stone');
      }
    }
  }
  for (let k = 0; k < 4; k += 1) {
    const px = x - w * 0.36 + k * w * 0.24;
    m.box(px, z + d / 2 + 0.35, 4.2, 0.5, ground, ground + 4.2, LEAD, 'metal');
    m.box(px, z + d / 2 + 1.1, 5, 2.2, ground + 4.5, ground + 4.8, roof, 'tiles', true);
  }
  return top + r;
}

function lab(s: Site, lot: Lot): number {
  const { m, look } = s;
  const roof = choose(look.roofs, of(lot, 2));
  const wall = '#f5f0e4';
  const { x, z, w, d } = lot;
  const y = s.ground;
  const top = y + storeys(lot.h, 'curtain');
  m.walls(x, z, w, d, y, top, '#e4ebe8', 'curtain');
  corners(m, x, z, w + 0.6, d + 0.6, y, top, wall, 3);
  for (let f = 1; y + f * CELL.curtain[1] < top - 1; f += 1) m.box(x, z, w + 1.5, d + 1.5, y + f * CELL.curtain[1] - 0.28, y + f * CELL.curtain[1] + 0.28, wall, 'stone', true);
  cornice(m, x, z, w, d, top, wall);
  garden(s, x, z, w + 1.4, d + 1.4, top + 0.9, of(lot, 5), wall);
  // Observatory, its slit open to the sky.
  const r = Math.min(5.4, w * 0.2);
  const cx = x + w * 0.22;
  m.drum(r + 0.4, cx, z, top + 0.9, top + 4.4, wall, 'office', 28);
  m.dome(r + 0.3, cx, top + 4.4, z, roof, 1, 10, false);
  m.box(cx, z + r * 0.45, 1.5, r * 0.95, top + 4.6, top + 4.8 + r * 0.9, LEAD, 'metal');
  m.turned([[0.18, 0], [0.12, 7], [0, 9]], x - w * 0.3, top + 0.9, z, BRASS, 'metal', 8);
  return top + 12;
}

function barracks(s: Site, lot: Lot): number {
  const { m, look, ground } = s;
  const roof = choose(look.roofs, 0.5);
  const wall = '#d9cfb4';
  const { x, z, w, d } = lot;
  const top = ground + storeys(lot.h, 'home');
  m.walls(x, z, w, d, ground, top, wall, 'home');
  corners(m, x, z, w + 1, d + 1, ground, top + 1.4, '#e9e0c8', 3);
  cornice(m, x, z, w, d, top, '#e9e0c8', 0.4, 0.5, false);
  m.slopes(x, z, w, d, top + 0.5, Math.max(0.4, w - d), 0.4, top + 0.5 + d * 0.28, roof);
  const px = x + w / 2 + 4;
  m.turned([[0.5, 0], [0.5, 0.6], [0.1, 0.7], [0.07, 12], [0.2, 12.1], [0, 12.4]], px, ground, z, BRASS, 'metal', 8);
  m.box(px + 1.4, z, 2.6, 0.06, ground + 9.8, ground + 11.6, roof, 'stone', true);
  return top + d * 0.3 + 1;
}

function datacenter(s: Site, lot: Lot): number {
  const { m, look, ground } = s;
  const roof = choose(look.roofs, 0.2);
  const { x, z, w, d } = lot;
  const top = ground + lot.h;
  m.walls(x, z, w, d, ground, top, '#ece7da');
  // Walls of louvres between stone piers, a line of light under the eaves.
  piers(m, x, z, w, d, ground, top, '#f7f1e4', 5, 1, 0.8);
  m.box(x, z, w + 0.3, d + 0.3, top - 1.6, top - 1.1, '#8fe0ff', 'lamp');
  cornice(m, x, z, w, d, top, '#f7f1e4');
  m.flat(x, z, w, d, top + 0.92, '#b9ae9c');
  for (let k = 0; k < 8; k += 1) {
    const px = x - w / 2 + 5 + k * ((w - 10) / 7);
    for (const sz of [-1, 1]) {
      m.box(px, z + sz * d * 0.22, 4.4, 4.4, top + 0.9, top + 3, '#d9d3c4');
      m.turned([[1.8, 0], [1.8, 0.7], [1.45, 0.7], [1.45, 0.2]], px, top + 3, z + sz * d * 0.22, roof, 'metal', 20);
    }
  }
  return top + 4;
}

/** A city in one building: terraces of gardens under a dome of glass. */
function arcology(s: Site, lot: Lot): number {
  const { m, look, ground } = s;
  const wall = look.walls[2]!;
  const { x, z } = lot;
  let y = ground;
  let r = lot.w / 2;
  const tiers = 7;
  for (let t = 0; t < tiers; t += 1) {
    const h = storeys((lot.h * 0.8) / tiers, 'curtain');
    m.drum(r - 1.6, x, z, y, y + h, '#e4ebe8', 'curtain', 56);
    for (let k = 0; k < 16; k += 1) {
      const a = ((k + (t % 2) / 2) / 16) * Math.PI * 2;
      m.box(x + Math.cos(a) * (r - 1.4), z + Math.sin(a) * (r - 1.4), 1, 1, y, y + h, wall);
    }
    y += h;
    m.turned([[r - 1.6, -0.6], [r, -0.3], [r + 0.4, 0.9], [r, 0.9], [r, 0.3], [0, 0.3]], x, y, z, wall, 'stone', 56);
    m.ring(r + 0.4, 0.2, x, y + 0.9, z);
    const next = r * 0.865;
    m.turned([[r - 0.4, 0], [r - 0.4, 0.4], [next - 2, 0.4]], x, y + 0.3, z, LAWN, 'leaf');
    for (let k = 0; k < 14; k += 1) {
      const a = (k / 14) * Math.PI * 2 + t;
      const q = (r + next - 2) / 2;
      if (k % 2) s.plant(x + Math.cos(a) * q, y + 0.5, z + Math.sin(a) * q, 0.62);
      else m.bush(1, x + Math.cos(a) * q, y + 0.6, z + Math.sin(a) * q);
    }
    r = next;
  }
  m.drum(r - 1.5, x, z, y, y + 3.8, '#e4ebe8', 'curtain', 40);
  m.dome(r - 1.2, x, y + 3.8, z, look.glass, 0.85, 18);
  return y + r * 1.6;
}

/** The seat of government: steps, columns, two wings and the great dome. */
function capitol(s: Site, lot: Lot): number {
  const { m, look, ground } = s;
  const wall = '#f5eedd';
  const roof = look.roofs[0]!;
  const { x, z, w, d } = lot;
  for (let k = 0; k < 5; k += 1) m.box(x, z, w + 8 - k * 1.3, d + 8 - k * 1.3, ground + k * 0.4, ground + (k + 1) * 0.4, '#e6dcc6');
  const y = ground + 2;
  const hall = y + CELL.works[1] * 2;
  for (const sx of [-1, 1]) {
    const wx = x + sx * w * 0.36;
    m.walls(wx, z, w * 0.28, d * 0.84, y, hall - 2.4, wall, 'home');
    corners(m, wx, z, w * 0.28 + 0.5, d * 0.84 + 0.5, y, hall - 2.4, wall, 1.4);
    cornice(m, wx, z, w * 0.28, d * 0.84, hall - 2.4, wall);
    m.slopes(wx, z, w * 0.28 + 0.6, d * 0.84 + 0.6, hall - 1.5, w * 0.08, d * 0.5, hall + 2, roof);
    m.dome(2.6, wx, hall + 1.8, z, roof, 1.1, 8);
  }
  m.walls(x, z, w * 0.46, d, y, hall, wall, 'office');
  piers(m, x, z, w * 0.46, d, y, hall, wall, CELL.office[0], 2, 0.5);
  cornice(m, x, z, w * 0.46, d, hall, wall, 0.9, 1.2);
  // Porticoes front and back.
  for (const sz of [-1, 1]) {
    const pz = z + sz * (d / 2 + 2.6);
    m.box(x, pz, 21, 5.4, y - 0.4, y, '#e6dcc6');
    for (let k = 0; k < 8; k += 1) m.column(x - 9 + (k * 18) / 7, pz + sz * 1.4, 0.72, y, hall - 1.2, wall);
    m.box(x, pz, 21, 5.4, hall - 1.2, hall + 0.6, wall, 'stone', true);
    m.box(x, pz, 21.4, 5.8, hall + 0.6, hall + 0.95, BRASS, 'metal', true);
    m.gable(x, pz, 21, 5.4, hall + 0.95, 4.2, roof, wall, true);
  }
  // Drum, colonnade, dome.
  const r = 8.6;
  const y1 = hall + 1.2;
  m.box(x, z, 21, 21, y1, y1 + 2.4, wall);
  m.drum(r - 0.4, x, z, y1 + 2.4, y1 + 10.4, wall, 'office', 40);
  for (let k = 0; k < 20; k += 1) {
    const a = (k / 20) * Math.PI * 2;
    m.column(x + Math.cos(a) * (r + 0.8), z + Math.sin(a) * (r + 0.8), 0.42, y1 + 2.4, y1 + 9.2, wall);
  }
  m.turned([[r - 0.4, 0], [r + 1.7, 0.3], [r + 1.7, 1.3], [r + 0.2, 1.5], [r + 0.2, 3]], x, y1 + 9.2, z, wall, 'stone', 40);
  m.dome(r + 0.2, x, y1 + 12.2, z, roof, 1.18, 20);
  for (const sx of [-1, 1]) {
    const px = x + sx * 15;
    const pz = z + d / 2 + 9;
    m.turned([[0.7, 0], [0.7, 0.9], [0.13, 1], [0.08, 15], [0.26, 15.2], [0, 15.6]], px, ground, pz, BRASS, 'metal', 8);
    m.box(px + 1.7, pz, 3.2, 0.06, ground + 12.4, ground + 14.6, roof, 'stone', true);
  }
  return y1 + 12.2 + r * 1.9;
}

const BUILD: Record<Exclude<Lot['kind'], 'site'>, (s: Site, lot: Lot) => number> = {
  capitol,
  tower,
  office: offices,
  apartment: apartments,
  house,
  factory,
  warehouse,
  lab,
  barracks,
  arcology,
  datacenter,
};

/** Raise the building of a lot; returns how high it stands (0 for a site). */
export function raise(s: Site, lot: Lot): number {
  return lot.kind === 'site' ? 0 : BUILD[lot.kind](s, lot);
}
