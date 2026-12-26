// The Atlas globe: the real Earth drawn by the living world's renderer, with
// the nations' board on top. It answers to the same calls as the satellite
// globes of the Moon and Mars, in degrees and planet radii.
//
// DOM/WebGL only — import it dynamically from a client component.
import * as THREE from 'three/webgpu';
import type { WorldAtlas } from '@aurion/engine';
import { cellAt } from '@aurion/engine/genesis';

import { WorldRenderer, type Quality } from '../world/world-renderer';
import { buildBoard, type Board, type BoardArc, type ZonePaint } from './board';
import {
  EarthBuilder,
  dirOf,
  inventedWorld,
  loadEarth,
  lonLatOf,
  type Earth,
  type EarthNation,
  type Seats,
} from './earth';
import type { ScreenPoint } from './planet-renderer';

const DEG = Math.PI / 180;
/** Scene units of altitude per planet radius of camera distance. */
const REACH = 80;

export type EarthPicture = {
  nations: readonly EarthNation[];
  paints: ReadonlyMap<string, ZonePaint>;
  arcs: readonly { from: string; to: string; color: string; kind: BoardArc['kind'] }[];
  tick: number;
};

export type EarthRendererOptions = {
  canvas: HTMLCanvasElement;
  lon?: number;
  lat?: number;
  distance?: number;
  autoRotate?: boolean;
  interactive?: boolean;
  reducedMotion?: boolean;
  offsetX?: number;
  forceWebGL?: boolean;
  quality?: Quality;
  onProgress?: (share: number) => void;
  /** An invented world to show instead of the real Earth. */
  atlas?: WorldAtlas;
};

