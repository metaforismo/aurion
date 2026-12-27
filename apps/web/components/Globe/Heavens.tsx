'use client';

// The sky behind the orrery: the galaxy's band, a few clouds of gas and some
// thousands of stars, painted once from fixed numbers.

import { useEffect, useRef } from 'react';

const W = 1600;
const H = 1000;

/** Small seeded generator: the same sky every time. */
function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TINTS = ['#ffffff', '#dfe8ff', '#b9ceff', '#ffe9c8', '#ffd0a0'];

/** The gas is summed in floating point on a coarse sheet, then enlarged: added
 *  up on the canvas itself, so many faint layers would leave bands. */
const GW = 320;
const GH = 200;

function gasSheet(rnd: () => number, bell: () => number): HTMLCanvasElement {
  const sum = new Float32Array(GW * GH * 3);
  const dust = new Float32Array(GW * GH);
  const puff = (cx: number, cy: number, r: number, each: (i: number, k: number) => void) => {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(GW - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(GH - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y += 1)
      for (let x = x0; x <= x1; x += 1) {
        const d = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
        if (d > 0) each(y * GW + x, d * d);
      }
  };
  const light = (x: number, y: number, r: number, c: readonly number[], a: number) =>
    puff(x * GW, y * GH, r, (i, k) => {
      for (let j = 0; j < 3; j += 1) sum[i * 3 + j]! += c[j]! * a * k;
    });
  for (let i = 0; i < 420; i += 1) {
    const [x, y] = along(rnd() * 1.1 - 0.05, bell() * 0.2);
    const warm = rnd();
    const c = warm > 0.72 ? [190, 120, 90] : warm > 0.45 ? [110, 90, 170] : [60, 100, 180];
    light(x, y, 8 + rnd() ** 2 * 44, c, 0.02 + rnd() * 0.05);
  }
  for (let i = 0; i < 60; i += 1) {
    light(0.74 + bell() * 0.24, 0.26 + bell() * 0.26, 8 + rnd() * 24, [40, 150, 170], 0.035);
    light(0.2 + bell() * 0.2, 0.74 + bell() * 0.24, 8 + rnd() * 22, [200, 90, 120], 0.028);
  }
  for (let i = 0; i < 170; i += 1) {
    const [x, y] = along(rnd(), bell() * 0.07 + 0.01);
    const a = 0.1 + rnd() * 0.2;
    puff(x * GW, y * GH, 3 + rnd() * 15, (at, k) => {
      dust[at]! += a * k;
    });
  }
  const sheet = document.createElement('canvas');
  sheet.width = GW;
  sheet.height = GH;
  const g = sheet.getContext('2d');
  if (!g) return sheet;
  const image = g.createImageData(GW, GH);
  for (let i = 0; i < GW * GH; i += 1) {
    const veil = Math.exp(-dust[i]!);
    const grain = rnd() - 0.5;
    image.data[i * 4] = 4 + sum[i * 3]! * veil + grain;
    image.data[i * 4 + 1] = 6 + sum[i * 3 + 1]! * veil + grain;
    image.data[i * 4 + 2] = 15 + sum[i * 3 + 2]! * veil + grain;
    image.data[i * 4 + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return sheet;
}

/** A point of the galaxy's band, lower left to upper right, 0 to 1 each way. */
const along = (t: number, off: number) =>
  [t * 1.2 - 0.1 + off * 0.3, 0.86 - t * 0.72 + off] as const;

function paint(g: CanvasRenderingContext2D): void {
  const rnd = dice(20260);
  const bell = () => (rnd() + rnd() + rnd() + rnd() - 2) / 2;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(gasSheet(rnd, bell), 0, 0, W, H);
  const star = (x: number, y: number, r: number, a: number) => {
    g.globalAlpha = a;
    g.fillStyle = TINTS[Math.floor(rnd() * TINTS.length)]!;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 3600; i += 1) {
    const [x, y] = along(rnd(), bell() * 0.26);
    star(x * W, y * H, 0.3 + rnd() * 0.5, 0.15 + rnd() * 0.5);
  }
  for (let i = 0; i < 1500; i += 1) {
    star(rnd() * W, rnd() * H, 0.35 + rnd() ** 4 * 1.2, 0.25 + rnd() * 0.7);
  }
  // A handful bright enough to flare.
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i += 1) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 4 + rnd() * 6;
    const glow = g.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, 'rgba(190,212,255,0.55)');
    glow.addColorStop(1, 'rgba(190,212,255,0)');
    g.globalAlpha = 1;
    g.fillStyle = glow;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    star(x, y, 1.1, 1);
  }
  g.globalAlpha = 1;
}

export function Heavens() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (g) paint(g);
  }, []);
  return (
    <canvas
      ref={ref}
      aria-hidden
      width={W}
      height={H}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}
