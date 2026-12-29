import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Build } from "./build";
import { plastic } from "./light";
import type { Species } from "./pantry";
import type { SledId } from "./rider";
import { type Rig, shape } from "./rig";
import { leg, mammal, Species as Drawn } from "./wildlife";

type P3 = [number, number, number];
const TAN = 0xb9834c, MANE = 0x4f2f1c, CREAM = 0xf1e2bf, BLACK = 0x15181d, BEAM = 0xa87b4a, TINE = 0xf0e0bd, RED = 0xc4262e;
const NECK: P3 = [0, 2.5, -1.15], NAPE: P3 = [0, 0.95, -0.72];

const elkBody = () => new Build().box(0, 1.75, 0.15, 1.1, 1.1, 2.7, TAN, true).box(0, 1.65, 0.1, 0.98, 0.12, 2.5, MANE).box(0, 1.7, -1.05, 1.16, 1.2, 0.7, MANE).box(0, 1.85, 1.5, 1, 0.94, 0.12, CREAM).box(0, 2.3, 1.6, 0.22, 0.42, 0.14, CREAM).geometry();
const elkNeck = () => new Build().bar([0, -0.35, 0.3], NAPE, 0.56, 0.82, MANE).bar([0, -0.4, -0.15], [0, 0.5, -0.86], 0.4, 0.4, 0x3d2416).geometry();
function elkHead(asleep = false) {
  const b = new Build().box(0, -0.28, -0.4, 0.56, 0.58, 0.9, TAN).box(0, -0.26, -1.02, 0.4, 0.4, 0.5, 0xd3a878).box(0, -0.08, -1.28, 0.3, 0.2, 0.06, BLACK);
  for (const s of [-1, 1]) {
    const p = (x: number, y: number, z: number): P3 => [s * x, y, z];
    b.bar(p(0.24, 0.16, -0.08), p(0.66, 0.3, 0.06), 0.24, 0.1, TAN);
    if (asleep) b.box(s * 0.29, 0.02, -0.55, 0.04, 0.05, 0.2, BLACK); else b.box(s * 0.29, 0, -0.55, 0.05, 0.17, 0.17, BLACK).box(s * 0.315, 0.1, -0.58, 0.02, 0.06, 0.06, 0xffffff);
    b.bar(p(0.15, 0.24, -0.2), p(0.42, 0.72, 0.14), 0.15, 0.15, BEAM).bar(p(0.42, 0.7, 0.14), p(0.78, 1.36, 0.3), 0.14, 0.14, BEAM).bar(p(0.78, 1.34, 0.3), p(0.8, 1.98, 0.1), 0.12, 0.12, BEAM);
    for (const [from, to] of [[p(0.19, 0.3, -0.16), p(0.3, 0.52, -0.82)], [p(0.32, 0.54, 0), p(0.56, 0.86, -0.56)], [p(0.5, 0.86, 0.18), p(0.86, 1.2, -0.3)], [p(0.76, 1.32, 0.3), p(1.16, 1.78, 0)], [p(0.8, 1.9, 0.12), p(1.06, 2.34, 0.3)], [p(0.8, 1.9, 0.12), p(0.62, 2.4, -0.1)]]) b.bar(from, to, 0.1, 0.1, TINE);
  }
  return b.geometry();
}

