import * as THREE from "three";
import { Build } from "./build";
import { person, STANDING } from "./figure";
import { saddleHorse } from "./horse";
import { outdoor, plastic } from "./light";
import { glowMat, sign } from "./props";
import { LORETTA } from "./rider";
import type { Circle } from "./sim";
import { height, type World } from "./world";

export const CENTER = { x: 3485, z: -1898 }, FLOOR = 0.3;
const HALF_WIDTH = 18, HALF_DEPTH = 8;
export const TABLES = [[7.6, 1], [12.2, 1], [7.6, 5.2], [12.2, 5.2]] as const, CHAIR_OUT = 1.2, ROCKER = { x: 16.4, z: 2.7, turn: -2.4 };
const HALF_DOOR = 3, LINTEL = 5.4, DIVIDER_X = -4, CEILING = 5.8;
const BARN = { x: 3509, z: -1831 }, PEN = { x: 3546, z: -1831, r: 7.5 }, FIELD = { x0: 3502.5, x1: 3557, z0: -1842, z1: -1818 };
const GATE = { x: 3527, half: 2.5 };

const GREEN = 0x1f6b4a, MOSS = 0x237552, PINE = 0x184f38, WHITE = 0xf4f1e6, SNOW = 0xf4f8ff, DARK = 0x4a3526, OAK = 0x7a5230, IRON = 0x24272d, STEEL = 0x8b929c, RED = 0xc4161f, CREAM = 0xf3ead6, STRAW = 0xd9b45a;
const HONEY = [0xd9a45f, 0xcf9650, 0xe0b06c, 0xd49d58], PLANK = [0xa8713f, 0x9c6636, 0xb37a45, 0xa06a3a], DECK = [0x7d5a3c, 0x735137, 0x866243], STONE = [0x8d8a86, 0x77746f, 0xa39e96, 0x6a6762, 0x958a7c], GOODS = [RED, 0x2a55c8, 0xf2b632, 0x2c7a3f, 0xf28417, 0x7b4fa3, WHITE, 0x2aa6a6];
const pick = (a: readonly number[], i: number) => a[i % a.length];

const FIRE = { x: 17, y: 1.2, z: -1 };
export const firelitPine = () => outdoor(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true }), 0, { name: "lodge", attribute: "", vertex: "vHook = position;", color: /* glsl */ `
  { float fire = exp(-length(vHook-vec3(${FIRE.x.toFixed(1)},${FIRE.y.toFixed(1)},${FIRE.z.toFixed(1)}))/3.6)*(1.+.12*sin(clock*9.)+.08*sin(clock*23.));
    float face = .3+.1*geoN.y+.06*geoN.x+.04*geoN.z;
    totalEmissiveRadiance += diffuseColor.rgb*(vec3(1.,.84,.62)*face+vec3(1.,.5,.18)*fire*.7); }` });

function siding(b: Build, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) {
  const n = Math.round((y1 - y0) / 0.42), h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) { const t = i % 2 ? 0.34 : 0.42; b.box((x0 + x1) / 2, y0 + i * h, (z0 + z1) / 2, x1 - x0 || t, h, z1 - z0 || t, i % 2 ? GREEN : MOSS); }
}
function pane(b: Build, glow: Build, x: number, y: number, z: number, w: number, h: number, bars: number, frame = WHITE) {
  glow.box(x, y, z, w, h, 0.08, 0xffffff); b.box(x, y - 0.22, z + 0.06, w + 0.5, 0.22, 0.24, frame).box(x, y + h, z + 0.06, w + 0.5, 0.26, 0.24, frame);
  for (const s of [-1, 1]) b.box(x + s * (w / 2 + 0.11), y, z + 0.05, 0.22, h, 0.2, frame);
  for (let i = 1; i < bars; i++) b.box(x - w / 2 + (i * w) / bars, y, z + 0.05, 0.09, h, 0.1, frame); b.box(x, y + h * 0.62, z + 0.05, w, 0.09, 0.1, frame);
}
const mesh = (b: Build, m: THREE.Material, shade = true) => { const o = new THREE.Mesh(b.geometry(), m); o.castShadow = o.receiveShadow = shade; return o; };
function board(text: string, sub: string, bg: string, fg: string, w: number, x: number, y: number, z: number, yaw = 0, lit = 0) {
  const map = sign(text, sub, bg, fg, 768, 144), m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.1875), new THREE.MeshStandardMaterial({ map, roughness: 0.5, ...(lit ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: lit } : {}) }));
  m.position.set(x, y, z); m.rotation.y = yaw; return m;
}

