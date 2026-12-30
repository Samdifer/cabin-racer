import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Build } from "./build";
import { calf } from "./calf";
import type { Kit } from "./kit";
import { type Fit, PRIZE_FIT, prizeShape } from "./prizes";
import { faceless, isPrize, type Look, type SledId, STANDING } from "./rider";
import { smooth } from "./util";

type P3 = [number, number, number];
const BLACK = 0x15181d, METAL = 0xaab2bd, BONE = 0xece7d8, GOLD = 0xe0b040, WHITE = 0xf4f6fa, HIP = 1.15;
/** Hands and feet of somebody riding, measured from the seat. Every sled puts its handlebar where the hands are. */
const GRIP: P3 = [0.72, 1.72, -1.3];
const RIFLE = 0.42;
export { STANDING };
const SEATED_THIGH_BOTTOM = 0.87;
export const seatBase = (top: number) => top - SEATED_THIGH_BOTTOM * STANDING;
/** `referee` leaves out the right arm, which moves on its own and holds the flag. `ski` stands with bent knees on a pair of skis. */
export type Pose = "stand" | "rifle" | "ride" | "rest" | "referee" | "ski" | "grab" | "tuck";

export const TUCK = 0.94, LOOK = 0.12, SEAT = 1.08, NECK = SEAT + 1.2;
export function crouch(g: THREE.BufferGeometry) {
  const p = g.attributes.position, to = new Float32Array(p.count * 3), T = SEAT, N = NECK, cos = Math.cos(TUCK), sin = Math.sin(TUCK), neck = [T + (N - T) * cos, -(N - T) * sin];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let v = y, w = z;
    if (y >= N - 0.02) { const a = y - N, c = Math.cos(LOOK), s = Math.sin(LOOK); v = neck[0] + a * c + z * s; w = neck[1] + z * c - a * s; }
    else { const k = smooth(T - 0.1, T + 0.5, y) * smooth(-1.1, -0.42, z), a = y - T; v += (T + a * cos + z * sin - y) * k; w += (z * cos - a * sin - z) * k; }
    to[i * 3] = x; to[i * 3 + 1] = v; to[i * 3 + 2] = w;
  }
  g.morphAttributes.position = [new THREE.BufferAttribute(to, 3)]; g.computeBoundingSphere(); return g;
}

