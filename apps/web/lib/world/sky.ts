// Everything above the ground: clouds that pile up in soft layers and throw
// their shade on the land, the glow of the air, the aurora over the poles,
// the stars, the sun and the moon.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  abs,
  atan,
  cameraPosition,
  clamp,
  exp,
  float,
  fract,
  length,
  max,
  mix,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  saturate,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  asin,
} from 'three/tsl';
import { Noise3, type Planet } from '@aurion/engine/genesis';

import { makeStarTexture } from '../globe/planet-renderer';
import { setCloudShade } from './land';
import { R, dayAt, grain, rgb, world, type N } from './shared';

const TAU = Math.PI * 2;

export type Sky = {
  group: THREE.Group;
  /** Follow the camera: clouds thin out when it dives below them. */
  update(cameraPosition: THREE.Vector3, altitude: number, focus: THREE.Vector3): void;
  dispose(): void;
};

/** Weather of the planet as a picture: thick where rain falls. */
function cloudMap(planet: Planet, width: number): THREE.DataTexture {
  const height = width / 2;
  const data = new Uint8Array(width * height * 4);
  const noise = new Noise3(planet.terrain.seed ^ 0x6a09e667);
  for (let j = 0; j < height; j += 1) {
    const lat = ((j + 0.5) / height - 0.5) * Math.PI;
    const cy = Math.cos(lat);
    const y = Math.sin(lat);
    for (let i = 0; i < width; i += 1) {
      const lon = ((i + 0.5) / width) * TAU - Math.PI;
      const x = Math.cos(lon) * cy;
      const z = Math.sin(lon) * cy;
      // Stretched along the winds, swirled a little.
      const swirl = noise.fbm(x * 1.3, y * 2.4, z * 1.3, 2) * 0.55;
      const d = noise.fbm(x * 3.6 + swirl, y * 6 + swirl, z * 3.6 - swirl, 5, 0.6);
      const belts = 0.09 * Math.cos(Math.abs(lat) * 5.4) + 0.02;
      const puffs = 1 - Math.abs(noise.at(x * 15, y * 17, z * 15)) * 1.5;
      const k = (j * width + i) * 4;
      data[k] = Math.max(0, Math.min(255, (0.5 + d * 0.95 + belts) * 255));
      data[k + 1] = Math.max(0, Math.min(255, puffs * 255));
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, width, height);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function buildSky(planet: Planet, software: boolean): Sky {
  const group = new THREE.Group();
  const map = cloudMap(planet, software ? 512 : 1024);
  const density = (dir: N): N => {
    const u = atan(dir.z, dir.x).div(TAU).add(0.5).add(world.drift);
    const v = asin(clamp(dir.y, -1, 1))
      .div(Math.PI)
      .add(0.5);
    const s = texture(map, vec2(fract(u), v), 0);
    return s.r.mul(0.78).add(s.g.mul(0.22)) as N;
  };
  const cover = 0.605;

  // The shade clouds throw: sampled a little towards the sun.
  setCloudShade((up) => {
    const d = density(normalize(up.add(world.sun.mul(0.035))) as N);
    return float(1).sub(
      smoothstep(cover, cover + 0.16, d)
        .mul(0.36)
        .mul(dayAt(up))
        .mul(float(1).sub(world.lens)),
    ) as N;
  });

  // Layers of ever smaller, ever higher slices read as piled-up cloud.
  const near = uniform(1);
  const look = uniform(new THREE.Vector3(1, 0, 0));
  const layers = software ? 2 : 4;
  const materials: THREE.Material[] = [];
  const geometry = new THREE.IcosahedronGeometry(1, software ? 12 : 24);
  for (let k = 0; k < layers; k += 1) {
    const f = k / Math.max(1, layers - 1);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const dir = normalize(positionLocal) as N;
    const d = density(dir);
    const tooth = texture(
      grain(),
      vec2(atan(dir.z, dir.x).div(TAU).add(world.drift).mul(46), dir.y.mul(15)),
    ).r;
    const body = d.add(tooth.sub(0.5).mul(0.1));
    const cut = cover + f * 0.105;
    const alpha = smoothstep(cut, cut + 0.075, body);
    // Lit from the sun's side, grey where thicker cloud stands in the way.
    const toward = density(normalize(dir.add(world.sun.mul(0.022))) as N);
    const lit = saturate(
      float(1)
        .sub(toward.sub(cut).mul(4.2))
        .add(f * 0.55),
    );
    const s = dir.dot(world.sun);
    const day = smoothstep(-0.14, 0.2, s);
    const ember = smoothstep(-0.18, 0.02, s).mul(smoothstep(0.3, 0.05, s));
    let c = mix(rgb(0x8fa6c4), rgb(0xffffff), lit) as N;
    c = mix(c, rgb(0xffa56a), ember.mul(0.7)) as N;
    c = mix(rgb(0x121826), c, day) as N;
    m.colorNode = c;
    // Edge-on the slices would show: only the lowest reaches the limb.
    const view = normalize(cameraPosition.sub(positionWorld));
    const limb =
      k === 0
        ? smoothstep(0.015, 0.13, dir.dot(view))
        : smoothstep(0.1 + f * 0.12, 0.3 + f * 0.16, dir.dot(view));
    // Never a wall between the player and the ground being looked at.
    const away = smoothstep(0.03, 0.12, float(1).sub(dir.dot(look)).mul(near.mul(6).add(1)));
    m.opacityNode = alpha
      .mul(0.8)
      .mul(mix(near.mul(0.75).add(0.05), float(1), away))
      .mul(limb)
      .mul(float(1).sub(world.lens.mul(0.85)));
    materials.push(m);
    const shell = new THREE.Mesh(geometry, m);
    shell.scale.setScalar(R + 5.4 + f * 1.7);
    shell.renderOrder = 10 + k;
    group.add(shell);
  }

  // The air seen edge-on, and the aurora in it.
  const air = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  {
    const ray = normalize(positionWorld.sub(cameraPosition));
    const along = cameraPosition.negate().dot(ray);
    const nearest = cameraPosition.add(ray.mul(along));
    const b = length(nearest);
    const dir = nearest.div(b) as N;
    const h = max(b.sub(R), 0);
    const s = dir.dot(world.sun);
    const thick = exp(h.div(-3.4))
      .mul(0.85)
      .add(exp(h.div(-9)).mul(0.28))
      // Down to nothing before the shell that carries it ends.
      .mul(smoothstep(31, 12, h));
    const day = smoothstep(-0.32, 0.25, s);
    const blue = mix(vec3(0.1, 0.3, 0.75), vec3(0.4, 0.68, 1), exp(h.div(-3)));
    const ember = smoothstep(-0.52, 0.02, s).mul(smoothstep(0.44, 0, s));
    let c = mix(
      blue,
      mix(vec3(0.72, 0.34, 0.36), vec3(1, 0.62, 0.32), exp(h.div(-3.4))),
      ember.mul(0.9),
    )
      .mul(thick)
      .mul(day.add(0.035)) as N;
    // Curtains of green and violet over the polar night.
    const lon = atan(dir.z, dir.x);
    const curtain = pow(
      sin(
        lon
          .mul(9)
          .add(sin(lon.mul(4).add(world.time.mul(0.12))).mul(2.2))
          .add(world.time.mul(0.18)),
      )
        .mul(0.5)
        .add(0.5),
      2,
    );
    const polar = smoothstep(0.66, 0.82, abs(dir.y)).mul(smoothstep(0.985, 0.88, abs(dir.y)));
    const lift = exp(abs(h.sub(4.6)).div(-1.9));
    c = c.add(
      mix(vec3(0.12, 0.9, 0.55), vec3(0.5, 0.25, 0.95), saturate(h.div(9)))
        .mul(curtain)
        .mul(polar)
        .mul(lift)
        .mul(float(1).sub(day))
        .mul(0.6),
    ) as N;
    air.colorNode = c;
    // Only outside the disc: over the land the haze does this work.
    air.opacityNode = smoothstep(R - 0.6, R + 0.6, b);
  }
  const airMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(R * 1.34, 12), air);
  airMesh.renderOrder = 5;
  group.add(airMesh);

  // Stars, sun, moon.
  const starTex = makeStarTexture();
  const starMat = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  starMat.colorNode = texture(starTex, uv()).rgb.mul(1.15);
  const stars = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), starMat);
  stars.renderOrder = -10;
  stars.frustumCulled = false;
  group.add(stars);

  const sunMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  {
    const d = uv().sub(0.5).length().mul(2);
    const disc = smoothstep(0.075, 0.055, d);
    const halo = pow(saturate(float(1).sub(d)), 5)
      .mul(0.55)
      .add(pow(saturate(float(1).sub(d)), 1.6).mul(0.1));
    sunMat.colorNode = vec3(1, 0.86, 0.62)
      .mul(halo)
      .add(vec3(1.6, 1.5, 1.3).mul(disc));
  }
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), sunMat);
  sun.renderOrder = -5;
  group.add(sun);

  const moonTex = new THREE.TextureLoader().load('/textures/moon.jpg');
  moonTex.colorSpace = THREE.SRGBColorSpace;
  const moonMat = new THREE.MeshBasicNodeMaterial({ fog: false });
  const moonUp = positionLocal.normalize() as N;
  moonMat.colorNode = texture(moonTex, uv()).rgb.mul(
    smoothstep(-0.05, 0.25, moonUp.dot(world.sun)).mul(1.15).add(0.012),
  );
  const moon = new THREE.Mesh(new THREE.SphereGeometry(17, 40, 24), moonMat);
  group.add(moon);

  return {
    group,
    update(cam, altitude, focus) {
      look.value.copy(focus);
      near.value = THREE.MathUtils.smoothstep(altitude, 60, 185);
      sun.position.copy(world.sun.value).multiplyScalar(1200).add(cam);
      sun.lookAt(cam);
      stars.position.copy(cam);
      const a = world.time.value * 0.004 + 1.1;
      moon.position.set(Math.cos(a) * 430, 90, Math.sin(a) * 430);
    },
    dispose() {
      setCloudShade(null);
      map.dispose();
      starTex.dispose();
      moonTex.dispose();
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose();
      });
    },
  };
}