export class EarthRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly opts: EarthRendererOptions;
  private world: WorldRenderer | null = null;
  private earth: Earth | null = null;
  private builder: EarthBuilder | null = null;
  private board: Board | null = null;
  private disposed = false;
  private picture = '';
  backend: 'webgpu' | 'webgl2' = 'webgl2';
  onPick: ((lon: number, lat: number) => void) | null = null;
  onHover: ((c: { lon: number; lat: number } | null, x: number, y: number) => void) | null = null;
  onZoom: ((distance: number) => void) | null = null;
  onFrame: (() => void) | null = null;
  onPerformance: ((level: 'high' | 'low') => void) | null = null;
  onDeviceLost: ((message: string) => void) | null = null;

  constructor(opts: EarthRendererOptions) {
    this.opts = opts;
    this.canvas = opts.canvas;
  }

  async start(): Promise<void> {
    // Let the loading screen appear before the heavy work.
    await new Promise((r) => setTimeout(r, 30));
    const earth = this.opts.atlas ? inventedWorld(this.opts.atlas) : await loadEarth();
    if (this.disposed) return;
    this.earth = earth;
    this.builder = new EarthBuilder(earth);
    const { opts } = this;
    const w = new WorldRenderer({
      canvas: this.canvas,
      planet: earth.planet,
      courses: earth.rivers,
      // Real countries are small; invented ones have room for proper cities.
      scale: opts.atlas ? 0.84 : 0.62,
      quality: opts.quality,
      forceWebGL: opts.forceWebGL,
      reducedMotion: opts.reducedMotion,
      offsetX: opts.offsetX,
      onProgress: opts.onProgress,
    });
    this.world = w;
    w.onDeviceLost = (m) => this.onDeviceLost?.(m);
    w.view.interactive = opts.interactive !== false;
    w.view.autoSpin = opts.autoRotate ? 0.012 : 0;
    w.view.jump(
      new THREE.Vector3(...dirOf(opts.lon ?? 12, opts.lat ?? 24)),
      ((opts.distance ?? 2.9) - 1) * REACH,
    );
    this.setSunSpeed(this.pace);
    this.setSun(this.sunAt);
    if (w.software) this.onPerformance?.('low');
    this.backend = await w.init();
    if (this.disposed) return;
    this.board = buildBoard(earth.planet, w.ground, earth.zones, w.quality !== 'low');
    w.scene.add(this.board.group);
    let last = -1;
    w.eachFrame(() => {
      this.onFrame?.();
      const d = this.getView().distance;
      if (Math.abs(d - last) > 0.01) {
        last = d;
        this.onZoom?.(d);
      }
    });
    w.start();
    if (this.opts.interactive !== false) this.attachInput();
  }

  /** Show the state of the nations. Only what changed is rebuilt. */
  show(p: EarthPicture): void {
    if (!this.world || !this.board || !this.builder) return;
    const built = JSON.stringify([p.nations, Math.floor(p.tick / 4)]);
    if (built !== this.picture) {
      this.picture = built;
      this.world.sync(this.builder.build(p.nations, p.tick));
    }
    this.world.setVeil(this.board.paint(p.paints));
    const at = (iso: string) => {
      const s = this.builder!.seats.get(iso);
      return s ? new THREE.Vector3(...dirOf(s.lon, s.lat)) : null;
    };
    this.board.arcs(
      p.arcs.flatMap((a) => {
        const from = at(a.from);
        const to = at(a.to);
        return from && to ? [{ from, to, color: a.color, kind: a.kind }] : [];
      }),
    );
  }

  /** Where each nation's capital stands. */
  seats(): Seats {
    return this.builder?.seats ?? new Map();
  }

  /** Which nation holds the zone at a point, '' at sea. */
  isoAt(lon: number, lat: number): string {
    if (!this.earth) return '';
    return this.earth.zones.iso[cellAt(this.earth.planet.grid, dirOf(lon, lat))]!;
  }

  getView(): { lon: number; lat: number; distance: number } {
    const v = this.world?.view;
    if (!v) return { lon: 0, lat: 0, distance: 2.9 };
    return { ...lonLatOf(v.focus.x, v.focus.y, v.focus.z), distance: 1 + v.altitude / REACH };
  }

  private arrived = false;
  /** The first flight starts right above its goal: no crossing the night to get there. */
  flyTo(lon: number, lat: number, distance?: number): void {
    if (!this.arrived && this.world && distance !== undefined) {
      this.arrived = true;
      this.world.view.jump(new THREE.Vector3(...dirOf(lon, lat)), (distance * 1.3 - 1) * REACH);
    }
    this.world?.view.flyTo(
      new THREE.Vector3(...dirOf(lon, lat)),
      distance === undefined ? undefined : (distance - 1) * REACH,
    );
  }
  zoomBy(factor: number): void {
    this.world?.view.zoom(factor);
  }
  nudge(dLon: number, dLat: number): void {
    const v = this.getView();
    this.flyTo(v.lon + dLon, Math.max(-78, Math.min(80, v.lat + dLat)));
  }

  private sunAt = 20;
  setSun(lon: number): void {
    this.sunAt = lon;
    if (this.world) this.world.sunAngle = -lon * DEG;
  }
  private pace = 0.4;
  /** Degrees of longitude a second. */
  setSunSpeed(v: number): void {
    this.pace = v;
    if (this.world) this.world.sunSpeed = v * DEG;
  }
  setOffsetX(v: number): void {
    if (this.world) this.world.view.offsetGoal = v;
  }

  project(lon: number, lat: number): ScreenPoint {
    if (!this.world) return { x: 0, y: 0, visible: false, depth: 0 };
    return { ...this.world.project(new THREE.Vector3(...dirOf(lon, lat)), 1.9), depth: 1 };
  }

  pickAt(x: number, y: number): { lon: number; lat: number } | null {
    const d = this.world?.groundAt(x, y);
    return d ? lonLatOf(d.x, d.y, d.z) : null;
  }

  resize(): void {
    this.world?.resize();
  }

  // ---- Input ---------------------------------------------------------------
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private turning = false;

  private readonly down = (e: PointerEvent): void => {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) this.moved = 0;
    this.turning = e.button === 2;
  };
  private readonly move = (e: PointerEvent): void => {
    const view = this.world?.view;
    if (!view) return;
    const was = this.pointers.get(e.pointerId);
    const rect = this.canvas.getBoundingClientRect();
    if (!was) {
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.onHover?.(this.pickAt(x, y), x, y);
      return;
    }
    const spread = () => {
      const [a, b] = [...this.pointers.values()];
      return b ? Math.hypot(a!.x - b.x, a!.y - b.y) : 0;
    };
    const before = spread();
    const dx = e.clientX - was.x;
    const dy = e.clientY - was.y;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.pointers.size === 2) {
      const now = spread();
      if (now > 0 && before > 0) view.zoom(before / now);
    } else if (this.turning) view.turn(-dx * 0.006);
    else view.drag(dx, dy, rect.height);
  };
  private readonly up = (e: PointerEvent): void => {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pointers.size > 0) {
      this.moved = 99;
      return;
    }
    if (this.moved < 6 && !this.turning) {
      const rect = this.canvas.getBoundingClientRect();
      const hit = this.pickAt(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) this.onPick?.(hit.lon, hit.lat);
    } else this.world?.view.release();
  };
  private readonly wheel = (e: WheelEvent): void => {
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    this.world?.view.zoom(
      Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0016),
      this.world.groundAt(e.clientX - rect.left, e.clientY - rect.top),
    );
  };
  private readonly leave = (): void => this.onHover?.(null, 0, 0);
  private readonly noMenu = (e: Event): void => e.preventDefault();

  private attachInput(): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', this.down);
    c.addEventListener('pointermove', this.move);
    c.addEventListener('pointerup', this.up);
    c.addEventListener('pointercancel', this.up);
    c.addEventListener('pointerleave', this.leave);
    c.addEventListener('wheel', this.wheel, { passive: false });
    c.addEventListener('contextmenu', this.noMenu);
  }

  dispose(): void {
    this.disposed = true;
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.down);
    c.removeEventListener('pointermove', this.move);
    c.removeEventListener('pointerup', this.up);
    c.removeEventListener('pointercancel', this.up);
    c.removeEventListener('pointerleave', this.leave);
    c.removeEventListener('wheel', this.wheel);
    c.removeEventListener('contextmenu', this.noMenu);
    this.board?.dispose();
    this.world?.dispose();
  }
}
