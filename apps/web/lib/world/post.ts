// What happens to the picture after the planet is drawn.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  cross,
  dot,
  float,
  floor,
  fract,
  getViewPosition,
  mix,
  normalize,
  pow,
  sample,
  saturate,
  screenCoordinate,
  screenUV,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';

import type { N } from './shared';

/** The last touch, on finished colours: a little more depth, cooler shadows,
 *  warmer lights, a soft vignette, and grain so dark skies do not band. */
export function grade(c: N): N {
  const curved = mix(c, c.mul(c).mul(vec3(3).sub(c.mul(2))), 0.24) as unknown as N;
  const luma = dot(curved, vec3(0.3, 0.59, 0.11));
  const rich = mix(vec3(luma), curved, 1.1);
  const toned = rich.mul(
    mix(vec3(0.95, 1, 1.07), vec3(1.03, 1, 0.955), smoothstep(0.08, 0.7, luma)),
  );
  const away = screenUV.sub(0.5).length();
  const vignette = float(1).sub(pow(saturate(away.mul(1.25)), 2.6).mul(0.42));
  const speck = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453)).sub(
    0.5,
  );
  return toned.mul(vignette).add(speck.mul(0.012)) as unknown as N;
}

/** Which way surfaces face, worked out from depth alone. (Three's own helper
 *  reads single texels of the depth, which its WebGL2 shaders get wrong.) */
export function facingFromDepth(depth: THREE.TextureNode, camera: THREE.Camera, size: N): N {
  const inverse = uniform(camera.projectionMatrixInverse);
  return sample((at) => {
    // Middle of a texel: half-size passes ask exactly between two.
    const uv = floor((at as N).mul(size).add(0.01))
      .add(0.5)
      .div(size)
      .toVar();
    const seen = (x: number, y: number) => {
      const p = uv.add(vec2(x, y).div(size)) as unknown as N;
      return getViewPosition(p, (depth.sample(p) as unknown as N).r, inverse).toVar();
    };
    const c = seen(0, 0);
    const l = c.sub(seen(-1, 0)).toVar();
    const r = seen(1, 0).sub(c).toVar();
    const t = c.sub(seen(0, -1)).toVar();
    const b = seen(0, 1).sub(c).toVar();
    // The nearer neighbour on each side: edges stay sharp.
    const dx = l.z.abs().lessThan(r.z.abs()).select(l, r);
    const dy = t.z.abs().lessThan(b.z.abs()).select(t, b);
    return normalize(cross(dy, dx));
  }) as unknown as N;
}
