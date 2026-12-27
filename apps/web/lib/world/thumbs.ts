// Little portraits of every vocation, drawn once from the same models that
// stand on the planet.
import { DISTRICT_KINDS, type DistrictKind } from '@aurion/engine/genesis';
import '../three-instancing';
import * as THREE from 'three/webgpu';

import { ROLE, blades, fabric, landmark, rocket, turbines } from './architecture';
import { STYLES } from './settle';

const W = 264;
const H = 176;
/** Ground of the vocations that do not stand on grass. */
const PLOT: Partial<Record<DistrictKind, string>> = {
  mine: '#8a6a4c',
  forge: '#7d7468',
  works: '#8b8579',
  reactor: '#8f8b80',
  spaceport: '#98958c',
  harbor: '#2f86a0',
  solar: '#c2a66a',
  farm: '#a9a04a',
};
let ready: Promise<Record<string, string>> | null = null;

/** Paint wall and roof roles into plain vertex colours. */
function dress(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const role = g.getAttribute('role');
  const color = g.getAttribute('color');
  const wall = new THREE.Color(STYLES[0]!.walls[0]!);
  const roof = new THREE.Color(STYLES[0]!.roofs[0]!);
  const water = new THREE.Color('#2f9fb4');
  for (let i = 0; i < role.count; i += 1) {
    const r = role.getX(i);
    const c = r === ROLE.wall ? wall : r === ROLE.roof ? roof : r === ROLE.water ? water : null;
    if (c) color.setXYZ(i, c.r, c.g, c.b);
  }
  return g;
}

async function draw(): Promise<Record<string, string>> {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: true,
    alpha: true,
    forceWebGL: true,
  });
  await renderer.init();
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
  sun.position.set(3, 5, 4);
  scene.add(sun, new THREE.HemisphereLight(0xbfd8ff, 0x4c5a48, 1.5));
  const camera = new THREE.PerspectiveCamera(26, W / H, 0.1, 60);
  const material = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  const out: Record<string, string> = {};
  for (const kind of DISTRICT_KINDS) {
    const group = new THREE.Group();
    const add = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, spin = 0) => {
      const m = new THREE.Mesh(dress(g), material);
      m.position.set(x, y, z);
      m.rotation.y = spin;
      group.add(m);
      return m;
    };
    add(landmark(kind as DistrictKind, 2));
    if (kind === 'wind')
      for (const [i, [x, z]] of turbines(2).entries())
        add(blades(), x, 1.515, z + 0.1).rotation.z = i;
    if (kind === 'spaceport') add(rocket(), 0, 0.05, 0);
    if (kind === 'city')
      for (const [w, x, z] of [
        ['prism', -0.95, -0.7],
        ['tower', 0.95, -0.75],
        ['terrace', -1.15, 0.35],
        ['house', 1.2, 0.5],
        ['row', 0.3, 1.25],
        ['house', -0.6, 1.15],
      ] as const)
        add(fabric(w), x, 0, z);
    // A plot of land under it, and what grows there.
    const span = new THREE.Box3().setFromObject(group);
    const middle = span.getCenter(new THREE.Vector3());
    const wide = Math.max(span.max.x - span.min.x, span.max.z - span.min.z) * 0.6 + 0.12;
    const soil = PLOT[kind] ?? '#6f9c4a';
    const plot = new THREE.Mesh(
      new THREE.CylinderGeometry(wide, wide * 0.94, wide * 0.09, 6),
      new THREE.MeshStandardNodeMaterial({ color: soil, roughness: 0.95 }),
    );
    plot.position.set(middle.x, -wide * 0.045, middle.z);
    group.add(plot);
    const trees = kind === 'grove' ? 26 : kind === 'wind' || kind === 'clinic' ? 9 : 0;
    for (let i = 0; i < trees; i += 1) {
      const a = i * 2.4;
      const r = wide * (0.52 + ((i * 7) % 10) * 0.032);
      const tall = wide * (0.2 + ((i * 3) % 5) * 0.03);
      const tree = new THREE.Mesh(
        new THREE.ConeGeometry(tall * 0.36, tall, 7),
        new THREE.MeshStandardNodeMaterial({
          color: i % 3 ? '#3f7d43' : '#5a9a48',
          roughness: 0.9,
        }),
      );
      tree.position.set(middle.x + Math.cos(a) * r, tall / 2, middle.z + Math.sin(a) * r);
      group.add(tree);
    }
    scene.add(group);
    const box = new THREE.Box3().setFromObject(group);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getBoundingSphere(new THREE.Sphere()).radius;
    camera.position.set(c.x + size * 1.92, c.y + size * 1.5, c.z + size * 2.6);
    camera.lookAt(c.x, c.y - size * 0.06, c.z);
    await renderer.renderAsync(scene, camera);
    out[kind] = canvas.toDataURL('image/webp', 0.86);
    scene.remove(group);
    group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
  material.dispose();
  renderer.dispose();
  return out;
}

/** Data URLs by vocation; the same promise for everyone who asks. */
export function thumbnails(): Promise<Record<string, string>> {
  ready ??= draw().catch(() => ({}));
  return ready;
}