function outside(b: Build, glow: Build) {
  const F = HALF_DEPTH + 0.24, up = FLOOR;
  b.box(0, -1.6, 0, 36.2, 1.7, 16.2, STONE[1]); for (let i = 0; i < 44; i++) b.box(-17.7 + i * 0.823, -0.6, HALF_DEPTH + 0.1, 0.78, 0.66 + (i % 3) * 0.05, 0.16, pick(STONE, i * 3));
  siding(b, -HALF_WIDTH, -4, HALF_DEPTH, HALF_DEPTH, 0.1, 9.2); siding(b, -4, -HALF_DOOR, HALF_DEPTH, HALF_DEPTH, 0.1, 6.2); siding(b, HALF_DOOR, HALF_WIDTH, HALF_DEPTH, HALF_DEPTH, 0.1, 6.2); siding(b, -HALF_DOOR, HALF_DOOR, HALF_DEPTH, HALF_DEPTH, LINTEL, 6.2);
  siding(b, -HALF_WIDTH, -4, -HALF_DEPTH, -HALF_DEPTH, 0.1, 9.2); siding(b, -4, HALF_WIDTH, -HALF_DEPTH, -HALF_DEPTH, 0.1, 6.2); siding(b, -HALF_WIDTH, -HALF_WIDTH, -HALF_DEPTH, HALF_DEPTH, 0.1, 9.2); siding(b, HALF_WIDTH, HALF_WIDTH, -HALF_DEPTH, HALF_DEPTH, 0.1, 6.2); siding(b, -4, -4, -HALF_DEPTH, HALF_DEPTH, 6.2, 9.2);
  for (const z of [-HALF_DEPTH, HALF_DEPTH]) for (const [x, h] of [[-HALF_WIDTH, 9.2], [HALF_WIDTH, 6.2], [-4, 9.2]]) b.box(x, x === -4 ? 6.2 : 0.1, z, 0.56, x === -4 ? 3 : h - 0.1, 0.56, WHITE);
  b.at(-11, 0, -0.3).gable(9.2, 14.8, 16.6, 2.5, PINE).gable(9.5, 14.2, 15.4, 2.35, SNOW).at(7.1, 0, -0.3).gable(6.2, 22.4, 16.6, 2.5, PINE).gable(6.5, 21.6, 15.4, 2.35, SNOW).at();
  const step = (x: number, w: number, y0: number, y1: number) => { siding(b, x - w / 2, x + w / 2, HALF_DEPTH, HALF_DEPTH, y0, y1); b.box(x, y1, HALF_DEPTH, w + 0.6, 0.24, 0.8, WHITE).box(x, y1 + 0.24, HALF_DEPTH, w + 0.4, 0.16, 0.66, SNOW, true); for (let i = 0; i < w - 0.5; i += 0.9) b.box(x - w / 2 + 0.45 + i, y1 - 0.24, F + 0.06, 0.28, 0.24, 0.22, WHITE); };
  step(-11, 14.2, 9.2, 10); step(-11, 10.6, 10.4, 11.2); step(-11, 6.6, 11.6, 12.3); step(11, 14, 6.2, 7); step(11, 9, 7.4, 8.2); step(0, 8, 6.2, 6.8);
  const arch: [number, number, number][] = []; for (const z of [HALF_DEPTH - 0.2, F]) for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; arch.push([11 + Math.cos(a) * 2.6, 8.6 + Math.sin(a) * 1.5, z]); }
  const ring = Array.from({ length: 13 }, (_, i) => i); b.put(arch, [ring.map(i => 13 + i), [...ring].reverse(), ...ring.slice(1).map(i => [i - 1, i, 13 + i, 12 + i])], MOSS);
  for (let i = 0; i < 12; i++) { const p = arch[i], q = arch[i + 1]; b.bar([p[0], p[1] + 0.06, HALF_DEPTH], [q[0], q[1] + 0.06, HALF_DEPTH], 0.62, 0.2, WHITE); }
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3, c = Math.cos(a) * 0.55, s = Math.sin(a) * 0.55; b.bar([11 - c, 9.2 - s, F + 0.08], [11 + c, 9.2 + s, F + 0.08], 0.13, 0.13, WHITE); }
  for (const x of [-14.6, -8.2]) { pane(b, glow, x, 1.1, F, 3.6, 2.4, 3); b.box(x, 0.3, F + 0.05, 4, 0.55, 0.14, PINE); }
  for (const x of [-13.3, -8.7]) { pane(b, glow, x, 5.75, F, 1.9, 2.5, 2, PINE); b.box(x, 8.5, F + 0.08, 2.7, 0.16, 0.34, WHITE); }
  for (const x of [-16.2, -11, -5.8]) { pane(b, glow, x, 6.7, F, 1.3, 1.4, 2); for (const s of [-1, 1]) b.box(x + s * 0.98, 6.55, F + 0.02, 0.42, 1.7, 0.12, PINE); }
  for (let i = 0; i < 24; i++) b.box(-16.56 + i * 0.483, 5.36, 9.5, 0.47, 0.18, 2.6, pick(DECK, i)); b.box(-11, 5.04, 10.7, 11.7, 0.34, 0.24, DARK).box(-11, 5.04, 8.5, 11.7, 0.34, 0.24, DARK).box(-11, 6.52, 10.68, 11.7, 0.14, 0.2, OAK).box(-11, 5.68, 10.68, 11.6, 0.1, 0.12, OAK).box(-11, 6.66, 10.68, 11.6, 0.09, 0.24, SNOW);
  for (let x = -16.6; x < -5.2; x += 0.42) b.box(x, 5.54, 10.68, 0.09, 1, 0.09, OAK); for (const x of [-16.72, -5.28]) b.box(x, 6.52, 9.5, 0.2, 0.14, 2.4, OAK).box(x, 5.68, 9.5, 0.1, 0.1, 2.4, OAK);
  for (const x of [-16.6, -12.87, -9.13, -5.4]) { b.box(x, 0.2, 10.6, 0.36, 4.86, 0.36, OAK).box(x, 5.36, 10.68, 0.26, 1.4, 0.26, OAK).box(x, 6.76, 10.68, 0.34, 0.12, 0.34, SNOW); for (const s of [-1, 1]) if (x + s > -17 && x + s < -5) b.bar([x, 4.1, 10.6], [x + s * 0.95, 5.04, 10.6], 0.18, 0.18, OAK); b.bar([x, 4.1, 10.6], [x, 5.04, 9.6], 0.18, 0.18, OAK); }
  for (const [yaw, d, xs] of [[Math.PI, F, [-15, -10.4, -5.8, -1.2, 9, 15]], [-Math.PI / 2, HALF_WIDTH + 0.24, [-4.6, 0, 4.6]], [Math.PI / 2, HALF_WIDTH + 0.24, [-5, 4.4]]] as const) { b.at(0, 0, 0, yaw); glow.at(0, 0, 0, yaw); for (const x of xs) pane(b, glow, x, 2, d, 1.5, 1.6, 2); if (yaw !== Math.PI / 2) for (const x of yaw < 0 ? [-3.4, 3.4] : [7.4, 14.6]) pane(b, glow, x, 6.7, d, 1.3, 1.4, 2); } b.at(); glow.at();
  b.box(0, LINTEL - 0.02, F, 6.6, 0.3, 0.3, WHITE); for (const s of [-1, 1]) {
    b.box(s * (HALF_DOOR + 0.12), 0.1, F, 0.26, LINTEL, 0.5, WHITE); const x = s * 4.6; b.box(x, 0.36, F + 0.12, 2.6, 0.7, 0.12, WHITE).box(x, 4.7, F + 0.12, 2.6, 0.3, 0.12, WHITE); glow.box(x, 1.06, F + 0.1, 2.3, 3.64, 0.06, 0xffffff);
    for (const k of [-1.22, 0, 1.22]) b.box(x + k, 1.06, F + 0.12, 0.16, 3.64, 0.12, WHITE); for (const y of [2.2, 3.4]) b.box(x, y, F + 0.12, 2.3, 0.1, 0.1, WHITE); b.box(s * 3.55, 2, F + 0.24, 0.1, 0.6, 0.14, IRON);
    for (const z of [8.7, 11.5]) b.box(s * 3.9, 0.2, z, 0.5, 5.1, 0.5, OAK).box(s * 3.9, 0.2, z, 0.74, 0.8, 0.74, pick(STONE, z | 0)); b.bar([s * 3.9, 4.1, 11.5], [s * 2.8, 5.2, 11.5], 0.24, 0.24, OAK).box(s * 3.9, 5.2, 10.1, 0.44, 0.34, 4, DARK);
    b.bar([s * 4.55, 5.52, 12.04], [0, 7.82, 12.04], 0.14, 0.34, WHITE);
    glow.box(s * 3.9, 3.3, 11.84, 0.26, 0.4, 0.22, 0xffffff); b.box(s * 3.9, 3.7, 11.82, 0.4, 0.12, 0.36, IRON).box(s * 3.9, 3.2, 11.82, 0.34, 0.1, 0.3, IRON);
  }
  b.box(0, 5.32, 11.5, 8.2, 0.34, 0.44, DARK).at(0, 0, 10, Math.PI / 2).gable(5.5, 4, 9, 2.3, PINE).gable(5.76, 3.8, 8.2, 2.18, SNOW).at();
  for (const x of [8.4, 12, 15.6]) { pane(b, glow, x, 1.1, F, 2.5, 2.3, 3); b.box(x, 0.3, F + 0.05, 3, 0.55, 0.14, PINE); }
  b.bar([11.3, 5.1, 8.1], [11.3, 4.36, 11.9], 13.9, 0.2, PINE).bar([11.3, 5.36, 8.2], [11.3, 4.62, 11.86], 13.6, 0.32, SNOW).box(11.3, 4.06, 11.4, 13.6, 0.28, 0.26, DARK).box(11.3, 4.2, 11.94, 14, 0.3, 0.12, GREEN);
  for (const x of [4.9, 9.1, 13.4, 17.7]) { b.box(x, 0.2, 11.4, 0.36, 3.9, 0.36, OAK); for (const s of [-1, 1]) if (x + s > 4.6 && x + s < 18) b.bar([x, 3.2, 11.4], [x + s * 0.85, 4.06, 11.4], 0.18, 0.18, OAK); }
  b.box(11.3, 1.25, 11.4, 12.8, 0.14, 0.2, OAK).box(11.3, 0.5, 11.4, 12.8, 0.1, 0.12, OAK).box(11.3, 1.39, 11.4, 12.6, 0.08, 0.24, SNOW); for (let x = 5.3; x < 17.6; x += 0.46) b.box(x, 0.3, 11.4, 0.09, 1, 0.09, OAK);
  b.box(17.7, 1.25, 9.8, 0.2, 0.14, 3.2, OAK).box(17.7, 0.5, 9.8, 0.12, 0.1, 3.2, OAK);
  const deck = (x0: number, x1: number, z1: number) => { const n = Math.round((x1 - x0) / 0.5), w = (x1 - x0) / n; for (let i = 0; i < n; i++) b.box(x0 + (i + 0.5) * w, up - 0.2, (HALF_DEPTH + z1) / 2, w - 0.03, 0.2, z1 - HALF_DEPTH, pick(DECK, i * 2 + (i % 5))); b.box((x0 + x1) / 2, -1.5, (HALF_DEPTH + z1) / 2, x1 - x0 - 0.1, 1.6, z1 - HALF_DEPTH - 0.1, DARK); };
  deck(-16.9, -4.2, 10.9); deck(-4.2, 4.2, 12); deck(4.2, 18, 11.7); b.box(0, -1.2, 12.3, 7.4, 1.34, 0.7, DECK[1]);
  b.box(-11.4, up, 9, 2.1, 1.35, 1, WHITE).box(-11.4, up + 1.35, 9, 2.2, 0.12, 1.1, STEEL).box(-11.4, up + 0.5, 9.52, 1.5, 0.5, 0.05, 0x2a55c8); for (const x of [-11.9, -11.4, -10.9]) b.box(x, up + 0.62, 9.56, 0.24, 0.26, 0.04, WHITE);
  b.at(-5.9, up, 9.9).round(0, 0, 0, 0.1, 0.34, 0.95, 10, 0xd9a765).round(0, 0.95, 0, 0.44, 0.38, 0.32, 10, 0xf39ab8).round(0, 1.27, 0, 0.34, 0.24, 0.28, 10, 0xf39ab8).round(0, 1.55, 0, 0.18, 0.04, 0.26, 8, 0xf39ab8).at();
  for (const x of [7.4, 10.2, 14.6]) { b.at(x, up, 9.6, x === 10.2 ? -0.25 : 0.2, 0.9); rocker(b); } b.at(12.4, up, 9.5).round(0, 0, 0, 0.42, 0.48, 0.5, 12, OAK).round(0, 0.5, 0, 0.48, 0.42, 0.5, 12, OAK).round(0, 0.24, 0, 0.49, 0.49, 0.08, 12, IRON).round(0, 0.7, 0, 0.49, 0.49, 0.08, 12, IRON).box(-0.12, 1, 0, 0.3, 0.08, 0.3, RED).box(0.18, 1, 0.1, 0.2, 0.08, 0.2, WHITE).at();
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5 - (i % 2); k++) b.round(4.75 + (i % 2) * 0.16 + k * 0.32, up + i * 0.29, 8.62, 0.16, 0.16, 0.28, 7, i % 2 ? 0xc99a62 : 0xb98a54);
  for (let k = 0; k < 24; k++) for (const z of [-1.9, -1, -0.1]) b.box(18.72 - (k % 2) * 0.05, -0.6 + k * 0.46, z + (k % 2 ? 0.12 : -0.1), 1.2, 0.44, 0.86, pick(STONE, k * 2 + (z * 3 + 9 | 0))); b.box(18.7, 10.44, -1, 1.7, 0.3, 3, STONE[1]).box(18.7, 10.74, -1, 1.5, 0.14, 2.8, SNOW).round(18.7, 10.74, -1, 0.32, 0.32, 0.7, 10, IRON);
  for (const [x, y] of [[-15, 10], [5.8, 7.2]]) b.round(x, y, -3, 0.2, 0.2, 2.6, 8, IRON).round(x, y + 2.6, -3, 0.38, 0.05, 0.34, 8, IRON);
  for (let i = 0; i < 40; i++) { const x = 4.7 + i * 0.335; b.round(x, 4.2 - 0.16 - ((i * 7) % 5) * 0.07, 11.95, 0.001, 0.055, 0.16 + ((i * 7) % 5) * 0.07, 5, 0xd6ecfb); }
  for (let x = -16.4; x <= -5.4; x += 1) glow.box(x, 4.9, 10.86, 0.14, 0.16, 0.14, 0xffffff); for (let x = 5; x <= 17.8; x += 1) glow.box(x, 4.06, 12.04, 0.14, 0.16, 0.14, 0xffffff);
}
function rocker(b: Build) {
  for (const s of [-1, 1]) b.bar([s * 0.38, 0.12, -0.62], [s * 0.38, 0.04, 0], 0.09, 0.09, DARK).bar([s * 0.38, 0.04, 0], [s * 0.38, 0.12, 0.62], 0.09, 0.09, DARK).box(s * 0.38, 0.08, 0.34, 0.09, 0.86, 0.09, OAK).bar([s * 0.38, 0.08, -0.32], [s * 0.38, 1.6, -0.56], 0.09, 0.09, OAK).box(s * 0.4, 0.9, 0.02, 0.13, 0.07, 0.92, OAK);
  b.box(0, 0.52, 0.02, 0.8, 0.08, 0.8, HONEY[0]); for (let i = -2; i <= 2; i++) b.bar([i * 0.15, 0.6, -0.4], [i * 0.15, 1.52, -0.55], 0.09, 0.04, HONEY[1]); b.bar([-0.42, 1.55, -0.56], [0.42, 1.55, -0.56], 0.09, 0.16, OAK);
}
export function chair(b: Build) {
  for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) b.box(x, 0, z, 0.07, 0.5, 0.07, DARK); b.box(0, 0.5, 0, 0.6, 0.08, 0.6, OAK).box(0, 1.16, -0.27, 0.62, 0.13, 0.08, OAK); for (let i = -2; i <= 2; i++) b.box(i * 0.12, 0.58, -0.27, 0.05, 0.6, 0.05, i % 2 ? HONEY[1] : OAK);
}

