'use client';

// The planet behind the title: the world last played, or one that has been
// growing for fifteen years. It is evening there, and it stays evening.

import { generatePlanet, type World } from '@aurion/engine/genesis';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';

import { cn } from '../../lib/cn';
import { isSoftwareRenderer } from '../../lib/globe/planet-renderer';
import { WorldRenderer } from '../../lib/world/world-renderer';

export default function Backdrop({ world }: { world: World }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let gone = false;
    let r: WorldRenderer | null = null;
    let watch: ResizeObserver | null = null;
    // Without a graphics card the picture already on screen is enough;
    // `?quality=` asks for the real thing anyway.
    const asked = new URLSearchParams(window.location.search).get('quality');
    const begin = () => {
      if (!asked && isSoftwareRenderer()) return;
      const wide = window.innerWidth >= 1024;
      const planet = generatePlanet(world.seed);
      const it = new WorldRenderer({
        canvas,
        planet,
        quality: asked === 'high' ? 'high' : wide ? undefined : 'low',
        decorative: true,
        offsetX: wide ? 0.2 : 0,
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      });
      const home = new THREE.Vector3().fromArray(
        planet.grid.centers,
        world.nations[0]!.capital * 3,
      );
      r = it;
      it.view.jump(home, wide ? 118 : 175);
      // The capital sits just inside the night, with the day leaving it.
      it.sunAngle = Math.atan2(home.z, home.x) + 1.72;
      it.init()
        .then(() => {
          if (gone) return;
          it.sync(world);
          // Without a graphics card one good picture is enough.
          if (it.software) it.still();
          else it.start();
          setShown(true);
        })
        .catch(() => undefined);
      watch = new ResizeObserver(() => {
        if (gone) return;
        it.resize();
        if (it.software) it.still();
      });
      watch.observe(canvas);
    };
    // A tick later, so that a page that comes and goes builds nothing.
    const timer = setTimeout(begin, 0);
    return () => {
      gone = true;
      clearTimeout(timer);
      watch?.disconnect();
      r?.dispose();
    };
  }, [world]);
  return (
    <canvas
      ref={ref}
      data-testid="title-planet"
      data-shown={shown}
      className={cn(
        'h-full w-full transition-opacity duration-[1400ms]',
        shown ? 'opacity-100' : 'opacity-0',
      )}
    />
  );
}
