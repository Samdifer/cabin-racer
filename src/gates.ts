import * as THREE from "three";
import type { Sled } from "./sim";
import { mark } from "./spots";
import { arch, GLASS } from "./stunts";
import { gateHalf, nextGate } from "./track";
import { height, type World } from "./world";

/** One pair of beams per checkpoint. Only the progress uniform changes between split-screen views. */
export class Gates {
  readonly group: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(private w: World) {
    const t = w.track, count = t.gates.length, ray = new THREE.PlaneGeometry(2, 1);
    ray.translate(0, 0.5, 0);
    const material = new THREE.ShaderMaterial({
      transparent: true, uniforms: { next: { value: -1 }, clock: { value: 0 }, count: { value: count } },
      vertexShader: `
        uniform float next, clock, count;
        varying vec3 tint;
        varying float up, across;
        void main() {
          float gate = float(gl_InstanceID / 2);
          bool activeGate = gate == next || (next < 0. && gate == 0.);
          bool passed = next == count || (next > 0. && gate < next) || (next == 0. && gate > 0.);
          tint = activeGate ? vec3(2.8, 1.23, .015) * (1. + .16 * sin(clock * 5.))
               : passed ? vec3(.02, 1.65, .26) : vec3(.12, .64, 1.25);
          up = position.y;
          across = position.x;
          vec4 p = instanceMatrix[3];
          vec2 view = cameraPosition.xz - p.xz;
          p.xz += vec2(view.y, -view.x) / max(.01, length(view)) * across * (activeGate ? 1.8 : 1.35);
          p.y += up * min(instanceMatrix[1][1], activeGate ? 62. : 24.);
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        varying vec3 tint;
        varying float up, across;
        void main() {
          float core = 1. - smoothstep(.21, .35, abs(across));
          float glow = 1. - smoothstep(0., 1., abs(across));
          float alpha = (core * .65 + glow * .45) * (1. - smoothstep(.17, 1., up));
          if (alpha < .025) discard;
          gl_FragColor = vec4(tint + vec3(.16) * (1. - smoothstep(0., .14, abs(across))), alpha);
        }`,
    });
    this.group = new THREE.InstancedMesh(ray, material, count * 2);
    const m = new THREE.Matrix4();
    t.gates.forEach((k, gate) => {
      for (const side of [-1, 1]) {
        const offset = side * gateHalf(t, k), x = t.x[k] - t.tz[k] * offset, z = t.z[k] + t.tx[k] * offset;
        this.group.setMatrixAt(2 * gate + (side > 0 ? 1 : 0), m.makeScale(1, w.cast?.tube[k] ? arch(GLASS, offset) + 0.6 : 1e3, 1).setPosition(x, height(w, x, z) - 1, z));
      }
    });
    this.group.frustumCulled = false;
  }
  of(s: Sled) { if (this.w.track.open) return Math.min(Math.max(s.passed,0),this.w.track.gates.length-1); return s.passed < 0 ? nextGate(this.w.track, s.along) : s.passed % this.w.track.gates.length; }
  spot(gate: number) { const t = this.w.track, k = t.gates[gate]; return { x: t.x[k], z: t.z[k] }; }
  light(s: Sled | null, clock: number) {
    this.group.visible = !!s;
    if (!s) return;
    const { uniforms } = this.group.material;
    uniforms.next.value = s.done ? this.w.track.gates.length : s.passed <= 0 ? -1 : this.of(s);
    uniforms.clock.value = clock;
  }
  mark(s: Sled, cam: THREE.PerspectiveCamera) {
    const { x, z } = this.spot(this.of(s)); return mark(x, height(this.w, x, z) + 14, z, s, cam);
  }
}