/** One brick-built person, 3.9 tall, facing -z. Standing people have their feet at 0; riders and sitters have their hips over the origin. */
export function person(l: Look, pose: Pose): THREE.BufferGeometry {
  const low = pose === "tuck" || pose === "grab", skiing = low || pose === "ski";
  const b = new Build(), bones = l.figure === "bones", robot = l.figure === "robot", bear = l.figure === "bear", kid = l.figure === "kid", sit = pose === "ride" || pose === "rest" || skiing, suit = l.outfit === "snowsuit", thin = bones ? 0.28 : l.old ? 0.15 : 0, lean = l.old ? 0.8 : 1;
  const drop = (kid && (!sit || skiing) ? 0.5 : 0) + (low ? .29 : 0), T = 1.25 - drop + (pose === "ride" ? -0.17 : 0), N = T + 1.2, hand = robot ? METAL : bones ? BONE : bear ? l.coat : l.skin, leg = bones ? BONE : suit ? l.coat : robot ? 0x5b6470 : l.legs, sleeve = { jacket: l.coat, puffer: l.accent, flannel: l.coat, racer: l.coat, waistcoat: WHITE, overalls: l.coat, snowsuit: l.coat }[l.outfit];
  // legs
  for (const s of [-1, 1]) {
    const x = s * 0.36, w = 0.6 - thin; if (!sit) { b.box(x, 0, 0, w, 1.05 - drop, 0.72 - thin, leg).box(x, 0, -0.08, 0.62, 0.2, 0.86, BLACK); continue; }
    if (skiing) {
      const hip = T - 0.08, k: P3 = [s * 0.42, hip * 0.6, low ? -.56 : -0.36], f: P3 = [s * 0.42, 0.3, 0.06]; b.bar([x, hip, 0.1], k, w * 0.9, 0.56 - thin, leg).bar(k, f, w * 0.86, 0.5 - thin, leg).box(f[0], 0.1, -0.06, 0.5, 0.36, 0.84, BLACK);
      b.box(f[0], 0, 0.05, 0.36, 0.1, 4.4, l.accent).bar([f[0], 0.05, -2.1], [f[0], 0.42, -2.62], 0.36, 0.1, l.accent).box(f[0], 0.1, -1.3, 0.12, 0.02, 1.2, WHITE); continue;
    }
    if (kid) { b.bar([x, HIP - 0.05, 0], [s * 0.42, HIP + 0.05, -0.95], w, 0.5, leg).box(s * 0.42, HIP - 0.2, -1.05, 0.56, 0.55, 0.22, BLACK); continue; }
    const knee: P3 = pose === "ride" ? [s * 0.62, 1.3, -0.72] : [s * 0.4, HIP + 0.02, -1], foot: P3 = pose === "ride" ? [s * 0.78, 0.36, -0.62] : [s * 0.42, 0.12, -1.08];
    b.bar([x, HIP, 0.1], knee, w * 0.9, 0.56 - thin, leg).bar(knee, foot, w * 0.86, 0.5 - thin, leg).box(foot[0], foot[1] - 0.14, foot[2] - 0.12, 0.52, 0.28, 0.86, BLACK);
  }
  b.box(0, T - 0.2, 0, 1.42 * lean, 0.24, 0.74 * lean, leg);
  // top: a tapered block, then the clothes on it as thin plates
  const slab = (y0: number, y1: number, grow: number, color: number) => { const at = (y: number) => (0.78 - ((y - T) / 1.2) * 0.22) * lean + grow, d = (y: number) => 0.4 - ((y - T) / 1.2) * 0.04 + grow; b.put([[-at(y0), y0, -d(y0)], [at(y0), y0, -d(y0)], [at(y0), y0, d(y0)], [-at(y0), y0, d(y0)], [-at(y1), y1, -d(y1)], [at(y1), y1, -d(y1)], [at(y1), y1, d(y1)], [-at(y1), y1, d(y1)]], [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], color); };
  const plate = (x: number, y: number, w: number, h: number, color: number, z = -0.42) => b.box(x, T + y, z, w, h, 0.07, color);
  slab(T, N, 0, l.outfit === "waistcoat" ? WHITE : l.coat);
  switch (l.outfit) {
    case "jacket": plate(0, 0, 0.1, 1.2, l.accent); plate(-0.38, 0.25, 0.34, 0.1, l.accent); plate(0.38, 0.25, 0.34, 0.1, l.accent); slab(N - 0.14, N, 0.05, l.accent);
      if (l.extra !== "backpack" && l.extra !== "cape") {
        const inside = 0.2, outside = 0.42;
        const stripe = (y: number, h: number, color: number, edge: number[][]) => {
          const points = [-1, 0, 1].flatMap((s): P3[] => {
            const x = s * 0.5 * lean, lo = T + y + Math.abs(s) * 0.26;
            return [[x, lo, outside], [x, lo + h, outside], [x, lo, inside], [x, lo + h, inside]];
          });
          b.put(points, [[0, 4, 5, 1], [4, 8, 9, 5], [2, 0, 1, 3], [8, 10, 11, 9], ...edge], color);
        };
        stripe(0.44, 0.09, BLACK, [[2, 6, 4, 0], [6, 10, 8, 4]]);
        stripe(0.53, 0.2, l.accent, [[1, 5, 7, 3], [5, 9, 11, 7]]);
      }
      break;
    case "puffer": for (let i = 0; i < 4; i++) slab(T + 0.03 + i * 0.3, T + 0.27 + i * 0.3, 0.09, l.coat); plate(0, 0, 0.1, 1.2, l.accent, -0.49); break;
    case "flannel": for (const y of [0.2, 0.55, 0.9]) slab(T + y, T + y + 0.1, 0.015, l.accent); for (const x of [-0.42, 0, 0.42]) for (const z of [-0.4, 0.4]) plate(x * 0.95, 0, 0.09, 1.18, l.accent, z); break;
    case "racer": slab(T + 0.42, T + 0.72, 0.02, l.accent); for (const x of [-0.3, 0.3]) plate(x, 0, 0.12, 1.18, l.accent); plate(0, 0.4, 0.4, 0.36, WHITE, -0.44); plate(0, 0.46, 0.09, 0.24, BLACK, -0.46); break;
    case "waistcoat": slab(T, T + 0.86, 0.03, l.coat); for (const s of [-1, 1]) { b.bar([s * 0.52, T + 0.82, -0.42], [s * 0.4, N, -0.36], 0.3, 0.1, l.coat); b.box(s * 0.45, T + 0.5, 0.4, 0.4, 0.7, 0.07, l.coat); } plate(0, 0.4, 0.16, 0.7, l.accent, -0.46); for (const y of [0.1, 0.3, 0.5]) plate(0.16, y, 0.07, 0.07, GOLD, -0.46); b.bar([-0.12, T + 0.3, -0.48], [-0.5, T + 0.42, -0.46], 0.05, 0.05, GOLD); break;
    case "overalls": plate(0, 0, 0.9, 0.75, l.legs); for (const s of [-1, 1]) { b.bar([s * 0.36, T + 0.7, -0.42], [s * 0.34, N, -0.34], 0.16, 0.06, l.legs); plate(s * 0.36, 0.6, 0.14, 0.14, l.accent, -0.46); b.bar([s * 0.36, N, 0.34], [s * 0.3, T, 0.42], 0.16, 0.06, l.legs); } break;
    case "snowsuit": slab(N - 0.36, N, 0.03, l.accent); slab(T + 0.42, T + 0.52, 0.02, WHITE); slab(T - 0.02, T + 0.12, 0.04, BLACK); plate(0, 0, 0.08, 1.2, METAL, -0.45); plate(0, -0.01, 0.2, 0.14, METAL, -0.47); plate(0.3, 0.6, 0.24, 0.16, BLACK); b.round(0, N - 0.12, 0, 0.5, 0.46, 0.22, 12, l.coat); break;
  }
  if (bones) for (const y of [0.2, 0.45, 0.7]) plate(0, y, 0.8 - y * 0.3, 0.1, BONE, -0.5);
  if (robot) { plate(0.3, 0.75, 0.3, 0.2, 0x54e0ff, -0.5); plate(-0.3, 0.75, 0.3, 0.2, 0xff5a3c, -0.5); }
  if (bear) for (let i = 0; i < 3; i++) plate(0, 0.12 + i * 0.28, 0.72 - Math.abs(i - 1) * 0.16, 0.28, 0xd9b48a, -0.47);
  // arms
  for (const s of [-1, 1]) {
    if (pose === "referee" && s > 0) continue; const sh: P3 = [s * 0.74 * (l.old ? 0.84 : 1), T + 0.98, 0], w = 0.34 - thin / 2;
    const el: P3 = pose === "ride" ? [s * 1.02, T + 0.62, -0.62] : pose === "rest" ? [s * 0.98, T + 0.35, -0.2] : low ? [s * .86,T + .4,-.5] : skiing ? [s * 1.04, T + 0.48, -0.22] : pose === "rifle" ? (s > 0 ? [0.94, T + 0.5, -0.4] : [-0.62, T + 0.5, -0.72]) : [s * 0.96, T + 0.5, 0.02], ha: P3 = pose === "ride" ? [s * GRIP[0], GRIP[1], GRIP[2]] : pose === "rest" ? [s * 0.4, T + 0.22, -0.66] : pose === "grab" ? [s*.45,.18,-.6] : pose === "tuck" ? [s*.46,T+.73,-.89] : skiing ? [s * 0.98, T + 0.34, -0.8] : pose === "rifle" ? [RIFLE, T + 0.64, s > 0 ? -0.9 : -1.5] : [s * 0.98, T + 0.02, -0.18];
    b.bar(sh, el, w, 0.38 - thin / 2, sleeve).bar(el, ha, w * 0.94, 0.34 - thin / 2, sleeve).box(ha[0], ha[1] - 0.15, ha[2] - 0.06, 0.3, 0.3, 0.3, hand);
    if (skiing && pose !== "grab") b.bar([ha[0], ha[1] + 0.2, ha[2] - 0.12], [s * 1.16, 0.16, 1.15], 0.09, 0.09, METAL).bar([s * 1.14, 0.3, 0.98], [s * 1.15, 0.24, 1.05], 0.34, 0.34, BLACK);
  }
  head(b, l, N);
  // extras
  if (l.extra === "scarf") b.round(0, N - 0.1, 0, 0.56, 0.52, 0.26, 12, l.accent).box(0.28, N - 0.78, -0.47, 0.24, 0.74, 0.08, l.accent);
  if (l.extra === "backpack") { b.box(0, T + 0.12, 0.66, 1, 1, 0.5, l.accent).box(0, T + 0.2, 0.96, 0.7, 0.45, 0.16, l.accent); for (const s of [-1, 1]) plate(s * 0.48, 0.1, 0.14, 1.06, l.accent, -0.44); }
  if (l.extra === "cape") { const y = pose === "ride" ? [T - 0.1, 1.5] : [Math.max(0.3, T - 0.95), 0.62]; b.put([[-0.5, N, 0.36], [0.5, N, 0.36], [0.85, y[0], y[1]], [-0.85, y[0], y[1]], [-0.5, N, 0.44], [0.5, N, 0.44], [0.85, y[0], y[1] + 0.08], [-0.85, y[0], y[1] + 0.08]], [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], l.accent); }
  return b.geometry();
}
function head(b: Build, l: Look, N: number) {
  const { figure: f, hatColor: c, hair: h } = l, bear = f === "bear", robot = f === "robot", bones = f === "bones", skin = robot ? METAL : bones ? BONE : l.skin, eye = robot ? 0x54e0ff : 0x16202a, face = faceless(l) ? "smile" : l.face;
  if (robot) b.box(0, N + 0.06, 0, 0.76, 0.76, 0.86, skin).round(0.48, N + 0.24, 0, 0.13, 0.13, 0.24, 8, 0x5b6470).round(-0.48, N + 0.24, 0, 0.13, 0.13, 0.24, 8, 0x5b6470); else b.round(0, N, 0, 0.44, 0.44, 0.84, 14, skin);
  const big = bones ? 0.17 : 0.1; for (const s of [-1, 1]) b.box(s * 0.16, N + 0.42, -0.44, big, big + 0.03, 0.05, eye); if (bones) b.box(0, N + 0.28, -0.44, 0.08, 0.1, 0.05, eye);
  if (face === "goggles") b.box(0, N + 0.36, -0.42, 0.78, 0.26, 0.16, 0xffa83a).box(0, N + 0.32, -0.38, 0.9, 0.34, 0.16, BLACK).round(0, N + 0.42, 0, 0.47, 0.47, 0.12, 14, BLACK);
  else if (face === "shades") b.box(0.2, N + 0.36, -0.45, 0.32, 0.2, 0.08, BLACK).box(-0.2, N + 0.36, -0.45, 0.32, 0.2, 0.08, BLACK).box(0, N + 0.48, -0.42, 0.86, 0.07, 0.1, BLACK);
  if (face === "moustache") b.bar([0, N + 0.27, -0.46], [0.3, N + 0.17, -0.42], 0.1, 0.13, h).bar([0, N + 0.27, -0.46], [-0.3, N + 0.17, -0.42], 0.1, 0.13, h); else if (face === "beard") b.round(0, N - 0.12, -0.04, 0.4, 0.49, 0.36, 12, h).box(0, N + 0.12, -0.5, 0.26, 0.06, 0.05, 0x5a2a20);
  if (face !== "beard") b.box(0, N + 0.13, -0.435, 0.24, 0.05, 0.05, eye);
  if (bear) { const y = N + 0.02; for (let i = 0; i < 8; i++) { const a = -0.62 + (i / 7) * (Math.PI + 1.24); b.box(Math.cos(a) * 0.52, y, Math.sin(a) * 0.5, 0.36, 0.95, 0.36, l.coat); } b.round(0, y + 0.86, 0, 0.62, 0.42, 0.26, 14, l.coat).box(0, y + 0.78, -0.56, 0.44, 0.2, 0.3, 0xd9b48a).box(0, y + 0.9, -0.72, 0.16, 0.1, 0.08, BLACK); for (const s of [-1, 1]) b.round(s * 0.42, y + 1, 0, 0.2, 0.14, 0.24, 8, l.coat); return; }
  switch (l.hat) {
    case "helmet": b.round(0, N + 0.56, 0, 0.6, 0.57, 0.42, 14, c).round(0, N + 0.98, 0, 0.57, 0.3, 0.24, 14, c).box(0, N + 0.66, -0.56, 0.96, 0.1, 0.42, BLACK).box(0, N + 0.7, 0, 0.2, 0.56, 1.18, l.accent).box(0, N + 0.58, 0.55, 0.52, 0.18, 0.11, BLACK).box(0, N + 0.63, 0.58, 0.32, 0.08, 0.09, l.accent); for (const s of [-1, 1]) b.box(s * 0.5, N + 0.08, 0.06, 0.16, 0.56, 0.7, c); b.box(0, N + 0.04, -0.52, 0.6, 0.18, 0.18, c); break;
    case "beanie": b.round(0, N + 0.54, 0, 0.53, 0.53, 0.2, 14, l.accent).round(0, N + 0.72, 0, 0.5, 0.3, 0.36, 14, c).round(0, N + 1.06, 0, 0.18, 0.14, 0.22, 8, l.accent); break;
    case "cowboy": b.round(0, N + 0.62, 0, 0.92, 0.92, 0.08, 16, c); for (const s of [-1, 1]) b.bar([s * 0.8, N + 0.68, -0.5], [s * 0.8, N + 0.68, 0.5], 0.28, 0.14, c); b.round(0, N + 0.68, 0, 0.5, 0.5, 0.14, 14, l.accent).round(0, N + 0.8, 0, 0.5, 0.4, 0.42, 14, c).box(0.2, N + 1.2, 0, 0.26, 0.1, 0.62, c).box(-0.2, N + 1.2, 0, 0.26, 0.1, 0.62, c); break;
    case "trapper": b.round(0, N + 0.54, 0, 0.58, 0.58, 0.26, 12, WHITE).round(0, N + 0.78, 0, 0.52, 0.42, 0.34, 12, c).box(0, N + 0.62, -0.54, 0.7, 0.32, 0.12, WHITE); for (const s of [-1, 1]) b.box(s * 0.52, N + 0.02, 0.04, 0.16, 0.62, 0.44, c).box(s * 0.62, N + 0.02, 0.04, 0.08, 0.4, 0.4, WHITE); break;
    case "cap": b.round(0, N + 0.6, 0, 0.49, 0.44, 0.34, 14, c).box(0, N + 0.6, -0.62, 0.7, 0.08, 0.52, l.accent).round(0, N + 0.94, 0, 0.08, 0.08, 0.06, 6, l.accent); break;
    default: if (!l.old) b.round(0, N + 0.62, 0, 0.52, 0.42, 0.32, 14, h); b.box(0, N + 0.2, 0.36, 0.86, 0.6, 0.26, h); for (const s of [-1, 1]) b.box(s * 0.45, N + 0.34, 0.1, 0.14, 0.42, 0.5, h);
      if (l.old) { b.box(0.05, N + 0.83, 0.02, 0.5, 0.06, 0.6, h); for (const s of [-1, 1]) b.bar([s * 0.07, N + 0.6, -0.46], [s * 0.3, N + 0.58, -0.42], 0.07, 0.1, h).bar([s * 0.28, N + 0.34, -0.39], [s * 0.38, N + 0.28, -0.3], 0.04, 0.05, 0xc99678).box(s * 0.16, N + 0.36, -0.435, 0.16, 0.03, 0.04, 0xc99678); for (const y of [0.68, 0.75]) b.box(0, N + y, -0.42, 0.36, 0.025, 0.05, 0xc99678); } else if (l.hat === "short") b.box(0.12, N + 0.62, -0.42, 0.62, 0.18, 0.18, h); else b.box(0, N + 0.66, -0.4, 0.8, 0.14, 0.18, h);
      if (l.hat === "long") { b.box(0, N - 0.55, 0.42, 0.98, 1.1, 0.24, h); for (const s of [-1, 1]) b.box(s * 0.5, N - 0.3, 0.16, 0.16, 0.8, 0.4, h); }
      if (l.hat === "bun") b.round(0, N + 0.92, 0.16, 0.24, 0.28, 0.2, 10, h).round(0, N + 1.12, 0.16, 0.28, 0.16, 0.16, 10, h);
  }
}
export function rifle(l: Look, color: number) {
  const y = l.figure === "kid" ? 1.45 : 1.95;
  return new Build().box(RIFLE, y - 0.15, -0.64, 0.2, 0.42, 0.44, color).box(RIFLE, y, -1.22, 0.24, 0.34, 0.8, BLACK, true).box(RIFLE, y + 0.1, -2.1, 0.13, 0.13, 1, METAL).box(RIFLE, y + 0.47, -1.15, 0.18, 0.18, 0.6, GOLD).geometry();
}
/** The referee's right arm and flag, hanging down from the shoulder at the origin. */
export function flagArm(l: Look) {
  const b = new Build().box(0, -1.02, 0, 0.27, 1.06, 0.3, l.outfit === "waistcoat" ? WHITE : l.coat).box(0, -1.24, 0, 0.3, 0.28, 0.3, l.skin).box(0, -3.7, 0, 0.1, 2.7, 0.1, 0x5b3a26);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) b.box(0.05 + (i + 0.5) * 0.3, -3.6 + j * 0.3, Math.sin(i * 1.1) * 0.1, 0.3, 0.3, 0.06, (i + j) % 2 ? BLACK : WHITE); return b.geometry();
}
export const SHOULDER: P3 = [0.65, 2.23, 0];

