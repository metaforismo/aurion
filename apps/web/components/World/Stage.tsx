'use client';

// The planet on screen: owns the renderer, turns hands and keys into camera
// moves, and keeps the names of places over their cities.

import { isOpen, planFoundation, planLink, player, type World } from '@aurion/engine/genesis';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';

import { lensData } from '../../lib/world/lens';
import { NATION_COLORS } from '../../lib/world/settle';
import { useWorld } from '../../lib/world/store';
import { WorldRenderer } from '../../lib/world/world-renderer';
import css from '../ui/astrolabe.module.css';

const MOVES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

export default function Stage({
  onProgress,
  onReady,
  onLost,
}: {
  onProgress: (share: number) => void;
  onReady: () => void;
  onLost: () => void;
}) {
  const t = useTranslations('world');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelsRef = useRef<HTMLDivElement | null>(null);
  const planet = useWorld((s) => s.planet);
  const [renderer, setRenderer] = useState<WorldRenderer | null>(null);
  const callbacks = useRef({ onProgress, onReady, onLost });
  useEffect(() => {
    callbacks.current = { onProgress, onReady, onLost };
  });

  // One renderer per planet.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !planet) return;
    let gone = false;
    let made: WorldRenderer | null = null;
    let watch: ResizeObserver | null = null;
    const begin = () => {
      const params = new URLSearchParams(window.location.search);
      const wanted = params.get('quality') ?? useWorld.getState().detail;
      const small = Math.min(window.innerWidth, window.innerHeight) < 600;
      const r = new WorldRenderer({
        canvas,
        planet,
        quality:
          wanted === 'low' || wanted === 'medium' || wanted === 'high'
            ? wanted
            : small
              ? 'medium'
              : undefined,
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onProgress: (p) => !gone && callbacks.current.onProgress(p),
      });
      made = r;
      r.onDeviceLost = (why) => {
        console.error('[world] graphics device lost', why);
        callbacks.current.onLost();
      };
      const home = new THREE.Vector3().fromArray(planet.grid.centers, planet.starts[0]! * 3);
      r.view.jump(home, r.software ? 46 : 150);
      // A story opens in the last hour of the night, with one lamp lit.
      const now = useWorld.getState().world;
      const eve = now?.mode === 'story' && now.tick === 0;
      r.sunAngle = Math.atan2(home.z, home.x) + (eve ? -1.85 : 0.75);
      r.init()
        .then(() => {
          if (gone) return;
          r.start();
          setRenderer(r);
          callbacks.current.onReady();
          // Come down to the lamp.
          r.view.flyTo(home, 46);
        })
        .catch((e: unknown) => {
          if (gone) return;
          console.error('[world] the planet could not be drawn', e);
          callbacks.current.onLost();
        });
      watch = new ResizeObserver(() => !gone && r.resize());
      watch.observe(canvas);
    };
    // A tick later, so that a page that comes and goes builds nothing.
    const timer = setTimeout(begin, 0);
    return () => {
      gone = true;
      clearTimeout(timer);
      watch?.disconnect();
      setRenderer(null);
      made?.dispose();
    };
  }, [planet]);

  // The world, the lens and the marks follow the store without React's help.
  useEffect(() => {
    if (!renderer || !planet) return;
    let shown: World | null = null;
    let lensKey = '';
    let markKey = '';
    let flightAt = 0;
    const pace = renderer.sunSpeed;
    const follow = () => {
      const s = useWorld.getState();
      if (!s.world) return;
      // A chapter is told beside the capital: the planet steps aside and waits.
      const told = s.interludes[0]?.kind === 'chapter';
      renderer.stage(told && window.innerWidth >= 900 ? 0.2 : 0, told ? 0 : pace);
      if (labelsRef.current) labelsRef.current.style.opacity = told ? '0' : '1';
      if (s.world !== shown) {
        const before = shown;
        shown = s.world;
        renderer.sync(shown);
        const lifted =
          before &&
          (before.orbit.stage !== shown.orbit.stage ||
            before.orbit.progress !== shown.orbit.progress);
        const pad =
          lifted &&
          shown.districts.find((d) => d.nation === 0 && d.kind === 'spaceport' && isOpen(d));
        if (pad) {
          renderer.launch(pad.cell);
          renderer.view.flyTo(new THREE.Vector3().fromArray(planet.grid.centers, pad.cell * 3), 30);
        }
      }
      // A lens is repainted when it changes, and now and then as the world moves.
      const key =
        s.lens === 'none'
          ? 'none'
          : `${s.lens}${Math.floor(shown.tick / 4)}${shown.districts.length}`;
      if (key !== lensKey) {
        lensKey = key;
        renderer.setLens(lensData(s.lens, shown, planet));
      }
      const mark = `${s.selected}|${s.draft}|${s.linking}|${s.linkTo}|${shown.districts.length}`;
      if (mark !== markKey) {
        markKey = mark;
        renderer.overlay.select(s.selected);
        let path: number[] | null = null;
        if (s.selected !== null && s.draft) {
          const plan = planFoundation(shown, planet, player(shown), s.selected, s.draft);
          if (typeof plan !== 'string') path = plan.path;
        } else if (s.selected !== null && s.linking && s.linkTo !== null) {
          const plan = planLink(shown, planet, s.selected, s.linkTo, s.linking);
          if (typeof plan !== 'string') path = plan.path;
        }
        renderer.overlay.route(path);
      }
      if (s.flight && s.flight.at !== flightAt) {
        flightAt = s.flight.at;
        renderer.view.flyTo(
          new THREE.Vector3().fromArray(planet.grid.centers, s.flight.cell * 3),
          s.flight.altitude ?? Math.min(renderer.view.altitude, 48),
        );
      }
    };
    follow();
    return useWorld.subscribe(follow);
  }, [renderer, planet]);

  // Names over places.
  useEffect(() => {
    const host = labelsRef.current;
    if (!renderer || !planet || !host) return;
    const nodes = new Map<string, HTMLDivElement>();
    const dirs = new Map<string, THREE.Vector3>();
    const node = (
      key: string,
      cell: number,
      text: string,
      color: string,
      big: boolean,
      caps: boolean,
    ) => {
      let el = nodes.get(key);
      if (!el) {
        el = document.createElement('div');
        el.className = `${css.label} ${css.display}`;
        host.append(el);
        nodes.set(key, el);
        dirs.set(key, new THREE.Vector3().fromArray(planet.grid.centers, cell * 3));
      }
      if (el.dataset.text !== text + color) {
        el.dataset.text = text + color;
        el.textContent = text;
        el.style.fontSize = big ? '21px' : '16px';
        el.style.color = caps ? color : '#fbf4e4';
        el.style.borderBottom = `2px solid ${color}`;
      }
      return el;
    };
    renderer.eachFrame(() => {
      const s = useWorld.getState();
      if (!s.world) return;
      const { altitude } = renderer.view;
      const live = new Set<string>();
      const show = (key: string, el: HTMLDivElement, lift: number, visible: boolean) => {
        live.add(key);
        const p = renderer.project(dirs.get(key)!, lift);
        const on = visible && p.visible && p.y > 92;
        el.style.opacity = on ? '1' : '0';
        if (on)
          el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
      };
      for (const d of s.world.districts) {
        const capital = s.world.nations[d.nation]?.capital === d.cell;
        const chosen = s.selected === d.cell;
        if (d.kind !== 'city' && !chosen) continue;
        const key = `d${d.cell}`;
        show(
          key,
          node(key, d.cell, d.name, NATION_COLORS[d.nation] ?? '#fff', capital, false),
          3.6 + d.level * 0.8,
          capital ? altitude < 230 : chosen || altitude < 105,
        );
      }
      for (const r of s.world.ruins) {
        if (r.stage === 'hidden' || r.stage === 'open') continue;
        const key = `r${r.cell}`;
        show(key, node(key, r.cell, t('ruin.name'), '#b79bff', false, true), 3.4, altitude < 150);
      }
      for (const [key, el] of nodes)
        if (!live.has(key)) {
          el.remove();
          nodes.delete(key);
        }
    });
    return () => {
      renderer.eachFrame(null);
      for (const el of nodes.values()) el.remove();
    };
  }, [renderer, planet, t]);

  // Hands: drag, flick, pinch, wheel, touch to choose.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !renderer) return;
    const { view } = renderer;
    const touches = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let spread = 0;
    const at = (e: PointerEvent | WheelEvent) => {
      const b = canvas.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const down = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, at(e));
      if (touches.size === 1) moved = 0;
      spread = 0;
    };
    let hoverAt = 0;
    const move = (e: PointerEvent) => {
      const p = at(e);
      const was = touches.get(e.pointerId);
      if (!was) {
        if (e.pointerType !== 'mouse' || e.timeStamp - hoverAt < 60) return;
        hoverAt = e.timeStamp;
        renderer.overlay.hover(view.altitude < 130 ? renderer.cellUnder(p.x, p.y) : null);
        return;
      }
      const dx = p.x - was.x;
      const dy = p.y - was.y;
      moved += Math.abs(dx) + Math.abs(dy);
      touches.set(e.pointerId, p);
      if (touches.size === 2) {
        const [a, b] = [...touches.values()] as [
          { x: number; y: number },
          { x: number; y: number },
        ];
        const now = Math.hypot(a.x - b.x, a.y - b.y);
        if (spread > 0) view.zoom(spread / now);
        spread = now;
        view.drag(dx / 2, dy / 2, canvas.clientHeight);
      } else if (e.buttons & 2) view.turn(-dx * 0.006);
      else if (moved > 5) view.drag(dx, dy, canvas.clientHeight);
    };
    const up = (e: PointerEvent) => {
      const p = at(e);
      const single = touches.size === 1;
      touches.delete(e.pointerId);
      spread = 0;
      if (!single) return;
      if (moved > 7) {
        view.release();
        return;
      }
      if (e.button !== 0) return;
      const s = useWorld.getState();
      const cell = renderer.cellUnder(p.x, p.y);
      if (
        s.linking &&
        cell !== null &&
        cell !== s.selected &&
        s.world?.districts.some((d) => d.cell === cell && d.nation === 0)
      )
        s.set({ linkTo: cell });
      else {
        s.select(cell === s.selected ? null : cell);
        // From orbit a touch also brings the place closer.
        if (cell !== null && cell !== s.selected && view.altitude > 125) s.fly(cell, 58);
      }
    };
    const lost = (e: PointerEvent) => touches.delete(e.pointerId);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = at(e);
      view.zoom(
        Math.exp(Math.max(-90, Math.min(90, e.deltaY * (e.deltaMode === 1 ? 22 : 1))) * 0.0022),
        renderer.groundAt(p.x, p.y),
      );
    };
    const leave = () => renderer.overlay.hover(null);
    const menu = (e: Event) => e.preventDefault();
    const keyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const free = !el || el === document.body || el === canvas;
      if (!free) return;
      if (MOVES.has(e.code)) {
        view.key(e.code, true);
        e.preventDefault();
      } else if (e.key === '+' || e.key === '=') view.zoom(0.8);
      else if (e.key === '-') view.zoom(1.25);
      else if (e.key === 'Enter') {
        const cell = renderer.cellUnder(canvas.clientWidth / 2, canvas.clientHeight / 2);
        useWorld.getState().select(cell);
      }
    };
    const keyUp = (e: KeyboardEvent) => view.key(e.code, false);
    const blur = () => view.releaseKeys();
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', lost);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('contextmenu', menu);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', blur);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', lost);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('contextmenu', menu);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
    };
  }, [renderer]);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="application"
        aria-label={t('hud.mapHelp')}
        data-testid="world-canvas"
        data-ready={renderer ? 'true' : 'false'}
        className="block h-full w-full cursor-grab touch-none select-none outline-none active:cursor-grabbing"
      />
      <div
        ref={labelsRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500"
      />
    </div>
  );
}
