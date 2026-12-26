// Close-up of a colony: the ground it stands on, its buildings, the people
// walking between them and the rovers on its roads. Built for a steady frame
// rate on modest hardware — every repeated thing is one instanced draw call,
// there are no shadow maps (soft blob shadows instead), and the figures are
// moved on the CPU, a few hundred matrices a frame.
//
// DOM/WebGL only: import dynamically from a client component.
import '../three-instancing';
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { float, mix, pass, renderOutput, smoothstep, uniform } from 'three/tsl';

import { isSoftwareRenderer } from '../globe/planet-renderer';

import { facingFromDepth, grade } from '../world/post';
import type { N } from '../world/shared';

import { loadEarthSky, SurfaceCache } from './assets';
import { releaseTreeMaterials, treeGeometry, treeMaterials } from './trees';
import { buildColonyScene, buildingKey, colonyKit, type ColonyKit, type ColonyScene } from './colony-scene';
import { COLONY_SUN, LAND, ambience, heavens, landHeight, scatterCraters } from './off-world';
import { buildCityScene, type CityAssets, type CityScene } from './city-scene';
import { HAZE, earthSky, type EarthSky } from './earth-sky';
import { night } from './night';
import { lumpy } from './geometry';

import type { BaseModel, BuildingKind } from './model';

export type BaseRendererOptions = {
  canvas: HTMLCanvasElement;
  model: BaseModel;
  forceWebGL?: boolean;
  reducedMotion?: boolean;
  /** Draw everything even without a graphics card (`?quality=high`). */
  fine?: boolean;
};

const PALETTE = {
  moon: { sky: 0x010206, fog: null as number | null },
  mars: { sky: 0xb87a52, fog: 0xc98a5e as number | null },
  earth: { sky: 0x9ccdf2, fog: 0xb9dcf5 as number | null },
} as const;

const SUN = new THREE.Vector3(-0.62, 0.5, 0.42).normalize();

/** Ground of each world: size, flat centre, relief and its photographed surface. */
const WORLD = {
  moon: { size: LAND.half * 2, flat: LAND.flat, relief: 46, surface: 'moon_dusted_03', tile: 7, light: 0xffffff, dark: 0x9fa0a8 },
  mars: { size: LAND.half * 2, flat: LAND.flat, relief: 46, surface: 'terrain_red_01', tile: 9, light: 0xffe6cc, dark: 0xa3745c },
  earth: { size: 6000, flat: 1750, relief: 130, surface: 'lawn', tile: 3.2, light: 0xdcd3a4, dark: 0x79885c },
} as const;

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------

function hash(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function valueNoise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi);
  const b = hash(xi + 1, zi);
  const c = hash(xi, zi + 1);
  const d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, z: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i += 1) {
    sum += valueNoise(x * freq, z * freq) * amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  return sum;
}

/** Height of the hills about the capital: level where the streets are. */
function heightAt(x: number, z: number, flat: number, relief: number): number {
  const rise = THREE.MathUtils.smoothstep(Math.hypot(x, z), flat, flat + 140 + relief * 2);
  const scale = 46 / relief;
  const h = (fbm(x * 0.006 * scale + 11, z * 0.006 * scale + 5) - 0.45) * relief + (fbm(x * 0.03, z * 0.03) - 0.5) * 5;
  return h * rise;
}

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------

