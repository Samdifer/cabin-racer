import * as THREE from "three";
import { Build } from "./build";
import { seatBase, STANDING } from "./figure";
import type { Place } from "./levels";
import { plastic } from "./light";
import type { Mount } from "./horse";
import { figure } from "./props";
import type { Circle, Sled } from "./sim";
import { nearest, STEP } from "./track";
import { clamp, damp, rng, wrapAngle } from "./util";
import { edge, height, key, type World } from "./world";

export interface Mover { x: number; z: number; vx: number; vz: number; /** Player number, or -1 for a rival. */ human: number }
export interface Cry { cue: "roar" | "snort"; x: number; z: number }
type Kind = "moose" | "bear" | "antelope" | "skiers";
const FIRST: Record<Kind, string> = { moose: "Moose. It will not move, so you had better.", bear: "Bear! Give it room.", antelope: "Antelope! See if you can keep up.", skiers: "Skiers. Go around." };
const COATS = [0xe34d22, 0x19b5b0, 0xffc233], UP = new THREE.Vector3(0, 1, 0), TURN = new THREE.Vector3(1, 0, 0), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
/** Nothing with legs leaves the part of the map a sled can reach. */
const keepIn = (w: World, o: { x: number; z: number }) => { const e = edge(w, o.x, o.z), over = e.past + 20; if (over > 0) { o.x -= e.x * over; o.z -= e.z * over; } };

/** Bodies are drawn standing on y = 0 and facing north. Legs hang from their own hip, so they can swing. */
function mooseBody() {
  const fur = 0x4a2f1f, dark = 0x38241a, horn = 0xd9c49c, b = new Build(); b.box(0, 1.8, 0.1, 1.5, 1.7, 3.6, fur, true).box(0, 3.4, -0.9, 1.3, 0.55, 1.5, dark, true).box(0, 2.7, -2.1, 0.95, 1.2, 1.1, fur).box(0, 3.1, -3, 0.85, 0.95, 1.4, fur).box(0, 2.75, -3.8, 0.95, 0.95, 0.8, 0x6e5140).box(0, 2, -2.7, 0.24, 0.8, 0.4, dark).box(0, 2.9, 1.98, 0.3, 0.5, 0.2, dark);
  for (const s of [-1, 1]) { b.box(s * 0.62, 3.95, -2.6, 0.5, 0.2, 0.3, dark).box(s * 1, 4.15, -2.85, 1.2, 0.24, 0.3, horn).box(s * 1.9, 4.2, -2.9, 1.1, 0.24, 1.5, horn, true).box(s * 0.44, 3.65, -3.35, 0.06, 0.2, 0.2, 0x111318); for (let k = 0; k < 4; k++) b.box(s * 2.42, 4.3, -3.5 + k * 0.42, 0.22, 0.75 - Math.abs(k - 1.5) * 0.14, 0.22, horn); }
  return b.geometry();
}
function bearBody() {
  const fur = 0x5d3820, dark = 0x40261a, tan = 0xb98a5a, b = new Build(); b.box(0, 1.05, 0, 1.75, 1.5, 3, fur, true).box(0, 2.45, -0.9, 1.5, 0.35, 1.1, dark, true).box(0, 1.65, -2, 1.2, 1.15, 1.2, fur).box(0, 1.7, -2.85, 0.65, 0.6, 0.6, tan).box(0, 2.05, -3.18, 0.3, 0.22, 0.1, 0x111318).box(0, 1.9, 1.58, 0.4, 0.4, 0.2, dark);
  for (const s of [-1, 1]) b.round(s * 0.42, 2.8, -1.85, 0.24, 0.2, 0.3, 8, dark).box(s * 0.32, 2.35, -2.62, 0.14, 0.16, 0.06, 0x111318); return b.geometry();
}
function antelopeBody() {
  const tan = 0xc98a45, white = 0xf2ece0, black = 0x1c1a1a, b = new Build(); b.box(0, 1.75, 0, 0.85, 0.6, 1.9, tan, true).box(0, 1.4, 0, 0.8, 0.36, 1.8, white).box(0, 1.6, 1, 0.8, 0.74, 0.16, white).box(0, 1.95, -1.05, 0.44, 1.1, 0.5, tan).box(0, 2.1, -1.32, 0.36, 0.4, 0.06, white).box(0, 2.95, -1.35, 0.46, 0.48, 0.85, tan).box(0, 2.93, -1.86, 0.34, 0.32, 0.22, black);
  for (const s of [-1, 1]) b.box(s * 0.17, 3.4, -1.12, 0.12, 0.7, 0.14, black).box(s * 0.17, 3.75, -1.3, 0.1, 0.12, 0.26, black).box(s * 0.36, 3.35, -0.98, 0.3, 0.14, 0.12, tan); return b.geometry();
}
export const leg = (long: number, wide: number, color: number, hoof: number) => new Build().box(0, -long + 0.25, 0, wide, long, wide * 1.1, color).box(0, -long, 0, wide * 1.15, 0.26, wide * 1.35, hoof).geometry();

