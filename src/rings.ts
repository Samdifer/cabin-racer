import * as THREE from "three";
import { Build } from "./build";
import { type Course, middle, type Ring, type RingKind } from "./course";
import { glowMat } from "./props";
import type { Sled } from "./sim";
import { mark } from "./spots";

const COLOR: Record<RingKind, number> = { gold: 0xffb01f, blue: 0x2f9bff, swing: 0xff4fa0, finish: 0xf4f7ff }, BRICKS = 28;
/** A hoop of bricks one metre across the middle of its rim, facing you. */
export function hoop(r: number, thick: number, second?: number) {
  const b = new Build(), long = (Math.PI * 2 * r) / BRICKS; for (let i = 0; i < BRICKS; i++) { const a = (i / BRICKS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), wide = i % 2 ? thick : thick * 0.72, at = (u: number, v: number, z: number): [number, number, number] => [c * (r + v) - s * u, s * (r + v) + c * u, z], u = long * 0.49, z = wide / 2; b.put([at(-u, 0, -z), at(u, 0, -z), at(u, wide, -z), at(-u, wide, -z), at(-u, 0, z), at(u, 0, z), at(u, wide, z), at(-u, wide, z)], [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [3, 2, 6, 7], [5, 6, 2, 1], [0, 3, 7, 4]], second !== undefined && i % 2 ? second : 0xffffff); }
  return b.geometry();
}
const Z = new THREE.Vector3(0, 0, 1), N = new THREE.Vector3(), scale = new THREE.Vector3(), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion();
const face = (r: Ring) => Q.setFromUnitVectors(Z, N.set(r.nx, r.ny, r.nz));
/** The rings in the sky. All of them hang there; the one a player has to take next burns, in that player's picture only. */
export class Rings {
  readonly group = new THREE.Group(); private sets: { mesh: THREE.InstancedMesh; rings: Ring[] }[] = []; private next: THREE.Mesh; private glow = glowMat(0xffffff, 1); private hot = new THREE.Color();
  constructor(readonly course: Course) {
    for (const kind of Object.keys(COLOR) as RingKind[]) { const rings = course.rings.filter(r => r.kind === kind), mesh = new THREE.InstancedMesh(hoop(16, 1.7), glowMat(COLOR[kind], 0.55), rings.length); mesh.frustumCulled = false; this.group.add(mesh); this.sets.push({ mesh, rings }); rings.forEach((r, i) => mesh.setMatrixAt(i, M.compose(P.set(r.x, r.y, r.z), face(r), scale.setScalar(r.r/16)))); }
    this.next = new THREE.Mesh(hoop(1, 0.2), this.glow); this.next.frustumCulled = false; this.group.add(this.next); this.group.visible = false;
  }
  update(time: number) { const { mesh, rings } = this.sets.find(s => s.rings[0].kind === "swing")!; rings.forEach((r, i) => { const m = middle(r, time); mesh.setMatrixAt(i, M.compose(P.set(m.x, m.y, m.z), face(r), scale.setScalar(r.r/16))); }); mesh.instanceMatrix.needsUpdate = true; }
  of(s: Sled) { return this.course.rings[s.ring % this.course.rings.length]; }
  /** Set the next ring alight for one picture; null shows none. */
  light(s: Sled | null, time: number, clock: number) {
    this.next.visible = !!s; if (!s) return; const r = this.of(s), m = middle(r, time); this.next.position.set(m.x, m.y, m.z); this.next.quaternion.copy(face(r)); this.next.scale.setScalar(r.r - 0.6); this.next.scale.z = r.r * 1.6;
    this.hot.setHex(COLOR[r.kind]); this.glow.emissive.copy(this.hot).lerp(N1, 0.35); this.glow.emissiveIntensity = 2 + Math.sin(clock * 7) * 0.6;
  }
  mark(s: Sled, time: number, cam: THREE.PerspectiveCamera) { const r = this.of(s), m = middle(r, time); return mark(m.x, m.y + r.r + 4, m.z, s, cam); }
}
const N1 = new THREE.Color(0xffffff);
