'use client';

// A small turning portrait of a planet, painted from its cells: what the
// chosen name will look like, before a single mesh is built.

import { biomeAt, generatePlanet, type Planet } from '@aurion/engine/genesis';
import { useEffect, useRef } from 'react';

import css from '../ui/astrolabe.module.css';

const PAINT: Record<string, [number, number, number]> = {
  ocean: [22, 66, 104],
  shelf: [44, 122, 142],
  ice: [224, 236, 244],
  tundra: [150, 158, 138],
  taiga: [62, 98, 74],
  forest: [66, 118, 60],
  meadow: [122, 160, 78],
  steppe: [172, 164, 96],
  savanna: [190, 160, 84],
  desert: [216, 182, 118],
  jungle: [40, 104, 54],
  peak: [150, 142, 134],
  ash: [52, 44, 48],
};
const SIZE = 220;

export default function Medallion({ seed }: { seed: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    let raf = 0;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => {
      const planet: Planet = generatePlanet(seed);
      const n = planet.grid.count;
      const c = planet.grid.centers;
      const tint = Array.from(
        { length: n },
        (_, i) => PAINT[planet.ash[i]! > 0.35 ? 'ash' : biomeAt(planet, i)] ?? PAINT.ocean!,
      );
      const start = planet.starts[0]!;
      const turn0 = Math.atan2(c[start * 3]!, c[start * 3 + 2]!);
      const R = SIZE - 14;
      const dot = R * planet.grid.spacing * 0.64;
      const paint = (now: number) => {
        const a = -turn0 + (still ? 0 : now * 0.00016);
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        g.clearRect(0, 0, SIZE * 2, SIZE * 2);
        g.save();
        g.beginPath();
        g.arc(SIZE, SIZE, R, 0, Math.PI * 2);
        g.clip();
        g.fillStyle = 'rgb(22,66,104)';
        g.fillRect(0, 0, SIZE * 2, SIZE * 2);
        for (let i = 0; i < n; i += 1) {
          const x = c[i * 3]! * cos + c[i * 3 + 2]! * sin;
          const z = -c[i * 3]! * sin + c[i * 3 + 2]! * cos;
          if (z < -0.05) continue;
          const y = c[i * 3 + 1]!;
          const light = Math.max(0.16, Math.min(1.12, x * -0.5 + y * 0.42 + z * 0.78));
          const [r, gg, b] = tint[i]!;
          g.fillStyle = `rgb(${r * light},${gg * light},${b * light})`;
          g.beginPath();
          g.ellipse(SIZE + x * R, SIZE - y * R, dot * 1.25, dot * 1.25, 0, 0, Math.PI * 2);
          g.fill();
        }
        const lamp = [
          c[start * 3]! * cos + c[start * 3 + 2]! * sin,
          c[start * 3 + 1]!,
          -c[start * 3]! * sin + c[start * 3 + 2]! * cos,
        ] as const;
        if (lamp[2] > 0) {
          const x = SIZE + lamp[0] * R;
          const y = SIZE - lamp[1] * R;
          const glow = g.createRadialGradient(x, y, 0, x, y, 26);
          glow.addColorStop(0, 'rgba(255,228,160,1)');
          glow.addColorStop(0.22, 'rgba(255,205,120,.75)');
          glow.addColorStop(1, 'rgba(255,190,90,0)');
          g.fillStyle = glow;
          g.fillRect(x - 26, y - 26, 52, 52);
        }
        const shade = g.createRadialGradient(SIZE * 0.78, SIZE * 0.7, R * 0.3, SIZE, SIZE, R);
        shade.addColorStop(0, 'rgba(4,7,16,0)');
        shade.addColorStop(1, 'rgba(4,7,16,.72)');
        g.fillStyle = shade;
        g.fillRect(0, 0, SIZE * 2, SIZE * 2);
        g.restore();
        if (!still) raf = requestAnimationFrame(paint);
      };
      paint(0);
    }, 180);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [seed]);
  return (
    <div className="relative mx-auto grid h-[220px] w-[220px] place-items-center">
      <span
        aria-hidden
        className="absolute inset-0 rounded-full border border-[color:var(--brass-dim)]"
      />
      <canvas
        ref={ref}
        width={SIZE * 2}
        height={SIZE * 2}
        aria-hidden
        className={`${css.fade} h-[206px] w-[206px]`}
      />
    </div>
  );
}