/** One species, drawn in two calls: all the bodies and all the legs. */
export class Species {
  readonly meshes: THREE.InstancedMesh[]; private m = new THREE.Matrix4(); private a = new THREE.Matrix4(); private b = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(n: number, body: THREE.BufferGeometry, limb: THREE.BufferGeometry, private hip: number, private wide: number, private long: number) {
    this.meshes = [[body, n], [limb, n * 4]].map(([g, k]) => { const m = new THREE.InstancedMesh(g as THREE.BufferGeometry, plastic({ roughness: 0.45 }), k as number); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; });
  }
  /** `rear` lifts the front off the ground, turning about the back hips. */
  pose(i: number, x: number, y: number, z: number, yaw: number, size: number, stride: number, swing: number, rear = 0, /** In the air: nose up, and rolled over to the right. */ up = 0, roll = 0) {
    const { m, a, b, q, v, s } = this; a.compose(v.set(x, y, z), q.setFromAxisAngle(UP, -yaw), s.setScalar(size)); if (up || roll) a.multiply(m.makeTranslation(0, this.hip, 0)).multiply(m.makeRotationX(up)).multiply(m.makeRotationZ(-roll)).multiply(m.makeTranslation(0, -this.hip, 0)); b.copy(a).multiply(m.makeTranslation(0, this.hip, this.long)).multiply(m.makeRotationX(rear)).multiply(m.makeTranslation(0, -this.hip, -this.long)); this.meshes[0].setMatrixAt(i, b);
    for (let k = 0; k < 4; k++) { const front = k < 2, side = k % 2 ? 1 : -1; m.compose(v.set(side * this.wide, this.hip, front ? -this.long : this.long), q.setFromAxisAngle(TURN, Math.sin(stride + (front === (side > 0) ? 0 : Math.PI)) * swing), s.setScalar(1)); this.meshes[1].setMatrixAt(i * 4 + k, m.premultiply(front ? b : a)); }
  }
  flush() { for (const m of this.meshes) m.instanceMatrix.needsUpdate = true; }
}

type Encounter = { kind: "wild" } | { kind: "wrestling"; human: number; presses: number; left: number; heave: number } | { kind: "mounted" } | { kind: "released" };
export const TAPS = { moose: 16, bear: 8 } as const;
export const BOUT = 5, REACH = 5, LEAVE = 7;
const BEAST = { moose: { name: "the moose", r: 2.1, seat: seatBase(3.5), gait: 0.8, swing: 0.34, sway: 0.02, rear: 0.12, heave: 0.45, cry: "snort" }, bear: { name: "the bear", r: 1.8, seat: seatBase(2.55), gait: 1.3, swing: 0.5, sway: 0.06, rear: 0.4, heave: 0.6, cry: "roar" } } as const;
const CUB = 0.9;
interface Crosser extends Mount { kind: "moose" | "bear"; state: Encounter; i: number; far: number; across: number; dir: 1 | -1; wait: number; paused: boolean; rear: number; up: number; calm: number; at: number; solid: Circle; cubs: { at: number; x: number; z: number; yaw: number; stride: number; solid: Circle }[] }
interface Herd { home: Place; x: number; z: number; vx: number; vz: number; calm: number; all: { x: number; z: number; vx: number; vz: number; ox: number; oz: number; yaw: number; stride: number; hop: number }[]; first: number }
interface Skier { run: { x: number; z: number; d: number }[]; long: number; d: number; up: boolean; gone: number; yaw: number; phase: number; x: number; z: number; at: number; /** Index into COATS, and the place among the skiers in that coat. */ coat: number; coatAt: number; solid: Circle }