const UP = new THREE.Matrix4(), TILT = new THREE.Matrix4();
class Elk extends Drawn {
  private parts: [THREE.InstancedMesh, THREE.InstancedMesh];
  constructor(n: number) {
    super(n, elkBody(), leg(1.9, 0.3, MANE, BLACK), 1.9, 0.36, 1.05);
    const part = (g: THREE.BufferGeometry) => { const m = new THREE.InstancedMesh(g, this.meshes[0].material, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.meshes.push(m); return m; };
    this.parts = [part(elkNeck()), part(elkHead())];
  }
  bend(i: number, graze: number) {
    const [neck, head] = this.parts; this.meshes[0].getMatrixAt(i, UP);
    neck.setMatrixAt(i, UP.multiply(TILT.makeTranslation(...NECK)).multiply(TILT.makeRotationX(-1.5 * graze)));
    head.setMatrixAt(i, UP.multiply(TILT.makeTranslation(...NAPE)).multiply(TILT.makeRotationX(1.05 * graze)));
  }
}
export function drawings(count: Record<Species, number>) {
  const elk = new Elk(count.elk), bear = mammal("bear", count.bear), antelope = mammal("antelope", count.antelope), all: Record<Species, Drawn> = { elk, bear, antelope };
  return { all, pose(s: Species, i: number, x: number, y: number, z: number, yaw: number, size: number, stride: number, swing: number, graze: number) { all[s].pose(i, x, y, z, yaw, size, stride, swing, s === "elk" ? 0 : -0.14 * graze); if (s === "elk") elk.bend(i, graze); } };
}

const LYING: Record<Species, { low: number; top: number; wide: number; fur: number; legs: number }> = { elk: { low: 1.65, top: 2.85, wide: 1.1, fur: TAN, legs: MANE }, bear: { low: 1.05, top: 2.55, wide: 1.75, fur: 0x5d3820, legs: 0x4d2f1c }, antelope: { low: 1.4, top: 2.35, wide: 0.85, fur: 0xc98a45, legs: 0xc98a45 } };
function resting(s: Species) {
  const { low, top, wide, fur, legs } = LYING[s], down = 0.14 - low, high = top + down, b = new Build(), side = wide / 2 + 0.95;
  for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; b.at(Math.cos(a) * (wide / 2 + 0.5), 0, Math.sin(a) * 2 + 0.1, -a).box(0, 0, 0, 1.1, 0.12 + k % 3 * 0.04, 0.42, k % 2 ? 0x2f6b46 : 0x3f8156); }
  b.at().box(0, 0.1, 0.45, wide + 0.14, high + 0.12, 1.5, RED); for (const z of [0, 0.45, 0.9]) b.box(0, 0.1, z, wide + 0.18, high + 0.14, 0.12, CREAM);
  for (const k of [-1, 1]) { for (const z of [-0.85, 1.35]) b.box(k * (wide / 2 + 0.08), 0.1, z - 0.15, 0.3, 0.3, 0.85, legs); if (s === "bear") b.box(k * 0.32, 2.33 + down, -2.63, 0.2, 0.2, 0.08, fur).box(k * 0.32, 2.36 + down, -2.67, 0.2, 0.05, 0.05, BLACK); }
  b.box(side, 0, 0.2, 0.12, 4.2, 0.12, 0xf4f6fa).box(side + 0.62, 3.3, 0.2, 1.12, 0.8, 0.07, 0xff7a1a, false).box(side + 0.62, 3.6, 0.2, 1.14, 0.2, 0.09, 0xfff3d0);
  b.box(side + 0.4, 1.7, 0.2, 0.62, 0.86, 0.07, 0xffcf3f).box(side + 0.4, 2.34, 0.2, 0.14, 0.12, 0.1, BLACK).box(side + 0.4, 1.86, 0.2, 0.4, 0.09, 0.1, 0x6b4a1c).box(side + 0.4, 2.06, 0.2, 0.4, 0.09, 0.1, 0x6b4a1c).bar([side, 2.75, 0.2], [side + 0.4, 2.5, 0.2], 0.05, 0.05, 0x6b4a1c);
  const at = (g: THREE.BufferGeometry, p: P3 = [0, 0, 0]) => g.translate(p[0], p[1] + down, p[2]);
  const nape: P3 = [0, NECK[1] + NAPE[1], NECK[2] + NAPE[2]];
  return mergeGeometries([b.geometry(), ...(s === "elk" ? [at(elkBody()), at(elkNeck(), NECK), at(elkHead(true), nape)] : [at(mammal(s, 1).meshes[0].geometry)])]);
}
const shiny = plastic({ roughness: 0.45 });
export function tagged(s: Species) { const m = new THREE.Mesh(resting(s), shiny); m.castShadow = m.receiveShadow = true; return m; }

function parcel() {
  const b = new Build(), canvas = 0xe9d6ab, rope = 0x8a5a2c; b.box(0, 0, 0, 1.3, 0.62, 1, canvas).box(0, 0.62, 0, 1.12, 0.12, 0.84, 0xf5e8c8);
  for (const x of [-0.36, 0.36]) b.box(x, -0.02, 0, 0.1, 0.79, 1.05, rope); b.box(0, 0.25, 0, 1.35, 0.09, 1.05, rope).box(0, 0.74, 0, 1.16, 0.05, 0.1, rope);
  b.bar([-0.3, 0.8, 0.12], [0.24, 0.84, -0.14], 0.18, 0.06, 0x2f6b46).bar([-0.2, 0.82, -0.16], [0.18, 0.86, 0.18], 0.14, 0.06, 0x3f8156).round(0, 0.84, 0, 0.09, 0.09, 0.1, 8, RED);
  return b.box(0.36, 0.1, 0.55, 0.3, 0.42, 0.05, 0xff7a1a).box(0.36, 0.4, 0.56, 0.08, 0.07, 0.06, 0xfff3d0).geometry();
}
const DECK: Record<SledId, readonly [y: number, z: number]> = { Aspen: [0.8, 2.1], Summit: [0.5, 0.62], Comet: [1.08, 1.93], Drifter: [1.3, 1.75], Badger: [0.98, 1.5], Otter: [0.82, 1.5], Kestrel: [1.05, 1.45] };
/** The wrapped animal on the back of a rider's own sled or horse. It leans with the sled. Hidden until the caller shows it. */
export function cargo(rig: Rig): THREE.Object3D {
  const m = new THREE.Mesh(shape("game parcel", parcel), shiny), [y, z] = DECK[rig.s.model]; m.name = "game parcel"; m.castShadow = true; m.visible = false;
  if (rig.horse) { m.position.set(0, 2.5, 1.12); m.scale.setScalar(0.7); } else m.position.set(0, y - 1.3, z);
  (rig.rider.parent ?? rig.group).add(m); return m;
}
