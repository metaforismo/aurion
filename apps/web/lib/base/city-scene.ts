// Builds the capital in 3D from its layout: buildings with composed facades,
// roofs and parapets, houses with tiled pitched roofs, streets with lane
// markings and crossings, sidewalks, street lamps, trees, parked and moving
// cars, people on the sidewalks, parks, and the Earth megaprojects.
//
// Everything static is merged by material (a few dozen draw calls for the
// whole city); everything repeated and small is instanced. Cars and people
// are moved on the CPU, a few hundred matrices a frame.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { FACADES, makeFacade, SurfaceCache, type Facade } from './assets';
import { raise, type Site } from './capital';
import { BLOCK, PITCH, ROAD, SIDEWALK, lotAt, rand, type CityLayout, type Lot } from './city';
import { Batch, hash, tint } from './geometry';
import { Masonry, lookOf, masonryMaterial } from './masonry';
import { treeGeometry, treeMaterials, type TreeKind } from './trees';
import { buildWorksLayer, type WorksLayer } from './works-scene';
import { buildTraffic } from './traffic';
import { buildCrowd } from './crowd';
import { buildCountryside } from './countryside';
import { bulbMaterial, lampPoolMaterial } from './night';

export type CityScene = {
  group: THREE.Group;
  /** Advance cars, people, cranes and steam; `distance` is how far the camera stands back. */
  update(dt: number, time: number, distance: number): void;
  /** What stands at a point on the ground (for tap-to-name). */
  nameAt(x: number, z: number): string | null;
  /** Footprints the camera must stay above. */
  solids: { x: number; z: number; r: number; h: number }[];
  /** National works: progress of the ones being built, and where each stands. */
  works: Pick<WorksLayer, 'setProgress' | 'focus'>;
};

const SURFACE_TILE = 2.4;


/** Kind of lot → building name key in `cosmos.base.name`. */
const NAME_OF: Record<Lot['kind'], string> = {
  capitol: 'capitol',
  tower: 'skyscraper',
  office: 'office',
  apartment: 'apartment',
  house: 'house',
  factory: 'factory',
  warehouse: 'warehouse',
  lab: 'lab',
  barracks: 'barracks',
  arcology: 'arcology',
  datacenter: 'datacenter',
  site: 'site',
};

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

function lampGeometry(): { pole: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const pole = mergeGeometries(
    [
      new THREE.CylinderGeometry(0.09, 0.13, 8, 8).translate(0, 4, 0),
      new THREE.CylinderGeometry(0.24, 0.28, 0.5, 8).translate(0, 0.25, 0),
      new THREE.BoxGeometry(2, 0.1, 0.1).translate(1, 7.85, 0),
      new THREE.BoxGeometry(0.7, 0.16, 0.34).translate(2, 7.78, 0),
    ].map((g) => tint(g, 0x3b3f45)),
    false,
  )!;
  const head = new THREE.BoxGeometry(0.52, 0.04, 0.24).translate(2, 7.68, 0);
  return { pole, head };
}



function latticeTower(height: number, base: number, top: number, color: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const legs: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const [sx, sz] of legs) {
    const leg = new THREE.CylinderGeometry(0.12, 0.18, Math.hypot(height, base - top), 5);
    const tilt = Math.atan2(base - top, height);
    leg.rotateZ(sx * tilt);
    leg.rotateX(-sz * tilt);
    leg.translate((sx * (base + top)) / 2, height / 2, (sz * (base + top)) / 2);
    parts.push(leg);
  }
  const levels = Math.round(height / 6);
  for (let k = 1; k <= levels; k += 1) {
    const y = (k / levels) * height;
    const half = base + (top - base) * (k / levels);
    for (const [ax, az, w, d] of [[0, half, half * 2, 0.12], [0, -half, half * 2, 0.12], [half, 0, 0.12, half * 2], [-half, 0, 0.12, half * 2]] as const) {
      parts.push(new THREE.BoxGeometry(w, 0.12, d).translate(ax, y, az));
    }
    // Diagonal braces on two faces.
    const prev = base + (top - base) * ((k - 1) / levels);
    const len = Math.hypot(height / levels, half + prev);
    const br = new THREE.BoxGeometry(0.09, len, 0.09).rotateZ(Math.atan2(half + prev, height / levels)).translate(0, y - height / levels / 2, half);
    parts.push(br, br.clone().translate(0, 0, -2 * half));
  }
  return tint(mergeGeometries(parts, false)!, color);
}