export class BaseRenderer {
  /** The GPU device was lost while the renderer was live. */
  onDeviceLost: ((message: string) => void) | null = null;

  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGPURenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(46, 1, 0.5, 6000);
  private readonly controls: OrbitControls;
  private readonly software: boolean;
  private readonly fine: boolean;
  private post: THREE.PostProcessing | null = null;
  private readonly pixels = uniform(new THREE.Vector2(1, 1));
  private readonly reducedMotion: boolean;
  private readonly body: BaseModel['body'];
  /** Everything that is rebuilt when the base changes. */
  private base = new THREE.Group();
  private clock = 0;
  /** Buildings that can be picked, with what they are. */
  private pickables: { mesh: THREE.Mesh; kind: BuildingKind }[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly dummy = new THREE.Object3D();
  /** The capital, when this view is of Earth. */
  private city: CityScene | null = null;
  /** The colony, on the Moon or Mars. */
  private colony: ColonyScene | null = null;
  private sky: THREE.Group | null = null;
  /** The sky over the capital. */
  private air: EarthSky | null = null;
  private readonly surfaces = new SurfaceCache();
  private readonly sun: THREE.DirectionalLight;
  private readonly initialModel: BaseModel;
  /** Bumped on every model change, so a slow rebuild never lands over a newer one. */
  private version = 0;
  private raf = 0;
  private last = 0;
  private disposed = false;
  private started = false;
  private readonly onVisibility = () => {
    if (document.hidden) cancelAnimationFrame(this.raf);
    else if (this.started && !this.disposed) this.raf = requestAnimationFrame(this.frame);
  };

  constructor(opts: BaseRendererOptions) {
    this.canvas = opts.canvas;
    this.body = opts.model.body;
    this.software = isSoftwareRenderer();
    this.fine = opts.fine === true;
    this.reducedMotion = opts.reducedMotion ?? false;
    this.renderer = new THREE.WebGPURenderer({
      canvas: opts.canvas,
      antialias: !this.software || this.fine,
      forceWebGL: opts.forceWebGL === true,
    });
    this.renderer.onDeviceLost = (info) => {
      if (!this.disposed) this.onDeviceLost?.(String(info?.message ?? 'device lost'));
    };
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = this.body === 'moon' ? 1.05 : this.body === 'mars' ? 1.1 : 0.84;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const palette = PALETTE[this.body];
    this.scene.background = new THREE.Color(palette.sky);
    if (palette.fog !== null) {
      this.scene.fog = this.body === 'earth' ? new THREE.Fog(palette.fog, 1700, 6400) : new THREE.Fog(palette.fog, 260, 2900);
    }
    this.initialModel = opts.model;

    // Real shadows; the sun is placed once the sky is known.
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun = new THREE.DirectionalLight(
      this.body === 'mars' ? 0xffd9b0 : this.body === 'earth' ? 0xfff2de : 0xfff6ea,
      this.body === 'moon' ? 4 : this.body === 'earth' ? 3 : 3.6,
    );
    this.sun.castShadow = true;
    this.sun.shadow.autoUpdate = false;
    const reach = this.body === 'earth' ? 760 : 280;
    const sh = this.sun.shadow;
    sh.mapSize.set(this.software && !this.fine ? 1024 : 4096, this.software && !this.fine ? 1024 : 4096);
    sh.camera.left = -reach;
    sh.camera.right = reach;
    sh.camera.top = reach;
    sh.camera.bottom = -reach;
    sh.camera.near = 10;
    sh.camera.far = 4000;
    sh.bias = -0.0004;
    sh.normalBias = this.body === 'earth' ? 0.6 : 0.2;
    this.setSun(this.body === 'earth' ? SUN : COLONY_SUN[this.body]);
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    // Fill light: on the Moon it is the glare bouncing off the regolith, on
    // Mars the dusty sky; on Earth the sky itself lights the city (below).
    this.fill =
      this.body === 'mars'
        ? new THREE.HemisphereLight(0xe8b48c, 0x8a4a30, 0.35)
        : this.body === 'earth'
          ? new THREE.HemisphereLight(0xcfe6ff, 0x5a6a48, 0.35)
          : new THREE.HemisphereLight(0x6f8fd0, 0x7c7468, 0.45);
    this.scene.add(this.fill);
    this.scene.add(this.base);

    this.controls = new OrbitControls(this.camera, opts.canvas);
    this.placeCamera();
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 4;
    // Scroll towards what is under the pointer, so you can dive at a building
    // or a road instead of always at the hub.
    this.controls.zoomToCursor = true;
    this.controls.maxDistance = this.body === 'earth' ? 1700 : 760;
    // Never under the ground, never quite flat on it.
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.zoomSpeed = 1.1;
    this.controls.rotateSpeed = 0.6;
    this.controls.panSpeed = 0.8;
    this.controls.screenSpacePanning = false;
    this.controls.update();
  }

  async init(): Promise<'webgpu' | 'webgl2'> {
    await this.renderer.init();
    await this.buildWorld();
    await this.applyModel(this.initialModel);
    this.resize();
    if (!this.software || this.fine) this.buildPost();
    // Build the shaders before the first frame, off the main thread where the
    // browser can: the view opens already smooth instead of freezing once.
    // The sky and its light are converted by drawing, which compiling does not
    // do: left to it they would come out black. One small frame settles them.
    const warm = new THREE.Scene();
    warm.background = this.scene.background;
    warm.environment = this.scene.environment;
    const probe = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardNodeMaterial());
    probe.frustumCulled = false;
    warm.add(probe);
    await this.renderer.renderAsync(warm, this.camera);
    probe.geometry.dispose();
    probe.material.dispose();
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
    const backend = (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2';
    return backend;
  }

  private readonly sunDir = new THREE.Vector3(0, 1, 0);
  /** Colony materials (Moon and Mars), made with the world. */
  private colonyMats: ColonyKit | null = null;
  private shadowReach = 0;
  private shadowAge = 0;
  /** Textures and materials the capital keeps between rebuilds. */
  private readonly cityAssets: CityAssets = { surfaces: this.surfaces, facades: new Map(), town: null };

  // Night: 0 at midday, 1 after dark; `nightGoal` is where it is heading.
  private nightNow = 0;
  private nightGoal = 0;
  private readonly daySun = new THREE.Vector3(0, 1, 0);
  private fill: THREE.HemisphereLight | null = null;
  private stars: THREE.Points | null = null;
  /** Colour the distance fades to: the sky's own horizon. */
  private readonly haze = new THREE.Color();

  /** Let dusk fall over the capital, or the day break. */
  setNight(on: boolean): void {
    if (this.body !== 'earth') return;
    this.nightGoal = on ? 1 : 0;
    if (this.reducedMotion) {
      this.nightNow = this.nightGoal;
      this.applyNight();
    }
  }

  /** Sun, sky, haze and every lit window for the current time of day. */
  private applyNight(): void {
    const n = this.nightNow;
    const dusk = Math.min(1, n * 2); // the sun going down
    const dark = Math.max(0, n * 2 - 1); // the moon coming up
    const warm = 1 - Math.abs(n - 0.42) / 0.42;
    night.value = THREE.MathUtils.smoothstep(n, 0.3, 0.85);
    if (dark === 0) {
      const flat = Math.max(0.05, this.daySun.y * (1 - dusk));
      this.setSun(new THREE.Vector3(this.daySun.x, flat, this.daySun.z));
      this.sun.color.set(0xfff2de).lerp(new THREE.Color(0xff8a3c), dusk);
      this.sun.intensity = 3 * (1 - dusk ** 3);
    } else {
      this.setSun(new THREE.Vector3(-0.5, 0.75, 0.42));
      this.sun.color.set(0x9db6ff);
      this.sun.intensity = 0.5 * dark;
    }
    if (this.air) {
      this.air.sun.value.copy(dark === 0 ? this.sunDir : this.daySun);
      this.air.gold.value = Math.max(0, warm);
    }
    const ambient = THREE.MathUtils.lerp(1, 0.07, night.value);
    if (ambient !== this.scene.environmentIntensity) {
      this.scene.environmentIntensity = ambient;
      // The renderer refreshes an object's uniforms only when it sees its
      // material change, and the scene's ambient level is not on its list:
      // without a nudge most of the city would stay lit as by day. This
      // property is on the list and otherwise unused (no material has a map
      // of its own surroundings).
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && 'envMapIntensity' in m) m.envMapIntensity = ambient;
      });
    }
    if (this.fill) {
      this.fill.intensity = THREE.MathUtils.lerp(0.12, 0.5, night.value);
      this.fill.color.set(0xcfe6ff).lerp(new THREE.Color(0x34509a), night.value);
      this.fill.groundColor.set(0x5a6a48).lerp(new THREE.Color(0x141a24), night.value);
    }
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) fog.color.copy(this.haze).lerp(new THREE.Color(0xe0a070), Math.max(0, warm) * 0.7).lerp(new THREE.Color(0x070d18), night.value);
    if (this.stars) {
      this.stars.visible = night.value > 0.3;
      (this.stars.material as THREE.PointsNodeMaterial).opacity = THREE.MathUtils.smoothstep(night.value, 0.3, 1);
    }
    this.sun.shadow.needsUpdate = true;
  }

  private setSun(dir: THREE.Vector3): void {
    this.sunDir.copy(dir).normalize();
    this.followSun();
  }

  /**
   * Keep the shadow map over what the camera looks at, sized to the view:
   * crisp shadows up close, the whole city from afar.
   */
  private followSun(): void {
    const target = this.controls?.target ?? new THREE.Vector3();
    const distance = this.camera.position.distanceTo(target);
    const base = this.body === 'earth' ? 760 : 280;
    const reach = THREE.MathUtils.clamp(Math.round((distance * 1.1) / 40) * 40, 120, this.body === 'earth' ? 1400 : 420);
    const centre = this.body === 'earth' ? target : new THREE.Vector3();
    // In steps, so edges do not crawl while the view glides.
    const grid = this.body === 'earth' ? reach / 16 : 1;
    this.sun.target.position.set(Math.round(centre.x / grid) * grid, 0, Math.round(centre.z / grid) * grid);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 1800);
    const r = this.body === 'earth' ? reach : base;
    if (r !== this.shadowReach) {
      this.shadowReach = r;
      const cam = this.sun.shadow.camera;
      cam.left = -r;
      cam.right = r;
      cam.top = r;
      cam.bottom = -r;
      cam.updateProjectionMatrix();
      // Coarser texels need more bias, or broad surfaces shadow themselves.
      const texel = (2 * r) / this.sun.shadow.mapSize.x;
      this.sun.shadow.normalBias = Math.max(0.2, texel * 1.4);
      this.sun.shadow.bias = -0.0002 - texel * 0.00004;
      this.sun.shadow.needsUpdate = true;
    }
    // From afar only cars and cranes move, a pixel at a time: their shadows
    // can be a few frames old. It halves the cost of the overview.
    this.shadowAge += 1;
    const every = distance > 500 ? 5 : distance > 220 ? 3 : 1;
    if (this.shadowAge >= every || !this.sun.target.position.equals(this.shadowAt)) {
      this.shadowAge = 0;
      this.shadowAt.copy(this.sun.target.position);
      this.sun.shadow.needsUpdate = true;
    }
  }
  private readonly shadowAt = new THREE.Vector3();

  /** How far along the national works being built are (capital only). */
  setWorkProgress(progress: Record<string, number>): void {
    this.city?.works.setProgress(progress);
  }

  /** Fly to a national work in the capital; false if it is not there. */
  focusWork(id: string): boolean {
    const spot = this.city?.works.focus(id);
    if (!spot) return false;
    this.lookAt(spot.x, spot.z, Math.max(140, spot.r * 1.1));
    return true;
  }

  private placeCamera(): void {
    if (this.body === 'earth') {
      this.controls.target.set(0, 8, 30);
      this.camera.position.set(430, 290, 620);
    } else {
      this.controls.target.set(0, 8, 0);
      this.camera.position.set(172, 82, 236);
    }
  }

  /** Ground, sky and light: everything that does not change with the game. */
  private async buildWorld(): Promise<void> {
    if (this.body === 'earth') {
      const sky = await loadEarthSky();
      this.scene.environment = sky.environment;
      this.haze.copy(HAZE);
      this.air = earthSky(this.software && !this.fine);
      this.air.sun.value.copy(sky.sun);
      this.scene.add(this.air.dome);
      (this.scene.fog as THREE.Fog).color.copy(this.haze);
      this.daySun.copy(sky.sun);
      this.setSun(sky.sun);
      night.value = 0;
    } else {
      this.scene.environment = ambience(this.body);
      this.scene.environmentIntensity = this.body === 'moon' ? 0.55 : 0.8;
      this.colonyMats = colonyKit(this.body);
    }
    await this.buildTerrain();
    this.buildSky();
  }

  /** Shade in the corners, a glow about the lights, and the same last touch
   *  as the living world's. */
  private buildPost(): void {
    const post = new THREE.PostProcessing(this.renderer);
    const scenePass = pass(this.scene, this.camera);
    const color = scenePass.getTextureNode('output');
    const depth = scenePass.getTextureNode('depth');
    const shade = ao(depth, facingFromDepth(depth, this.camera, this.pixels as unknown as N) as never, this.camera);
    shade.resolutionScale = 0.5;
    shade.radius.value = 2.2;
    shade.thickness.value = 3;
    shade.scale.value = 1.2;
    const near = smoothstep(300, 110, scenePass.getViewZNode().negate());
    const lit = color.rgb.mul(mix(float(1), shade.getTextureNode().r, near.mul(0.75)));
    const graded = renderOutput(lit.add(bloom(color, this.body === 'earth' ? 0.12 : 0.2, 0.45, 1).rgb)).rgb;
    post.outputColorTransform = false;
    post.outputNode = grade(graded as unknown as N);
    this.post = post;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    document.addEventListener('visibilitychange', this.onVisibility);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Share of the full resolution drawn at, lowered on machines that struggle. */
  private quality = 1;
  private paced = { frames: 0, ms: 0, before: 0, settled: false };

  /**
   * Watch the frame rate and trade sharpness for smoothness. It only ever
   * steps down, and steps back and leaves it there if drawing fewer pixels
   * made no difference (a 30 Hz screen, a busy CPU).
   */
  private tuneResolution(elapsed: number): void {
    // Software rendering has its own fixed scale; a stall is not a slow frame.
    const p = this.paced;
    if (this.software || p.settled || elapsed > 250) return;
    p.frames += 1;
    p.ms += elapsed;
    if (p.frames < 60) return;
    const mean = p.ms / p.frames;
    p.frames = 0;
    p.ms = 0;
    if (p.before > 0 && mean > p.before * 0.92) {
      this.quality = Math.min(1, this.quality + 0.15);
      p.settled = true;
    } else if (mean > 26 && this.quality > 0.6) {
      this.quality -= 0.15;
      p.before = mean;
    } else {
      p.before = 0;
      return;
    }
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    const scale = this.fine ? 1 : this.software ? 0.5 : this.quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * scale);
    this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(this.pixels.value);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Move the camera in or out by a factor (toolbar buttons). */
  zoomBy(factor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(this.controls.target).add(offset.setLength(distance));
  }

  /** Look at a spot on the ground from close by (used to land next to a building). */
  lookAt(x: number, z: number, distance = 28): void {
    const offset = this.camera.position.clone().sub(this.controls.target).setLength(distance);
    this.controls.target.set(x, 1.5, z);
    this.camera.position.copy(this.controls.target).add(offset);
  }

  /** What kind of building is under a point of the canvas (CSS pixels), if any. */
  pickAt(x: number, y: number): BuildingKind | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.city) {
      const hit = this.raycaster.intersectObject(this.city.group, true)[0];
      return hit ? ((this.city.nameAt(hit.point.x, hit.point.z) as BuildingKind | null) ?? null) : null;
    }
    let best: { kind: BuildingKind; distance: number } | null = null;
    for (const p of this.pickables) {
      const hit = this.raycaster.intersectObject(p.mesh, false)[0];
      if (hit && (!best || hit.distance < best.distance)) best = { kind: p.kind, distance: hit.distance };
    }
    return best?.kind ?? null;
  }

  /** Back to the overview of the whole base. */
  resetView(): void {
    this.placeCamera();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.controls.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
    this.post?.dispose();
    this.renderer.dispose();
    releaseTreeMaterials();
  }

  // ---- Scene -------------------------------------------------------------

  private async buildTerrain(): Promise<void> {
    const world = WORLD[this.body];
    const off = this.body === 'earth' ? null : this.body;
    const craters = off ? scatterCraters(off) : [];
    const height = (x: number, z: number) =>
      off ? landHeight(off, x, z, craters) : heightAt(x, z, world.flat, world.relief);
    const segments = this.software && !this.fine ? (off ? 180 : 110) : off ? 420 : 260;
    const geo = new THREE.PlaneGeometry(world.size, world.size, segments, segments).rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    const colors = new Float32Array(pos.count * 3);
    const light = new THREE.Color(world.light);
    const dark = new THREE.Color(world.dark);
    const c = new THREE.Color();
    // The photographs were taken under a duller sky than these.
    const gain = off === 'mars' ? 1.75 : off === 'moon' ? 1.45 : 1;
    for (let i = 0; i < pos.count; i += 1) {
      if (off) {
        // The mesh is close-knit under the colony and wide on the horizon.
        const spread = (v: number) => {
          const u = v / (world.size / 2);
          return (u * 0.16 + Math.sign(u) * Math.abs(u) ** 2.1 * 0.84) * (world.size / 2);
        };
        pos.setX(i, spread(pos.getX(i)));
        pos.setZ(i, spread(pos.getZ(i)));
      }
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, height(x, z) - (off ? 0 : 0.06));
      // The photographed surface tiles at its real size; broad patches of
      // lighter and darker ground break up the repetition.
      uv.setXY(i, x / world.tile, -z / world.tile);
      const shade = fbm(x * 0.006 + 40, z * 0.006 + 9) * 0.8 + fbm(x * 0.05, z * 0.05) * 0.2;
      c.copy(dark).lerp(light, THREE.MathUtils.clamp((shade - 0.25) * 1.8, 0, 1)).multiplyScalar(gain);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = await this.surfaces.get(world.surface, { normalScale: this.body === 'earth' ? 0.8 : 1.3, vertexColors: true });
    // Everything laid on the ground must win over it, however far away.
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = 1;
    mat.polygonOffsetUnits = 8;
    const ground = new THREE.Mesh(geo, mat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    if (this.body === 'earth') {
      // Woods on the hills around the city: mixed conifers and broadleaves.
      const foliage = treeMaterials(this.software);
      const kinds = [treeGeometry('conifer', 3), treeGeometry('conifer', 4), treeGeometry('broad', 5), treeGeometry('broad', 6)];
      const n = this.software ? 1200 : 4800;
      const per = Math.ceil(n / kinds.length);
      const meshes = kinds.flatMap((g) => {
        const parts = [
          new THREE.InstancedMesh(g.trunk, foliage.bark, per),
          new THREE.InstancedMesh(g.crown, g.foliage === 'needles' ? foliage.needles : foliage.leaves, per),
          ...(g.core ? [new THREE.InstancedMesh(g.core, foliage.mass, per)] : []),
        ];
        return [parts];
      });
      const placed = kinds.map(() => 0);
      for (let i = 0; i < n * 4 && placed.some((p) => p < per); i += 1) {
        const angle = hash(i, 61) * Math.PI * 2;
        const dist = world.flat + 40 + hash(i, 62) ** 0.8 * (world.size / 2 - world.flat - 200);
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        // Woods grow in patches, not evenly; conifers higher up.
        const patch = fbm(x * 0.004 + 3, z * 0.004 + 7);
        if (patch < 0.47) continue;
        const k = (fbm(x * 0.01 + 11, z * 0.01) > 0.5 ? 0 : 2) + (i % 2);
        if (placed[k]! >= per) continue;
        this.dummy.position.set(x, height(x, z) - 0.3, z);
        this.dummy.rotation.set(0, hash(i, 63) * 6.28, 0);
        this.dummy.scale.setScalar(0.85 + hash(i, 64) * 0.7);
        this.dummy.updateMatrix();
        for (const m of meshes[k]!) m.setMatrixAt(placed[k]!, this.dummy.matrix);
        placed[k]! += 1;
      }
      meshes.forEach((parts, k) => {
        for (const m of parts) {
          m.count = placed[k]!;
          m.instanceMatrix.needsUpdate = true;
          m.castShadow = true;
          m.receiveShadow = true;
          this.scene.add(m);
        }
      });
    } else {
      // Rocks strewn over the plain, in the ground's own material.
      const rockMat = await this.surfaces.get(world.surface, { normalScale: 1.6, color: this.body === 'moon' ? 0x9a9a9e : 0x9a6a50 });
      const shapes = [0, 1, 2].map((k) => lumpy(new THREE.IcosahedronGeometry(1, 2), 0.55, k * 31).scale(1, 0.55 + k * 0.12, 1.1));
      const per = this.software ? 260 : 900;
      for (const [k, shape] of shapes.entries()) {
        const rocks = new THREE.InstancedMesh(shape, rockMat, per);
        for (let i = 0; i < per; i += 1) {
          const angle = hash(i + k * 1000, 71) * Math.PI * 2;
          const dist = 30 + hash(i + k * 1000, 72) ** 1.4 * 900;
          const x = Math.cos(angle) * dist;
          const z = Math.sin(angle) * dist;
          // Big boulders only away from the base; pebbles everywhere.
          const big = dist > 220 ? 0.7 + hash(i, k) ** 4 * 11 : 0.15 + hash(i, k) * 0.35;
          this.dummy.position.set(x, height(x, z) - big * 0.25, z);
          this.dummy.rotation.set(hash(i, 5) * 0.4, hash(i, 6) * 6.28, hash(i, 8) * 0.4);
          this.dummy.scale.setScalar(big);
          this.dummy.updateMatrix();
          rocks.setMatrixAt(i, this.dummy.matrix);
        }
        rocks.instanceMatrix.needsUpdate = true;
        rocks.castShadow = true;
        rocks.receiveShadow = true;
        this.scene.add(rocks);
      }
    }
  }

  private buildSky(): void {
    if (this.body !== 'earth') {
      this.sky = heavens(this.body, this.software);
      this.scene.add(this.sky);
      return;
    }
    // Stars, which come out after dark.
    const n = this.software ? 500 : 1600;
    const positions = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const a = hash(i, 1) * Math.PI * 2;
      const e = Math.asin(hash(i, 2));
      positions[i * 3] = Math.cos(a) * Math.cos(e) * 3200;
      positions[i * 3 + 1] = Math.sin(e) * 3200 + 20;
      positions[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 3200;
    }
    const stars = new THREE.BufferGeometry();
    stars.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const field = new THREE.Points(stars, new THREE.PointsNodeMaterial({ color: 0xffffff, sizeAttenuation: false, transparent: true, fog: false }));
    this.scene.add(field);
    field.visible = false;
    this.stars = field;
  }

  /** Rebuild the base from a (new) model. The ground and the sky stay. */
  setModel(model: BaseModel): void {
    void this.applyModel(model);
  }

  private async applyModel(model: BaseModel): Promise<void> {
    const version = (this.version += 1);
    if (model.city) {
      const city = await buildCityScene(model.city, { software: this.software && !this.fine, seed: 7, assets: this.cityAssets });
      if (version !== this.version || this.disposed) return;
      this.clearBase();
      this.city = city;
      this.base.add(city.group);
      this.solids = city.solids;
      city.works.setProgress(model.workProgress ?? {});
      return;
    }
    this.clearBase();
    this.buildColony(model);
  }

  private clearBase(): void {
    this.city = null;
    this.colony = null;
    for (const child of [...this.base.children]) {
      this.base.remove(child);
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh as Partial<THREE.InstancedMesh>).dispose?.();
        // Photographed and composed materials live on for the next build;
        // the rest go, or every new building would leave its textures behind.
        for (const m of [mesh.material ?? []].flat() as THREE.MeshStandardMaterial[]) {
          if (m.userData.shared) continue;
          m.map?.dispose();
          m.dispose();
        }
      });
    }
  }

  /** What stood here before this model, so that what is new can rise. */
  private standing: ReadonlySet<string> | null = null;

  private buildColony(model: BaseModel): void {
    const kit = this.colonyMats;
    if (!kit) return;
    this.colony = buildColonyScene(model, {
      kit,
      software: this.software,
      reducedMotion: this.reducedMotion,
      standing: this.standing,
    });
    this.standing = new Set(model.buildings.map(buildingKey));
    this.base.add(this.colony.group);
    this.pickables = this.colony.pickables;
    this.solids = this.colony.solids;
  }

  // ---- Loop --------------------------------------------------------------

  private animate(dt: number): void {
    const step = this.reducedMotion ? 0 : dt;
    this.clock += step;
    this.city?.update(step, this.clock, this.camera.position.distanceTo(this.controls.target));
    this.colony?.update(step, this.clock);
    // The sky has no distance: it goes where the eye goes.
    if (this.air) {
      this.air.dome.position.set(this.camera.position.x, 0, this.camera.position.z);
      this.air.time.value = this.clock;
    }
    if (this.sky) this.sky.position.set(this.camera.position.x, 0, this.camera.position.z);
  }

  /** Solid footprints: where the camera may not be. */
  private solids: { x: number; z: number; r: number; h: number }[] = [];

  /** Lift the camera over any building it has wandered into, and off the ground. */
  private keepOutOfBuildings(): void {
    const p = this.camera.position;
    let floor = 1.6;
    for (const s of this.solids) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < s.r + 1.5) floor = Math.max(floor, s.h + 2);
    }
    if (p.y < floor) p.y = floor;

    // Push the near plane out as far as nothing is in front of it. Depth
    // precision goes with it: at a fixed half metre, roads a few centimetres
    // above the ground flicker or vanish when seen from high up.
    let clear = Math.max(0.6, p.y - (this.city ? 18 : 8));
    for (const s of this.solids) {
      const side = Math.max(0, Math.hypot(p.x - s.x, p.z - s.z) - s.r);
      clear = Math.min(clear, Math.max(0.6, Math.hypot(side, Math.max(0, p.y - s.h))));
    }
    const near = THREE.MathUtils.clamp(clear * 0.5, 0.3, 60);
    if (Math.abs(near - this.camera.near) > this.camera.near * 0.08) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
  }

  /** How long the last frame kept the machine busy (software rendering only). */
  private frameCost = 0;

  private readonly frame = (time: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const elapsed = time - this.last;
    if (this.software) {
      // Without a GPU a frame can take most of a second, and drawing them
      // back to back leaves no room for clicks. The first callback after a
      // frame tells what it cost; rest at least as long before the next.
      if (this.frameCost === 0) this.frameCost = Math.min(elapsed, 1200);
      if (elapsed < Math.max(48, this.frameCost * 2)) return;
      this.frameCost = 0;
    }
    this.last = time;
    if (this.nightNow !== this.nightGoal) {
      // By the clock, not by the frame: dusk takes four seconds everywhere.
      const step = Math.min(1, elapsed / 1000) / 4;
      this.nightNow = THREE.MathUtils.clamp(this.nightNow + Math.sign(this.nightGoal - this.nightNow) * step, 0, 1);
      if (Math.abs(this.nightNow - this.nightGoal) < step) this.nightNow = this.nightGoal;
      this.applyNight();
    }
    this.tuneResolution(elapsed);
    this.animate(Math.min(0.1, elapsed / 1000));
    this.controls.update();
    this.keepOutOfBuildings();
    this.followSun();
    if (this.post) this.post.render();
    else this.renderer.render(this.scene, this.camera);
  };
}
