import * as THREE from "three";
import { Build } from "./build";
import { person, STANDING } from "./figure";
import { plastic } from "./light";
import { BOB, DODY } from "./rider";

/** Where the two rocking chairs stand on the deck, in cabin metres. */
export const CHAIRS = [2.6, 5.4], PORCH_Z = -4.55;
/** The board with the jobs, on the wall between the door and the chairs. `z` is where you stand to read it. */
export const BOARD = { x: -0.2, z: -4.3, near: 1.9 };
const FLOOR = 5.02, WOOD = 0x8d5a34, DARK = 0x6b3f22;
type P3 = [number, number, number];

/** A rocking chair in the same scale as a person whose hips are at 1.15. */
function chair(b: Build) {
  for (const s of [-1, 1]) {
    const x = s * 0.82, runner: P3[] = [[x, 0.34, -1.35], [x, 0.1, -0.7], [x, 0.05, 0], [x, 0.1, 0.7], [x, 0.38, 1.35]]; for (let i = 1; i < runner.length; i++) b.bar(runner[i - 1], runner[i], 0.16, 0.14, DARK);
    b.bar([x, 0.1, -0.62], [x, 1.72, -0.7], 0.15, 0.15, WOOD).bar([x, 0.1, 0.55], [x, 3.15, 0.95], 0.15, 0.15, WOOD).bar([x, 1.74, -0.95], [x, 1.8, 0.74], 0.28, 0.12, WOOD);
  }
  b.box(0, 0.72, 0, 1.6, 0.14, 1.35, WOOD); for (let i = 0; i < 5; i++) b.bar([(i - 2) * 0.3, 0.8, 0.62], [(i - 2) * 0.3, 2.9, 0.9], 0.18, 0.08, WOOD); b.bar([-0.9, 3, 0.93], [0.9, 3, 0.93], 0.12, 0.4, DARK);
}
/** A big plaid blanket from the chest over the knees to the boots, made of short bars so it drapes like bricks. */
function blanket(b: Build, a: number, c: number) {
  const fold: P3[] = [[0, 2.02, -0.56], [0, 1.72, -0.78], [0, 1.58, -1], [0, 1.52, -1.32], [0, 1.2, -1.52], [0, 0.8, -1.58], [0, 0.42, -1.6]], across = 12, wide = 2.3;
  const at = (u: number, k: number): P3 => { const x = ((u + 0.5) / across - 0.5) * wide, over = Math.max(0, Math.abs(x) - 0.62), low = k < 4 ? over * 1.7 : 0; return [x * (1 - over * 0.18), fold[k][1] - low, fold[k][2] + (k < 2 ? over * 0.9 : 0)]; };
  for (let u = 0; u < across; u++) for (let k = 1; k < fold.length; k++) { const stripe = u % 4 === 1, band = k % 3 === 1, color = stripe && band ? 0xf4f6fa : stripe || band ? c : a; b.bar(at(u, k - 1), at(u, k), wide / across + 0.015, 0.13, color); }
  for (let u = 0; u < across; u += 1) { const [x, y, z] = at(u, fold.length - 1); b.box(x, y - 0.14, z, 0.07, 0.16, 0.05, 0xf4f6fa); }  // fringe
}
/** Six notes on planks, under a little snowy roof. The wall is at z -3.2. */
function board(b: Build) {
  const { x } = BOARD, z = -3.3; b.box(x, 6.35, z, 2.1, 1.9, 0.1, WOOD); for (const s of [-1, 1]) b.box(x + s * 1.08, 6.2, z - 0.04, 0.14, 2.2, 0.2, DARK).box(x, s > 0 ? 8.2 : 6.25, z - 0.04, 2.3, 0.14, 0.2, DARK);
  b.box(x, 7.86, z - 0.09, 1.5, 0.28, 0.08, 0xff8a1f).box(x, 8.34, z - 0.12, 2.5, 0.12, 0.42, 0xf4f8ff);
  [0xffe9b0, 0xffc233, 0xf4f6fa, 0xffd98a, 0xf4f6fa, 0xffb15c].forEach((paper, k) => { const px = x + (k % 3 - 1) * 0.64, y = (k < 3 ? 7.16 : 6.46) + (k % 2) * 0.05; b.box(px, y, z - 0.08, 0.5, 0.56, 0.05, paper).box(px, y + 0.46, z - 0.12, 0.09, 0.09, 0.06, 0xc4161f); for (const n of [0, 1, 2]) b.box(px, y + 0.12 + n * 0.1, z - 0.11, 0.34 - n * 0.05, 0.035, 0.02, DARK); });
}
/** Bob and Dody Kois, wrapped up warm on the deck, watching the race go by. */
export class Porch {
  readonly group = new THREE.Group(); private seats: { chair: THREE.Group; beat: number }[] = [];
  constructor() {
    const jobs = new Build(); board(jobs); const wall = new THREE.Mesh(jobs.geometry(), plastic()); wall.castShadow = wall.receiveShadow = true; this.group.add(wall);
    [[BOB, 0xa3222b, 0x23272f] as const, [DODY, 0x0d7f86, 0xf2a900] as const].forEach(([look, a, c], i) => {
      const b = new Build(); chair(b); blanket(b, a, c); const g = new THREE.Group(); for (const geo of [b.geometry(), person(look, "rest")]) { const m = new THREE.Mesh(geo, plastic()); m.castShadow = m.receiveShadow = true; g.add(m); }
      g.scale.setScalar(STANDING); g.position.set(CHAIRS[i], FLOOR, PORCH_Z); g.rotation.y = i ? 0.16 : -0.1; g.rotation.order = "YXZ"; this.group.add(g); this.seats.push({ chair: g, beat: i * 2.1 });
    });
  }
  /** They rock a little faster when a sled goes by. */
  update(dt: number, near: boolean) { for (const s of this.seats) { s.beat += dt * (near ? 3.4 : 1.7); s.chair.rotation.x = Math.sin(s.beat) * 0.09; } }
}
