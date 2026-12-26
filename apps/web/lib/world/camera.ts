// The camera of the living planet: it hangs over a point of the globe,
// upright from orbit and leaning into the landscape as it comes down. Drag
// turns the world under the hand, the wheel dives towards the pointer.
//
// DOM/WebGL only.
import * as THREE from 'three/webgpu';

import { R } from './shared';

export const MIN_ALTITUDE = 13;
export const MAX_ALTITUDE = 260;

export type View = { x: number; y: number; z: number; altitude: number; heading: number };

const smooth = THREE.MathUtils.smoothstep;
const Y = new THREE.Vector3(0, 1, 0);

export class GlobeCamera {
  readonly camera = new THREE.PerspectiveCamera(34, 1, 1, 4000);
  /** Unit vector of the point looked at, and where it is heading. */
  readonly focus = new THREE.Vector3(1, 0.4, 0.3).normalize();
  private readonly goal = this.focus.clone();
  altitude = 190;
  private altitudeGoal = 190;
  heading = 0;
  private headingGoal = 0;
  /** Slow drift in menus, in radians a second. */
  autoSpin = 0;
  /** Sideways shift of the globe's centre, as a share of the width. */
  offsetX = 0;
  /** Where `offsetX` is heading; null leaves it alone. */
  offsetGoal: number | null = null;
  private readonly spin = new THREE.Vector3();
  private readonly fling = new THREE.Vector3();
  private readonly keys = new Set<string>();
  private flight: {
    from: THREE.Vector3;
    to: THREE.Vector3;
    a0: number;
    a1: number;
    t: number;
    time: number;
  } | null = null;
  interactive = true;

