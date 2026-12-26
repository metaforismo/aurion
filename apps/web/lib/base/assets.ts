// Materials for the close-up views. Surfaces come from photographed CC0
// textures (public/base, see LICENSES.md there); buildings are painted by
// their own shader (`masonry`).
//
// Texture coordinates are in metres divided by the tile size, so one
// texture per material serves every building whatever its size.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const BASE = '/base';

const images = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(url: string): Promise<HTMLImageElement> {
  let p = images.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`could not load ${url}`));
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}

function textureOf(source: HTMLImageElement | HTMLCanvasElement, color: boolean, anisotropy = 8): THREE.Texture {
  const tex = source instanceof HTMLCanvasElement ? new THREE.CanvasTexture(source) : new THREE.Texture(source);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export type Surface = { map: HTMLImageElement; normal: HTMLImageElement; rough: HTMLImageElement };

export async function loadSurface(name: string): Promise<Surface> {
  const [map, normal, rough] = await Promise.all([
    loadImage(`${BASE}/tex/${name}-diff.jpg`),
    loadImage(`${BASE}/tex/${name}-nor.jpg`),
    loadImage(`${BASE}/tex/${name}-rough.jpg`),
  ]);
  return { map, normal, rough };
}

/** A tiling PBR material straight from a photographed surface. */
export function surfaceMaterial(
  s: Surface,
  opts: { color?: number; normalScale?: number; roughness?: number; metalness?: number; vertexColors?: boolean } = {},
): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({
    map: textureOf(s.map, true),
    normalMap: textureOf(s.normal, false),
    roughnessMap: textureOf(s.rough, false),
    roughness: opts.roughness ?? 1,
    metalness: opts.metalness ?? 0,
    color: opts.color ?? 0xffffff,
    vertexColors: opts.vertexColors ?? false,
  });
  m.normalScale = new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1);
  m.userData.shared = true;
  return m;
}

// ---------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------

export type Sky = { environment: THREE.Texture; sun: THREE.Vector3 };

/** The light of a clear morning, photographed; the sky itself is painted (`earth-sky`). */
export async function loadEarthSky(): Promise<Sky> {
  const [env, info] = await Promise.all([
    new RGBELoader().loadAsync(`${BASE}/sky/earth.hdr`),
    fetch(`${BASE}/sky/earth.json`).then((r) => r.json() as Promise<{ sun: [number, number, number] }>),
  ]);
  env.mapping = THREE.EquirectangularReflectionMapping;
  return { environment: env, sun: new THREE.Vector3(...info.sun).normalize() };
}

/** Tiling material from a surface name, cached per renderer. */
export class SurfaceCache {
  private readonly made = new Map<string, Promise<THREE.MeshStandardNodeMaterial>>();

  get(name: string, opts: Parameters<typeof surfaceMaterial>[1] = {}): Promise<THREE.MeshStandardNodeMaterial> {
    const key = `${name}|${JSON.stringify(opts)}`;
    let p = this.made.get(key);
    if (!p) {
      p = loadSurface(name).then((s) => surfaceMaterial(s, opts));
      this.made.set(key, p);
    }
    return p;
  }
}
