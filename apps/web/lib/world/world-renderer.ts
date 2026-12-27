// The living planet on screen: owns the scene, the light, the camera and
// the frame loop, and turns the state of the world into what stands on it.
//
// DOM/WebGL only — import it dynamically from a client component.
import '../three-instancing';
import * as THREE from 'three/webgpu';
import {
  float,
  fog,
  mix,
  normalWorld,
  normalize,
  pass,
  positionWorld,
  renderOutput,
  smoothstep,
  uniform,
  vec3,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { cellAt, season, type Planet, type World } from '@aurion/engine/genesis';

import { isSoftwareRenderer } from '../globe/planet-renderer';
import { GlobeCamera } from './camera';
import { buildCrags, type Crags } from './crags';
import { buildFlora, type Flora } from './flora';
import { buildLand, landColor, hazeColor, hazeFactor, type Land } from './land';
import { buildNetwork, type Network } from './network';
import { buildOverlay, type Overlay } from './overlay';
import { buildSettlements, type Settlements } from './settle';
import { facingFromDepth, grade } from './post';
import { R, world, type N } from './shared';
import { buildSky, type Sky } from './sky';
import { buildUndergrowth, type Undergrowth } from './undergrowth';
import { buildRivers, type Rivers } from './water';

export type Quality = 'low' | 'medium' | 'high';

export type WorldRendererOptions = {
  canvas: HTMLCanvasElement;
  planet: Planet;
  quality?: Quality;
  forceWebGL?: boolean;
  reducedMotion?: boolean;
  /** Menu backdrop: no input, slow turn. */
  decorative?: boolean;
  offsetX?: number;
  /** Rivers to lay instead of the planet's own (see buildRivers). */
  courses?: Parameters<typeof buildRivers>[2];
  /** Size of towns and trees against the living world's. */
  scale?: number;
  onProgress?: (share: number) => void;
};

const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

export class WorldRenderer {
  readonly planet: Planet;
  readonly view = new GlobeCamera();
  readonly software: boolean;
  readonly quality: Quality;
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGPURenderer;
  readonly scene = new THREE.Scene();
  private post: THREE.PostProcessing | null = null;
  /** Size of the picture in real pixels. */
  private readonly pixels = uniform(new THREE.Vector2(1, 1));
  private readonly sun = new THREE.DirectionalLight(0xfff1da, 3.5);
  private land!: Land;
  private sky!: Sky;
  private flora!: Flora;
  private crags!: Crags;
  private undergrowth: Undergrowth | null = null;
  private rivers!: Rivers;
  private towns!: Settlements;
  private ways!: Network;
  overlay!: Overlay;
  private healed = -1;
  private builtOver = '';
  private raf = 0;
  private last = 0;
  private cost = 0;
  private disposed = false;
  private readonly reducedMotion: boolean;
  private readonly scale: number;
  private readonly courses: WorldRendererOptions['courses'];
  private readonly onProgress: (share: number) => void;
  /** Turn of the sun round the planet, in radians, and its yearly tilt. */
  sunAngle = 0.5;
  sunSpeed = 0.012;
  private listener: ((dt: number) => void) | null = null;
  /** Call back before every picture; pass null to stop. */
  eachFrame(listener: ((dt: number) => void) | null): void {
    this.listener = listener;
  }
  onDeviceLost: ((reason: string) => void) | null = null;

  constructor(opts: WorldRendererOptions) {
    this.canvas = opts.canvas;
    this.planet = opts.planet;
    this.software = isSoftwareRenderer();
    this.quality = opts.quality ?? (this.software ? 'low' : 'high');
    this.reducedMotion = opts.reducedMotion ?? false;
    this.courses = opts.courses;
    this.scale = opts.scale ?? 1;
    this.onProgress = opts.onProgress ?? (() => undefined);
    this.renderer = new THREE.WebGPURenderer({
      canvas: opts.canvas,
      antialias: this.quality !== 'low',
      forceWebGL: opts.forceWebGL === true,
    });
    this.renderer.onDeviceLost = (info) => {
      if (!this.disposed) this.onDeviceLost?.(String(info?.message ?? 'device lost'));
    };
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = this.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.view.offsetX = opts.offsetX ?? 0;
    this.view.interactive = !opts.decorative;
    if (opts.decorative) {
      // The menu keeps its evening: planet and sun turn together.
      this.view.autoSpin = 0.01;
      this.sunSpeed = -0.01;
    }

    this.scene.background = new THREE.Color(0x010207);
    this.scene.fogNode = fog(hazeColor(), hazeFactor());
    // The planet stands in its own light: past the terminator the sun is gone,
    // for a wall or a tree as much as for the ground.
    const sunlight = uniform(new THREE.Color(0xfff1da).multiplyScalar(3.5));
    const s = normalize(positionWorld).dot(world.sun);
    (this.sun as THREE.DirectionalLight & { colorNode?: THREE.Node }).colorNode = sunlight
      .mul(smoothstep(-0.06, 0.16, s))
      .mul(mix(vec3(1, 0.55, 0.3), vec3(1), smoothstep(0, 0.34, s)));
    this.scene.add(this.sun, this.sun.target);
    const shadow = this.sun.shadow;
    this.sun.castShadow = this.renderer.shadowMap.enabled;
    shadow.mapSize.setScalar(this.quality === 'high' ? 3072 : 1536);
    shadow.camera.near = 20;
    shadow.camera.far = 420;
    // The rest of the light: blue from the sky, warm from the ground, and at
    // night a dark blue rather than black, for the player still works there.
    const fill = new THREE.AmbientLight(0x7d9be0, 0.78);
    const facing = normalWorld.dot(normalize(positionWorld)).mul(0.5).add(0.5);
    const sky = mix(vec3(0.4, 0.36, 0.28), vec3(0.42, 0.56, 0.86), facing);
    const night = vec3(0.16, 0.25, 0.57).mul(facing.mul(0.5).add(0.6));
    (fill as THREE.AmbientLight & { colorNode?: THREE.Node }).colorNode = mix(
      night,
      sky,
      smoothstep(-0.08, 0.22, s),
    );
    this.scene.add(fill);
  }

  private built = false;
  /** Let the page breathe between two builds, and stop if nobody is watching any more. */
  private async breathe(): Promise<void> {
    await breathe();
    if (!this.disposed) return;
    this.renderer.dispose();
    throw new Error('disposed');
  }

  async init(): Promise<'webgpu' | 'webgl2'> {
    await this.renderer.init();
    await this.breathe();
    this.onProgress(0.04);
    this.sky = buildSky(this.planet, this.quality === 'low');
    this.scene.add(this.sky.group);
    await this.breathe();
    this.land = await buildLand(this.planet, this.quality === 'low' ? 6 : 7, async (done) => {
      this.onProgress(0.1 + done * 0.5);
      await this.breathe();
    });
    this.scene.add(this.land.group);
    const centers = [...new Set(this.land.patches.map((p) => p.center))];
    const tone = new THREE.Color();
    this.crags = buildCrags(
      this.planet,
      this.land.ground,
      centers,
      (c) =>
        landColor(tone, this.planet.height[c]!, this.planet.warmth[c]!, this.planet.rain[c]!, 0),
      this.quality !== 'low',
      this.scale,
    );
    this.scene.add(this.crags.group);
    await this.breathe();
    let step = 0;
    this.flora = await buildFlora(
      this.planet,
      this.land.ground,
      this.quality === 'high' ? 1 : this.quality === 'medium' ? 0.7 : 0.4,
      centers,
      async () => {
        step += 1;
        this.onProgress(0.6 + Math.min(1, step / 10) * 0.3);
        await this.breathe();
      },
      this.scale,
      (cell, x, y, z) => this.crags.covers(cell, x, y, z),
    );
    this.scene.add(this.flora.group);
    if (this.quality !== 'low') {
      this.undergrowth = buildUndergrowth(this.planet, this.land.ground, this.flora.material);
      this.scene.add(this.undergrowth.group);
    }
    this.rivers = buildRivers(this.planet, this.land.ground, this.courses);
    if (this.rivers.mesh) this.scene.add(this.rivers.mesh);
    const detail = this.quality === 'high' ? 1 : this.quality === 'medium' ? 0.7 : 0.35;
    this.towns = buildSettlements(this.planet, this.land.ground, detail, this.scale);
    this.ways = buildNetwork(this.planet, this.land.ground, detail, this.scale);
    this.overlay = buildOverlay(this.planet, this.land.ground);
    this.scene.add(this.ways.group, this.towns.group, this.overlay.group);
    this.resize();
    if (this.quality !== 'low') {
      const post = new THREE.PostProcessing(this.renderer);
      const scenePass = pass(this.scene, this.view.camera);
      const color = scenePass.getTextureNode('output');
      let lit = color.rgb as unknown as N;
      if (this.quality === 'high') {
        // Corners, eaves and the feet of buildings keep their shade.
        const shade = ao(
          scenePass.getTextureNode('depth'),
          facingFromDepth(
            scenePass.getTextureNode('depth'),
            this.view.camera,
            this.pixels as unknown as N,
          ) as never,
          this.view.camera,
        );
        shade.resolutionScale = 0.5;
        shade.radius.value = 0.5;
        shade.thickness.value = 1.2;
        shade.scale.value = 1.25;
        const far = smoothstep(66, 26, scenePass.getViewZNode().negate());
        lit = lit.mul(mix(float(1), shade.getTextureNode().r, far.mul(0.72))) as N;
      }
      const graded = renderOutput(lit.add(bloom(color, 0.34, 0.5, 0.82).rgb)).rgb;
      post.outputColorTransform = false;
      post.outputNode = grade(graded as unknown as N);
      this.post = post;
    }
    this.step(0);
    this.built = true;
    this.onProgress(1);
    return (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend
      ? 'webgpu'
      : 'webgl2';
  }

  /** Show a new state of the world. */
  sync(state: World): void {
    world.season.value = season(state.tick);
    this.towns.sync(state);
    if (this.ways.sync(state)) {
      const lines = this.ways.lines();
      this.towns.setRoads(lines);
      this.flora.setRoads(lines);
      this.undergrowth?.setRoads(lines);
    }
    const clearings = this.towns.clearings();
    this.flora.setClearings(clearings);
    this.crags.setClearings(clearings);
    const built = [...clearings].map(([c, v]) => `${c}:${v.toFixed(2)}`).join();
    if (built !== this.builtOver) {
      this.builtOver = built;
      this.undergrowth?.setClearings(clearings);
    }
    this.overlay.hazards(state.hazards);
    // Repainting the ash touches every vertex: only when it has moved on.
    const healed = Object.values(state.healed).reduce((a, v) => a + v, 0);
    if (Math.abs(healed - this.healed) > 0.35) {
      this.healed = healed;
      this.land.setAsh(
        Float32Array.from(this.planet.ash, (a, c) => a * (1 - (state.healed[c] ?? 0))),
      );
    }
  }

  /** The drawn ground, for whatever else is laid on it. */
  get ground(): Land['ground'] {
    return this.land.ground;
  }

  launch(cell: number): void {
    this.towns.launch(cell);
  }

  /** Lay data over the land: rgba per cell, or null for the plain world. */
  setLens(data: Float32Array | null): void {
    this.land.setLens(data);
    this.lensGoal = data ? 1 : 0;
  }
  private lensGoal = 0;

  /** Wash cells in their nations' colours, over the world as it is. */
  setVeil(data: Float32Array): void {
    this.land.setLens(data);
    world.veil.value = 1;
  }

  /** Set the scene: the planet to one side, and how fast its day goes. */
  stage(offset: number, pace: number): void {
    this.view.offsetGoal = offset;
    this.sunSpeed = pace;
  }

  /** Draw one picture and stop. */
  still(): void {
    if (!this.built) return;
    this.step(1);
    if (this.post) this.post.render();
    else this.renderer.render(this.scene, this.view.camera);
  }

  start(): void {
    this.last = performance.now();
    document.addEventListener('visibilitychange', this.onVisibility);
    this.raf = requestAnimationFrame(this.frame);
  }

  private readonly onVisibility = () => {
    cancelAnimationFrame(this.raf);
    if (document.hidden || this.disposed) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  };

  private readonly frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const elapsed = now - this.last;
    if (this.software) {
      // Leave the machine as long a rest as the frame took (see base-renderer).
      if (this.cost === 0) this.cost = Math.min(elapsed, 1200);
      if (elapsed < Math.max(48, this.cost * 2)) return;
      this.cost = 0;
    }
    this.last = now;
    this.adapt(elapsed);
    this.step(Math.min(0.1, elapsed / 1000));
    if (this.post) this.post.render();
    else this.renderer.render(this.scene, this.view.camera);
  };

  private slow = 0;
  private sharpness = 1;
  /** Give up some sharpness when the machine cannot keep pace. */
  private adapt(elapsed: number): void {
    if (this.software || elapsed > 400) return;
    this.slow = this.slow * 0.97 + elapsed * 0.03;
    if (this.slow > 30 && this.sharpness > 0.55) {
      this.sharpness -= 0.15;
      this.slow = 16;
      this.resize();
    }
  }

  /** Move everything on by `dt` seconds. */
  private step(dt: number): void {
    this.listener?.(dt);
    if (!this.reducedMotion) world.time.value += dt;
    world.drift.value += dt * 0.00055;
    // Nights go by faster than days where the player is looking.
    const dark = this.view.focus.dot(world.sun.value) < -0.08 && this.sunSpeed > 0 ? 2.4 : 1;
    this.sunAngle += this.sunSpeed * dark * dt;
    const tilt = world.season.value * 0.34;
    world.sun.value
      .set(
        Math.cos(this.sunAngle) * Math.cos(tilt),
        Math.sin(tilt),
        Math.sin(this.sunAngle) * Math.cos(tilt),
      )
      .normalize();
    this.view.update(dt, this.reducedMotion);
    const cam = this.view.camera.position;
    this.placeSun();
    this.sky.update(cam, this.view.altitude, this.view.focus);
    this.flora.update(cam, this.view.altitude);
    this.crags.update(cam, this.view.altitude);
    this.undergrowth?.update(this.view.focus, this.view.altitude);
    this.towns.update(cam, this.view.altitude, dt);
    this.ways.update(cam, this.view.altitude, dt);
    world.lens.value +=
      (this.lensGoal - world.lens.value) * (this.reducedMotion ? 1 : 1 - Math.exp(-dt * 6));
    const eye = cam.clone().normalize();
    const horizon = Math.acos(Math.min(1, R / Math.max(R + 0.1, cam.length()))) + 0.4;
    for (const p of this.land.patches) p.mesh.visible = p.center.angleTo(eye) - p.angle < horizon;
  }

  /** Sunlight, and the part of the globe its shadows are worked out for. */
  private placeSun(): void {
    const reach = THREE.MathUtils.clamp(this.view.altitude * 0.72, 16, 92);
    const at = this.view.focus.clone().multiplyScalar(R);
    const cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - reach) > reach * 0.04) {
      cam.left = -reach;
      cam.right = reach;
      cam.top = reach;
      cam.bottom = -reach;
      cam.updateProjectionMatrix();
      this.sun.shadow.normalBias = (reach / this.sun.shadow.mapSize.x) * 3.2;
      this.sun.shadow.bias = -0.0006;
    }
    // Snap to the shadow map's own grid so edges do not swim.
    const texel = (reach * 2) / this.sun.shadow.mapSize.x;
    at.set(
      Math.round(at.x / texel) * texel,
      Math.round(at.y / texel) * texel,
      Math.round(at.z / texel) * texel,
    );
    this.sun.target.position.copy(at);
    this.sun.position.copy(at).addScaledVector(world.sun.value, 200);
  }

  resize(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    const scale = this.software && this.quality !== 'high' ? 0.6 : this.sharpness;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1.25) * scale,
    );
    this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(this.pixels.value);
    this.view.setAspect(w, h);
  }

  private readonly ray = new THREE.Raycaster();
  /** The direction of the ground under a point of the canvas, if any. */
  groundAt(x: number, y: number): THREE.Vector3 | null {
    const rect = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(
      new THREE.Vector2((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1),
      this.view.camera,
    );
    const hit = new THREE.Vector3();
    for (const r of [R + 1.2, R]) {
      if (this.ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), r), hit))
        return hit.normalize();
    }
    return null;
  }

  cellUnder(x: number, y: number): number | null {
    const dir = this.groundAt(x, y);
    return dir ? cellAt(this.planet.grid, [dir.x, dir.y, dir.z]) : null;
  }

  /** Where a point above the globe shows on screen, in CSS pixels. */
  project(dir: THREE.Vector3, lift = 1.5): { x: number; y: number; visible: boolean } {
    const p = dir.clone().multiplyScalar(R + lift);
    // In front of the limb of the planet, not merely turned towards us.
    const eye = this.view.camera.position;
    const facing = dir.dot(eye) > (R * R) / (R + lift) - 1.5;
    p.project(this.view.camera);
    return {
      x: ((p.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - p.y) / 2) * this.canvas.clientHeight,
      visible: facing && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05,
    };
  }

  dispose(): void {
    this.disposed = true;
    world.veil.value = 0;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.sky?.dispose();
    this.land?.dispose();
    this.undergrowth?.dispose();
    this.flora?.dispose();
    this.crags?.dispose();
    this.rivers?.dispose();
    this.towns?.dispose();
    this.ways?.dispose();
    this.overlay?.dispose();
    this.post?.dispose();
    // While it is still being built, `breathe` puts the renderer away.
    if (this.built) this.renderer.dispose();
  }
}
