import * as THREE from "three";
import { Build } from "./build";
import { type Kit, merge } from "./kit";

/** A place to stand and press use, in cabin metres. */
export interface Spot { x: number; z: number; radius: number }
export const CABIN_RACK: Spot = { x: -4.2, z: 0.9, radius: 1.8 };
export const GARAGE_BENCH: Spot = { x: -1.6, z: 2.6, radius: 1.8 };
export const STALLS = [-0.5, 2.1].map(z => ({ x: 5.4, z, yaw: Math.PI / 2 }));
/** Sleds drive in and out along x, `half` to either side of `z`, as far as `deep`. The doorway catches one that comes in up to `mouth` off the middle. */
export const LANE = { z: 0.8, half: 1.4, mouth: 1.9, deep: 6.2 };
const ROOM = { door: -6.4, x0: -5.6, hallStart: 1.6, x1: 10.4, z0: -2.4, bench: 4.72, z1: 7.1 }, CEILING = 4.96, SLAB = 0.04;
export const WALKOUT_STUDS: [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number] = [1.6, -0.02, -1.61, 9.61, 5, 5.61];
export const HEADROOM = 2.4;

/** On the garage floor. `y` is above the ground at the cabin. */
export function isGarage(x: number, y: number, z: number): boolean { return y > -1 && y < 3.6 && x > ROOM.door && x < ROOM.x1 && z > ROOM.z0 && z < (x < ROOM.hallStart ? ROOM.bench : ROOM.z1); }
export function underCover(p: {x:number; y:number; z:number}, ground: number) {
  const y = p.y - ground;
  return isGarage(p.x, y, p.z) || (y > -1 && y < 3.6 && p.x > -11.3 && p.x <= ROOM.door && Math.abs(p.z - LANE.z) < LANE.mouth);
}
export function dismount(s: {x: number; y: number; z: number; yaw: number}, ground: number): [number, number] {
  if (s.x >= 2.2 && isGarage(s.x, s.y - ground, s.z)) return [s.x - 3.6, s.z];
  return [s.x + Math.cos(s.yaw) * 2.6, s.z + Math.sin(s.yaw) * 2.6];
}

/** Getting off a sled can put you in a wall or in the bench. This is the nearest clear floor. */
export function clearFloor(x: number, y: number, z: number): [x: number, z: number] {
  if (y < -1 || y > 3.6 || x < ROOM.door - 0.5 || x > ROOM.x1 + 0.8 || z < ROOM.z0 - 0.85 || z > ROOM.z1) return [x, z];
  const [near, far] = x < 2.2 ? [-1.1, 2.7] : [-1.85, 4.3]; return [Math.min(x, 9.8), Math.min(far, Math.max(near, z))];
}

const OAK = 0x9c6b3f, PLY = [0xb98f5e, 0xb0854f, 0xc09866], IRON = 0x24272d, STEEL = 0x9aa2ac, RED = 0xc4261f, GOLD = 0xffc233, WHITE = 0xf4f6fa, RUBBER = 0x17181b, YELLOW = 0xf2b81c, WALNUT = 0x5a3521, GOODS = [RED, 0x2a62b8, YELLOW, 0x2c7a4f, 0xf28417, WHITE];
const GLYPHS_3X5: Record<string, string> = { A: "010101111101101", B: "110101110101110", E: "111100110100111", F: "111100110100100", G: "011100101101011", I: "111010010010111", L: "100100100100111", M: "101111111101101", O: "010101101101010", R: "110101110101101", S: "011100010001110", Y: "101101010010010", 1: "010110010010111", 2: "110001010100111" };
function letterWidth(text: string, dot: (across: number, up: number) => void) {
  let x = 0; for (const c of text) { if (c === " ") { x += 2; continue; } if (c === "'") { dot(x, 4); dot(x, 3); x += 2; continue; } [...GLYPHS_3X5[c]].forEach((on, i) => { if (on === "1") dot(x + (i % 3), 4 - Math.floor(i / 3)); }); x += 4; } return x - 1;
}
function raisedSign(b: Build, text: string, y: number, z: number, px: number, color: number) { const w = letterWidth(text, () => {}); letterWidth(text, (i, k) => b.box((i + 0.5 - w / 2) * px, y + k * px, z, px, px, 0.06, color)); }