  private width = 1;
  private height = 1;
  setAspect(w: number, h: number): void {
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    // Tall screens see as much globe across as wide ones see down.
    this.camera.fov = w >= h ? 34 : Math.min(62, 34 * (h / w) * 0.82);
    if (this.offsetX !== 0) this.camera.setViewOffset(w, h, -this.offsetX * w, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  jump(dir: THREE.Vector3, altitude = this.altitude): void {
    this.focus.copy(dir).normalize();
    this.goal.copy(this.focus);
    this.altitude = altitude;
    this.altitudeGoal = altitude;
    this.flight = null;
    this.spin.set(0, 0, 0);
  }

  /** Glide to a place, rising on long journeys and settling at the end. */
  flyTo(dir: THREE.Vector3, altitude = this.altitudeGoal): void {
    const to = dir.clone().normalize();
    const arc = this.focus.angleTo(to);
    this.spin.set(0, 0, 0);
    this.flight = {
      from: this.focus.clone(),
      to,
      a0: this.altitude,
      a1: THREE.MathUtils.clamp(altitude, MIN_ALTITUDE, MAX_ALTITUDE),
      t: 0,
      time: 0.7 + arc * 1.1,
    };
    this.goal.copy(to);
    this.altitudeGoal = this.flight.a1;
  }

  zoom(factor: number, toward?: THREE.Vector3 | null): void {
    if (!this.interactive) return;
    this.flight = null;
    const before = this.altitudeGoal;
    this.altitudeGoal = THREE.MathUtils.clamp(before * factor, MIN_ALTITUDE, MAX_ALTITUDE);
    // Dive to what is under the pointer; pulling back stays put.
    if (toward && factor < 1)
      this.goal.lerp(toward, Math.min(0.5, (1 - this.altitudeGoal / before) * 1.1)).normalize();
  }

  /** Drag: the ground follows the hand. Pixels moved, and the canvas height. */
  drag(dx: number, dy: number, height: number): void {
    if (!this.interactive) return;
    this.flight = null;
    const perPixel =
      (2 * Math.tan((this.camera.fov * Math.PI) / 360) * Math.max(this.altitude * 1.06, 8)) /
      height /
      R;
    this.nudge(-dx * perPixel, dy * perPixel);
    this.fling.set(-dx * perPixel, dy * perPixel, performance.now());
  }

  /** The hand lets go: a flick keeps the globe turning a moment. */
  release(): void {
    if (performance.now() - this.fling.z < 60) this.spin.set(this.fling.x, this.fling.y, 0);
  }

  turn(dx: number): void {
    this.headingGoal += dx;
  }

  key(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }
  releaseKeys(): void {
    this.keys.clear();
  }

  /** Move the goal right and up as seen on screen, in radians of the globe. */
  private nudge(right: number, up: number): void {
    const { east, north } = this.frame(this.goal);
    const c = Math.cos(this.heading);
    const s = Math.sin(this.heading);
    this.goal
      .addScaledVector(east, right * c + up * s)
      .addScaledVector(north, up * c - right * s)
      .normalize();
    // The poles are kept just out of reach, so north stays north.
    const limit = 0.985;
    if (Math.abs(this.goal.y) > limit) {
      this.goal.y = Math.sign(this.goal.y) * limit;
      const k = Math.sqrt(1 - limit * limit) / Math.hypot(this.goal.x, this.goal.z);
      this.goal.x *= k;
      this.goal.z *= k;
    }
  }

  private frame(at: THREE.Vector3): { east: THREE.Vector3; north: THREE.Vector3 } {
    const east = new THREE.Vector3().crossVectors(Y, at).normalize();
    const north = new THREE.Vector3().crossVectors(at, east);
    return { east, north };
  }

  update(dt: number, reducedMotion: boolean): void {
    if (this.flight) {
      const f = this.flight;
      f.t = reducedMotion ? 1 : Math.min(1, f.t + dt / f.time);
      const k = f.t * f.t * (3 - 2 * f.t);
      const arc = f.from.angleTo(f.to);
      this.focus.copy(f.from);
      if (arc > 1e-4) {
        const axis = new THREE.Vector3().crossVectors(f.from, f.to);
        if (axis.lengthSq() < 1e-9) axis.copy(Y);
        this.focus.applyAxisAngle(axis.normalize(), arc * k);
      }
      this.altitude = f.a0 + (f.a1 - f.a0) * k + Math.sin(k * Math.PI) * arc * 34;
      if (f.t >= 1) this.flight = null;
    } else {
      if (this.autoSpin !== 0) this.goal.applyAxisAngle(Y, this.autoSpin * dt);
      const step = this.altitude * 0.0062 * dt;
      const k = this.keys;
      const right =
        Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'));
      const up =
        Number(k.has('KeyW') || k.has('ArrowUp')) - Number(k.has('KeyS') || k.has('ArrowDown'));
      if (right || up) this.nudge(right * step, up * step);
      if (k.has('KeyQ')) this.headingGoal -= dt * 1.1;
      if (k.has('KeyE')) this.headingGoal += dt * 1.1;
      // A flick keeps turning for a moment.
      if (this.spin.lengthSq() > 1e-10) {
        this.spin.multiplyScalar(Math.exp(-dt * 5));
        this.nudge(this.spin.x * dt * 14, this.spin.y * dt * 14);
      }
      const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 13);
      this.focus.lerp(this.goal, ease).normalize();
      this.altitude +=
        (this.altitudeGoal - this.altitude) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 7));
    }
    this.heading += (this.headingGoal - this.heading) * (1 - Math.exp(-dt * 8));
    if (this.offsetGoal !== null && this.offsetGoal !== this.offsetX) {
      const gap = this.offsetGoal - this.offsetX;
      this.offsetX =
        reducedMotion || Math.abs(gap) < 0.0005
          ? this.offsetGoal
          : this.offsetX + gap * (1 - Math.exp(-dt * 3));
      this.setAspect(this.width, this.height);
    }
    this.place();
  }

  /** Lean at the current height: 0 straight down, about 1 near the ground. */
  get lean(): number {
    return (1 - smooth(this.altitude, 26, 235)) * 0.86 + 0.1;
  }

  private place(): void {
    const { east, north } = this.frame(this.focus);
    const back = north
      .clone()
      .multiplyScalar(-Math.cos(this.heading))
      .addScaledVector(east, -Math.sin(this.heading));
    const lean = this.lean;
    const ground = this.focus.clone().multiplyScalar(R + 1);
    const p = this.camera.position
      .copy(ground)
      .addScaledVector(this.focus, Math.cos(lean) * this.altitude)
      .addScaledVector(back, Math.sin(lean) * this.altitude);
    this.camera.up.copy(back).negate().addScaledVector(this.focus, 0.35).normalize();
    this.camera.lookAt(ground);
    // Depth goes only as far as the planet's far limb needs.
    const d = p.length();
    this.camera.near = Math.max(1, (d - R) * 0.18);
    this.camera.updateProjectionMatrix();
  }

  /** Height of the eye over the sea. */
  get eyeHeight(): number {
    return this.camera.position.length() - R;
  }
}