function inside(b: Build, glow: Build, solid: (x: number, z: number, r: number) => void) {
  const Y = FLOOR, X = HALF_WIDTH - 0.4, Z = HALF_DEPTH - 0.4;
  for (let i = 0; i < 38; i++) { const ends = [-X, -10 + (i * 7) % 5, -1 + (i * 3) % 7, 9 + (i * 5) % 6, X]; for (let k = 1; k < 5; k++) b.box((ends[k - 1] + ends[k]) / 2, Y - 0.2, -Z + i * 0.4 + 0.2, ends[k] - ends[k - 1], 0.2, 0.4, pick(PLANK, i * 3 + k * 5 + (i * k) % 3)); } b.box(0, Y - 0.2, HALF_DEPTH - 0.2, HALF_DOOR * 2, 0.2, 0.4, DARK)
    .box(-HALF_DOOR + 0.04, Y, HALF_DEPTH - 0.06, 0.16, LINTEL - Y, 0.72, WHITE).box(HALF_DOOR - 0.04, Y, HALF_DEPTH - 0.06, 0.16, LINTEL - Y, 0.72, WHITE).box(0, LINTEL - 0.08, HALF_DEPTH - 0.06, HALF_DOOR * 2, 0.16, 0.72, WHITE).box(0, Y, 6.7, 4.4, 0.03, 1.5, 0x3a4048);
  for (let x = -17.2, i = 0; x < X; x += 0.8, i++) { b.box(x, Y, -Z - 0.08, 0.8, CEILING, 0.16, pick(HONEY, i * 3)); if (Math.abs(x) > HALF_DOOR + 0.1) b.box(x, Y, Z + 0.08, 0.8, CEILING, 0.16, pick(HONEY, i * 5 + 1)); } b.box(0, LINTEL, Z + 0.08, 6.4, 0.5, 0.15, HONEY[1]); for (const s of [-1, 1]) b.box(s * 3.12, Y, Z + 0.08, 0.2, CEILING, 0.14, HONEY[1]);
  for (let z = -7.2, i = 0; z < Z; z += 0.8, i++) for (const s of [-1, 1]) b.box(s * (X + 0.08), Y, z, 0.16, CEILING, 0.8, pick(HONEY, i * 3 + s + 1));
  for (const z of [-Z + 0.05, Z - 0.05]) for (const [x0, x1] of z < 0 ? [[-X, X]] : [[-X, -HALF_DOOR], [HALF_DOOR, X]]) b.box((x0 + x1) / 2, Y, z, x1 - x0, 0.26, 0.1, OAK).box((x0 + x1) / 2, 1.5, z, x1 - x0, 0.1, 0.12, OAK);
  for (let i = 0; i < 19; i++) b.box(0, CEILING, -7.2 + i * 0.8, 35.6, 0.12, 0.8, pick(HONEY, i * 3 + 2)); for (let x = -14.4; x <= 14.5; x += 3.6) { b.box(x, CEILING - 0.42, 0, 0.34, 0.42, 15.2, OAK); for (const s of [-1, 1]) if (s < 0 || Math.abs(x) > HALF_DOOR + 0.4) b.box(x, Y, s * (Z - 0.16), 0.34, CEILING - 0.7, 0.34, OAK).bar([x, 4.3, s * (Z - 0.2)], [x, CEILING - 0.3, s * (Z - 1.5)], 0.2, 0.2, OAK); }
  for (const [xs, w] of [[[-14.6, -8.2], 3.6], [[8.4, 12, 15.6], 2.5]] as const) for (const x of xs) { b.box(x, 1.75, Z - 0.02, w + 0.4, 2.2, 0.08, WHITE).box(x, 1.95, Z - 0.05, w, 1.8, 0.08, 0x9fc0dd); for (let i = 1; i < 3; i++) b.box(x - w / 2 + (i * w) / 3, 1.95, Z - 0.09, 0.08, 1.8, 0.06, WHITE); b.box(x, 2.9, Z - 0.09, w, 0.08, 0.06, WHITE); }
  b.box(DIVIDER_X, 4.5, 0, 0.4, 0.5, 15.2, OAK); for (const z of [-7.3, -3, 1.6, 7.2]) { b.box(DIVIDER_X, Y, z, 0.44, 4.3, 0.44, OAK); for (const s of [-1, 1]) if (Math.abs(z + s) < 7.4) b.bar([DIVIDER_X, 3.6, z], [DIVIDER_X, 4.55, z + s * 0.95], 0.2, 0.2, OAK); }
  b.box(DIVIDER_X, Y, -2.85, 0.16, 0.95, 8.9, HONEY[1]).box(DIVIDER_X, Y + 0.95, -2.85, 0.4, 0.1, 8.9, OAK); for (let z = -6.8; z < 1.4; z += 0.55) b.box(DIVIDER_X, Y + 0.1, z, 0.22, 0.75, 0.4, HONEY[3]); for (let z = -7.1; z <= 1.6; z += 0.9) solid(DIVIDER_X, z, 0.4); solid(DIVIDER_X, 7.3, 0.4);
  for (const [x, z, k] of [[-4, -5, 0], [-4, -0.7, 2]]) b.at(x, Y + 1.05, z).round(0, 0, 0, 0.16, 0.2, 0.26, 8, 0xa8553a).round(0, 0.26, 0, 0.3, 0.1, 0.36, 7, k ? 0x3f8a4d : 0x357a43).at();
  const lamp = (x: number, z: number) => { b.box(x, 4.1, z, 0.05, CEILING - 4.1, 0.05, IRON).round(x, 3.82, z, 0.46, 0.14, 0.3, 10, PINE); glow.round(x, 3.7, z, 0.13, 0.17, 0.14, 8, 0xffffff); };
  for (const [x, z] of [[-14.5, 0], [-8.5, -2.8], [-8.5, 4.4], [0, 2.6], [3.6, -3.6], [6, -3.6], [8.4, -3.6], [7.6, 1], [12.2, 1], [7.6, 5.2], [12.2, 5.2]]) lamp(x, z);

  const goods = (x: number, y: number, z: number, w: number, seed: number, yaw = 0) => {
    b.at(x, y, z, yaw); for (let i = 0, a = -w / 2 + 0.2; a < w / 2 - 0.12; i++, a += 0.36) { const c = pick(GOODS, seed * 3 + (i >> 1) * 5), k = (seed + (i >> 2)) % 4; if (k === 0) b.round(a, 0, 0, 0.13, 0.13, 0.34, 8, c).round(a, 0.1, 0, 0.135, 0.135, 0.14, 8, WHITE); else if (k === 1) b.box(a, 0, 0, 0.27, 0.42, 0.24, c).box(a, 0.14, 0.13, 0.18, 0.16, 0.02, WHITE); else if (k === 2) b.round(a, 0, 0, 0.12, 0.12, 0.26, 8, c).round(a, 0.26, 0, 0.05, 0.05, 0.14, 6, WHITE); else b.box(a, 0, 0, 0.3, 0.13, 0.34, c).box(a, 0.13, 0, 0.28, 0.12, 0.32, pick(GOODS, seed + i)); } b.at();
  };
  for (let y = 0; y < 5; y++) { b.box(-9.6, Y + y * 0.72, -7.15, 9.2, 0.1, 0.8, OAK); if (y < 4) goods(-9.6, Y + 0.1 + y * 0.72, -7.05, 9.1, y + 1); } for (let x = -14.2; x <= -5; x += 2.3) b.box(x, Y, -7.15, 0.12, 3, 0.84, DARK); for (let x = -13.8; x <= -5; x += 1) solid(x, -7.1, 0.5);
  for (const [n, z] of [[0, -4.1], [1, -0.9]]) { for (let y = 0; y < 3; y++) { b.box(-8.3, Y + y * 0.6, z, 5, 0.1, 1.2, HONEY[1]); for (const s of [-1, 1]) goods(-8.3, Y + 0.1 + y * 0.6, z + s * 0.36, 4.9, y * 2 + n * 3 + (s > 0 ? 1 : 0), s > 0 ? 0 : Math.PI); } b.box(-8.3, Y, z, 5, 1.8, 0.08, OAK); for (const s of [-1, 1]) b.box(-8.3 + s * 2.5, Y, z, 0.12, 1.95, 1.24, OAK); for (let x = -10.4; x <= -6.2; x += 1.05) solid(x, z, 0.65); }
  b.box(-14.4, Y, -0.4, 0.9, 1.1, 6.4, HONEY[3]).box(-14.4, Y + 1.1, -0.4, 1.2, 0.12, 6.7, DARK); for (let z = -3.2; z < 2.8; z += 0.8) b.box(-13.92, Y + 0.12, z + 0.02, 0.08, 0.82, 0.66, pick(HONEY, z * 5 + 20 | 0)); for (let z = -3.4; z <= 2.7; z += 0.85) solid(-14.4, z, 0.6); for (const z of [-3.6, 2.9]) for (const x of [-15.4, -16.4, -17.3]) solid(x, z, 0.5);
  b.box(-16, Y, 2.9, 2.6, 1.1, 0.14, HONEY[1]).box(-16, Y, -3.65, 2.6, 1.1, 0.14, HONEY[1]);
  b.at(-14.4, Y + 1.22, 0.9).box(0, 0, 0, 0.62, 0.34, 0.7, IRON).box(-0.12, 0.34, 0, 0.36, 0.34, 0.6, IRON).box(-0.32, 0.42, 0, 0.04, 0.2, 0.44, 0x9ff0b8).at(-14.4, Y + 1.22, -1.4); for (let i = 0; i < 5; i++) b.round(0, 0, i * 0.34 - 0.7, 0.14, 0.14, 0.36, 8, pick(GOODS, i * 3)).round(0, 0.36, i * 0.34 - 0.7, 0.15, 0.15, 0.06, 8, STEEL); b.at(-14.4, Y + 1.22, 2.1).box(0, 0, 0, 0.5, 0.05, 0.7, WHITE).box(0, 0.05, 0, 0.36, 0.5, 0.06, RED).at();
  for (let y = 0; y < 5; y++) { b.box(-17.3, Y + 0.6 + y * 0.72, -0.4, 0.6, 0.1, 6.2, OAK); if (y < 4) goods(-17.25, Y + 0.7 + y * 0.72, -0.4, 6.1, y + 5, Math.PI / 2); }
  b.box(-16.2, Y, -6.8, 2.7, 3, 1.5, 0x2f5fae).box(-16.2, Y + 0.3, -6.05, 2.4, 2.4, 0.06, 0xe4f4ff); for (let y = 0; y < 4; y++) for (let i = 0; i < 9; i++) b.round(-17.2 + i * 0.25, Y + 0.36 + y * 0.6, -5.95, 0.09, 0.09, 0.36, 7, pick(GOODS, i + y * 3)); b.box(-16.2, Y + 0.3, -5.86, 0.08, 2.4, 0.06, STEEL); for (const x of [-17.2, -16.2, -15.3]) solid(x, -6.6, 0.75);
  b.at(-13.4, Y, 5.4).bar([-1.5, 1.75, 0], [1.5, 1.75, 0], 0.08, 0.08, STEEL); for (const s of [-1.5, 1.5]) b.box(s, 0, 0, 0.1, 1.75, 0.1, STEEL).box(s, 0, 0, 0.12, 0.08, 0.9, STEEL); for (let i = 0; i < 11; i++) { const x = -1.3 + i * 0.26, c = pick(GOODS, i * 3 + 1); b.box(x, 0.72, 0, 0.18, 0.92, 0.62, c).box(x, 0.8, 0.38, 0.16, 0.7, 0.16, c).box(x, 0.8, -0.38, 0.16, 0.7, 0.16, c); } b.at(); for (const x of [-14.6, -13.4, -12.2]) solid(x, 5.4, 0.65);
  b.at(-16.6, Y, 5.8).round(0, 0, 0, 0.5, 0.5, 0.12, 12, OAK).box(0, 0.1, 0, 0.12, 2.1, 0.12, OAK); for (let i = 0; i < 8; i++) { const a = i * 0.785, y = 0.9 + (i % 2) * 0.7; b.round(Math.cos(a) * 0.36, y, Math.sin(a) * 0.36, 0.3, 0.3, 0.05, 10, pick([0xb59a6a, IRON, CREAM, 0x6b4a2f], i)).round(Math.cos(a) * 0.36, y + 0.05, Math.sin(a) * 0.36, 0.17, 0.14, 0.2, 8, pick([0xb59a6a, IRON, CREAM, 0x6b4a2f], i)); } b.at(); solid(-16.6, 5.8, 0.7);
  b.at(-6.2, Y, 6.6).box(0, 0, 0, 0.1, 1.9, 0.1, STEEL).round(0, 0, 0, 0.36, 0.36, 0.06, 10, STEEL); for (let i = 0; i < 6; i++) for (let y = 0; y < 3; y++) { const a = i * 1.047; b.box(Math.cos(a) * 0.25, 0.6 + y * 0.44, Math.sin(a) * 0.25, 0.2, 0.32, 0.2, pick(GOODS, i + y * 2)); } b.at(); solid(-6.2, 6.6, 0.45);
  for (const x of [-12.6, -11.4]) b.at(x, 3.5, Z - 0.12).round(0, 0, 0, 0.001, 0.26, 0.7, 8, HONEY[0]).round(0, 0.7, 0, 0.26, 0.18, 0.4, 8, HONEY[0]).at(); b.box(-15.4, Y, 7.05, 1.6, 0.5, 0.7, OAK, true).box(-15.4, Y + 0.5, 7.05, 1.1, 0.45, 0.6, 0x2c7a3f, true); solid(-15.4, 7.1, 0.7);

  b.box(5.8, Y, -4.7, 7.8, 1.1, 0.8, HONEY[3]).box(5.8, Y + 1.1, -4.62, 8.1, 0.13, 1.15, DARK).box(9.7, Y, -6.1, 0.3, 1.1, 2.9, HONEY[3]).box(9.7, Y + 1.1, -6.1, 0.6, 0.13, 3, DARK); for (let x = 2.2; x < 9.6; x += 0.8) b.box(x + 0.05, Y + 0.12, -4.27, 0.66, 0.82, 0.08, pick(HONEY, x * 5 | 0)); for (let x = 1.9; x <= 9.8; x += 0.85) solid(x, -4.6, 0.55); for (const z of [-5.4, -6.3, -7.2]) solid(9.7, z, 0.5); for (const z of [-5.4, -6.3, -7.2]) solid(1.7, z, 0.45); b.box(1.7, Y, -6.1, 0.14, 1.1, 3, HONEY[1]);
  for (const x of [2.8, 4.1, 7.9, 9.2]) { b.round(x, Y, -3.45, 0.28, 0.2, 0.08, 10, IRON).box(x, Y, -3.45, 0.1, 0.78, 0.1, STEEL).round(x, Y + 0.78, -3.45, 0.3, 0.3, 0.14, 12, RED); solid(x, -3.45, 0.32); }
  b.at(3, Y + 1.23, -4.75).round(0, 0, 0, 0.24, 0.24, 0.7, 12, STEEL).round(0, 0.7, 0, 0.26, 0.1, 0.16, 12, IRON).box(0, 0.14, 0.27, 0.08, 0.12, 0.12, IRON).at(7.6, Y + 1.23, -4.75).box(0, 0, 0, 0.7, 0.34, 0.56, IRON).box(0, 0.34, -0.1, 0.6, 0.34, 0.3, IRON).box(0, 0.42, -0.27, 0.44, 0.2, 0.04, 0x9ff0b8).at(4.3, Y + 1.23, -4.6).round(0, 0, 0, 0.34, 0.34, 0.05, 14, WHITE).round(0, 0.05, 0, 0.27, 0.29, 0.13, 12, 0xd9a765).round(0, 0.18, 0, 0.24, 0.2, 0.05, 12, 0xa8262f)
    .at(8.7, Y + 1.23, -4.6).box(0, 0, 0, 0.8, 0.05, 0.5, STEEL); for (const x of [-0.25, 0, 0.25]) b.round(x, 0.05, 0, 0.11, 0.11, 0.07, 8, 0xc98a45).round(x, 0.12, 0, 0.12, 0.12, 0.05, 8, 0x5a2d18).round(x, 0.17, 0, 0.11, 0.06, 0.09, 8, 0xd9a765); b.at(5.6, Y + 1.23, -4.4); for (const x of [-0.3, 0, 0.3]) b.round(x, 0, 0, 0.09, 0.11, 0.2, 8, x ? WHITE : RED); b.at();
  b.box(3.2, Y, -7.1, 2.6, 1.1, 0.95, STEEL).box(3.2, Y + 1.1, -7.1, 2.6, 0.06, 0.95, IRON).box(3.2, Y + 2.5, -7.1, 2.8, 0.6, 1, STEEL).box(3.2, Y + 3.1, -7.2, 1, 2.4, 0.7, STEEL).box(3.2, Y + 0.25, -6.6, 1.4, 0.55, 0.05, IRON); for (const x of [2.5, 3.2, 3.9]) b.round(x, Y + 1.16, -7, 0.27, 0.27, x > 3.5 ? 0.4 : 0.1, 12, x > 3.5 ? RED : IRON);
  b.box(7.1, Y, -7.25, 4.6, 1, 0.65, OAK); for (let y = 0; y < 3; y++) { b.box(7.1, Y + 1 + y * 0.66, -7.3, 4.6, 0.09, 0.5, OAK); for (let i = 0; i < 15; i++) if (y === 1) b.round(5.1 + i * 0.29, Y + 1.09 + y * 0.66, -7.2, 0.1, 0.11, 0.24, 8, pick([WHITE, RED, 0x2a55c8], i)); else b.round(5.1 + i * 0.29, Y + 1.09 + y * 0.66, -7.2, 0.08, 0.08, 0.3, 7, pick([0x2c7a3f, 0xb9783f, 0x8a2a2a, 0xe0bd66], i + y)).round(5.1 + i * 0.29, Y + 1.39 + y * 0.66, -7.2, 0.035, 0.035, 0.16, 6, pick(GOODS, i)); }
  for (const [n, [x, z]] of TABLES.entries()) {
    b.at(x, Y, z).round(0, 0, 0, 0.5, 0.34, 0.1, 12, DARK).round(0, 0.1, 0, 0.13, 0.13, 0.72, 8, DARK).round(0, 0.82, 0, 0.92, 0.92, 0.1, 18, pick(HONEY, n)).round(0, 0.92, 0, 0.09, 0.09, 0.2, 8, RED);
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, px = Math.cos(a) * 0.6, pz = Math.sin(a) * 0.6; if ((i + n) % 3) b.round(px, 0.92, pz, 0.23, 0.23, 0.03, 12, WHITE).round(px, 0.95, pz, 0.13, 0.11, 0.09, 8, pick([0xd9a765, 0xc4583a, 0x7aa84a], i + n)); else b.round(px, 0.92, pz, 0.09, 0.1, 0.2, 8, WHITE).round(px, 1.1, pz, 0.075, 0.075, 0.03, 8, 0x5a2d18); }
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; b.at(x + Math.sin(a) * CHAIR_OUT, Y, z + Math.cos(a) * CHAIR_OUT, a + Math.PI); chair(b); } b.at(); solid(x, z, 1.45);
  }
  const hx = X, hz = FIRE.z, bow = (r: number, y: number, h: number, color: number) => { const n = 12, pts: [number, number, number][] = []; for (const t of [y, y + h]) for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; pts.push([hx - Math.sin(a) * r, t, hz - Math.cos(a) * r]); } const all = Array.from({ length: n + 1 }, (_, i) => i); b.put(pts, [[...all].reverse(), all.map(i => n + 1 + i), ...all.slice(1).map(i => [i, n + 1 + i, n + i, i - 1])], color); }; bow(2.5, Y, 0.2, STONE[1]); bow(1.7, 1.95, CEILING - 1.95, 0x55524e); b.box(hx - 0.05, Y + 0.2, hz, 0.2, 1.7, 2.2, 0x14100e); for (const s of [-1, 1]) b.box(hx - 0.55, Y + 0.2, hz + s * 1.35, 1.1, 1.5, 0.7, 0x55524e);
  for (let k = 0; k < 12; k++) { const r = 1.98 - k * 0.028; for (let i = 0; i < 9; i++) { const a = (-80 + i * 20 + (k % 2 ? 7 : 0)) * Math.PI / 180; if (k < 4 && Math.abs(Math.sin(a) * r) < 1) continue; b.at(hx - Math.cos(a) * r, Y + 0.2 + k * 0.44, hz + Math.sin(a) * r, -Math.PI / 2 - a).box(0, 0.02, 0, 0.58, 0.4, 0.36, pick(STONE, i * 2 + k * 3)).box(0, 0.09, 0.1, 0.46, 0.26, 0.3, pick(STONE, i * 2 + k * 3)); } } b.at();
  bow(2.45, 2.3, 0.2, OAK); for (const [i, a] of [-0.9, -0.45, 0.45, 0.9].entries()) b.round(hx - Math.cos(a) * 2.15, 2.5, hz + Math.sin(a) * 2.15, 0.09, 0.09, 0.24 + (i % 2) * 0.14, 8, i % 2 ? RED : WHITE); b.box(hx - 2.12, 2.5, hz, 0.3, 0.5, 0.5, DARK).box(hx - 2.28, 2.58, hz, 0.04, 0.32, 0.32, WHITE);
  for (const s of [-1, 1]) b.bar([hx - 0.75, Y + 0.32, hz + s * 0.65], [hx - 0.95, Y + 0.36, hz - s * 0.6], 0.24, 0.24, DARK); b.bar([hx - 0.75, Y + 0.55, hz - 0.45], [hx - 0.95, Y + 0.55, hz + 0.45], 0.2, 0.2, 0x5e3921); for (const [z, r] of [[-1.7, 0.8], [0, 1.35], [1.7, 0.8]]) solid(hx - (z ? 0.7 : 1.2), hz + z, r);
  b.box(13.7, Y, hz, 2.6, 0.03, 2.9, 0x7d2430).box(13.7, Y + 0.01, hz, 2.2, 0.04, 2.5, CREAM).box(13.7, Y + 0.02, hz, 1.9, 0.05, 2.2, 0x23506b); for (const z of [-0.6, 0, 0.6]) b.at(13.7, Y + 0.04, hz + z, Math.PI / 4).box(0, 0, 0, 0.42, 0.05, 0.42, z ? RED : 0xf2b632).at();
  b.at(ROCKER.x, Y, ROCKER.z, ROCKER.turn); rocker(b); b.at(); solid(ROCKER.x, ROCKER.z, 0.75); for (let i = 0; i < 3; i++) for (let k = 0; k < 4 - i; k++) b.at(16.9, Y + i * 0.26, 4.3 + k * 0.3 + i * 0.15).box(0, 0, 0, 0.9, 0.25, 0.26, pick([OAK, 0x8a5a34], i + k)); b.at(); solid(16.9, 4.75, 0.7);
  b.box(15.1, Y, -6, 5, 0.4, 3.2, DARK); for (let i = 0; i < 6; i++) b.box(12.99 + i * 0.84, Y + 0.4, -6, 0.82, 0.06, 3.24, pick(PLANK, i * 3)); for (let i = 0; i < 12; i++) b.box(12.8 + i * 0.42, Y + 0.46, -7.06, 0.4, 3.5, i % 2 ? 0.2 : 0.3, i % 2 ? 0x8f1d26 : 0xa8262f); for (const x of [13, 14.3, 15.6, 16.9]) { solid(x, -5.2, 0.85); solid(x, -6.6, 0.85); }
  const S = Y + 0.46; b.round(14, S, -5.1, 0.26, 0.2, 0.05, 10, IRON).box(14, S, -5.1, 0.05, 1.45, 0.05, STEEL).bar([14, S + 1.4, -5.1], [14.1, S + 1.55, -4.85], 0.05, 0.05, STEEL).box(14.1, S + 1.5, -4.8, 0.13, 0.13, 0.2, IRON).round(14, S, -5.9, 0.28, 0.28, 0.08, 10, OAK).box(14, S, -5.9, 0.1, 0.66, 0.1, OAK).round(14, S + 0.66, -5.9, 0.3, 0.3, 0.1, 12, OAK);
  b.at(13.05, S + 0.05, -6.5, 0.3).box(0, 0, 0, 0.62, 0.5, 0.18, 0xc98a45).box(0, 0.5, 0, 0.48, 0.4, 0.18, 0xc98a45).box(0, 0.36, 0.1, 0.2, 0.2, 0.02, IRON).box(0, 0.8, 0.02, 0.1, 0.85, 0.1, DARK).box(0, 1.65, 0.02, 0.18, 0.24, 0.08, DARK).at();
  b.round(16, S, -6.3, 0.46, 0.46, 0.62, 14, RED).round(16, S + 0.62, -6.3, 0.48, 0.48, 0.06, 14, WHITE).round(15.35, S + 0.4, -5.8, 0.28, 0.28, 0.28, 12, RED).round(15.35, S + 0.68, -5.8, 0.29, 0.29, 0.04, 12, WHITE).round(16.75, S + 0.3, -5.8, 0.3, 0.3, 0.36, 12, RED).round(16.75, S + 0.66, -5.8, 0.31, 0.31, 0.04, 12, WHITE); for (const x of [15.4, 16.7]) b.box(x, S, -6.7, 0.05, 1.3, 0.05, STEEL).round(x, S + 1.3, -6.7, 0.4, 0.36, 0.03, 12, 0xe0b03c);
  b.box(17.1, S, -4.95, 0.7, 1, 0.6, IRON).box(17.1, S + 0.12, -4.63, 0.56, 0.7, 0.04, 0x565c66); for (let i = 0; i < 11; i++) glow.box(12.7 + i * 0.48, 4.2 - Math.sin((i / 10) * Math.PI) * 0.35, -4.5, 0.12, 0.14, 0.12, 0xffffff);
  for (const [x, z, c] of [[10.9, -7.5, 0x2a6f9e], [-0.8, -7.5, 0x3f8a4d], [0.9, -7.5, 0xc4583a]]) b.box(x, 2.2, z, 1.3, 1, 0.1, DARK).box(x, 2.3, z + 0.04, 1.1, 0.8, 0.08, 0xbfe0f2).at(x, 2.3, z + 0.1).put([[-0.5, 0, 0], [0.5, 0, 0], [0.1, 0.6, 0]], [[0, 1, 2]], c).at();
  for (const s of [-1, 1]) b.bar([-2.6 - s * 0.5, 2, -7.42], [-2.6 + s * 0.5, 4.2, -7.42 + s * 0.04], 0.16, 0.05, s > 0 ? RED : 0x2a55c8);
}

