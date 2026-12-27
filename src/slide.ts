import * as THREE from "three";
import type { Fx } from "./fx";
import { plastic } from "./light";
import { brickGeo } from "./props";
import { type Sim, type Sled, speedOf } from "./sim";
import { nearest, STEP, type Track } from "./track";
import { clamp, lerp, noise, rng, smooth } from "./util";
import { height, SNOW, type World } from "./world";

/** Metres of trail it buries on each side of its middle, where it breaks loose up the hill and where it runs out below. */
export const REACH = 60, TOP = 165, FOOT = 46;
/** Seconds between the crack and the first snow moving, and how fast it comes. A rider at full speed gets there just behind it. */
const WARN = 1.6, RUN = 38, SEEN = 430;
/** Half the width of the slot through the deep part, wide enough for two sleds. */
const SLOT = 6;
/** How deep it lies: `u` metres along the trail from its middle, `side` metres right of the trail (the hill is on the left).
 *  You climb over a mound, drop into a slot with walls taller than you, then hop a small ridge. */
export function depth(u: number, side: number) {
  if (Math.abs(u) >= REACH) return 0;
  const off = Math.abs(side - 1.5 * Math.sin(u / 11)), wall = smooth(SLOT, SLOT + 4.5, off), mound = 4 * smooth(-REACH, -20, u) * (1 - smooth(-10, 8, u)), slot = smooth(-10, 8, u) * (1 - smooth(34, REACH, u)), ridge = 1.7 * smooth(26, 38, u) * (1 - smooth(42, REACH, u));
  const rough = (noise(u / 3.1 + 40, side / 3.1 + 40) - 0.5) * 1.7 * wall, lane = mound + 1.5 * slot + ridge, deep = lane + wall * slot * 4.6 + rough * smooth(REACH, 45, Math.abs(u));
  return Math.max(0, deep) * (side < 0 ? 1 - 0.8 * smooth(14, 70, -side) : 1 - smooth(13, FOOT, side)) * (1 - smooth(TOP - 40, TOP, -side));
}
interface Cell { o: number; far: number; deep: number; was: number; kind: number }
/** An avalanche across the trail. It waits for the first rider, comes down once, and lies there until the next start. */
export class Slide {
  readonly group = new THREE.Group(); readonly at: number; /** Where rivals must not steer: the walls of the slot. */ hazards: { along: number; side: number; r: number }[] = [];
  state: "quiet" | "warn" | "run" | "lying" = "quiet"; private t = 0; private cells: Cell[] = []; private rows: [number, number][] = []; private blocks: { u: number; side: number; size: number; spin: number; yaw: number; tilt: number }[] = []; private mesh: THREE.InstancedMesh; private caught = new Set<Sled>(); private puffs = 0;
  /** The snow starts to move. */ onCrack: () => void = () => {};
  /** `dirty` hears which cells of the ground have changed, as runs of [first, how many]. */
  constructor(private w: World, place: [number, number], private dirty: (runs: [number, number][]) => void) {
    const t = w.track, at = (this.at = nearest(t, place[0], -place[1])), R = REACH + TOP, cx = t.x[at], cz = t.z[at], ci = (v: number) => clamp(Math.floor((v - w.x0) / w.cell), 0, w.cols - 1), cj = (v: number) => clamp(Math.floor((v - w.z0) / w.cell), 0, w.rows - 1), span = Math.ceil(REACH / STEP);
    for (let j = cj(cz - R); j <= cj(cz + R); j++) {
      let first = -1, last = -1;
      for (let i = ci(cx - R); i <= ci(cx + R); i++) {
        const o = j * w.cols + i, x = (i + 0.5) * w.cell + w.x0, z = (j + 0.5) * w.cell + w.z0, { u, side } = this.where(t, x, z, span), deep = depth(u, side); if (deep < 0.02 || side < -TOP) continue;
        this.cells.push({ o, far: side + TOP, deep, was: w.h[o], kind: w.kind[o] }); if (first < 0) first = o; last = o;
      }
      if (first >= 0) this.rows.push([first, last - first + 1]);
    }
    for (let u = -6; u <= 40; u += 6) for (const s of [-1, 1]) this.hazards.push({ along: (at + Math.round(u / STEP)) * STEP, side: s * 11, r: 2.4 });
    const r = rng(77), color = new THREE.Color(); while (this.blocks.length < 420) { const u = (r() * 2 - 1) * REACH, side = r() < 0.6 ? -r() * 60 : r() * 34, deep = depth(u, side); if (deep < 0.6 || Math.abs(side - 1.5 * Math.sin(u / 11)) < SLOT + 2.5) continue; this.blocks.push({ u, side, size: 0.7 + r() ** 3 * 2.6, spin: r() * 6 - 3, yaw: r() * 6.3, tilt: (r() - 0.5) * 0.9 }); }
    this.mesh = new THREE.InstancedMesh(brickGeo(1.6, 0.96, 1.6), plastic({ roughness: 0.5 }), this.blocks.length); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.blocks.forEach((b, i) => this.mesh.setColorAt(i, color.set(i % 3 ? 0xf1f6ff : 0xcfdef3))); this.group.add(this.mesh); this.group.visible = false;
  }
  /** A place on the map as metres along the trail from the middle, and to its right. */
  private where(t: Track, x: number, z: number, span: number) { let best = 0, d = 1e18; for (let k = -span; k <= span; k++) { const i = (this.at + k + t.n) % t.n, e = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2; if (e < d) { d = e; best = k; } } const i = (this.at + best + t.n) % t.n, dx = x - t.x[i], dz = z - t.z[i]; return { u: best * STEP + dx * t.tx[i] + dz * t.tz[i], side: -dx * t.tz[i] + dz * t.tx[i] }; }
  private spot(u: number, side: number) { const t = this.w.track, i = (this.at + Math.round(u / STEP) + t.n) % t.n; return { x: t.x[i] - t.tz[i] * side, z: t.z[i] + t.tx[i] * side }; }
  get middle() { return this.spot(0, 0); }
  /** 0 to 1: how much a rider here hears and feels it. */
  near(s: { x: number; z: number }) { return this.state === "warn" || this.state === "run" ? clamp(1.2 - Math.hypot(s.x - this.middle.x, s.z - this.middle.z) / 420, 0, 1) : 0; }
  /** The hill as it was. */
  reset() {
    if (this.state !== "quiet") { for (const c of this.cells) { this.w.h[c.o] = c.was; this.w.kind[c.o] = c.kind; } this.dirty(this.rows); }
    this.state = "quiet"; this.t = 0; this.caught.clear(); this.group.visible = false;
  }
  /** The first person to come near sets it off: on the second lap of a race, or the first time in free ride. */
  private due(sim: Sim) {
    const long = this.w.track.length, lap = sim.mode === "race" ? Math.min(1, sim.laps - 1) : -1e9;
    return sim.phase === "run" && sim.sleds.some(s => { const gap = (((this.at * STEP - s.along) % long) + long) % long; return s.human >= 0 && !s.parked && !s.done && !s.lost && s.laps >= lap && gap > 150 && gap < SEEN && speedOf(s) > 8; });
  }
  update(dt: number, sim: Sim, fx: Fx | null) {
    if (this.state === "quiet") { if (!this.due(sim)) return; this.state = "warn"; this.t = 0; this.onCrack(); }
    if (this.state === "lying") return; this.t += dt;
    if (this.state === "warn") { if (fx) for (let k = 0; k < 3; k++) { const p = this.spot((Math.random() * 2 - 1) * REACH * 0.7, -TOP + Math.random() * 14); fx.puff(p.x, height(this.w, p.x, p.z) + 1, p.z, 0, 2, 0, 3, 1.4, 0, 0.5); } if (this.t < WARN) return; this.state = "run"; this.t = 0; this.group.visible = true; }
    const front = this.t * RUN, { h, kind } = this.w;
    for (const c of this.cells) { const k = smooth(0, 16, front - c.far); if (k <= 0) continue; h[c.o] = c.was + c.deep * k; if (c.deep * k > 0.3) kind[c.o] = SNOW; }
    this.dirty(this.rows); this.tumble(front); if (fx) this.powder(front, dt, fx);
    for (const s of sim.sleds) if (!this.caught.has(s) && s.dead <= 0 && !s.parked) { const { u, side } = this.where(this.w.track, s.x, s.z, Math.ceil(REACH / STEP) + 8), behind = front - side - TOP; if (Math.abs(u) > REACH - 8 || behind < 0 || behind > 14) continue; this.caught.add(s); if (s.human >= 0) sim.bury(s); else if (s.power.gold <= 0) { s.vx *= 0.45; s.vz *= 0.45; s.snowed = 1.2; } }
    if (front > TOP + FOOT + 40) this.state = "lying";
  }
  /** Blocks ride down on the front and stay where they belong. */
  private tumble(front: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3();
    this.blocks.forEach((b, i) => { const head = front - TOP - 5 - (i % 7) * 1.7, side = Math.min(b.side, head), rolls = b.side - side, { x, z } = this.spot(b.u, side); p.set(x, height(this.w, x, z) - 0.25 * b.size + (rolls > 0 ? Math.abs(Math.sin(rolls * 0.21 + b.yaw)) * 3 : 0), z); this.mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(b.tilt + rolls * 0.12 * b.spin, b.yaw, b.tilt * 0.6 + rolls * 0.07)), one.setScalar(front > 6 + (i % 7) * 1.7 ? b.size : 0))); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  private powder(front: number, dt: number, fx: Fx) {
    if (front > TOP + FOOT + 6) return; this.puffs += dt * 330; const t = this.w.track, i = this.at, dx = -t.tz[i], dz = t.tx[i];
    while (this.puffs > 1) { this.puffs--; const r = Math.random(), { x, z } = this.spot((Math.random() * 2 - 1) * REACH, front - TOP - r * r * 45 + 4), v = lerp(24, 6, r); fx.puff(x, height(this.w, x, z) + 1 + Math.random() * 5, z, dx * v + (Math.random() - 0.5) * 12, 4 + Math.random() * 9, dz * v + (Math.random() - 0.5) * 12, 3 + Math.random() * 4, 1.6 + Math.random() * 1.8, 0, 0.62); }
  }
}