/** Where things sit on each sled: the rider's hips, the headlamp, the flames and the wings, which clear boots, boards and pipes. */
export const FIT: Record<SledId, Fit> = {
  Aspen: { seat: 0.82, lift: 0, lamp: [0.8, 0.62, -2.72], tail: 2.75, wing: { y: 0.58, z: 1, span: 1.5 } }, Summit: { seat: -0.85, lift: 0, lamp: [0.8, 0.62, -3.62], tail: 3.75, wing: { y: 0.58, z: 0.55, span: 1.9 } },
  Comet: { seat: 0.82, lift: -0.1, lamp: [1.1, 0.5, -2.62], tail: 2.95, wing: { y: 0.68, z: 1.04, span: 1.5 } }, Drifter: { seat: 0.6, lift: 0.12, lamp: [0.7, 1.02, -2.3], tail: 3.6, wing: { y: 0.72, z: 0.8, span: 1.7 } },
  ...PRIZE_FIT,
};
export function sledWing(span: number, hull: number, trim: number) {
  const b = new Build();
  b.box(-.1,-.06,0,.36,.17,.48,BLACK)
    .box(span*.25,0,-.1,span*.5,.1,.7,hull,true)
    .box(span*.75,0,0,span*.5,.1,.5,hull,true)
    .box(span*.58,.105,0,.14,.03,.5,WHITE)
    .box(span,-.04,0,.12,.38,.54,trim)
    .box(span,.34,0,.12,.05,.44,WHITE);
  return b.geometry();
}