function stable(w: World, b: Build, glow: Build, o: THREE.Vector3, solid: (x: number, z: number, r: number, top: number) => void) {
  const g = (x: number, z: number) => height(w, x, z), y = g(BARN.x, BARN.z), wood = [0x8a3b2a, 0x7d3325, 0x94432f];
  b.at(BARN.x - o.x, y - o.y, BARN.z - o.z); glow.at(BARN.x - o.x, y - o.y, BARN.z - o.z); b.box(0, -1.4, 0, 8.2, 1.5, 11.2, STONE[1]);
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) b.box(-3.6 + i * 0.8, 0.1, s * 5.4, 0.78, 4.1, 0.2, pick(wood, i * 2 + s + 1)); for (let i = 0; i < 14; i++) for (const s of [-1, 1]) b.box(s * 3.9, 0.1, -5.07 + i * 0.78, 0.2, 4.1, 0.76, pick(wood, i * 2 + s + 1));
  for (const x of [-4, 4]) for (const z of [-5.5, 5.5]) b.box(x, 0.1, z, 0.3, 4.1, 0.3, WHITE);
  b.at(BARN.x - o.x, y - o.y, BARN.z - o.z, Math.PI / 2).gable(4.2, 10.9, 7.9, 2.9, wood[0]).at(BARN.x - o.x, y - o.y, BARN.z - o.z); for (const s of [-1, 1]) b.bar([s * 4.7, 3.86, 0], [0, 7.3, 0], 11.9, 0.2, 0x2a6f63).bar([s * 4.35, 4.36, 0], [s * 0.3, 7.32, 0], 11.4, 0.16, SNOW);
  for (const z of [-5.95, 5.95]) for (const s of [-1, 1]) b.bar([s * 4.7, 3.86, z], [0, 7.3, z], 0.14, 0.32, WHITE);
  b.box(0, 7, 0, 1.3, 1.1, 1.3, WHITE).at(BARN.x - o.x, y - o.y, BARN.z - o.z, Math.PI / 2).gable(8.1, 1.7, 1.7, 0.7, 0x2a6f63).at(BARN.x - o.x, y - o.y, BARN.z - o.z).box(0, 8.8, 0, 0.06, 0.8, 0.06, IRON).box(0, 9.4, 0, 0.06, 0.1, 0.9, IRON);
  b.box(0, 0.1, -5.56, 3.6, 3.4, 0.14, 0x6a2a1e); for (const s of [-1, 1]) { b.box(s * 0.9, 0.1, -5.64, 1.7, 0.2, 0.1, WHITE).box(s * 0.9, 3.3, -5.64, 1.7, 0.2, 0.1, WHITE); for (const x of [0.1, 1.7]) b.box(s * x, 0.1, -5.64, 0.18, 3.4, 0.1, WHITE); b.bar([s * 0.15, 0.3, -5.66], [s * 1.65, 3.3, -5.66], 0.16, 0.06, WHITE).bar([s * 1.65, 0.3, -5.66], [s * 0.15, 3.3, -5.66], 0.16, 0.06, WHITE); }
  b.box(0, 4.7, -5.56, 1.3, 1.3, 0.16, 0x6a2a1e).box(0, 4.6, -5.6, 1.6, 0.14, 0.16, WHITE).box(0, 5.98, -5.6, 1.6, 0.14, 0.16, WHITE).box(0, 6.5, -6.3, 0.2, 0.2, 1.4, OAK).box(0, 5.9, -6.8, 0.05, 0.6, 0.05, STRAW);
  for (const z of [-3, 0, 3]) { b.box(4.02, 0.1, z, 0.1, 2.9, 1.7, 0x1d1511).box(4.1, 0.1, z, 0.12, 1.25, 1.7, 0x6a2a1e).box(4.14, 1.28, z, 0.18, 0.14, 1.9, WHITE).box(4.1, 3, z, 0.16, 0.18, 2, WHITE).bar([4.18, 0.2, z - 0.8], [4.18, 1.25, z + 0.8], 0.14, 0.05, WHITE); for (const s of [-1, 1]) b.box(4.1, 0.1, z + s * 0.92, 0.16, 3, 0.16, WHITE); } glow.box(4.2, 3.4, -1.5, 0.2, 0.3, 0.2, 0xffffff).box(0, 3.75, -5.75, 0.3, 0.3, 0.2, 0xffffff);
  for (const x of [-1.9, 1.9]) for (const z of [-3.6, 0, 3.6]) solid(BARN.x + x, BARN.z + z, 2.4, y + 7.2);
  const thing = (x: number, z: number, r: number, make: () => void) => { b.at(x - o.x, g(x, z) - o.y, z - o.z); make(); solid(x, z, r, g(x, z) + 1.6); };
  thing(3515.2, -1826, 1.3, () => b.box(-0.55, -0.3, 0, 1, 1, 1.7, STRAW, true).box(0.55, -0.3, 0, 1, 1, 1.7, 0xcfa64c, true).box(0, 0.7, 0, 1.7, 0.8, 1, 0xe0bd66, true));
  thing(3519.6, -1834.6, 1.2, () => b.box(0, -0.4, 0, 1, 1.1, 2.6, OAK).box(0, 0.7, 0, 0.8, 0.02, 2.4, 0x9ed4ee).box(0, 0.62, 1.25, 1.1, 0.14, 0.14, IRON).box(0, 0.62, -1.25, 1.1, 0.14, 0.14, IRON));
  const fence = (pts: { x: number; z: number }[], rails: number[]) => { for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[i + 1], e = g(p.x, p.z) - o.y; b.at().box(p.x - o.x, e - 0.5, p.z - o.z, 0.26, 2.15, 0.26, DARK).box(p.x - o.x, e + 1.65, p.z - o.z, 0.32, 0.12, 0.32, SNOW); if (!q) break; const f = g(q.x, q.z) - o.y, long = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(long / 1.5);
    for (const [k, h] of rails.entries()) b.bar([p.x - o.x, e + h, p.z - o.z], [q.x - o.x, f + h, q.z - o.z], 0.12, 0.2, k % 2 ? 0x8a5a34 : 0x96653c); b.bar([p.x - o.x, e + rails[rails.length - 1] + 0.13, p.z - o.z], [q.x - o.x, f + rails[rails.length - 1] + 0.13, q.z - o.z], 0.14, 0.06, SNOW);
    for (let j = 0; j < n; j++) { const x = p.x + ((q.x - p.x) * j) / n, z = p.z + ((q.z - p.z) * j) / n; solid(x, z, 0.4, g(x, z) + 1.6); } if (i === pts.length - 2) solid(q.x, q.z, 0.4, g(q.x, q.z) + 1.6); } };
  fence(Array.from({ length: 17 }, (_, i) => ({ x: PEN.x + Math.cos((i / 16) * Math.PI * 2) * PEN.r, z: PEN.z + Math.sin((i / 16) * Math.PI * 2) * PEN.r })), [0.45, 0.95, 1.45]);
  const { x0, x1, z0, z1 } = FIELD, line = [{ x: GATE.x + GATE.half, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }, { x: x0, z: z0 }, { x: GATE.x - GATE.half, z: z0 }], posts = line.slice(0, 1);
  for (let i = 1; i < line.length; i++) { const p = line[i - 1], q = line[i], n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 3.4); for (let k = 1; k <= n; k++) posts.push({ x: p.x + ((q.x - p.x) * k) / n, z: p.z + ((q.z - p.z) * k) / n }); } fence(posts, [0.6, 1.2]);
  const gy = g(GATE.x, z0) - o.y; b.at(GATE.x - o.x, gy, z0 - o.z); for (const s of [-1, 1]) b.box(s * GATE.half, -0.5, 0, 0.36, 5.3, 0.36, OAK); b.box(0, 4.7, 0, 6.2, 0.34, 0.4, DARK).box(0, 5.04, 0, 6, 0.12, 0.42, SNOW).at(); glow.at(); return gy;
}

