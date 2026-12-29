import * as THREE from "three";
import { Build } from "./build";
import type { Fx } from "./fx";
import { plastic } from "./light";
import type { Circle } from "./sim";
import { around } from "./spots";
import { nearest, STEP } from "./track";
import { clamp, damp, lerp, wrapAngle } from "./util";
import type { Mover } from "./wildlife";
import { edge, height, type World } from "./world";

export const LEGENDS = { yeti: "Yeti", bigfoot: "Bigfoot" } as const;
export type Who = keyof typeof LEGENDS;
export const WHO = Object.keys(LEGENDS) as Who[];
/** Where one stands right now. `y` is the middle of its body and `r` how far that reaches. */
export interface Standing { who: Who; x: number; y: number; z: number; r: number }
interface Path { x: number; z: number; dx: number; dz: number; from: number; stop: number; end: number }
type State =
  | { kind: "idle"; wait: number }
  | { kind: "active"; who: Who; path: Path; stand: number; age: number; human: number; at: { x: number; z: number }; x: number; z: number; yaw: number; gaze: number; beat: number; seen: Set<number> };
export interface Sighting { human: number; who: Who; text: string }

const HABITS: Record<Who, { text: string; color: string; cross: number; stand: number; leave: number; beats: [number, number] }> = {
  yeti: { text: "A Yeti! Look at the size of those feet!", color: "#00a8ff", cross: 2.6, stand: 2.6, leave: 2, beats: [4, 3] },
  bigfoot: { text: "Bigfoot! Nobody will ever believe you.", color: "#a24dff", cross: 2.8, stand: 2.4, leave: 2.2, beats: [8, 9] },
};
const FIRST = [100, 225] as const, LATER = [450, 900] as const, LINGER = 24;
const MIN_SPEED = 2, SIGHT_RADIUS = 170;
const moving = (m: Mover) => Math.hypot(m.vx, m.vz) > MIN_SPEED;

