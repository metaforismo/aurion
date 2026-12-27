// Three keeps the places of up to 1000 instances in a uniform block sized for
// the count a mesh had when its shader was built. A mesh that starts small in
// a large buffer then breaks the 64 KB limit of WebGPU, and one that grows
// later reads past the end of the block. Instance attributes have neither
// problem, so every instanced mesh of the game uses them.
//
// Import for its effect, before anything is drawn.
import * as THREE from 'three/webgpu';

type Setup = { count: number; setup(builder: unknown): unknown };
const node = THREE.InstanceNode.prototype as unknown as Setup & { always?: boolean };
if (!node.always) {
  const setup = node.setup;
  node.always = true;
  node.setup = function (this: Setup, builder: unknown) {
    this.count = Math.max(this.count, 1001);
    return setup.call(this, builder);
  };
}
