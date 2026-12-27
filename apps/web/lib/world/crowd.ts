// One model drawn many times. three's own InstancedMesh gives every mesh a
// shader program of its own, even between meshes of the same material: with
// some forty groups of trees, rocks and houses that was seconds of compiling
// before the first picture, and a stutter at every change of detail. Here the
// places are plain attributes of the geometry, found by name, so that all the
// crowds that share a material share its program too.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';
import {
  Fn,
  attribute,
  mat4,
  materialColor,
  normalLocal,
  positionLocal,
  transformNormal,
} from 'three/tsl';

type N = ReturnType<typeof import('three/tsl').vec3>;

/** Teach a material to stand in a crowd; `tinted` ones also take a colour each. */
export function crowdMaterial<M extends THREE.NodeMaterial>(material: M, tinted: boolean): M {
  const own = material.positionNode as unknown as N | null;
  const column = (i: number) => attribute(`place${i}`, 'vec4');
  const stand = (_: unknown, builder: THREE.NodeBuilder) => {
    // The odd plain mesh wears these materials too.
    if (builder.geometry.hasAttribute('place0')) {
      const place = (mat4 as unknown as (...c: unknown[]) => N)(
        column(0),
        column(1),
        column(2),
        column(3),
      );
      positionLocal.assign((place.mul(positionLocal) as unknown as N).xyz);
      normalLocal.assign(transformNormal(normalLocal, place as never) as never);
    }
    return own ?? positionLocal;
  };
  material.positionNode = (Fn(stand as never) as unknown as () => N)() as never;
  if (tinted) {
    const color = (material.colorNode ?? (materialColor as unknown)) as N;
    material.colorNode = (attribute('tint', 'vec3') as unknown as N).mul(color) as never;
  }
  return material;
}

export class Crowd extends THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material> {
  private readonly buffer: THREE.InstancedInterleavedBuffer;
  private readonly columns: THREE.InterleavedBufferAttribute[];
  private readonly tint: THREE.InstancedBufferAttribute | null;
  private readonly worn = new Map<THREE.BufferGeometry, THREE.InstancedBufferGeometry>();
  private size = 0;

  constructor(
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    readonly room: number,
    opts: { tinted?: boolean; extra?: Record<string, THREE.InstancedBufferAttribute> } = {},
  ) {
    super(undefined, material);
    this.extra = opts.extra ?? {};
    this.buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(room * 16), 16, 1);
    this.columns = [0, 4, 8, 12].map(
      (at) => new THREE.InterleavedBufferAttribute(this.buffer, 4, at),
    );
    this.tint = opts.tinted
      ? new THREE.InstancedBufferAttribute(new Float32Array(room * 3).fill(1), 3)
      : null;
    this.frustumCulled = false;
    this.geometry.dispose();
    this.wear(shape);
  }
  private readonly extra: Record<string, THREE.InstancedBufferAttribute>;

  /** Where each one stands: sixteen numbers apiece, a matrix by columns. */
  get places(): Float32Array {
    return this.buffer.array as Float32Array;
  }
  /** The colour of each, for tinted crowds. */
  get tints(): Float32Array {
    return this.tint!.array as Float32Array;
  }

  /** How many are drawn. */
  get many(): number {
    return this.size;
  }
  set many(n: number) {
    this.size = n;
    for (const g of this.worn.values()) g.instanceCount = n;
  }

  /** Send places and colours to the screen after writing them. */
  refresh(): void {
    this.buffer.needsUpdate = true;
    if (this.tint) this.tint.needsUpdate = true;
    for (const a of Object.values(this.extra)) a.needsUpdate = true;
  }

  /** Change model, keeping everyone where they are. */
  wear(shape: THREE.BufferGeometry): void {
    let g = this.worn.get(shape);
    if (!g) {
      g = new THREE.InstancedBufferGeometry();
      if (shape.index) g.setIndex(shape.index);
      for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
      this.columns.forEach((c, i) => g!.setAttribute(`place${i}`, c));
      if (this.tint) g.setAttribute('tint', this.tint);
      for (const [name, a] of Object.entries(this.extra)) g.setAttribute(name, a);
      g.instanceCount = this.size;
      this.worn.set(shape, g);
    }
    this.geometry = g;
  }

  dispose(): void {
    for (const g of this.worn.values()) g.dispose();
    this.worn.clear();
  }
}