/** Moose and bears that cross the trail, antelope that race you and skiers on their own hill. Nobody gets hurt: the big ones shrug a sled off, the antelope jump clear and the skiers are bricks. */
export function mammal(kind: "moose" | "bear" | "antelope", count: number) {
  if (kind === "moose") return new Species(count, mooseBody(), leg(1.95, 0.42, 0x8a7360, 0x231712), 1.95, 0.5, 1.35);
  if (kind === "bear") return new Species(count, bearBody(), leg(1.2, 0.62, 0x4d2f1c, 0x2a1a12), 1.2, 0.55, 1.05);
  return new Species(count, antelopeBody(), leg(1.5, 0.17, 0xc98a45, 0x1c1a1a), 1.5, 0.28, 0.75);
}

export class Wildlife {
  readonly group = new THREE.Group(); readonly solids: Circle[] = []; readonly hard: Circle[] = []; readonly hazards: { along: number; side: number; r: number }[] = []; cries: Cry[] = []; sights: { human: number; text: string; kind: Kind; x: number; z: number }[] = []; lost: number[] = [];
  private crossers: Crosser[] = []; private herds: Herd[] = []; private skiers: Skier[] = []; private kinds: Partial<Record<Kind, Species>> = {}; private skis: THREE.InstancedMesh | null = null; private men: THREE.InstancedMesh[] = []; private met = new Set<string>(); private rand = rng(23);
  constructor(private w: World, private burst: (s: Sled, x: number, z: number, color: number) => void) {
    const t = w.track, list = w.level.animals, count: Record<Kind, number> = { moose: 0, bear: 0, antelope: 0, skiers: 0 };
    for (const a of list) {
      if (a.kind === "antelope") {
        this.herds.push({ home: [a.at[0], -a.at[1]], x: 0, z: 0, vx: 0, vz: 0, calm: 0, first: count.antelope, all: Array.from({ length: a.n }, (_, k) => ({ x: 0, z: 0, vx: 0, vz: 0, ox: Math.cos(k * 2.4) * 3.6 * Math.sqrt(k + 0.5), oz: Math.sin(k * 2.4) * 3.6 * Math.sqrt(k + 0.5), yaw: k * 1.9, stride: k, hop: 0 })) }); count.antelope += a.n;
      } else if (a.kind === "skiers") {
        const run: Skier["run"] = []; for (const [e, n] of a.run) { const p = run[run.length - 1]; run.push({ x: e, z: -n, d: p ? p.d + Math.hypot(e - p.x, -n - p.z) : 0 }); }
        for (let k = 0; k < a.n; k++) this.skiers.push({ run, long: run[run.length - 1].d, d: 0, up: false, gone: 0, yaw: 0, phase: k * 1.7, x: 0, z: 0, at: count.skiers++, coat: k % COATS.length, coatAt: this.skiers.filter(s => s.coat === k % COATS.length).length, solid: { x: 0, z: 0, r: 1 } });
      } else {
        const i = nearest(t, a.at[0], -a.at[1]), { name, r, seat, gait } = BEAST[a.kind], round = (k: number): Circle => { const c = { x: 0, z: 0, r: k }; this.hard.push(c); return c; };
        const c: Crosser = { kind: a.kind, state: { kind: "wild" }, name, seat, gait, i, far: t.half[i] + a.reach, across: 0, dir: 1, wait: 0, paused: false, rear: 0, up: 0, calm: 0, yaw: 0, stride: 0, at: count[a.kind]++, solid: round(r), cubs: Array.from({ length: a.cubs ?? 0 }, () => ({ at: count.bear++, x: 0, z: 0, yaw: 0, stride: 0, solid: round(CUB) })), x: 0, y: 0, z: 0, pace: 0, air: null, side: r + 0.8, flies: false, meshes: [], seated: on => { this.enter(c, { kind: on ? "mounted" : "released" }); } }; this.crossers.push(c);
      }
    }
    for (const k of ["moose", "bear", "antelope"] as const) if (count[k]) this.kinds[k] = mammal(k, count[k]);
    if (count.skiers) {
      const wood = new Build(), make = (g: THREE.BufferGeometry, n: number) => { const m = new THREE.InstancedMesh(g, plastic(), n); m.castShadow = true; m.frustumCulled = false; this.group.add(m); return m; }; for (const s of [-1, 1]) wood.box(s * 0.36, -0.12, -0.1, 0.3, 0.12, 4, 0x2a55c8).box(s * 0.36, -0.06, -2.2, 0.3, 0.24, 0.24, 0x2a55c8).box(s * 1.05, 0, 0.1, 0.08, 1.7, 0.08, 0x15181d);
      this.skis = make(wood.geometry(), count.skiers); this.men = COATS.map((c, i) => make(figure(c, 0x27313f, COATS[(i + 1) % 3]), this.skiers.filter(s => s.coat === i).length));
    }
    for (const k of Object.values(this.kinds)) this.group.add(...k.meshes);
    for (const s of this.skiers) { s.solid.soft = by => { if (s.gone > 0) return; s.gone = 6; s.solid.r = -9; by.vx *= 0.94; by.vz *= 0.94; this.burst(by, s.x, s.z, COATS[s.coat]); }; this.solids.push(s.solid); }
    this.solids.push(...this.hard); this.reset();
  }
  reset() {
    this.rand = rng(23); this.met.clear(); this.cries = []; this.sights = []; this.lost = [];
    for (const c of this.crossers) { this.enter(c, { kind: "wild" }); c.pace = 0; c.dir = this.rand() < 0.5 ? 1 : -1; c.across = (this.rand() * 1.6 - 0.8) * c.far; c.wait = 0; c.paused = false; c.rear = c.up = c.calm = 0; c.yaw = this.heading(c); const [x, z] = this.spot(c, c.across); for (const b of c.cubs) { b.x = x; b.z = z; b.yaw = c.yaw; } }
    for (const h of this.herds) { [h.x, h.z] = h.home; h.vx = h.vz = h.calm = 0; for (const a of h.all) { a.x = h.x + a.ox; a.z = h.z + a.oz; a.vx = a.vz = a.hop = 0; } }
    this.skiers.forEach((s, k) => { s.d = (((k * 0.37) % 1) + 0.05) * s.long * 0.9; s.up = k % 3 === 2; s.gone = 0; });
    this.update(0, []);
  }
  private spot(c: Crosser, side: number): Place { const t = this.w.track; return [t.x[c.i] - t.tz[c.i] * side, t.z[c.i] + t.tx[c.i] * side]; }
  private heading(c: Crosser) { const t = this.w.track; return Math.atan2(-t.tz[c.i] * c.dir, -t.tx[c.i] * c.dir); }
  /** Who did that sled just run into? */
  who(x: number, z: number) { return this.crossers.find(c => [c.solid, ...c.cubs.map(b => b.solid)].some(o => Math.hypot(o.x - x, o.z - z) < o.r + 3.5))?.kind; }
  dots() { return [...this.crossers.map(c => ({ x: c.solid.x, z: c.solid.z, color: c.kind === "bear" ? "#8a4b22" : "#5b3a26", r: 4 })), ...this.herds.map(h => ({ x: h.x, z: h.z, color: "#e0a457", r: 4 })), ...this.skiers.filter(s => s.gone <= 0).map(s => ({ x: s.x, z: s.z, color: "#19b5b0", r: 2 }))]; }