type Joint = [x: number, y: number, z: number];
interface Model { root: THREE.Group; head: THREE.Mesh; arms: THREE.Mesh[]; legs: THREE.Mesh[] }
function model(body: Build, head: Build, arm: Build, leg: Build, neck: Joint, shoulder: Joint, hip: Joint): Model {
  const root = new THREE.Group(), coat = plastic({ roughness: 0.5 }); root.rotation.order = "YXZ"; root.visible = false;
  const hang = (g: THREE.BufferGeometry, [x, y, z]: Joint) => { const m = new THREE.Mesh(g, coat); m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); root.add(m); return m; };
  const pair = (b: Build, [x, y, z]: Joint) => { const g = b.geometry(); return [hang(g, [-x, y, z]), hang(g, [x, y, z])]; };
  hang(body.geometry(), [0, 0, 0]); return { root, head: hang(head.geometry(), neck), arms: pair(arm, shoulder), legs: pair(leg, hip) };
}
function yeti() {
  const fur = 0xf4f8fc, shade = 0xc9dcec, skin = 0x5fa8d8, dark = 0x20486b, bone = 0xf0dfb4, black = 0x111318, body = new Build(), head = new Build(), arm = new Build(), leg = new Build();
  const shag = (b: Build, x: number, y: number, z: number, r: number, h: number, color: number) => b.round(x, y - h, z, 0.05, r, h, 5, color);
  body.box(0, 1.9, 0, 3.1, 1.7, 2.1, fur).box(0, 3.4, -0.1, 3.9, 1.8, 2.4, fur, true).box(0, 2.3, -1.1, 1.7, 1.9, 0.16, shade);
  for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; shag(body, Math.cos(a) * 1.4, 2.2, Math.sin(a) * 0.95, 0.42, 1 + (k % 2) * 0.3, k % 2 ? fur : shade); shag(body, Math.cos(a) * 1.75, 3.7, Math.sin(a) * 1.05, 0.42, 0.9 + (k % 3) * 0.2, k % 2 ? shade : fur); }
  head.box(0, -0.5, 0, 2.3, 2, 1.8, fur, true).box(0, -0.35, -0.95, 1.7, 1.45, 0.2, skin).box(0, -0.25, -1.08, 1.25, 0.5, 0.14, dark).box(0, 0.3, -1.12, 0.42, 0.26, 0.24, dark);
  for (const s of [-1, 1]) { head.box(s * 0.42, 0.5, -1.08, 0.46, 0.46, 0.12, 0xffffff).box(s * 0.36, 0.58, -1.16, 0.2, 0.26, 0.08, black).bar([s * 0.14, 0.98, -1.12], [s * 0.78, 1.2, -1.12], 0.2, 0.16, dark).box(s * 0.4, -0.3, -1.18, 0.24, 0.5, 0.12, 0xffffff).round(s * 0.85, 1.4, 0, 0.26, 0, 0.95, 7, bone); shag(head, s * 1.1, 0.6, -0.5, 0.4, 1.5, shade); }
  arm.box(0, -2.5, 0, 1.1, 2.8, 1.2, fur).box(0, -3.2, -0.05, 1.25, 0.8, 1.3, skin); for (const s of [-1, 1]) { shag(arm, s * 0.4, -1.5, 0.3, 0.4, 1.4, shade); shag(arm, s * 0.4, -1.6, -0.35, 0.4, 1.2, fur); }
  leg.box(0, -1.7, 0, 1.25, 1.9, 1.3, fur).box(0, -2.1, -0.5, 1.7, 0.5, 2.7, skin); for (const x of [-0.56, 0, 0.56]) leg.box(x, -2.1, -2, 0.46, 0.42, 0.5, skin).box(x, -1.76, -2.12, 0.3, 0.12, 0.24, dark);
  return model(body, head, arm, leg, [0, 5.1, -0.75], [2.35, 4.9, -0.1], [0.9, 2.1, 0]);
}
function bigfoot() {
  const fur = 0x6b3f22, dark = 0x45281a, tan = 0xc0895a, black = 0x111318, body = new Build(), head = new Build(), arm = new Build(), leg = new Build();
  body.box(0, 3, 0, 2, 1.5, 1.4, fur).box(0, 4.4, -0.1, 2.7, 1.8, 1.6, fur, true).box(0, 4.5, -0.94, 1.5, 1.3, 0.12, dark).box(0, 2.7, 0, 1.8, 0.5, 1.3, dark);
  head.box(0, -0.3, 0, 1.4, 1.6, 1.4, fur).box(0, 1.3, 0.1, 1, 0.45, 1.1, fur).box(0, 1.75, 0.2, 0.55, 0.35, 0.7, dark).box(0, 0, -0.76, 1.1, 0.95, 0.16, tan).box(0, -0.15, -0.9, 0.8, 0.5, 0.36, tan).box(0, -0.05, -1.1, 0.36, 0.26, 0.06, black).box(0, 0.36, -1.1, 0.34, 0.16, 0.08, dark).box(0, 0.95, -0.84, 1.3, 0.24, 0.34, dark);
  for (const s of [-1, 1]) head.box(s * 0.3, 0.5, -0.86, 0.38, 0.42, 0.1, 0xffffff).box(s * 0.3, 0.6, -0.93, 0.16, 0.2, 0.06, black).box(s * 0.75, 0.3, 0, 0.16, 0.45, 0.35, tan);
  arm.box(0, -1.7, 0, 0.8, 2, 0.9, fur).box(0, -3.1, -0.05, 0.7, 1.5, 0.8, dark).box(0, -3.7, -0.1, 0.8, 0.7, 0.8, tan);
  leg.box(0, -1.5, 0, 1, 1.7, 1.1, fur).box(0, -2.8, 0, 0.85, 1.4, 0.95, dark).box(0, -3.1, -0.5, 1.2, 0.42, 2.6, dark).box(0, -3.12, -0.5, 1.26, 0.14, 2.66, tan); for (const x of [-0.4, 0, 0.4]) leg.box(x, -3.1, -1.95, 0.34, 0.36, 0.4, tan);
  return model(body, head, arm, leg, [0, 6.4, -0.2], [1.75, 6, -0.1], [0.55, 3.12, 0]);
}

