import * as THREE from "three";
import { Build } from "./build";
import { seatBase } from "./figure";
import type { Spot } from "./extras";
import { plastic } from "./light";
import type { Circle } from "./sim";
import { damp } from "./util";
import { leg, Species } from "./wildlife";
import { height, type World } from "./world";

const SADDLE_BASE = 2.36, SADDLE_THICKNESS = 0.12;
export const SADDLE = seatBase(SADDLE_BASE + SADDLE_THICKNESS);
export interface Mount extends Spot { name: string; y: number; yaw: number; stride: number; /** How fast, forwards. */ pace: number; /** In the air: nose up, and rolled over to the right. */ air: { up: number; roll: number } | null; readonly seat: number; readonly gait: number; readonly side: number; readonly flies: boolean; readonly meshes: readonly THREE.Object3D[]; seated(on: boolean): void }
export interface Horse extends Mount { body: Species; /** In the way of walkers and sleds; gone while somebody rides. */ solid: Circle; ridden: boolean }
const HERD: [name: string, coat: number, dark: number, blanket: number][] = [["Biscuit", 0xb9783f, 0x4a2f1f, 0xc4161f], ["Pepper", 0x3a3d44, 0x1c1e23, 0x2a55c8], ["Snowball", 0xe6ddcf, 0x9a8f80, 0x2c7a3f]];
function horse(coat: number, dark: number, blanket: number) {
  const b = new Build(), eye = 0x111318, strap = 0x5e3921; b.box(0, 1.45, 0.1, 0.84, 0.86, 2.1, coat, false).box(0, 1.5, -0.75, 0.74, 0.92, 0.6, coat).bar([0, 2, -0.85], [0, 3.05, -1.5], 0.42, 0.62, coat).box(0, 2.86, -1.72, 0.44, 0.5, 0.62, coat).box(0, 2.76, -2.16, 0.36, 0.36, 0.5, coat).box(0, 2.74, -2.42, 0.38, 0.3, 0.14, dark);
  b.bar([0, 2.24, -0.58], [0, 3.32, -1.3], 0.14, 0.24, dark).box(0, 3.34, -1.62, 0.14, 0.16, 0.42, dark).bar([0, 2.2, 1.16], [0, 1, 1.5], 0.2, 0.2, dark); for (const s of [-1, 1]) b.box(s * 0.14, 3.34, -1.46, 0.11, 0.24, 0.1, coat).box(s * 0.225, 3.1, -1.82, 0.03, 0.11, 0.11, eye).box(s * 0.2, 2.82, -2.02, 0.05, 0.12, 0.5, strap).box(s * 0.43, 1.7, 0.1, 0.05, 0.62, 0.9, blanket).box(s * 0.46, 1.1, 0.02, 0.06, 0.8, 0.1, strap);
  return b.box(0, 2.31, 0.1, 0.9, 0.06, 0.95, blanket).box(0, SADDLE_BASE, 0.1, 0.56, SADDLE_THICKNESS, 0.72, strap, true).box(0, 2.4, -0.28, 0.22, 0.26, 0.12, strap).box(0, 2.4, 0.46, 0.5, 0.22, 0.1, strap).geometry();
}
export function saddleHorse(coat = HERD[0][1], dark = HERD[0][2], blanket = HERD[0][3]) {
  return new Species(1, horse(coat, dark, blanket), leg(1.52, 0.25, coat, dark), 1.52, 0.27, 0.78);
}
/** Three horses at a rail near the cabin, looking at it with the rail behind them, so that forward is free. Anybody on foot may take one. */
export class Horses {
  readonly group = new THREE.Group(); readonly all: Horse[]; readonly solids: Circle[] = []; private home: { x: number; z: number; yaw: number }[];
  constructor(private w: World, at: Spot) {
    const yaw = Math.atan2(at.x, -at.z), c = Math.cos(yaw), s = Math.sin(yaw), out = (x: number, z: number): Spot => ({ x: at.x + x * c - z * s, z: at.z + x * s + z * c }), b = new Build(); this.home = [-2.6, 0, 2.6].map(x => ({ ...out(x, 1.6), yaw: yaw + Math.PI }));
    for (const x of [-4, 0, 4]) { const p = out(x, -1.6); b.at(p.x, height(w, p.x, p.z) - 0.5, p.z, -yaw).box(0, 0, 0, 0.34, 2, 0.34, 0x5e3921, true); this.solids.push({ ...p, r: 0.4 }); } for (const [p, q] of [[-4, 0], [0, 4]] as const) for (const y of [0.75, 1.3]) { const f = out(p, -1.6), g = out(q, -1.6); b.at().bar([f.x, height(w, f.x, f.z) + y, f.z], [g.x, height(w, g.x, g.z) + y, g.z], 0.18, 0.18, 0x8a5a34); } for (const x of [-2, 2]) this.solids.push({ ...out(x, -1.6), r: 0.8 });
    const hay = out(0, -2.9); b.at(hay.x, height(w, hay.x, hay.z), hay.z, -yaw).box(-1, -0.2, 0, 1.7, 1, 1, 0xd9b45a, true).box(1, -0.2, 0, 1.7, 1, 1, 0xcfa64c, true).box(0, 0.8, 0, 1.7, 0.9, 1, 0xe0bd66, true); this.solids.push({ ...hay, r: 1.3 });
    const rail = new THREE.Mesh(b.geometry(), plastic()); rail.castShadow = rail.receiveShadow = true; this.group.add(rail);
    this.all = HERD.map(([name, coat, dark, blanket]) => { const body = saddleHorse(coat, dark, blanket), solid = { x: 0, z: 0, r: 1.2 }; this.group.add(...body.meshes); this.solids.push(solid); const h: Horse = { name, x: 0, y: 0, z: 0, yaw: 0, stride: 0, pace: 0, seat: SADDLE, gait: 1, side: 1.9, flies: true, meshes: body.meshes, seated: on => { h.ridden = on; }, body, solid, ridden: false, air: null }; return h; }); this.reset();
  }
  /** Back at the rail. */
  reset() { this.all.forEach((h, i) => { Object.assign(h, this.home[i]); h.y = height(this.w, h.x, h.z); h.pace = 0; h.ridden = false; h.air = null; }); this.update(0, 0); }
  /** The free horse next to somebody. */
  near(x: number, z: number) { return this.all.find(h => !h.ridden && Math.hypot(h.x - x, h.z - z) < 3.2) ?? null; }
  update(dt: number, clock: number) {
    this.all.forEach((h, i) => { if (!h.ridden) { h.pace *= 1 - damp(4, dt); h.y = height(this.w, h.x, h.z); } h.solid.x = h.x; h.solid.z = h.z; h.solid.r = h.ridden ? -9 : 1.2; const v = Math.abs(h.pace), go = Math.min(1, v / 9); h.body.pose(0, h.x, h.y + (h.air ? 0 : Math.abs(Math.sin(h.stride)) * 0.14 * go), h.z, h.yaw + (h.ridden ? 0 : Math.sin(clock * 0.4 + i * 2) * 0.04), 1, h.stride, 0.25 * Math.min(1, v) + 0.4 * go, v > 12 && !h.air ? Math.sin(h.stride) * 0.05 : 0, h.air?.up, h.air?.roll); h.body.flush(); });
  }
}