function gun(b: Build, x: number, y: number, z: number) { b.box(x, y, z, 0.62, 0.2, 0.2, IRON).box(x + 0.52, y + 0.05, z, 0.5, 0.1, 0.1, STEEL).box(x + 0.78, y + 0.02, z, 0.12, 0.15, 0.15, GOLD).box(x - 0.36, y + 0.04, z, 0.12, 0.12, 0.12, GOLD); for (const s of [-0.18, 0, 0.18]) b.box(x + s, y + 0.2, z, 0.08, 0.05, 0.14, STEEL); }
function missile(b: Build, x: number, y: number, z: number) { b.box(x, y, z, 0.9, 0.22, 0.22, WHITE).box(x + 0.56, y + 0.03, z, 0.24, 0.16, 0.16, 0xe34d22).box(x + 0.72, y + 0.07, z, 0.1, 0.08, 0.08, 0xe34d22).box(x - 0.36, y + 0.08, z, 0.22, 0.05, 0.5, RED).box(x - 0.36, y - 0.12, z, 0.22, 0.46, 0.05, RED).box(x + 0.2, y - 0.005, z, 0.08, 0.23, 0.23, GOLD); }

function workbench(b: Build, hull: Build, neon: Build) {
  const x0 = -3.95, x1 = 0.75, mid = (x0 + x1) / 2, wide = x1 - x0, z = 4.2, top = 1.5; hull.box(mid, 0, z, wide, top, 1.04, 0);
  for (let i = 0; i < 4; i++) b.box(mid, top - 0.14, 3.81 + i * 0.26, wide, 0.14, 0.25, i % 2 ? 0xc58f55 : 0xb98149); b.box(mid, 1.18, 3.75, wide - 0.2, 0.18, 0.08, OAK).box(mid, 0.4, 4.28, wide - 0.2, 0.08, 0.84, OAK);
  for (const x of [x0 + 0.12, x1 - 0.12]) for (const lz of [3.82, 4.6]) b.box(x, 0, lz, 0.2, top - 0.14, 0.2, WALNUT);
  b.box(-0.05, SLAB, 4.25, 1.2, 1.3, 0.86, 0x2a62b8); for (let i = 0; i < 4; i++) b.box(-0.05, 0.12 + i * 0.31, 3.8, 1.1, 0.27, 0.06, 0x3975cf).box(-0.05, 0.25 + i * 0.31, 3.75, 0.5, 0.05, 0.05, STEEL);
  GOODS.slice(0, 4).forEach((c, i) => b.box(-3.4 + i * 0.62, 0.48, 4.25, 0.5, 0.44, 0.6, c).box(-3.4 + i * 0.62, 0.62, 3.93, 0.3, 0.14, 0.03, WHITE));
  b.box(-3.5, top, 4.02, 0.42, 0.14, 0.42, IRON).box(-3.5, top + 0.14, 4.1, 0.3, 0.24, 0.2, 0x2f6f8f).box(-3.5, top + 0.14, 3.76, 0.3, 0.24, 0.14, 0x2f6f8f).box(-3.5, top + 0.2, 3.88, 0.1, 0.1, 0.34, STEEL).box(-3.5, top + 0.2, 3.62, 0.44, 0.05, 0.05, STEEL);
  b.round(-2.95, top, 4.5, 0.14, 0.14, 0.05, 10, IRON).bar([-2.95, top + 0.05, 4.5], [-2.95, top + 0.75, 4.55], 0.05, 0.05, STEEL).bar([-2.95, top + 0.75, 4.55], [-2.8, top + 0.95, 4.1], 0.05, 0.05, STEEL).round(-2.8, top + 0.82, 4.08, 0.17, 0.07, 0.16, 10, RED);
  for (const [i, c] of [0xf2b81c, 0x1f2328, RED].entries()) b.box(-0.12 + i * 0.24, top, 4.45, 0.18, 0.34, 0.14, c).box(-0.17 + i * 0.24, top + 0.34, 4.45, 0.07, 0.08, 0.07, WHITE); b.box(0.35, top, 3.98, 0.42, 0.04, 0.32, 0xb8442f).box(0.3, top + 0.04, 4.02, 0.26, 0.05, 0.2, 0xd2694f);
  const wall = 4.68, P = 4.64; b.box(mid, 1.62, wall, wide, 2.02, 0.06, 0xd9b27c).box(mid, 1.58, wall - 0.01, wide + 0.08, 0.07, 0.1, WALNUT).box(mid, 3.62, wall - 0.01, wide + 0.08, 0.07, 0.1, WALNUT);
  for (let i = 0; i < 29; i++) for (let k = 0; k < 11; k++) if ((i + k) % 2) b.put([[x0 + 0.1 + i * 0.16, 1.8 + k * 0.17, 4.645], [x0 + 0.13 + i * 0.16, 1.8 + k * 0.17, 4.645], [x0 + 0.13 + i * 0.16, 1.83 + k * 0.17, 4.645], [x0 + 0.1 + i * 0.16, 1.83 + k * 0.17, 4.645]], [[0, 3, 2, 1]], 0x7a5a36);
  for (let i = 0; i < 7; i++) { const x = -3.75 + i * 0.17, h = 0.34 + i * 0.07; b.box(x, 3.35 - h, P, 0.06, h, 0.04, STEEL).box(x, 3.33, P, 0.14, 0.1, 0.05, STEEL).box(x, 3.27 - h, P, 0.13, 0.1, 0.05, STEEL); }
  b.box(-3.55, 1.95, P, 0.07, 0.6, 0.06, OAK).box(-3.55, 2.5, P - 0.02, 0.34, 0.13, 0.12, IRON); for (let i = 0; i < 5; i++) b.box(-3.1 + i * 0.14, 2.2, P, 0.03, 0.26, 0.03, STEEL).box(-3.1 + i * 0.14, 2.44, P, 0.075, 0.2, 0.075, GOODS[i]);
  b.box(0.05, 2.98, P, 0.86, 0.2, 0.03, STEEL).box(0.52, 2.93, P, 0.22, 0.32, 0.06, 0xd9822b); for (let i = 0; i < 3; i++) { const x = -0.3 + i * 0.3; b.bar([x - 0.05, 2.35, P], [x + 0.04, 2.7, P], 0.05, 0.05, GOODS[i]).bar([x + 0.05, 2.35, P], [x - 0.04, 2.7, P], 0.05, 0.05, GOODS[i]).box(x, 2.68, P, 0.08, 0.14, 0.05, STEEL); } b.box(0.1, 2.12, P, 0.9, 0.05, 0.05, IRON); for (let i = 0; i < 7; i++) b.round(-0.26 + i * 0.12, 2.16, P - 0.02, 0.025 + i * 0.004, 0.025 + i * 0.004, 0.1, 7, STEEL);
  const cx = GARAGE_BENCH.x; b.box(cx, top, 4.02, 2.1, 0.24, 0.66, IRON).box(cx, top + 0.24, 4.02, 1.96, 0.02, 0.54, 0x2c6a45); for (const s of [-1, 1]) b.box(cx + s * 1.02, top - 0.01, 3.72, 0.12, 0.28, 0.12, GOLD).box(cx + s * 0.6, top + 0.06, 3.67, 0.16, 0.14, 0.04, STEEL);
  gun(b, cx - 0.55, top + 0.25, 3.92); gun(b, cx + 0.35, top + 0.25, 4.14); b.box(cx, top + 0.22, 4.42, 2.1, 1, 0.1, IRON).box(cx, top + 0.3, 4.36, 1.94, 0.84, 0.03, 0x2c6a45); missile(b, cx - 0.05, top + 0.72, 4.24);
  for (const s of [-0.3, 0.3]) b.box(cx + s, top + 0.66, 4.3, 0.08, 0.34, 0.12, STEEL); neon.box(cx, top + 0.245, 3.695, 1.96, 0.035, 0.03, 0xffffff).box(cx, top + 1.22, 4.42, 2.1, 0.035, 0.1, 0xffffff);
  b.at(cx, 0, 4.7, Math.PI).box(0, 3.8, 0.02, 2.7, 0.76, 0.1, IRON); neon.at(cx, 0, 4.7, Math.PI); raisedSign(neon, "ARMORY", 3.93, 0.09, 0.1, 0xffffff); b.at(); neon.at();
}
function stores(b: Build, hull: Build) {
  const back = ROOM.z0, chest = -2.85, shelf = -0.45; hull.box(chest, 0, back + 0.37, 1.7, 2.15, 0.74, 0).box(shelf, 0, back + 0.35, 2.2, 3.4, 0.7, 0);
  b.box(chest, 0.16, back + 0.35, 1.7, 1.14, 0.68, RED).box(chest, 1.3, back + 0.33, 1.6, 0.05, 0.6, IRON).box(chest, 1.35, back + 0.33, 1.6, 0.72, 0.6, 0xd8322a).box(chest, 2.07, back + 0.33, 1.66, 0.08, 0.66, RED);
  for (const x of [-0.7, 0.7]) for (const z of [0.14, 0.58]) b.round(chest + x, SLAB, back + z, 0.08, 0.08, 0.13, 8, RUBBER);
  for (let i = 0; i < 4; i++) b.box(chest, 0.22 + i * 0.265, back + 0.7, 1.56, 0.23, 0.04, 0xe03c33).box(chest, 0.38 + i * 0.265, back + 0.73, 1.3, 0.04, 0.04, STEEL); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.box(chest + s * 0.39, 1.4 + i * 0.21, back + 0.64, 0.74, 0.18, 0.03, 0xe8483e).box(chest + s * 0.39, 1.52 + i * 0.21, back + 0.67, 0.5, 0.03, 0.03, STEEL);
  b.box(chest - 0.3, 2.15, back + 0.32, 0.72, 0.3, 0.34, YELLOW).box(chest - 0.3, 2.45, back + 0.32, 0.4, 0.07, 0.08, IRON).round(chest + 0.5, 2.15, back + 0.34, 0.09, 0.07, 0.32, 10, 0x2a62b8);
  for (const x of [-1.06, 1.06]) for (const z of [0.06, 0.64]) b.box(shelf + x, 0, back + z, 0.08, 3.4, 0.08, IRON); for (let k = 0; k < 5; k++) b.box(shelf, 0.14 + k * 0.8, back + 0.35, 2.2, 0.06, 0.66, STEEL);
  for (let i = 0; i < 3; i++) b.round(shelf - 0.7 + i * 0.7, 0.2, back + 0.36, 0.3, 0.3, 0.08, 14, STEEL).round(shelf - 0.7 + i * 0.7, 0.28, back + 0.36, 0.12, 0.3, 0.16, 14, IRON).round(shelf - 0.7 + i * 0.7, 0.44, back + 0.36, 0.07, 0.07, 0.1, 8, GOLD);
  for (let i = 0; i < 6; i++) b.box(shelf - 0.85 + i * 0.34, 1, back + 0.38, 0.26, 0.42, 0.34, i % 3 ? 0x1f2328 : RED).box(shelf - 0.85 + i * 0.34, 1.12, back + 0.56, 0.18, 0.18, 0.02, i % 2 ? YELLOW : WHITE).box(shelf - 0.78 + i * 0.34, 1.42, back + 0.38, 0.08, 0.07, 0.08, YELLOW);
  for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) b.box(shelf - 0.84 + i * 0.42, 1.8 + k * 0.29, back + 0.4 - k * 0.05, 0.37, 0.24, 0.4, GOODS[(i + k * 2) % 5]).box(shelf - 0.84 + i * 0.42, 1.88 + k * 0.29, back + 0.61 - k * 0.05, 0.2, 0.09, 0.02, WHITE);
  for (const [i, c] of [0xe34d22, 0x1f8f86, WHITE].entries()) helmet(b, shelf - 0.7 + i * 0.7, 2.6, back + 0.36, c); b.box(shelf - 0.4, 3.4, back + 0.35, 0.9, 0.42, 0.5, PLY[0]).box(shelf + 0.55, 3.4, back + 0.35, 0.6, 0.32, 0.46, PLY[2]);
}
function helmet(b: Build, x: number, y: number, z: number, color: number) { b.round(x, y, z, 0.2, 0.25, 0.16, 12, color).round(x, y + 0.16, z, 0.25, 0.23, 0.14, 12, color).round(x, y + 0.3, z, 0.23, 0.1, 0.12, 12, color).box(x, y + 0.14, z + 0.2, 0.34, 0.15, 0.12, 0x10151c).box(x, y + 0.02, z + 0.21, 0.24, 0.1, 0.1, color); }
function hung(b: Build) {
  const z = ROOM.z0 + 0.16, cx = 4.2, cy = 3.3, L = 0.95, r = 0.42, n = 34, long = 4 * L + 2 * Math.PI * r; for (let i = 0; i < n; i++) {
    let d = (i / n) * long, x = 0, y = 0, a = 0; if (d < 2 * L) { x = d - L; y = r; } else if ((d -= 2 * L) < Math.PI * r) { a = d / r; x = L + Math.sin(a) * r; y = Math.cos(a) * r; } else if ((d -= Math.PI * r) < 2 * L) { x = L - d; y = -r; a = Math.PI; } else { a = Math.PI + (d - 2 * L) / r; x = -L + Math.sin(a) * r; y = Math.cos(a) * r; }
    const c = Math.cos(a), s = Math.sin(a), at = (k: number, z1: number): [number, number, number] => [cx + x + s * k, cy + y + c * k, z1]; b.bar(at(0, z - 0.13), at(0, z + 0.13), 0.2, 0.06, RUBBER).bar(at(0.07, z - 0.12), at(0.07, z + 0.12), 0.05, 0.1, i % 3 ? 0x2b2d31 : 0x3a3d42);
  }
  for (const s of [-1, 1]) b.box(cx + s * 0.7, cy + r - 0.12, z, 0.06, 0.06, 0.34, STEEL);
  b.box(7.3, 3.5, ROOM.z0 + 0.05, 3, 0.16, 0.08, OAK); for (let i = 0; i < 4; i++) { const x = 6.1 + i * 0.8; b.box(x, 3.5, ROOM.z0 + 0.16, 0.05, 0.05, 0.18, STEEL); if (i % 2) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, e = ((k + 1) / 12) * Math.PI * 2; b.bar([x + Math.sin(a) * 0.24, 3.16 + Math.cos(a) * 0.38, ROOM.z0 + 0.14], [x + Math.sin(e) * 0.24, 3.16 + Math.cos(e) * 0.38, ROOM.z0 + 0.14], 0.07, 0.05, RUBBER); } else helmet(b, x, 2.98, ROOM.z0 + 0.3, GOODS[i + 1]); }
  const e = ROOM.x1 - 0.08; for (const [i, c] of [0xe34d22, 0x1f8f86].entries()) { const at = 0.3 + i * 0.9; b.box(e, 1.9, at, 0.07, 1.9, 0.3, c).bar([e, 3.8, at], [e - 0.24, 4.1, at], 0.3, 0.07, c).box(e - 0.06, 2.6, at, 0.1, 0.4, 0.12, IRON); }
  b.round(e - 0.14, 1.3, 3.1, 0.14, 0.14, 0.62, 12, RED).round(e - 0.14, 1.92, 3.1, 0.14, 0.05, 0.08, 12, RED).box(e - 0.14, 2, 3.1, 0.07, 0.1, 0.24, IRON).box(e, 1.24, 3.1, 0.06, 0.95, 0.4, WHITE);
}
function spares(kit: Kit, b: Build, hull: Build) {
  const x = 5.9, z = 5.95, up = 2.3; for (const px of [1.92, 9.92]) for (const pz of [4.84, 7]) { b.box(px, SLAB, pz, 0.14, 2.7, 0.14, 0x2f5f9e).box(px, SLAB, pz, 0.3, 0.05, 0.3, IRON); hull.box(px, 0, pz, 0.16, 2.7, 0.16, 0); }
  for (const pz of [4.84, 7]) b.box(x, up - 0.24, pz, 8, 0.22, 0.1, 0xf28417); for (const px of [1.92, 9.92]) b.box(px, up - 0.24, z, 0.1, 0.16, 2.1, 0x2f5f9e).box(px, 1.1, z, 0.08, 0.08, 2.1, 0x2f5f9e); for (let i = 0; i < 9; i++) b.box(3 + i * 0.725, up - 0.06, z, 0.3, 0.06, 2.2, PLY[i % 3]);
  hull.box(x, 0, z, 7.7, 1.45, 2.04, 0).box(x, up - 0.24, z, 8, 0.24, 2.2, 0).box(x, up, z, 5.8, 1.45, 2.04, 0);
  return ([["Summit", 0x2c7a4f, 0xf3e7c8, SLAB], ["Aspen", 0x7c3f98, 0xffc233, up]] as const).map(([model, paint, trim, y]) => ({ g: kit.sled(model, paint, trim, [model]), m: new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, y, z), color: null }));
}
function hall(b: Build, hull: Build, tubes: Build) {
  const { x0, door, hallStart, x1, z0, bench, z1 } = ROOM, slab = (from: Build, c: number) => from.box((door + hallStart) / 2, -0.3, (z0 + bench) / 2, hallStart - door, 0.3 + SLAB, bench - z0, c).box((hallStart + x1) / 2, -0.3, (z0 + z1) / 2, x1 - hallStart, 0.3 + SLAB, z1 - z0, c); slab(b, 0x8f9296); slab(hull, 0);
  const panels = (from: number, to: number, at: number, along: "x" | "z") => { const n = Math.round((to - from) / 1.2), w = (to - from) / n; for (let i = 0; i < n; i++) { const m = from + (i + 0.5) * w; if (along === "x") b.box(m, 0, at, w - 0.02, CEILING, 0.08, PLY[i % 3]); else b.box(at, 0, m, 0.08, CEILING, w - 0.02, PLY[i % 3]); } if (along === "x") hull.box((from + to) / 2, 0, at, to - from, CEILING, 0.08, 0); else hull.box(at, 0, (from + to) / 2, 0.08, CEILING, to - from, 0); };
  panels(-4.8, hallStart, bench + 0.04, "x"); panels(bench, z1, hallStart, "z"); panels(hallStart, x1, z1 + 0.04, "x"); hull.box((x0 + x1) / 2, CEILING - 0.06, (z0 + z1) / 2, x1 - x0, 0.06, z1 - z0, 0);
  for (const z of [-1.2, 1.2, 3.6, 5.2]) b.box((hallStart + x1) / 2, 4.5, z, x1 - hallStart, CEILING - 4.5, 0.26, OAK); b.box(5.9, 4.2, (z0 + z1) / 2, 0.4, 0.05, z1 - z0, IRON).box(5.9, 4.25, (z0 + z1) / 2, 0.1, 0.2, z1 - z0, IRON).box(5.9, 4.45, (z0 + z1) / 2, 0.4, 0.05, z1 - z0, IRON);
  const wide = 4.7; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, e = ((i + 1) / 10) * Math.PI * 2; b.put([[-5.2 + Math.cos(a) * 0.33, 4.3 + Math.sin(a) * 0.33, LANE.z - wide / 2], [-5.2 + Math.cos(e) * 0.33, 4.3 + Math.sin(e) * 0.33, LANE.z - wide / 2], [-5.2 + Math.cos(e) * 0.33, 4.3 + Math.sin(e) * 0.33, LANE.z + wide / 2], [-5.2 + Math.cos(a) * 0.33, 4.3 + Math.sin(a) * 0.33, LANE.z + wide / 2]], [[0, 3, 2, 1]], i % 2 ? 0xb9c0c8 : 0xa4acb5); }
  b.box(-5.5, 3.8, LANE.z, 0.07, 0.4, wide, 0xb9c0c8).box(-5.5, 3.72, LANE.z, 0.12, 0.1, wide, YELLOW); for (const s of [-1, 1]) { const z = LANE.z + s * 2.36; b.box(-5.5, SLAB, z, 0.14, 4, 0.08, STEEL); for (let i = 0; i < 6; i++) b.box(-5.7, SLAB + i * 0.3, z, 0.12, 0.3, 0.1, i % 2 ? IRON : YELLOW); }
  const line = (x: number, z: number, w: number, d: number, c = YELLOW) => b.box(x, SLAB, z, w, 0.012, d, c); STALLS.forEach(({ x, z }, i) => { for (const s of i ? [1.18] : [-1.18, 1.3]) line(x + 0.6, z + s, 8, 0.09); line(9.95, z, 0.09, 2.3); b.box(10.15, SLAB, z, 0.2, 0.2, 1.7, YELLOW); letterWidth(String(i + 1), (across, up) => line(1.95 + up * 0.17, z + (across - 1) * 0.17, 0.17, 0.17, WHITE)); });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.at(-4.9 + i * 1.5, 0, LANE.z).put([[0, SLAB + 0.012, s * 0.5], [0.2, SLAB + 0.012, s * 0.5], [0.6, SLAB + 0.012, 0], [0.4, SLAB + 0.012, 0]], [s > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]], YELLOW); b.at();
  for (const [x, z, long] of [[-1.6, 1.4, 3], [3.7, 0.4, 2.6], [8, 0.4, 2.6], [8, 4.4, 2.6]]) { b.box(x, 4.34, z, long + 0.2, 0.1, 0.42, WHITE); for (const s of [-0.1, 0.1]) tubes.box(x, 4.27, z + s, long, 0.07, 0.08, 0xffffff); for (const s of [-1, 1]) b.box(x + s * long * 0.4, 4.44, z, 0.03, CEILING - 4.44, 0.03, IRON); }
  b.round(9.55, 0.3, 3.95, 0.36, 0.36, 1, 14, 0x2a62b8).round(9.55, 1.3, 3.95, 0.36, 0.16, 0.14, 14, 0x2a62b8).round(9.55, SLAB, 3.95, 0.3, 0.3, 0.28, 10, IRON).box(9.55, 1.42, 3.95, 0.5, 0.26, 0.3, IRON).round(9.2, 1.1, 3.95, 0.09, 0.09, 0.05, 10, WHITE); hull.box(9.55, 0, 3.95, 0.74, 1.6, 0.74, 0);
  b.at(-10.46, 0, LANE.z, -Math.PI / 2).box(0, 3.92, 0.02, 4.76, 0.86, 0.1, 0x20483a).box(0, 3.86, 0.02, 4.9, 0.07, 0.16, 0xe9d9b0).box(0, 4.78, 0.02, 4.9, 0.07, 0.16, 0xe9d9b0); raisedSign(b, "BOB'S GARAGE", 4.1, 0.08, 0.1, 0xffe3a0); b.at();
}
function rifles(b: Build, hull: Build, neon: Build) {
  const wide = 2.5, at = [-5.58, 5.12, CABIN_RACK.z] as const; hull.box(at[0] + 0.24, at[1], at[2], 0.48, 3.4, wide, 0); b.at(...at, Math.PI / 2); neon.at(...at, Math.PI / 2);
  b.box(0, 0, 0.05, wide, 3.4, 0.08, WALNUT).box(0, 0, 0.26, wide, 0.62, 0.42, 0x6b4129).box(0, 0.62, 0.27, wide + 0.06, 0.07, 0.48, WALNUT).box(0, 3.36, 0.24, wide + 0.1, 0.1, 0.46, WALNUT); for (const s of [-1, 1]) b.box(s * (wide / 2 - 0.05), 0.6, 0.18, 0.1, 2.8, 0.3, WALNUT).box(s * 0.6, 0.12, 0.48, 1.08, 0.4, 0.04, 0x7d4e31).box(s * 0.6, 0.3, 0.52, 0.2, 0.06, 0.05, GOLD);
  for (const y of [1.15, 2.2]) b.box(0, y, 0.16, wide - 0.2, 0.12, 0.16, 0x7d4e31); b.box(0, 0.69, 0.27, wide - 0.2, 0.03, 0.4, 0x2c6a45);
  for (const [i, c] of [0xe34d22, 0x1f8f86, 0xb07a45].entries()) { const x = (i - 1) * 0.68; b.box(x, 0.72, 0.36, 0.14, 0.5, 0.3, c).box(x, 1.18, 0.33, 0.16, 0.7, 0.22, IRON).box(x, 1.86, 0.31, 0.08, 0.74, 0.08, STEEL).box(x, 2.56, 0.31, 0.12, 0.1, 0.12, IRON).box(x, 1.3, 0.5, 0.12, 0.46, 0.12, GOLD).box(x, 1.24, 0.2, 0.09, 0.14, 0.12, IRON); }
  raisedSign(b, "RIFLES", 2.86, 0.12, 0.075, GOLD); neon.box(0, 3.33, 0.34, wide - 0.3, 0.03, 0.06, 0xffffff); b.at(); neon.at();
}
/** Everything the garage and the rifle rack add to the cabin, in cabin metres. `hull` is not drawn: it is what you walk into. */
export function garage(kit: Kit) {
  const b = new Build(), hull = new Build(), tubes = new Build(), neon = new Build(); hall(b, hull, tubes); workbench(b, hull, neon); stores(b, hull); hung(b); rifles(b, hull, neon); const sleds = spares(kit, b, hull);
  return { look: merge([{ g: b.geometry(), m: new THREE.Matrix4(), color: null }, ...sleds]), hull: hull.geometry(), tubes: tubes.geometry(), neon: neon.geometry() };
}
