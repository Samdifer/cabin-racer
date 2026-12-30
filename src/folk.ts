import * as THREE from "three";
import { Build } from "./build";
import type { Spot } from "./extras";
import { person, STANDING } from "./figure";
import { plastic } from "./light";
import { conifer, glowMat, sign } from "./props";
import type { Look } from "./rider";
import { ERIC, SANTA } from "./rider";
import type { Circle } from "./sim";
import { damp, wrapAngle } from "./util";
import { height, type World } from "./world";

const LOG = 0x8a5a34, DARK = 0x5e3921, SNOWY = 0xeaf0f8, RED = 0xc4161f;
/** Somebody who stands outside with a place of their own behind them, and turns to whoever comes close. Local +z is the front. */
export class Host {
  readonly group = new THREE.Group(); readonly solids: Circle[] = []; readonly x: number; readonly z: number; readonly y: number; readonly yaw: number; private man: THREE.Mesh; private turn = 0;
  constructor(protected w: World, at: Spot, look: Look, build: (h: Host) => void, /** Which way it faces: towards the cabin unless told. */ yaw = Math.atan2(-at.x, -at.z)) {
    this.yaw = yaw; this.group.position.set(at.x, height(w, at.x, at.z), at.z); this.group.rotation.y = this.yaw; this.y = this.group.position.y; const p = this.out(0, 2.4); this.x = p.x; this.z = p.z;
    this.man = new THREE.Mesh(person(look, "stand"), plastic()); this.man.rotation.order = "YXZ"; this.man.scale.setScalar(STANDING); this.man.position.set(0, height(w, p.x, p.z) - this.y, 2.4); this.man.castShadow = true; this.group.add(this.man); this.solids.push({ ...p, r: 0.6 }); build(this);
  }
  /** From the place's own metres to the world's. */
  out(x: number, z: number): Spot { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), p = this.group.position; return { x: p.x + x * c + z * s, z: p.z - x * s + z * c }; }
  solid(x: number, z: number, r: number) { this.solids.push({ ...this.out(x, z), r }); }
  add(b: Build, glow?: Build, power = 2) { const m = new THREE.Mesh(b.geometry(), plastic({}, 0)); m.castShadow = m.receiveShadow = true; this.group.add(m); if (glow) this.group.add(new THREE.Mesh(glow.geometry(), glowMat(0xffc870, power))); }
  board(text: string, sub: string, bg: string, x: number, y: number, z: number, wide: number) { const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide * 0.1875), new THREE.MeshStandardMaterial({ map: sign(text, sub, bg, "#fff6e0"), roughness: 0.5 })); m.position.set(x, y, z); this.group.add(m); }
  update(dt: number, clock: number, who: Spot[]) { let want = 0, low = 14; for (const p of who) { const d = Math.hypot(p.x - this.x, p.z - this.z); if (d < low) { low = d; want = Math.atan2(p.x - this.x, p.z - this.z) - this.yaw; } } this.turn += wrapAngle(want - this.turn) * damp(5, dt); this.man.rotation.set(0, Math.PI + this.turn, Math.sin(clock * 1.7) * 0.025); }
}
/** Eric Young's hut: the park, the cabins and the fish all in one. */
export const eric = (w: World, at: Spot) => new Host(w, at, ERIC, h => {
  const b = new Build(), glow = new Build(); b.box(0, -1.2, -1.2, 5.2, 1.3, 4.6, 0x7d848e); for (let i = 0; i < 4; i++) b.box(0, 0.1 + i * 0.8, -1.4, 4.6 - (i % 2) * 0.1, 0.77, 3.4 - (i % 2) * 0.1, i % 2 ? LOG : 0x774c2b);
  b.at(0, 0, -1.4).gable(3.3, 5.6, 4.6, 1.9, 0x2c7a3f).at().box(0.9, 0.1, 0.36, 1.1, 2.2, 0.12, DARK).box(1.25, 1.1, 0.44, 0.12, 0.12, 0.1, 0xd9a93a).box(-1.1, 1.3, 0.36, 1.5, 1, 0.1, DARK); glow.box(-1.1, 1.42, 0.4, 1.26, 0.76, 0.08, 0xffffff);
  b.box(-3.4, 0, 1.3, 1.6, 0.5, 0.7, LOG, true).box(-3.6, 0.5, 1.3, 0.5, 0.45, 0.4, 0x2a55c8); for (let i = 0; i < 3; i++) b.box(2.95, 0, -0.6 + i * 0.5, 0.35, 0.9 + i * 0.12, 0.35, DARK).bar([2.95, 0.5, -0.6 + i * 0.5], [2.75, 3, -0.9 + i * 0.3], 0.05, 0.05, 0x23272f); // a bench with a tackle box, and three rods against the wall
  h.add(b, glow); h.board("PARK RANGER", "BIRDS  ·  CABINS  ·  FISH", "#2c5a34", 0, 3.72, 0.98, 3.8); for (const x of [-1.5, 0, 1.5]) h.solid(x, -1.4, 1.7); h.solid(-3.4, 1.3, 0.8);
});
/** Three kinds of tree to choose from: name, how wide, how tall, and the colour of the needles. */
export const TREES = [{ name: "tall one", wide: 0.8, high: 1.12, tint: 0xffffff }, { name: "round one", wide: 1.28, high: 0.88, tint: 0xffffff }, { name: "blue one", wide: 1, high: 1, tint: 0xa9c4ff }];
/** A Christmas tree with its foot at y = 0. */
export function spruce(k: number, size: number) { const t = TREES[k], m = new THREE.Mesh(conifer(0), plastic({ color: t.tint })); m.scale.set(t.wide * size, t.high * size, t.wide * size); m.castShadow = true; return m; }
/** Where the three samples stand, in Santa's own metres. */
const ROW: [number, number][] = [[-4.9, 1.6], [5.2, 1.6], [-9.2, 0.2]];
export class SantasTrees extends Host {
  readonly samples: Spot[];
  constructor(w: World, at: Spot) {
    super(w, at, SANTA, h => {
      const b = new Build(), glow = new Build(); for (const x of [-2.4, 2.4]) { for (let i = 0; i < 8; i++) b.box(x, -0.6 + i * 0.62, -1.4, 0.42, 0.6, 0.42, i % 2 ? SNOWY : RED, i === 7).box(x, -0.6 + i * 0.62, 0.7, 0.42, 0.6, 0.42, i % 2 ? RED : SNOWY, i === 7); } b.at(0, 0, -0.35).gable(4.3, 5.8, 3.4, 1.5, RED).at().box(0, 5.62, -0.35, 5.9, 0.24, 0.5, SNOWY).box(0, 0, -0.6, 3.6, 1, 0.9, DARK).box(0, 1, -0.6, 3.9, 0.14, 1.1, LOG, true).box(-1, 1.16, -0.6, 0.8, 0.6, 0.6, 0x2c7a3f).box(-1, 1.16, -0.6, 0.16, 0.62, 0.62, 0xffc233).box(0.1, 1.16, -0.7, 0.6, 0.45, 0.6, RED).box(1.1, 1.16, -0.5, 0.35, 0.4, 0.35, SNOWY); // presents, and cocoa
      for (let i = 0; i < 9; i++) glow.box(-2.4 + i * 0.6, 4.05 - Math.sin((i / 8) * Math.PI) * 0.35, 0.95, 0.15, 0.2, 0.15, 0xffffff); h.add(b, glow, 3); h.board("SANTA'S TREES", "TAKE ONE HOME", "#8e1f26", 0, 4.5, 1.42, 4.6); for (const x of [-1.6, 0, 1.6]) h.solid(x, -0.6, 1); for (const x of [-2.4, 2.4]) h.solid(x, 0.7, 0.4);
    });
    this.samples = ROW.map(([x, z], k) => { const p = this.out(x, z), m = spruce(k, 0.56); m.position.set(x, height(w, p.x, p.z) - this.y, z); this.group.add(m); this.solids.push({ ...p, r: 1.5 }); return p; });
  }
}
