import type { Circle, Input } from "./sim";
import { clamp, damp, lerp, smooth, wrapAngle } from "./util";
import { edge, girth, height, key, roofProfile, type World } from "./world";

/** Whoever can fly: a sled, or a walker on a horse. */
export interface Flyer { x: number; y: number; z: number; yaw: number; vx: number; vy: number; vz: number }
/** Metres a second, flat out and boosting, and the engine's push for the first of them. */
const FAST = 64, BOOST = 98, PUSH = 16, DRAG = PUSH / FAST ** 2;
const THRUST = 24, HARDER = 1.35;
/** The wing carries progressively less weight as airspeed falls. Banking costs vertical lift. */
const PULL = 14, MIN_LIFT = 8, CRUISE = 36, DROP = 22;
/** How low you can skim, how high you can go above the ground, and seconds for a roll and a loop. */
const SKIM = 2.4, HIGH = 330, ROLL = 0.75, LOOP = 1.7, TURN = Math.PI * 2;
/** Straight into the snow faster than this, in metres a second, is a crash. Below it you skim. Slower than SOFT, a tree only knocks you about. */
const HARD = 20, SOFT = 16;
/** The walls of Bob's cabin, and its roof. */
const CABIN = { x0: -5.6, x1: 10.4, z0: -2.9, z1: 7.1, top: 12 };
/** Flying in the free ride. The stick is where you want to go: `ahead` above 0 climbs, below 0 dives, and with the throttle open it flies straight and level and rises over hills and houses. Coast into a glide, then lower the nose or accelerate to recover. Nothing steers you round a tree. A dive into the snow, a tree or a house ends the flight; the tip of a branch only knocks you aside. */
export class Flight {
  /** Speed along the nose. */ v: number; pitch = 0.35; bank = 0; turn = 0;
  /** How far through a barrel roll (sideways) or a loop, in radians, and which way. */ roll = 0; loop = 0; private way = 0; private trick: "roll" | "loop" | null = null;
  /** On the way down; `down` once you are there. */ landing = false; down = false; /** Pushed past flat out by the boost button. */ boost = false; tunedLimit: number | null = null; /** How hard the engine pulls: rivals differ, and a snowball takes your breath away. */ power = 1; /** How well the air carries you, 1 to 0, and how fast you are dropping out of it. */ hold = 1; private sink = 0;
  aileron = 0; elevator = 0;
  /** Where the loop has carried you, forward and up, for the camera to stay out of it. */ out = 0; over = 0;
  /** Tricks finished since somebody last looked. */ done: ("roll" | "loop")[] = [];
  /** What it ran into in this step: which tree (-1 for anything else), and whether that was the end of it. */ hit: { tree: number; hard: boolean } | null = null; /** Tumbling out of the sky after a crash. */ falling = false;
  private held = true;
  constructor(speed: number, /** Seconds of springing up off the snow. */ private hop = 0.8) { this.v = Math.max(26, speed); }
  /** How fast it feels, 0 to about 1.3. */
  get rush() { return clamp((this.v - 15) / 65, 0, 1.3); }
  /** Falling out of the air. */ get stalled() { return this.hold < 0.5 && !this.landing && !this.falling; }
  /** Things are in the way. Not in the first moments, so that you can take off in a forest, and not on the way down. */ get solid() { return this.hop < -0.7 && !this.landing && !this.falling; }
  step(b: Flyer, i: Input, dt: number, w: World, lumps: readonly Circle[]) {
    this.hit = null; if (this.falling) return this.fall(b, dt, w);
    const lift = this.hop > 0 ? 1 : clamp(i.ahead ?? 0, -1, 1), press = i.drift && !this.held; this.held = i.drift; this.hop -= dt; this.boost = i.boost && !this.landing;
    if (press && !this.trick && !this.landing && this.hop <= 0) { if (Math.abs(i.steer) > 0.35 && Math.abs(i.steer) >= Math.abs(lift)) { this.trick = "roll"; this.way = Math.sign(i.steer); } else if (Math.abs(lift) > 0.35 && this.hold > 0.6) { this.trick = "loop"; /* Forward, over the nose, only with room below. */ this.way = lift < 0 && b.y - height(w, b.x, b.z) > (this.v * LOOP) / Math.PI + 12 ? -1 : 1; } }
    const looping = this.trick === "loop", gas = this.boost || this.hop > 0 ? 1 : i.throttle;
    const drag = DRAG * (this.tunedLimit ? this.v * Math.min(this.v, FAST) : this.v ** 2);
    const thrust = this.tunedLimit
      ? gas * (1 - i.brake) * (drag + THRUST * (this.boost ? HARDER : 1))
      : this.boost ? DRAG * BOOST ** 2 : gas * PUSH;
    const push = this.power * thrust;
    if (this.landing) this.v += (24 - this.v) * damp(1.1, dt); else this.v = Math.max(looping ? 32 : 0, this.v + (push - drag - i.brake * 20 - (looping ? 0 : Math.sin(this.pitch) * PULL)) * dt); if (this.tunedLimit) this.v = Math.min(this.v, this.tunedLimit);
    const airspeed = this.v * Math.sqrt(Math.max(.45, Math.cos(this.bank)));
    const support = this.landing || looping || this.hop > 0 ? 1 : smooth(MIN_LIFT,CRUISE,airspeed);
    const hold = this.hold += (support - this.hold)*damp(4,dt);
    this.sink = clamp(this.sink + (DROP * (1 - hold) - 2.5 * hold * this.sink) * dt, 0, 45);
    this.elevator = looping ? this.way : this.landing ? 0 : lift;
    const rim = edge(w, b.x, b.z), near = rim.past > -60 - (this.tunedLimit ? 1.4 * Math.max(0, this.v - BOOST) : 0), out = near ? wrapAngle(Math.atan2(-rim.x, rim.z) - b.yaw) : 0; /* At the edge of the map it turns home by itself. */ const steer = near && Math.abs(out) > 1.2 ? Math.sign(out) : clamp(i.steer, -1, 1);
    this.aileron = this.trick === "roll" ? this.way : steer;
    this.turn += (steer * lerp(2.1, 1.25, clamp(this.v / BOOST, 0, 1)) * lerp(0.4, 1, hold) * (looping ? 0.25 : 1) - this.turn) * damp(5.5, dt); b.yaw += this.turn * dt; this.bank += (clamp(this.turn * (0.25 + this.v / 110), -1.05, 1.05) - this.bank) * damp(6, dt);

    // What is underneath, here and a moment ahead. Pushing the nose down is your own business.
    const fx = Math.sin(b.yaw), fz = -Math.cos(b.yaw); let floor = -1e9; for (const t of [0, 0.25, 0.55, 0.9]) floor = Math.max(floor, this.top(b.x + fx * this.v * t, b.z + fz * this.v * t, w, lumps)); floor += this.landing ? 0 : SKIM;
    const room = b.y - floor, sky = height(w, b.x, b.z) + HIGH - b.y; let nose = lift * (lift > 0 ? 0.95 : 1.05); const dive = lift < -0.15 && this.solid; if (nose < 0) nose *= dive ? 1 : clamp(room / 22, 0, 1); else nose *= clamp(sky / 60, 0, 1); if (room < 0 && !dive) nose = Math.max(nose, clamp(-room / 12, 0, 0.8)); nose = lerp(-clamp(room / 22, 0, 1), nose, hold); if (this.landing) nose = -clamp(room / 60, 0.02, 0.5);
    this.pitch += (nose - this.pitch) * damp(lift || room < 0 ? 4.2 : 2.6, dt);
    let up = Math.sin(this.pitch) * this.v - this.sink, go = Math.cos(this.pitch) * this.v, side = 0;
    if (this.trick === "roll") { const was = this.roll; this.roll = Math.min(TURN, Math.abs(was) + (TURN / ROLL) * dt) * this.way; side = Math.sin(Math.abs(this.roll) / 2) * 17 * this.way; if (Math.abs(this.roll) >= TURN) this.finish("roll"); }
    if (looping) { const a = Math.min(TURN, Math.abs(this.loop) + (TURN / LOOP) * dt), r = (this.v * 0.8 * LOOP) / TURN; this.loop = a * this.way; go = this.v * (0.2 + 0.8 * Math.cos(a)); up = this.v * 0.8 * Math.sin(a) * this.way; this.out = Math.sin(a) * r; this.over = (1 - Math.cos(a)) * r * this.way; if (a >= TURN) this.finish("loop"); }
    /* Down a hill the snow runs away underneath: go down with it. */ if (this.landing) up = Math.min(0, (height(w, b.x + fx * go * 0.25, b.z + fz * go * 0.25) - height(w, b.x, b.z)) * 4) - clamp(room * 1.4, 2.5, 60); else if (room < 0 && !dive && hold > 0.6 && !(looping && this.way > 0 && this.over > 4)) up = Math.max(up, Math.min(45, -room * 5));
    const all = Math.hypot(go, side, up); if (this.tunedLimit && all > this.tunedLimit) { const k = this.tunedLimit / all; go *= k; side *= k; up *= k; }
    b.vx = fx * go - fz * side; b.vz = fz * go + fx * side; b.vy = up; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const now = edge(w, b.x, b.z); if (now.past > 60) { b.x -= now.x * (now.past - 60); b.z -= now.z * (now.past - 60); }
    const g = height(w, b.x, b.z);
    if (this.solid) {
      const metres = Math.hypot(b.vx, b.vy, b.vz) * dt, steps = Math.max(1, Math.ceil(metres));
      for (let k = steps - 1; k >= 0 && !this.hit; k--) {
        const t = (k * dt) / steps, at = k ? { ...b, x: b.x - b.vx * t, y: b.y - b.vy * t, z: b.z - b.vz * t } : b;
        this.hit = this.touch(at, k ? height(w, at.x, at.z) : g, w, lumps);
      }
    }
    /* Too slow to skim is a landing, if it is a soft one. */ const low = this.landing || (hold <= 0.6 && this.hop <= 0); if (low ? b.y <= g + 0.15 : b.y < g + 1) { b.y = low ? g : g + 1; if (low && !this.hit) this.down = true; }
  }
  /** Go down, or change your mind. */
  land() { this.landing = !this.landing; }
  /** Out of control, down to the snow. */ tumble() { this.falling = true; this.landing = this.boost = false; this.trick = null; this.loop = this.out = this.over = 0; }
  private fall(b: Flyer, dt: number, w: World) {
    this.v *= Math.exp(-0.6 * dt); this.pitch += (-0.5 - this.pitch) * damp(2, dt); this.roll += 7 * dt; b.vy = Math.max(-45, Math.min(b.vy, 6) - 30 * dt); b.vx *= Math.exp(-0.6 * dt); b.vz *= Math.exp(-0.6 * dt); b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt;
    const g = height(w, b.x, b.z); if (b.y <= g) { b.y = g; this.roll = 0; this.down = true; }
  }
  /** What is in the way right here. A glancing blow slows you down and shoves you aside. */
  private touch(b: Flyer, g: number, w: World, lumps: readonly Circle[]): { tree: number; hard: boolean } | null {
    const t = w.trees, near = t.width ? [-8, 0, 8] : [-3, 3];
    for (const p of near) for (const q of near) for (const k of w.grid.get(key(b.x + p, b.z + q)) ?? []) {
      const size = t.size[k], width = girth(t, k), up = (b.y + 0.8 - t.y[k]) / size, tall = t.kind[k] ? 8.5 : 12; if (size <= 0 || up > tall || t.gone[k] > t.now) continue;
      const dx = b.x - t.x[k], dz = b.z - t.z[k], d = Math.hypot(dx, dz), wide = width * (t.kind[k] ? (up < 2.5 ? 0.3 : 1.6) : 2.8 * (1 - up / 12)); if (d > wide + 0.8) continue;
      /* The branches come first, so what counts is how close to the trunk you would pass. */ const miss = dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw), hard = this.v > SOFT && up < tall * 0.85 && Math.abs(miss) < 0.8 + width * 0.4; if (!hard) { this.v *= 0.7; const side = Math.sign(miss) || 1; this.turn += side * 0.9; this.bank += side * 0.5; } return { tree: k, hard };
    }
    const wall = { tree: -1, hard: true };
    for (const h of w.nearbyHouses(b.x, b.z)) {
      const dx = b.x - h.x, dz = b.z - h.z, c = Math.cos(h.yaw), s = Math.sin(h.yaw), { eave, rise } = roofProfile(h);
      const x = Math.abs(dx * c - dz * s), z = Math.abs(dx * s + dz * c), deep = h.d / 2 + 0.6;
      if (x < h.w / 2 + 0.6 && z < deep && b.y < h.y + eave + rise * (1 - z / deep)) return wall;
    }
    if (b.x > CABIN.x0 && b.x < CABIN.x1 && b.z > CABIN.z0 && b.z < CABIN.z1 && b.y < w.cabinY + CABIN.top) return wall;
    for (const c of lumps) if (!c.soft && c.r > 0 && c.r <= 6 && (c.x-b.x)**2+(c.z-b.z)**2 < (c.r+.6)**2 && b.y < (c.top ?? g + 3)) return wall;
    /* How squarely the snow meets you. */ if (b.y > g + 1) return null; const nx = (height(w, b.x - 1.5, b.z) - height(w, b.x + 1.5, b.z)) / 3, nz = (height(w, b.x, b.z - 1.5) - height(w, b.x, b.z + 1.5)) / 3; return -(b.vx * nx + b.vy + b.vz * nz) / Math.hypot(nx, 1, nz) > HARD ? wall : null;
  }
  private finish(t: "roll" | "loop") { this.done.push(t); this.trick = null; this.roll = this.loop = this.out = this.over = 0; }
  /** The top of whatever stands here: snow, a house. */
  private top(x: number, z: number, w: World, lumps: readonly Circle[]) {
    const g = height(w, x, z); let y = g;
    for (const h of w.nearbyHouses(x, z)) if ((h.x - x) ** 2 + (h.z - z) ** 2 < (Math.hypot(h.w, h.d) * 0.5 + 5) ** 2) {
      const { eave, rise } = roofProfile(h);
      y = Math.max(y, h.y + eave + rise + 2.2);
    }
    for (const c of lumps) if (c.r > 0 && (c.x-x)**2+(c.z-z)**2 < (c.r+5)**2) y = Math.max(y, c.top ?? g + (c.r > 10 ? 17 : c.r > 5 ? 12 : 4));
    return y;
  }
}
/** What three quick presses of the drift button would do right now. */
export type FlightCue = "fly" | "land" | null;
/** Three quick presses of one button, with nothing else going on. */
export class Triple {
  private down = false; private times: number[] = [];
  press(on: boolean, now: number, /** The press means something else, a trick for instance. */ busy = false) { const hit = on && !this.down; this.down = on; if (busy) this.times = []; else if (hit) { this.times = [...this.times.filter(t => now - t < 0.9), now]; if (this.times.length === 3) { this.times = []; return true; } } return false; }
}