export function solarTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1b2a4a';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      const grad = g.createLinearGradient(0, y * 32, 0, y * 32 + 30);
      grad.addColorStop(0, '#2c4778');
      grad.addColorStop(1, '#16264a');
      g.fillStyle = grad;
      g.fillRect(x * 64 + 2, y * 32 + 2, 60, 28);
    }
  }
  g.strokeStyle = 'rgba(200,210,230,0.35)';
  g.lineWidth = 1;
  for (let x = 0; x <= 256; x += 16) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------


/** Textured materials that outlive one city: a rebuild reuses them all. */
export type CityAssets = { surfaces: SurfaceCache; facades: Map<string, Facade>; town: THREE.Material | null };

export async function buildCityScene(layout: CityLayout, opts: { software: boolean; seed: number; assets: CityAssets }): Promise<CityScene> {
  const group = new THREE.Group();
  const { surfaces, facades } = opts.assets;
  const look = lookOf(layout.seed);
  opts.assets.town ??= masonryMaterial(look);
  const solids: CityScene['solids'] = [];

  // Photographed facades, for the farms and the national works.
  const styles = new Set<string>(['house_plaster', 'warehouse']);
  await Promise.all(
    [...styles].map(async (s, k) => {
      if (!facades.has(s)) facades.set(s, await makeFacade(FACADES[s]!, opts.seed + k * 17, opts.software ? 512 : 1024));
    }),
  );
  const [asphalt, pavement, plaza, grass, roofGravel, roofTiles, concrete, sandstone, gravelYard] = await Promise.all([
    surfaces.get('asphalt_02', { normalScale: 0.6 }),
    surfaces.get('concrete_pavement'),
    surfaces.get('herringbone_pavement'),
    surfaces.get('lawn', { color: 0xbcc49a }),
    surfaces.get('tarred_gravel', { color: 0x9a9894 }),
    surfaces.get('clay_roof_tiles_02'),
    surfaces.get('rough_concrete', { color: 0xc8c4bc }),
    surfaces.get('white_sandstone_blocks_02'),
    surfaces.get('rough_concrete', { color: 0x8f8b84 }),
  ]);

  // One batch per material.
  const batches = new Map<THREE.Material, Batch>();
  const batch = (m: THREE.Material) => {
    let b = batches.get(m);
    if (!b) {
      b = new Batch();
      batches.set(m, b);
    }
    return b;
  };
  const paint = new THREE.MeshStandardNodeMaterial({ color: 0xeeeeea, roughness: 0.7 });
  const metal = new THREE.MeshStandardNodeMaterial({ color: 0x9aa0a6, roughness: 0.45, metalness: 0.7 });
  const darkMetal = new THREE.MeshStandardNodeMaterial({ color: 0x3a3e44, roughness: 0.5, metalness: 0.6 });
  const water = new THREE.MeshStandardNodeMaterial({ color: 0x3f6f86, roughness: 0.05, metalness: 0.2 });
  const copper = new THREE.MeshStandardNodeMaterial({ color: 0x6aa594, roughness: 0.5, metalness: 0.55 });
  const whitePanel = new THREE.MeshStandardNodeMaterial({ color: 0xeef0f2, roughness: 0.5, metalness: 0.05 });
  const redSteel = new THREE.MeshStandardNodeMaterial({ color: 0xb23a2c, roughness: 0.55, metalness: 0.5 });
  const solar = new THREE.MeshStandardNodeMaterial({ map: solarTexture(), roughness: 0.22, metalness: 0.55 });
  const glassDome = new THREE.MeshStandardNodeMaterial({ color: 0xa9cad6, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.55 });

  // ---- Ground: block slabs, inner surfaces, roads ------------------------
  const slabH = 0.16;
  for (const b of layout.blocks) {
    // The sidewalk ring and kerb.
    batch(pavement).walls(b.x, b.z, BLOCK, BLOCK, 0, slabH, SURFACE_TILE, SURFACE_TILE);
    batch(pavement).flat(b.x, b.z, BLOCK, BLOCK, slabH, SURFACE_TILE);
    const inner = BLOCK - 2 * SIDEWALK;
    const y = slabH + 0.01;
    if (b.zone === 'residential' || b.zone === 'park' || b.zone === 'campus') {
      batch(grass).flat(b.x, b.z, inner, inner, y, 3.2);
    } else if (b.zone === 'core' || b.zone === 'civic') {
      batch(plaza).flat(b.x, b.z, inner, inner, y, SURFACE_TILE);
    } else if (b.zone === 'industrial') {
      batch(gravelYard).flat(b.x, b.z, inner, inner, y, SURFACE_TILE);
    } else if (b.zone === 'military') {
      batch(asphalt).flat(b.x, b.z, inner, inner, y, 7);
    }
    if (b.zone === 'park') {
      // Paths crossing the park and a pond in the middle.
      batch(plaza).flat(b.x, b.z, 4, inner, y + 0.01, SURFACE_TILE);
      batch(plaza).flat(b.x, b.z, inner, 4, y + 0.01, SURFACE_TILE);
      batch(concrete).cylinder(b.x + 16, b.z - 16, 9, y, y + 0.5, SURFACE_TILE, SURFACE_TILE, 28);
      batch(water).disc(b.x + 16, b.z - 16, 8.8, y + 0.38, 10, 28);
    }
    if (b.zone === 'core') {
      // Fountain in front of the seat of government, lawns either side.
      batch(sandstone).cylinder(b.x, b.z + 20, 7, y, y + 0.7, SURFACE_TILE, SURFACE_TILE, 32);
      batch(water).disc(b.x, b.z + 20, 6.7, y + 0.55, 10, 32);
      batch(sandstone).cylinder(b.x, b.z + 20, 0.9, y, y + 2.6, SURFACE_TILE, SURFACE_TILE, 12);
      for (const sx of [-1, 1]) batch(grass).flat(b.x + sx * 22, b.z + 20, 16, 18, y + 0.02, 3.2);
    }
    if (b.zone === 'residential') {
      // Driveways in front of houses.
      for (const lot of layout.lots) {
        if (lot.kind !== 'house' || Math.abs(lot.x - b.x) > BLOCK / 2 || Math.abs(lot.z - b.z) > BLOCK / 2) continue;
        const front = lot.z < b.z ? -1 : 1;
        batch(concrete).flat(lot.x + lot.w / 2 - 1.4, lot.z + front * (lot.d / 2 + 3), 3, 6, y + 0.02, SURFACE_TILE);
      }
    }
  }
  for (const r of layout.roads) {
    const len = r.to - r.from;
    const mid = (r.from + r.to) / 2;
    if (r.axis === 'x') batch(asphalt).flat(mid, r.at, len + r.width, r.width, 0.02, 7);
    else batch(asphalt).flat(r.at, mid, r.width, len + r.width, 0.02, 7);
  }
  // Lane markings and zebra crossings.
  const marks = batch(paint);
  const crossings = new Set<string>();
  for (const r of layout.roads) {
    const along = (s: number, across: number, w: number, d: number) =>
      r.axis === 'x' ? marks.flat(s, r.at + across, w, d, 0.035, 1) : marks.flat(r.at + across, s, d, w, 0.035, 1);
    for (let s = r.from; s < r.to; s += PITCH) {
      // Dashes along the centre between intersections.
      for (let t = s + ROAD / 2 + 6; t < s + PITCH - ROAD / 2 - 6; t += 9) along(t + 1.5, 0, 3, 0.15);
      // Edge lines.
      along(s + PITCH / 2, r.width / 2 - 0.5, PITCH - ROAD - 4, 0.12);
      along(s + PITCH / 2, -(r.width / 2 - 0.5), PITCH - ROAD - 4, 0.12);
    }
    for (let s = r.from; s <= r.to + 0.1; s += PITCH) {
      for (const side of [-1, 1]) {
        const at = s + side * (ROAD / 2 + 2.2);
        if (at < r.from - 1 || at > r.to + 1) continue;
        const key = `${r.axis}:${r.at}:${Math.round(at)}`;
        if (crossings.has(key)) continue;
        crossings.add(key);
        for (let k = -5; k <= 5; k += 1) along(at, k * 1.1, 2.6, 0.5);
      }
    }
  }

  // ---- Buildings ----------------------------------------------------------
  const roofs = batch(roofGravel);
  const parapets = batch(concrete);
  const flatRoof = (x: number, z: number, w: number, d: number, y: number) => {
    roofs.flat(x, z, w, d, y, SURFACE_TILE);
    // Parapet: a low wall round the edge, open in the middle so the roof shows.
    const t = 0.35;
    for (const side of [-1, 1]) {
      parapets.box(x, z + side * (d / 2 + 0.25 - t / 2), w + 0.5, t, y, y + 1, SURFACE_TILE);
      parapets.box(x + side * (w / 2 + 0.25 - t / 2), z, t, d + 0.5 - 2 * t, y, y + 1, SURFACE_TILE);
    }
  };
  const m4 = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));

  const ground = slabH + 0.01;
  /** Trees on terraces, asked for by the buildings themselves. */
  const terraces: THREE.Matrix4[] = [];
  const masonry = new Masonry();
  const site: Site = {
    m: masonry,
    look,
    ground,
    plant: (x, y, z, size) => terraces.push(m4(x, y, z, size, size, size, hash(x, z) * 6.28)),
  };
  for (const lot of layout.lots) {
    const h = raise(site, lot);
    if (h > 0) solids.push({ x: lot.x, z: lot.z, r: Math.max(lot.w, lot.d) / 2 + 2, h });
  }
  const town = new THREE.Mesh(masonry.build(), opts.assets.town);
  town.castShadow = true;
  town.receiveShadow = true;
  group.add(town);

  // ---- Specials -----------------------------------------------------------
  const cranes: THREE.Object3D[] = [];
  const steam: THREE.Mesh[] = [];
  const craneGeo = latticeTower(46, 1.1, 1.1, 0xf0bd2a);
  const jibGeo = mergeGeometries(
    [
      tint(new THREE.BoxGeometry(44, 1.2, 1.2).translate(14, 0, 0), 0xf0bd2a),
      tint(new THREE.BoxGeometry(5, 2.6, 2.4).translate(-6, -0.6, 0), 0x3a3d40),
      tint(new THREE.BoxGeometry(2.2, 2.2, 2.2).translate(0, -2, 0), 0xe8e8e8),
      tint(new THREE.CylinderGeometry(0.04, 0.04, 18, 4).translate(26, -9, 0), 0x222222),
      tint(new THREE.BoxGeometry(1.6, 1, 1.6).translate(26, -18, 0), 0x5a6068),
    ],
    false,
  )!;
  const craneMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 });
  const addSite = (x: number, z: number, w: number, d: number, k: number) => {
    batch(gravelYard).flat(x, z, w, d, ground + 0.02, SURFACE_TILE);
    // A concrete core and a steel frame going up floor by floor.
    const floors = 3 + (k % 4);
    batch(concrete).box(x - w / 6, z, 7, 7, ground, ground + floors * 3.8 + 4, SURFACE_TILE);
    for (let f = 1; f <= floors; f += 1) batch(concrete).box(x, z, w * 0.7, d * 0.7, ground + f * 3.8 - 0.3, ground + f * 3.8, SURFACE_TILE);
    for (let ix = -2; ix <= 2; ix += 1) {
      for (let iz = -2; iz <= 2; iz += 1) {
        batch(darkMetal).add(new THREE.BoxGeometry(0.35, floors * 3.8, 0.35).translate(x + ix * w * 0.17, ground + (floors * 3.8) / 2, z + iz * d * 0.17));
      }
    }
    const crane = new THREE.Group();
    crane.add(new THREE.Mesh(craneGeo, craneMat));
    const jib = new THREE.Mesh(jibGeo, craneMat);
    jib.position.y = 46;
    crane.add(jib);
    crane.position.set(x + w / 2 - 3, ground, z + d / 2 - 3);
    crane.traverse((o) => {
      o.castShadow = true;
    });
    group.add(crane);
    cranes.push(jib);
    solids.push({ x: crane.position.x, z: crane.position.z, r: 2, h: 49 });
  };
  layout.lots.filter((l) => l.kind === 'site').forEach((l, k) => addSite(l.x, l.z, l.w, l.d, k));

  const coolingProfile: THREE.Vector2[] = [];
  for (let k = 0; k <= 16; k += 1) {
    const t = k / 16;
    // A hyperboloid: wide at the foot, waisted, flaring at the lip.
    coolingProfile.push(new THREE.Vector2(22 * Math.sqrt(1 + ((t - 0.72) * 2.4) ** 2) * 0.62 + 4, t * 78));
  }
  const pylonGeo = latticeTower(36, 3.2, 0.9, 0x8d949b);
  const names: { x: number; z: number; r: number; name: string }[] = [];
  for (const s of layout.specials) {
    if (s.site) {
      addSite(s.x, s.z, 70, 60, 7);
      names.push({ x: s.x, z: s.z, r: 50, name: 'site' });
      continue;
    }
    if (s.kind === 'reactor') {
      batch(concrete).flat(s.x, s.z, 240, 150, 0.05, SURFACE_TILE);
      batch(whitePanel).add(new THREE.CylinderGeometry(22, 22, 26, 36).translate(s.x - 30, 13, s.z));
      batch(whitePanel).add(new THREE.SphereGeometry(22, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2).translate(s.x - 30, 26, s.z));
      const hall = facades.get('lab') ?? (await makeFacade(FACADES.lab!, 3));
      batch(hall.material).walls(s.x + 20, s.z, 44, 30, 0, 22, hall.tileW, hall.tileH);
      flatRoof(s.x + 20, s.z, 44, 30, 22);
      for (const tz of [-1, 1]) {
        const tower = new THREE.LatheGeometry(coolingProfile, 40);
        tower.translate(s.x + 85, 0, s.z + tz * 42);
        batch(concrete).add(tower);
        for (let k = 0; k < 6; k += 1) {
          const puff = new THREE.Mesh(
            new THREE.SphereGeometry(10 + k * 2, 12, 8),
            new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.5, depthWrite: false }),
          );
          puff.position.set(s.x + 85, 82 + k * 9, s.z + tz * 42);
          puff.userData.base = puff.position.clone();
          puff.userData.k = k;
          group.add(puff);
          steam.push(puff);
        }
        solids.push({ x: s.x + 85, z: s.z + tz * 42, r: 30, h: 82 });
      }
      solids.push({ x: s.x - 30, z: s.z, r: 24, h: 50 });
      names.push({ x: s.x, z: s.z, r: 120, name: 'reactor' });
    } else if (s.kind === 'spaceport') {
      batch(asphalt).flat(s.x, s.z, 300, 220, 0.05, 7);
      batch(concrete).cylinder(s.x - 60, s.z, 26, 0, 3, SURFACE_TILE, SURFACE_TILE, 36);
      batch(concrete).disc(s.x - 60, s.z, 26, 3, SURFACE_TILE, 36);
      // Launch tower and the rocket on the stand.
      batch(redSteel).add(latticeTower(92, 4, 3.4, 0xffffff).translate(s.x - 74, 3, s.z));
      for (let k = 1; k < 5; k += 1) batch(redSteel).add(new THREE.BoxGeometry(10, 0.6, 1.2).translate(s.x - 68, 3 + k * 18, s.z));
      batch(whitePanel).add(new THREE.CylinderGeometry(4.6, 4.6, 70, 28).translate(s.x - 60, 3 + 35, s.z));
      batch(darkMetal).add(new THREE.CylinderGeometry(4.7, 4.7, 4, 28).translate(s.x - 60, 3 + 46, s.z));
      batch(whitePanel).add(new THREE.ConeGeometry(4.6, 12, 28).translate(s.x - 60, 3 + 76, s.z));
      for (const sz of [-1, 1]) {
        batch(whitePanel).add(new THREE.CylinderGeometry(2.4, 2.4, 40, 18).translate(s.x - 60, 3 + 20, s.z + sz * 7));
        batch(whitePanel).add(new THREE.ConeGeometry(2.4, 6, 18).translate(s.x - 60, 3 + 43, s.z + sz * 7));
      }
      // Hangar with a curved roof, and the control tower.
      const hangar = facades.get('warehouse') ?? (await makeFacade(FACADES.warehouse!, 5));
      batch(hangar.material).walls(s.x + 70, s.z - 40, 80, 50, 0, 14, hangar.tileW, hangar.tileH);
      batch(metal).add(new THREE.CylinderGeometry(25, 25, 80, 32, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2).scale(1, 0.4, 1).translate(s.x + 70, 14, s.z - 40));
      const ctrl = facades.get('glass_dark') ?? (await makeFacade(FACADES.glass_dark!, 6));
      batch(concrete).cylinder(s.x + 60, s.z + 60, 4, 0, 34, SURFACE_TILE, SURFACE_TILE, 18);
      batch(ctrl.material).cylinder(s.x + 60, s.z + 60, 7, 34, 41, ctrl.tileW, ctrl.tileH, 20);
      batch(concrete).disc(s.x + 60, s.z + 60, 7.6, 41, SURFACE_TILE, 20);
      solids.push({ x: s.x - 60, z: s.z, r: 14, h: 96 }, { x: s.x + 70, z: s.z - 40, r: 40, h: 26 }, { x: s.x + 60, z: s.z + 60, r: 8, h: 42 });
      names.push({ x: s.x - 60, z: s.z, r: 50, name: 'gantry' }, { x: s.x + 50, z: s.z, r: 90, name: 'gantry' });
    } else if (s.kind === 'solarFarm') {
      const rows = 14;
      const cols = 10;
      const panel = new THREE.BoxGeometry(14, 0.12, 4.4);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const px = s.x - 80 + c * 17;
          const pz = s.z - 60 + r * 9;
          batch(solar).add(panel.clone().rotateX(-0.45).translate(px, 2.2, pz));
          batch(darkMetal).add(new THREE.BoxGeometry(0.2, 2, 0.2).translate(px - 5, 1, pz));
          batch(darkMetal).add(new THREE.BoxGeometry(0.2, 2, 0.2).translate(px + 5, 1, pz));
        }
      }
      batch(whitePanel).add(new THREE.BoxGeometry(10, 4, 6).translate(s.x + 100, 2, s.z));
      names.push({ x: s.x, z: s.z, r: 110, name: 'solarFarm' });
    } else if (s.kind === 'dishes') {
      const dishProfile: THREE.Vector2[] = [];
      for (let k = 0; k <= 12; k += 1) {
        const r = (k / 12) * 16;
        dishProfile.push(new THREE.Vector2(r, (r * r) / 50));
      }
      for (let k = -1; k <= 1; k += 1) {
        const x = s.x + k * 60;
        batch(concrete).cylinder(x, s.z, 3, 0, 14, SURFACE_TILE, SURFACE_TILE, 16);
        const dish = new THREE.LatheGeometry(dishProfile, 32);
        dish.rotateX(-0.9 + k * 0.15).rotateY(0.6 * k).translate(x, 20, s.z);
        batch(whitePanel).add(dish);
        batch(whitePanel).add(new THREE.BoxGeometry(6, 6, 6).translate(x, 16, s.z));
        solids.push({ x, z: s.z, r: 18, h: 36 });
      }
      names.push({ x: s.x, z: s.z, r: 100, name: 'antenna' });
    }
  }

  // ---- National works ------------------------------------------------------
  const works = await buildWorksLayer(layout.works, {
    software: opts.software,
    seed: opts.seed,
    facades,
    asphalt,
    concrete,
    pavement,
    plaza,
    grass,
    gravel: roofGravel,
    sandstone,
    paint,
    metal,
    darkMetal,
    whitePanel,
    redSteel,
    copper,
    glass: glassDome,
    solar,
    water,
    craneGeo,
    jibGeo,
    craneMat,
    latticeTower,
  });
  group.add(works.group);
  solids.push(...works.solids);

  // ---- Farmland out to the hills -------------------------------------------
  const country = buildCountryside(layout, group, {
    software: opts.software,
    batch,
    water,
    house: facades.get('house_plaster')!,
    barn: facades.get('warehouse')!,
    roof: roofTiles,
    yard: gravelYard,
    metal,
  });

  // Power line: pylons and sagging cables.
  if (layout.pylons.length > 1) {
    const pylons = new THREE.InstancedMesh(pylonGeo, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6 }), layout.pylons.length);
    layout.pylons.forEach((p, k) => {
      const next = layout.pylons[Math.min(k + 1, layout.pylons.length - 1)]!;
      const prev = layout.pylons[Math.max(k - 1, 0)]!;
      const yaw = Math.atan2(-(next.z - prev.z), next.x - prev.x) + Math.PI / 2;
      pylons.setMatrixAt(k, m4(p.x, 0, p.z, 1, 1, 1, yaw));
    });
    pylons.castShadow = true;
    group.add(pylons);
    // Arms for the cables.
    for (const p of layout.pylons) batch(darkMetal).add(new THREE.BoxGeometry(14, 0.4, 0.4).translate(p.x, 32, p.z));
    for (let k = 0; k + 1 < layout.pylons.length; k += 1) {
      const a = layout.pylons[k]!;
      const b = layout.pylons[k + 1]!;
      for (const off of [-6, 0, 6]) {
        const nx = -(b.z - a.z);
        const nz = b.x - a.x;
        const nl = Math.hypot(nx, nz) || 1;
        const pts: THREE.Vector3[] = [];
        for (let t = 0; t <= 8; t += 1) {
          const u = t / 8;
          pts.push(new THREE.Vector3(a.x + (b.x - a.x) * u + (nx / nl) * off, 31.6 - Math.sin(u * Math.PI) * 4, a.z + (b.z - a.z) * u + (nz / nl) * off));
        }
        batch(darkMetal).add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.06, 3));
      }
    }
  }

  // ---- Merge static geometry ------------------------------------------------
  for (const [material, b] of batches) {
    if (b.empty) continue;
    const mesh = new THREE.Mesh(b.build(), material);
    mesh.castShadow = material !== paint && material !== asphalt && material !== grass;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // ---- Instanced props --------------------------------------------------------
  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], shadow = true) => {
    if (list.length === 0) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  // Trees: along the sidewalks, in parks, in gardens and on terraces.
  const broad: THREE.Matrix4[] = [];
  const poplars: THREE.Matrix4[] = [];
  const small: THREE.Matrix4[] = [];
  const conifer: THREE.Matrix4[] = [];
  const lamps: THREE.Matrix4[] = [];
  const edgeTreeStep = 13;
  for (const b of layout.blocks) {
    const half = BLOCK / 2 - 1.6;
    const green = b.zone !== 'industrial' && b.zone !== 'military';
    for (let side = 0; side < 4; side += 1) {
      for (let t = -half + 6; t <= half - 6; t += b.zone === 'downtown' ? 19 : edgeTreeStep) {
        const [x, z] = side === 0 ? [b.x + t, b.z + half] : side === 1 ? [b.x + half, b.z - t] : side === 2 ? [b.x - t, b.z - half] : [b.x - half, b.z + t];
        if (green) (b.zone === 'downtown' || b.zone === 'midtown' ? poplars : broad).push(m4(x, slabH, z, 0.85 + hash(x, z) * 0.35, 0.85 + hash(z, x) * 0.35, 0.85 + hash(x, z) * 0.35, hash(x * 3, z) * 6.28));
      }
      // Lamps on the corners and mid-block, arm towards the road.
      for (const t of [-half + 1, 0]) {
        const [x, z, yaw] =
          side === 0 ? [b.x + t, b.z + half + 1, Math.PI / 2] : side === 1 ? [b.x + half + 1, b.z - t, 0] : side === 2 ? [b.x - t, b.z - half - 1, -Math.PI / 2] : [b.x - half - 1, b.z + t, Math.PI];
        lamps.push(m4(x, slabH, z, 1, 1, 1, yaw));
      }
    }
    if (b.zone === 'park' || b.zone === 'campus' || b.zone === 'core') {
      const n = b.zone === 'park' ? 26 : 10;
      for (let k = 0; k < n; k += 1) {
        const x = b.x + (rand(String(b.i), k, b.j) - 0.5) * (BLOCK - 14);
        const z = b.z + (rand(String(b.j), b.i, k) - 0.5) * (BLOCK - 14);
        if (Math.abs(x - b.x) < 4 || Math.abs(z - b.z) < 4) continue;
        if (b.zone === 'core' && Math.abs(z - b.z) < 22) continue;
        if (b.zone === 'park' && Math.hypot(x - b.x - 16, z - b.z + 16) < 11) continue;
        (k % 3 === 0 ? conifer : broad).push(m4(x, slabH, z, 0.9 + hash(x, z) * 0.5, 0.9 + hash(z, x) * 0.5, 0.9 + hash(x, z) * 0.5, hash(x, z) * 6.28));
      }
    }
  }
  for (const lot of layout.lots) {
    if (lot.kind !== 'house') continue;
    const back = lot.z > 0 ? -1 : 1;
    small.push(m4(lot.x + (lot.rand - 0.5) * 6, slabH, lot.z + back * (lot.d / 2 + 4), 0.9, 0.9, 0.9, lot.rand * 6.28));
  }
  for (const [x, y, z] of works.trees) broad.push(m4(x, y, z, 0.9 + hash(x, z) * 0.3, 0.9 + hash(z, x) * 0.3, 0.9 + hash(x, z) * 0.3, hash(x, z) * 6.28));
  const foliage = treeMaterials(opts.software);
  const plant = (kind: TreeKind, list: THREE.Matrix4[], variants: number) => {
    // A few shapes of each kind, so neighbours are never twins.
    for (let v = 0; v < variants; v += 1) {
      const some = list.filter((_, i) => i % variants === v);
      if (some.length === 0) continue;
      const g = treeGeometry(kind, v + 1);
      instanced(g.trunk, foliage.bark, some);
      instanced(g.crown, g.foliage === 'needles' ? foliage.needles : foliage.leaves, some);
      if (g.core) instanced(g.core, foliage.mass, some);
    }
  };
  // Country trees are drawn apart from the town's, so each can be culled.
  plant('broad', country.hedges, 2);
  plant('small', country.orchard, 1);
  plant('broad', broad, 3);
  plant('poplar', poplars, 2);
  plant('small', small, 2);
  plant('conifer', conifer, 2);
  plant('small', terraces, 1);
  const lamp = lampGeometry();
  instanced(lamp.pole, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6 }), lamps);
  instanced(lamp.head, bulbMaterial(), lamps, false);
  const pools = instanced(new THREE.PlaneGeometry(19, 19).rotateX(-Math.PI / 2).translate(2, 0.05, 0), lampPoolMaterial(), lamps, false);
  if (pools) pools.renderOrder = 2;

  // ---- Traffic and people ---------------------------------------------------
  const traffic = buildTraffic(layout, group, { software: opts.software });
  const crowd = buildCrowd(layout, group, { software: opts.software, ground: slabH });

  const update = (dt: number, time: number, distance: number) => {
    works.update(dt, time);
    traffic.update(dt, time, distance);
    crowd.update(dt, time, distance);

    cranes.forEach((jib, i) => {
      jib.rotation.y = Math.sin(time * 0.2 + i * 1.7) * 1.4 + i;
    });
    for (const puff of steam) {
      const base = puff.userData.base as THREE.Vector3;
      const k = puff.userData.k as number;
      const t = (time * 0.08 + k / 6) % 1;
      puff.position.set(base.x + t * 30, base.y - k * 9 + t * 60, base.z + t * 8);
      puff.scale.setScalar(0.6 + t * 1.6);
      (puff.material as THREE.MeshStandardNodeMaterial).opacity = 0.55 * (1 - t);
    }
  };
  update(0, 0, 0);

  const nameAt = (x: number, z: number): string | null => {
    const work = works.nameAt(x, z);
    if (work) return work;
    const lot = lotAt(layout, x, z);
    if (lot) return NAME_OF[lot.kind];
    for (const n of names) if (Math.hypot(x - n.x, z - n.z) < n.r) return n.name;
    const block = layout.blocks.find((b) => Math.abs(x - b.x) < BLOCK / 2 && Math.abs(z - b.z) < BLOCK / 2);
    if (block?.zone === 'park') return 'park';
    return null;
  };

  return { group, update, nameAt, solids, works };
}