/** A separate mesh with the pivot on its leading edge. */
export const sledFlap = (span: number, trim: number) => new Build()
  .box(span*.62,-.06,.18,span*.7,.12,.35,trim)
  .box(span*.62,-.055,.36,span*.7,.12,.11,WHITE)
  .box(span*.88,.061,.16,span*.15,.018,.24,GOLD).geometry();
/** The bare sled, nose at -z, runners at 0. Two are the printed kit, the others were drawn for the game in the same scale. */
export function sledShape(id: SledId, kit: Kit, hull: number, trim: number) {
  if (id === "Aspen" || id === "Summit") { const g = kit.sled(id, hull, trim, [id]); return id === "Aspen" ? g : mergeGeometries([g, calf(true).scale(0.92, 0.92, 0.92).translate(0, 1.16, 3.05)]); }
  if (isPrize(id)) return prizeShape(id, hull, trim, [GRIP[0], GRIP[1] + FIT[id].lift, GRIP[2] + FIT[id].seat]);
  const b = new Build(), fast = id === "Comet", { seat, lift } = FIT[id], grip = GRIP[2] + seat, gy = GRIP[1] + lift, back = fast ? 2.7 : 3.4;
  for (const s of [-1, 1]) {
    const x = s * (fast ? 0.86 : 0.92), w = fast ? 0.3 : 0.44; b.box(x, 0, -1.75, w, 0.12, 2.1, trim).bar([x, 0.06, -2.75], [x, 0.42, -3.15], w, 0.12, trim).bar([x, 0.1, -1.7], [s * 0.4, 0.62, -1.3], 0.16, 0.16, 0x8b929b).bar([x, 0.1, -2.1], [s * 0.4, 0.55, -1.9], 0.12, 0.12, 0x8b929b).box(x, 0.1, -1.75, w * 0.4, 0.14, 0.7, BLACK);
    b.box(s * 0.78, 0.3 + lift, seat - 0.1, 0.42, 0.1, 2.7, trim).round(s * 0.72, gy - 0.02, grip, 0.1, 0.1, 0.14, 8, BLACK);
  }
  b.box(0, 0.02, back / 2 + 0.25, 1.05, 0.62, back, BLACK); for (let z = 0.5; z < back + 0.3; z += 0.42) b.box(0, 0, z, 1.12, 0.06, 0.16, 0x3a4048); b.box(0, 0.6, back / 2 + 0.2, 1.12, 0.34 + lift, back, hull);
  b.box(0, 0.92 + lift, seat + 0.4, 0.86, 0.26, 2, 0x23262c).bar([-0.86, gy, grip], [0.86, gy, grip], 0.12, 0.12, BLACK).bar([0, 1, grip - 0.35], [0, gy, grip], 0.16, 0.16, BLACK);
  if (fast) {
    b.wedge(-2.7, -0.7, 0.55, 0.86, 0.28, 0.46, 1.16, hull); b.wedge(-2.72, -0.72, 0.16, 0.24, 0.4, 0.5, 1.21, trim); b.wedge(-0.7, 0.4, 0.86, 0.5, 0.35, 1.16, 1.05, hull); b.wedge(-1.15, -0.55, 0.42, 0.6, 1, 1.02, 1.62, 0x3c5a72);
    for (const s of [-1, 1]) b.box(s * 0.84, 0.5, -1.05, 0.12, 0.3, 1.1, trim).bar([s * 0.62, 0.78, 1], [s * 0.62, 0.9, 3], 0.26, 0.26, 0x8b929b).box(s * 0.62, 0.95, 2.45, 0.1, 1, 0.3, BLACK).box(s * 1.1, 1.72, 2.5, 0.1, 0.5, 0.8, hull);
    b.box(0, 1.92, 2.5, 2.2, 0.1, 0.66, trim);
  } else {
    b.wedge(-2.3, -0.9, 0.72, 0.92, 0.4, 1.1, 1.5, hull); b.wedge(-0.9, 0.1, 0.92, 0.5, 0.45, 1.5, 1.2, hull); b.box(0, 1.14, -1.62, 0.5, 0.36, 1.1, trim).box(0, 0.62, -2.36, 1.1, 0.24, 0.16, BLACK); b.wedge(-1.05, -0.72, 0.6, 0.72, 1.4, 1.42, 2.35, 0x3c5a72);
    b.bar([0.78, 0.9, -1.2], [0.78, 2.1, -1.2], 0.2, 0.2, BLACK).bar([0.78, 2.08, -1.2], [0.78, 2.08, -1.55], 0.24, 0.2, BLACK).bar([-0.5, 1.1, -2.2], [-0.5, 1.1, -2.75], 0.14, 0.14, 0x8b929b).bar([0.5, 1.1, -2.2], [0.5, 1.1, -2.75], 0.14, 0.14, 0x8b929b).bar([-0.62, 1.1, -2.75], [0.62, 1.1, -2.75], 0.14, 0.14, 0x8b929b);
    b.box(0, 1.06, 2.75, 1.3, 0.1, 1.5, 0x8b929b).box(-0.34, 1.16, 2.7, 0.5, 0.7, 0.7, trim).box(-0.34, 1.86, 2.55, 0.2, 0.1, 0.2, BLACK).bar([0.02, 1.36, 2.7], [0.66, 1.36, 2.7], 0.42, 0.42, 0xb3202c).box(0, 0.3, 3.62, 1, 0.5, 0.12, trim);
  }
  return b.geometry();
}