  update(dt: number, movers: Mover[]) {
    this.hazards.length = 0; for (const c of this.crossers) if (c.state.kind === "mounted" || c.state.kind === "released") this.block(c); else this.cross(c, dt, movers); for (const h of this.herds) this.flee(h, dt, movers); for (const s of this.skiers) this.ski(s, dt, movers);
    for (const k of Object.values(this.kinds)) k.flush(); if (this.skis) this.skis.instanceMatrix.needsUpdate = true; for (const m of this.men) m.instanceMatrix.needsUpdate = true;
  }
  private meet(kind: Kind, x: number, z: number, movers: Mover[], range: number) { for (const m of movers) if (m.human >= 0 && !this.met.has(kind + m.human) && Math.hypot(m.x - x, m.z - z) < range) { this.met.add(kind + m.human); this.sights.push({ human: m.human, text: FIRST[kind], kind, x, z }); } }

  private enter(c: Crosser, state: Encounter) {
    const gone = state.kind === "mounted"; c.state = state; c.solid.r = gone ? -9 : BEAST[c.kind].r; for (const b of c.cubs) b.solid.r = gone ? -9 : CUB;
  }
  near(x: number, z: number) {
    let best: Crosser | null = null, low = REACH; for (const c of this.crossers) { const d = Math.hypot(c.x - x, c.z - z); if ((c.state.kind === "wild" || c.state.kind === "released") && d < low) { low = d; best = c; } } return best;
  }
  bout(human: number) { for (const c of this.crossers) if (c.state.kind === "wrestling" && c.state.human === human) return { beast: c, done: c.state.presses / TAPS[c.kind], left: c.state.left, heave: c.state.heave }; return null; }
  grapple(c: Crosser, human: number) {
    if (c.state.kind === "wild" && !this.bout(human)) { c.up = 0; this.enter(c, { kind: "wrestling", human, presses: 0, left: BOUT, heave: 0 }); }
    const s: Encounter = c.state; if (s.kind !== "wrestling" || s.human !== human) return false;
    s.presses++; s.heave = 1; if (s.presses % 3 === 1) this.cries.push({ cue: BEAST[c.kind].cry, x: c.x, z: c.z }); if (s.presses < TAPS[c.kind]) return false;
    this.enter(c, { kind: "released" }); return true;
  }
  private block(c: Crosser) {
    if (c.state.kind !== "released") return; const t = this.w.track;
    for (const o of [c.solid, ...c.cubs.map(b => b.solid)]) { const i = nearest(t, o.x, o.z), side = -(o.x - t.x[i]) * t.tz[i] + (o.z - t.z[i]) * t.tx[i]; if (Math.abs(side) < t.half[i] + 3) this.hazards.push({ along: i * STEP, side, r: o.r }); }
  }
  follow(dt: number) {
    for (const c of this.crossers) {
      if (c.state.kind !== "mounted" && c.state.kind !== "released") continue; const { swing, sway } = BEAST[c.kind];
      if (c.state.kind === "released") { c.pace *= 1 - damp(4, dt); c.y += (height(this.w, c.x, c.z) - c.y) * damp(10, dt); }
      const v = Math.abs(c.pace), go = Math.min(1, v / 9); c.rear -= c.rear * damp(9, dt); c.solid.x = c.x; c.solid.z = c.z;
      this.kinds[c.kind]?.pose(c.at, c.x, c.y + Math.abs(Math.sin(c.stride)) * 0.2 * go, c.z, c.yaw, 1, c.stride, 0.2 * Math.min(1, v) + swing * go, c.rear, 0, Math.sin(c.stride) * sway * go);
      this.cubs(c, dt, c.yaw, Math.cos(c.yaw), Math.sin(c.yaw), Math.max(6, v * 1.1)); this.kinds[c.kind]?.flush(); if (c.cubs.length) this.kinds.bear?.flush();
    }
  }
  private cubs(c: Crosser, dt: number, yaw: number, lx: number, lz: number, quick: number) {
    c.cubs.forEach((b, k) => {
      const back = 4.5 + k * 3, tx = c.x - Math.sin(yaw) * back + lx * (k ? 1.6 : -1.2), tz = c.z + Math.cos(yaw) * back + lz * (k ? 1.6 : -1.2), dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz), step = Math.min(d, (d > 3 ? quick : 3.8) * dt);
      if (d > 0.3) { b.x += (dx / d) * step; b.z += (dz / d) * step; b.stride += step * 3; b.yaw += wrapAngle(Math.atan2(dx, -dz) - b.yaw) * damp(6, dt); } b.solid.x = b.x; b.solid.z = b.z; this.kinds.bear?.pose(b.at, b.x, height(this.w, b.x, b.z), b.z, b.yaw, 0.5, b.stride, d > 0.3 ? 0.5 : 0, c.rear * 0.8);
    });
  }

  private cross(c: Crosser, dt: number, movers: Mover[]) {
    const { w } = this, t = w.track, half = t.half[c.i], [x, z] = this.spot(c, c.across), on = Math.abs(c.across) < half + 2; let near = 1e9, who: Mover | null = null; for (const m of movers) { const d = Math.hypot(m.x - x, m.z - z); if (d < near) { near = d; who = m; } }
    this.meet(c.kind, x, z, movers, 95); c.calm -= dt; let go = 0, face = this.heading(c), lift = 0, roll = 0; const s = c.state;
    if (s.kind === "wrestling") {
      const foe = movers.find(m => m.human === s.human); s.left -= dt; s.heave *= 1 - damp(4, dt);
      if (foe && s.left > 0 && Math.hypot(foe.x - x, foe.z - z) < LEAVE) { face = Math.atan2(foe.x - x, -(foe.z - z)); lift = BEAST[c.kind].rear + BEAST[c.kind].heave * s.heave; roll = (s.presses % 2 ? 1 : -1) * s.heave * 0.22; }
      else { this.lost.push(s.human); this.enter(c, { kind: "wild" }); c.calm = 11; c.up = 0; }
    } else {
      if (c.kind === "bear" && near < 50 && c.calm <= 0) { c.up = 3.5; c.calm = 11; this.cries.push({ cue: "roar", x, z }); }
      c.up -= dt;
      if (c.up > 0) { if (who) face = Math.atan2(who.x - x, -(who.z - z)); }
      else if (c.kind === "moose" && on && near < 70) { if (who) face = Math.atan2(who.x - x, -(who.z - z)); if (near < 45 && c.calm <= 0) { c.calm = 6; this.cries.push({ cue: "snort", x, z }); } }
      else if (c.wait > 0) c.wait -= dt;
      else if (!on && near < 60 && Math.abs(c.across) < half + 9 && c.across * c.dir < 0) c.wait = 0.6;             // about to step out, but something is coming
      else {
        go = c.kind === "moose" ? 3 : 3.6; const was = c.across; c.across += c.dir * go * dt;
        if (c.kind === "moose" && !c.paused && was * c.across <= 0 && dt > 0) { c.paused = true; c.wait = 5; }      // stops in the middle to think about it
        if (c.across * c.dir >= c.far) { c.across = c.far * c.dir; c.dir = c.dir > 0 ? -1 : 1; c.wait = 3 + this.rand() * 4; c.paused = false; }
      }
      if (c.up > 0) lift = 1.05;
    }
    c.yaw += wrapAngle(face - c.yaw) * damp(3.5, dt); c.rear += (lift - c.rear) * damp(7, dt); c.stride += go * dt * 1.5;
    const [nx, nz] = this.spot(c, c.across); c.x = c.solid.x = nx; c.z = c.solid.z = nz; c.y = height(w, nx, nz); this.kinds[c.kind]?.pose(c.at, nx, c.y, nz, c.yaw, 1, c.stride, go ? 0.42 : 0, c.rear, 0, roll);
    if (Math.abs(c.across) < half + 3) this.hazards.push({ along: c.i * STEP, side: c.across, r: c.solid.r });
    this.cubs(c, dt, this.heading(c), t.tx[c.i], t.tz[c.i], 6);
    for (const b of c.cubs) { const side = -(b.x - t.x[c.i]) * t.tz[c.i] + (b.z - t.z[c.i]) * t.tx[c.i]; if (Math.abs(side) < half + 2) this.hazards.push({ along: c.i * STEP, side, r: CUB }); }
  }

  private flee(h: Herd, dt: number, movers: Mover[]) {
    const { w } = this; let near = 1e9, by: Mover | null = null; for (const m of movers) { const d = Math.hypot(m.x - h.x, m.z - h.z); if (d < near && Math.hypot(m.vx, m.vz) > 8) { near = d; by = m; } }
    this.meet("antelope", h.x, h.z, movers, 110); let gx = 0, gz = 0, top = 0; const out = Math.hypot(h.x - h.home[0], h.z - h.home[1]), hx = (h.home[0] - h.x) / (out || 1), hz = (h.home[1] - h.z) / (out || 1);
    if (by && near < (h.calm > 0 ? 140 : 105)) h.calm = 5; else h.calm -= dt;
    if (h.calm > 0 && by) {  // run beside the sled about thirty metres off, like they do with cars on the highway
      const v = Math.hypot(by.vx, by.vz), ax = (h.x - by.x) / (near || 1), az = (h.z - by.z) / (near || 1), k = clamp((32 - near) / 18, -0.7, 1.4), pull = Math.max(0, (out - 170) / 80); gx = by.vx / v + ax * k + hx * pull; gz = by.vz / v + az * k + hz * pull; top = clamp(v, 14, 29);
    } else if (out > 8) { gx = hx; gz = hz; top = h.calm > 0 ? 14 : 9; }
    const l = Math.hypot(gx, gz) || 1; h.vx += ((gx / l) * top - h.vx) * damp(1.6, dt); h.vz += ((gz / l) * top - h.vz) * damp(1.6, dt); h.x += h.vx * dt; h.z += h.vz * dt; keepIn(this.w, h);
    h.all.forEach((a, k) => {
      let dx = h.x + a.ox - a.x, dz = h.z + a.oz - a.z; const behind = Math.hypot(dx, dz), room = (x: number, z: number, r: number, push: number) => { const ex = a.x - x, ez = a.z - z, e = Math.hypot(ex, ez); if (e < r && e > 0) { dx += (ex / e) * (r - e) * push; dz += (ez / e) * (r - e) * push; } };
      for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const i of w.grid.get(key(a.x + p * 8, a.z + q * 8)) ?? []) room(w.trees.x[i], w.trees.z[i], 4.5, 5);
      room(0, 0, 26, 6); for (const o of w.houses) room(o.x, o.z, 13, 6); for (const m of movers) { const e = Math.hypot(m.x - a.x, m.z - a.z); room(m.x, m.z, 10, 5); if (e < 9 && a.hop <= 0) a.hop = 0.7; }
      const fast = Math.min(33, Math.hypot(h.vx, h.vz) * 0.4 + Math.hypot(dx, dz) * 1.6), d = Math.hypot(dx, dz) || 1, still = behind < 1.2 && Math.hypot(h.vx, h.vz) < 1, wx = still ? 0 : h.vx * 0.6 + (dx / d) * fast * 0.6, wz = still ? 0 : h.vz * 0.6 + (dz / d) * fast * 0.6;
      a.vx += (wx - a.vx) * damp(5, dt); a.vz += (wz - a.vz) * damp(5, dt); a.x += a.vx * dt; a.z += a.vz * dt; keepIn(this.w, a); a.hop = Math.max(0, a.hop - dt); const v = Math.hypot(a.vx, a.vz); if (v > 0.8) a.yaw += wrapAngle(Math.atan2(a.vx, -a.vz) - a.yaw) * damp(8, dt); a.stride += v * dt * 0.75;
      const run = clamp(v / 14, 0, 1), lift = Math.abs(Math.sin(a.stride)) * 0.9 * run + Math.sin(((0.7 - a.hop) / 0.7) * Math.PI) * (a.hop > 0 ? 3.6 : 0); this.kinds.antelope?.pose(h.first + k, a.x, height(w, a.x, a.z) + lift, a.z, a.yaw, 1.05, a.stride, 0.25 * Math.min(1, v) + 0.55 * run, Math.sin(a.stride * 2) * 0.12 * run);
    });
  }

  private ski(s: Skier, dt: number, movers: Mover[]) {
    if (s.gone > 0) s.gone -= dt; else if (s.up) { s.d -= 7 * dt; if (s.d <= 0) { s.d = 0; s.up = false; } } else { s.d += 13 * dt; if (s.d >= s.long) { s.d = s.long; s.up = true; } }
    const at = (d: number): Place => { const r = s.run; let i = 1; while (i < r.length - 1 && r[i].d < d) i++; const a = r[i - 1], b = r[i], L = b.d - a.d || 1, k = (d - a.d) / L, dx = (b.x - a.x) / L, dz = (b.z - a.z) / L, off = s.up ? 9 : Math.sin(d / 8 + s.phase) * 5.5; return [a.x + (b.x - a.x) * k - dz * off, a.z + (b.z - a.z) * k + dx * off]; };
    const [x, z] = at(s.d), [fx, fz] = at(s.d + (s.up ? -1.5 : 1.5)), l = Math.hypot(fx - x, fz - z) || 1, y = height(this.w, x, z), want = Math.atan2(fx - x, -(fz - z)), size = s.gone > 0 ? 0 : STANDING; if (s.gone <= 0) { s.x = x; s.z = z; } s.yaw = dt ? s.yaw + wrapAngle(want - s.yaw) * damp(9, dt) : want; s.solid.x = x; s.solid.z = z; s.solid.r = s.gone > 0 ? -9 : 1; this.meet("skiers", x, z, movers, 70);
    const tip = Math.atan2(height(this.w, x + ((fx - x) / l) * 1.6, z + ((fz - z) / l) * 1.6) - y, 1.6), m = M.compose(P.set(x, y + 0.12, z), Q.setFromEuler(E.set(tip, -s.yaw, s.up ? 0 : Math.cos(s.d / 8 + s.phase) * 0.28, "YXZ")), S.setScalar(size)); this.men[s.coat]?.setMatrixAt(s.coatAt, m); this.skis?.setMatrixAt(s.at, m);
  }
}