export class Legends {
  readonly group = new THREE.Group(); state: State = { kind: "idle", wait: 0 }; private models: Record<Who, Model> = { yeti: yeti(), bigfoot: bigfoot() };
  constructor(private world: World, private fx: Pick<Fx, "puff">, private solids: () => readonly Circle[], public random: () => number = Math.random) { this.group.add(this.models.yeti.root, this.models.bigfoot.root); this.reset(); }
  reset() { this.rest(...FIRST); }
  target(): Standing | null { const e = this.state; return e.kind === "active" ? { who: e.who, x: e.x, y: this.models[e.who].root.position.y + 3.4, z: e.z, r: 2 } : null; }
  dots() { const e = this.state; return e.kind === "active" ? [{ x: e.x, z: e.z, color: HABITS[e.who].color, r: 7, encounter: true }] : []; }
  /** `linger` is for a ride in which the riders can stop and take a picture. */
  update(dt: number, humans: readonly Mover[], linger = false): Sighting[] {
    const e = this.state;
    if (e.kind === "idle") {
      if (!humans.some(moving) || (e.wait -= dt) > 0) return [];
      const riders = humans.filter(moving);
      const m = riders[Math.floor(this.random() * riders.length)], who: Who = this.random() < 0.5 ? "yeti" : "bigfoot";
      if (!this.summon(who, m, linger)) e.wait = 2;
      return [];
    }
    const { cross, leave, text } = HABITS[e.who]; e.age += dt; if (e.age >= cross + e.stand + leave) { this.burst(e.x, e.z, 14); this.rest(...LATER); return []; }
    const m = humans.find(m => m.human === e.human); if (m) { e.at.x = m.x; e.at.z = m.z; } this.pose(e, dt);
    return humans.filter(m => !e.seen.has(m.human) && Math.hypot(m.x - e.x, m.z - e.z) < SIGHT_RADIUS).map(m => { e.seen.add(m.human); return { human: m.human, who: e.who, text }; });
  }
  /** Has one cross ahead of this rider now. False when there is no clear ground for it. */
  summon(who: Who, m: Mover, linger = true) {
    const path = this.findCrossing(m, HABITS[who].cross); if (!path) return false;
    this.hide(); const x = path.x + path.dx * path.from, z = path.z + path.dz * path.from;
    this.state = { kind: "active", who, path, stand: linger ? LINGER : HABITS[who].stand, age: 0, human: m.human, at: { x: m.x, z: m.z }, x, z, yaw: Math.atan2(path.dx, -path.dz), gaze: 0, beat: 0, seen: new Set() };
    this.burst(x, z, 14); this.pose(this.state, 0); this.models[who].root.visible = true; return true;
  }
  private hide() { for (const m of Object.values(this.models)) m.root.visible = false; }
  private rest(min: number, max: number) { this.hide(); this.state = { kind: "idle", wait: lerp(min, max, this.random()) }; }
  private findCrossing(m: Mover, cross: number): Path | null {
    const t = this.world.track, v = Math.hypot(m.vx, m.vz), i = nearest(t, m.x, m.z), along = (t.tx[i] * m.vx + t.tz[i] * m.vz) / v, way = Math.sign(along), trail = Math.abs(along) > 0.5 && Math.hypot(t.x[i] - m.x, t.z[i] - m.z) < t.half[i] + 12, first = this.random() < 0.5 ? 1 : -1;
    for (const more of [0, 25, 50]) {
      const far = Math.min(45 + v * cross, 230) + more; let x = m.x + (m.vx / v) * far, z = m.z + (m.vz / v) * far, fx = m.vx / v, fz = m.vz / v, half = 7;
      if (trail) { let j = i + way * Math.round(far / STEP); if (t.open && (j < 0 || j >= t.n)) continue; j = ((j % t.n) + t.n) % t.n; x = t.x[j]; z = t.z[j]; fx = t.tx[j] * way; fz = t.tz[j] * way; half = t.half[j]; }
      for (const side of [first, -first]) { const p = { x, z, dx: -fz * side, dz: fx * side, from: -half - 6, stop: half + 5, end: half + 27 }; if (this.canCross(p) && this.inView(m, p)) return p; }
    }
    return null;
  }
  private trees(x: number, z: number, r: number) { const { size, gone, now } = this.world.trees; return around(this.world, x, z, r).filter(k => size[k] > 0 && gone[k] <= now).length; }
  private canCross({ x, z, dx, dz, from, stop, end }: Path) {
    const w = this.world, solids = this.solids(); let last = height(w, x + dx * from, z + dz * from), trees = 0;
    for (let s = from; s <= end; s += 3) {
      const px = x + dx * s, pz = z + dz * s, y = height(w, px, pz); if (edge(w, px, pz).past > -20 || Math.abs(y - last) > 3) return false; last = y;
      if (w.nearbyHouses(px, pz).some(h => Math.hypot(h.x - px, h.z - pz) < Math.hypot(h.w, h.d) / 2 + 3) || solids.some(c => Math.hypot(c.x - px, c.z - pz) < c.r + 3)) return false;
      trees += this.trees(px, pz, 2.4); if (trees > (s < stop + 3 ? 0 : 4)) return false;
    }
    return true;
  }
  private inView(m: Mover, { x, z }: Path) {
    const w = this.world, far = Math.hypot(x - m.x, z - m.z), a = height(w, m.x, m.z) + 3, b = height(w, x, z) + 5; let trees = 0;
    if ((x - m.x) * m.vx + (z - m.z) * m.vz < 0.7 * far * Math.hypot(m.vx, m.vz)) return false;
    for (let d = 8; d < far - 4; d += 8) { const k = d / far, px = lerp(m.x, x, k), pz = lerp(m.z, z, k); if (height(w, px, pz) > lerp(a, b, k)) return false; trees += this.trees(px, pz, 2); if (trees > 2) return false; }
    return true;
  }
  private burst(x: number, z: number, n: number) { const y = height(this.world, x, z); for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, v = 4 + (k % 3) * 2; this.fx.puff(x + Math.cos(a), y + 0.6 + (k % 4), z + Math.sin(a), Math.cos(a) * v, 2 + (k % 3), Math.sin(a) * v, 2.6, 1); } }
  private pose(e: State & { kind: "active" }, dt: number) {
    const { cross, leave, beats } = HABITS[e.who], { stand } = e, { root, head, arms, legs } = this.models[e.who], p = e.path, away = clamp((e.age - cross - stand) / leave, 0, 1), over = Math.min(e.age / cross, 1), still = over === 1 && away === 0, was = Math.floor(e.beat);
    const s = away ? lerp(p.stop, p.end, away) : lerp(p.from, p.stop, over); e.x = p.x + p.dx * s; e.z = p.z + p.dz * s; e.beat = over * beats[0] + away * beats[1];
    const go = Math.atan2(p.dx, -p.dz), you = Math.atan2(e.at.x - e.x, -(e.at.z - e.z)), step = Math.sin(e.beat * Math.PI), hop = Math.abs(step), turn = damp(9, dt); let y = height(this.world, e.x, e.z), lean = 0;
    if (e.who === "yeti") {
      const wave = still ? Math.sin(e.age * 11) : 0; y += hop * 3 + Math.abs(wave) * 0.35; lean = still ? 0.08 : -0.22; e.yaw += wrapAngle((still ? you : go) - e.yaw) * turn; e.gaze = 0;
      arms.forEach((a, k) => { const up = still ? 2.7 + wave * (k ? 0.3 : -0.3) : 0.3 + hop * 1.9; a.rotation.x += (up - a.rotation.x) * turn; }); for (const l of legs) l.rotation.x = Math.cos(e.beat * Math.PI * 2) * -0.45 * hop + hop * 0.35;
      if (Math.floor(e.beat) > was) this.burst(e.x, e.z, 8);
    } else {
      y += hop * 0.3; lean = away ? -0.3 : still ? 0 : -0.1; e.yaw += wrapAngle(go - e.yaw) * turn; e.gaze += ((still ? clamp(wrapAngle(you - go), -1.35, 1.35) : 0) - e.gaze) * turn;
      const swing = away ? 1 : 0.7; legs.forEach((l, k) => { l.rotation.x = step * swing * (k ? 1 : -1); }); arms.forEach((a, k) => { a.rotation.x = step * swing * (k ? -1 : 1); });
    }
    root.position.set(e.x, y, e.z); root.rotation.x += (lean - root.rotation.x) * turn; root.rotation.y = -e.yaw; head.rotation.y = -e.gaze;
  }
}