interface Nag { body: ReturnType<typeof saddleHorse>; solid: Circle; pen: number; stride: number }
export class Lodge {
  readonly group = new THREE.Group();
  /** For sleds and aircraft: the closed building up to its roof, its porches, and the stable yard. */
  readonly solids: Circle[] = [];
  /** For walkers: walls, furniture, porch rails and the stable yard. The door and the ways to both counters are open. */
  readonly walkSolids: Circle[] = [];
  /** In the doorway, and where you stand to be served in either room. */
  readonly door = { x: CENTER.x, z: CENTER.z + HALF_DEPTH - 0.6 }; readonly store = { x: CENTER.x - 12.6, z: CENTER.z + 0.9 }; readonly diner = { x: CENTER.x + 6, z: CENTER.z - 3.2 };
  /** World height of the floor in both rooms and on the porches. */
  readonly floor: number;
  private flame: THREE.Mesh; private nags: Nag[];
  constructor(private w: World) {
    const base = height(w, CENTER.x, CENTER.z), shell = new Build(), lights = new Build(), rooms = new Build(), lamps = new Build(), home = new THREE.Group(), indoors = new THREE.Group(); this.floor = base + FLOOR; home.position.set(CENTER.x, base, CENTER.z);
    const walk = (x: number, z: number, r: number) => { this.walkSolids.push({ x: CENTER.x + x, z: CENTER.z + z, r }); }, block = (x: number, z: number, r: number, top: number) => { this.solids.push({ x: CENTER.x + x, z: CENTER.z + z, r, top: base + top }); };
    outside(shell, lights); inside(rooms, lamps, walk);
    for (let x = -HALF_WIDTH; x <= HALF_WIDTH; x++) { walk(x, -HALF_DEPTH + 0.1, 0.5); if (Math.abs(x) > HALF_DOOR) walk(x, HALF_DEPTH - 0.1, 0.5); } for (const s of [-1, 1]) { for (let z = -HALF_DEPTH + 1; z < HALF_DEPTH; z++) walk(s * (HALF_WIDTH - 0.1), z, 0.5); walk(s * (HALF_DOOR + 0.35), HALF_DEPTH, 0.4); for (const z of [8.7, 11.5]) walk(s * 3.9, z, 0.4); }
    for (const x of [-16.6, -12.87, -9.13, -5.4]) walk(x, 10.6, 0.3); for (let x = 4.9; x <= 17.8; x += 0.99) walk(x, 11.4, 0.35); for (const z of [9, 10, 11]) walk(17.7, z, 0.35); for (const x of [7.4, 10.2, 14.6]) walk(x, 9.6, 0.65); walk(12.4, 9.5, 0.5); for (const x of [-12, -10.9]) walk(x, 9, 0.6); walk(-5.9, 9.9, 0.45); for (const x of [4.9, 5.9]) walk(x, 8.6, 0.3); walk(18.7, -1.6, 0.9); walk(18.7, -0.4, 0.9);
    for (let i = 0; i < 8; i++) for (const z of [-5, 0, 5]) { const x = -14.4 + i * 4.114; block(x, z, 3.6, x < -2 ? 12.4 : 9.2); } for (let x = -14.4; x <= 16.9; x += 2.6) block(x, 9.8, 1.9, x < -4.6 ? 6.8 : x < 4.6 ? 7.9 : 5.4); block(18.7, -1, 1.4, 11.5);

    const warm = firelitPine(), bulb = glowMat(0xffc27a, 1.7), out = mesh(lights, glowMat(0xffa63d, 1.6), false); home.add(mesh(shell, plastic()), out);
    const rest = new THREE.LOD(); rest.addLevel(indoors, 0); rest.addLevel(new THREE.Object3D(), 90); home.add(rest);
    const fire = new Build(); for (const [x, z, r, h] of [[0, 0, 0.3, 1], [-0.08, 0.36, 0.2, 0.66], [0.06, -0.34, 0.22, 0.74]]) fire.round(x, 0, z, r, 0, h, 7, 0xffffff); this.flame = mesh(fire, glowMat(0xff7a1c, 2.6), false); this.flame.position.set(HALF_WIDTH - 1.25, FLOOR + 0.55, FIRE.z);
    const room = mesh(rooms, warm); room.castShadow = false; indoors.add(room, mesh(lamps, bulb, false), this.flame);
    for (const [x, z, yaw, coat, hair] of [[-15.6, 0.9, -Math.PI / 2, 0x8a2f2a, 0x3a2a1f], [6, -5.8, Math.PI, WHITE, 0xd9b45a]]) { const who = new THREE.Mesh(person({ ...LORETTA, coat, hair }, "stand"), warm); who.position.set(x, FLOOR, z); who.rotation.y = yaw; who.scale.setScalar(STANDING); indoors.add(who); }

    home.add(board("STEAMBOAT LAKE OUTPOST", "", "#f4f1e6", "#184f38", 9.8, -11, 9.86, HALF_DEPTH + 0.46), board("GENERAL STORE", "FISHING GEAR  ·  HOT CHOCOLATE", "#c4161f", "#fff6e0", 5.8, -11.4, 4.44, HALF_DEPTH + 0.4), board("RESTAURANT", "BURGERS  ·  STEAKS", "#c4161f", "#fff6e0", 7, 11, 7.24, HALF_DEPTH + 0.44), board("‹ STORE   ·   RESTAURANT ›", "", "#184f38", "#fff6e0", 5.4, 0, 5.86, 12.12));
    indoors.add(board("GENERAL STORE", "", "#184f38", "#fff6e0", 4.2, DIVIDER_X + 0.23, 4.72, 4.4, Math.PI / 2, 0.45), board("RESTAURANT", "", "#c4161f", "#fff6e0", 4.2, 6, 4.75, -4.3, 0, 0.45), board("PAY HERE", "COCOA  ·  FISHING RODS", "#184f38", "#fff6e0", 3.6, -16.9, 4.75, -0.4, Math.PI / 2, 0.45), board("ORDER HERE", "BURGER  ·  CHILI  ·  PIE  ·  COCOA", "#20262f", "#fff6e0", 4.4, 7.1, 3.75, -7.36, 0, 0.45), board("LIVE MUSIC", "", "#20262f", "#ffd37a", 3, 15.1, 3.4, -6.86, 0, 0.45));

    const o = new THREE.Vector3((FIELD.x0 + FIELD.x1) / 2, height(w, BARN.x, BARN.z), BARN.z), yard = new THREE.Group(), barn = new Build(), torch = new Build(); yard.position.copy(o); const both = (x: number, z: number, r: number, top: number) => { const c = { x, z, r, top }; this.solids.push(c); this.walkSolids.push(c); }, gy = stable(w, barn, torch, o, both);
    yard.add(mesh(barn, plastic()), mesh(torch, glowMat(0xffa63d, 1.6), false), board("STABLES", "", "#184f38", "#fff6e0", 3.4, GATE.x - o.x, gy + 4.86, FIELD.z0 - o.z - 0.24, Math.PI), board("STABLES", "", "#184f38", "#fff6e0", 3.4, GATE.x - o.x, gy + 4.86, FIELD.z0 - o.z + 0.24));
    const herd = new THREE.Group(), far = new THREE.LOD(); far.position.set(PEN.x, o.y, PEN.z); far.addLevel(herd, 0); far.addLevel(new THREE.Object3D(), 320); herd.position.copy(far.position).negate();
    this.nags = ([[0xb9783f, 0x4a2f1f, RED, -1], [0x3a3d44, 0x1c1e23, 0x2a55c8, 0], [0xe6ddcf, 0x9a8f80, 0x2c7a3f, Math.PI]] as const).map(([coat, dark, blanket, pen]) => { const body = saddleHorse(coat, dark, blanket), solid: Circle = { x: 3517.6, z: -1834.6, r: 1.2, top: o.y + 2.4 }; herd.add(...body.meshes); this.solids.push(solid); this.walkSolids.push(solid); return { body, solid, pen, stride: 0 }; });
    this.group.add(home, yard, far); this.update(0, 0);
  }
  near(x: number, z: number) { return Math.abs(x - CENTER.x) < 95 && Math.abs(z - CENTER.z) < 95; }
  counter(x: number, z: number) {
    if (!this.contains(x, z)) return null;
    if (Math.hypot(x - this.store.x, z - this.store.z) < 2.8) return "store";
    if (Math.hypot(x - this.diner.x, z - this.diner.z) < 2.8) return "diner";
    return null;
  }
  /** Inside either room, up to the outer walls. The porch is not. */
  contains(x: number, z: number) { return Math.abs(x - CENTER.x) < HALF_WIDTH && Math.abs(z - CENTER.z) < HALF_DEPTH; }
  /** The floor under a walker in the rooms, on the porches or on the step; null on the snow. */
  ground(x: number, z: number) { const a = x - CENTER.x, b = z - CENTER.z; if (this.contains(x, z) || (b >= HALF_DEPTH && a > -16.9 && a < HALF_WIDTH && b < (a < -4.2 ? 10.9 : a < 4.2 ? 12 : 11.7))) return this.floor; return Math.abs(a) < 3.7 && b >= HALF_DEPTH && b < 12.65 ? this.floor - 0.16 : null; }
  /** How far a camera may back off from x, z along the level direction dx, dz (length 1) before a wall, from indoors or out. The doorway lets it through. */
  reach(x: number, z: number, dx: number, dz: number, far: number) {
    const a = x - CENTER.x, b = z - CENTER.z;
    const side = (p: number, d: number, half: number) => {
      if (!d) return Math.abs(p) < half ? [-Infinity, Infinity] : [Infinity, -Infinity];
      const t = -p / d, span = half / Math.abs(d);
      return [t - span, t + span];
    };
    const [x0, x1] = side(a, dx, HALF_WIDTH), [z0, z1] = side(b, dz, HALF_DEPTH);
    const near = Math.max(x0, z0), exit = Math.min(x1, z1);
    if (near > exit || exit <= 0) return far;
    let hit = this.contains(x, z) ? exit : near;
    if (Math.abs(b + dz * hit - HALF_DEPTH) < .01 && Math.abs(a + dx * hit) < HALF_DOOR - .5)
      hit = hit === exit ? Infinity : exit;
    return Math.min(far, Math.max(0, hit - .8));
  }
  update(dt: number, clock: number) {
    this.flame.scale.set(1 + 0.08 * Math.sin(clock * 13), 1 + 0.16 * Math.sin(clock * 9) + 0.09 * Math.sin(clock * 23), 1 + 0.08 * Math.cos(clock * 11));
    for (const n of this.nags) {
      const walks = n.pen >= 0; if (walks) { n.pen += dt * 0.24; n.stride += dt * 3.1; n.solid.x = PEN.x + Math.cos(n.pen) * 4.6; n.solid.z = PEN.z + Math.sin(n.pen) * 4.6; }
      n.body.pose(0, n.solid.x, height(this.w, n.solid.x, n.solid.z), n.solid.z, walks ? n.pen + Math.PI : Math.PI / 2 + Math.sin(clock * 0.4) * 0.04, 1, n.stride, walks ? 0.26 : 0); n.body.flush();
    }
  }
}
