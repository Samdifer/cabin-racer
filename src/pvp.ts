import * as THREE from "three";
import type { MeshBVH } from "three-mesh-bvh";
import { height, roofProfile, type World } from "./world";
import { clamp, wrapAngle } from "./util";
import { turnRate } from "./birds";

export const KILLS = 15, HP = 100, COUNT = 3, RESPAWN = 3, SHIELD = 3, RELOAD = 6, CAP = 96;
export interface Vec { x: number; y: number; z: number }
export type Pair<T> = [T, T];
export type Stance = "foot" | "scope" | "sled" | "air";
export interface Fighter { at: Vec; gun: Vec; v: Vec; r: number; stance: Stance; aim: Vec; fire: boolean; missile: boolean; down: boolean }
export interface Seat { phase: "alive" | "respawning"; kills: number; deaths: number; hp: number; wait: number; shield: number; gun: number; missile: number; locked: boolean; last: Vec | null }
export interface Shot { kind: "bullet" | "missile"; by: number; at: Vec; v: Vec; life: number; damage: number }
export interface Zone { x: number; z: number; yaw: number }
export type MatchEvent =
  | { kind: "count"; left: number } | { kind: "go" }
  | { kind: "fire" | "launch"; by: number }
  | { kind: "hit"; by: number; seat: number; at: Vec; damage: number }
  | { kind: "spark" | "boom"; at: Vec }
  | { kind: "kill"; by: number; seat: number }
  | { kind: "respawn"; seat: number; zone: Zone }
  | { kind: "win"; by: number };
export type ShotEvent = Extract<MatchEvent, { kind: "fire" | "launch" | "spark" | "boom" }>;
export type Obstacle = (a: Vec, b: Vec) => number;

const GUNS: Record<Stance, { damage: number; every: number; speed: number; yawTolerance: number; pitchTolerance: number; range: number }> = {
  foot: { damage: 34, every: 0.45, speed: 480, yawTolerance: 0.09, pitchTolerance: 0.12, range: 200 },
  scope: { damage: 50, every: 0.6, speed: 700, yawTolerance: 0.025, pitchTolerance: 0.025, range: 420 },
  sled: { damage: 7, every: 0.11, speed: 420, yawTolerance: 0.22, pitchTolerance: 0.45, range: 240 },
  air: { damage: 7, every: 0.11, speed: 420, yawTolerance: 0.22, pitchTolerance: 0.35, range: 280 },
};
const MISSILE = { damage: 60, splash: 30, near: 7, speed: 110, turn: 1.2, life: 4, yawTolerance: 0.45, pitchTolerance: 0.6, range: 320, fuse: 1.5 };
const HEAD = 1.2, BEFORE = 0.5;
export const ZONES = [[-82, -15], [77, -40], [-158, 421], [162, -413], [-441, 52], [74, 247], [261, 106], [373, -249]] as const;

const from = (a: Vec, b: Vec): Vec => ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }), size = (v: Vec) => Math.hypot(v.x, v.y, v.z), plus = (a: Vec, b: Vec, k: number): Vec => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k }), unit = (v: Vec) => plus({ x: 0, y: 0, z: 0 }, v, 1 / (size(v) || 1));
const bearing = (v: Vec) => Math.atan2(v.x, -v.z), rise = (v: Vec) => Math.atan2(v.y, Math.hypot(v.x, v.z));
export function meet(a: Vec, b: Vec, was: Vec, now: Vec, r: number) {
  const p = from(was, a), q = from(now, b), d = from(p, q), c = p.x * p.x + p.y * p.y + p.z * p.z - r * r; if (c <= 0) return 0;
  const k = d.x * d.x + d.y * d.y + d.z * d.z, h = p.x * d.x + p.y * d.y + p.z * d.z, root = h * h - k * c; if (h >= 0 || root < 0) return Infinity;
  const t = (-h - Math.sqrt(root)) / k; return t <= 1 ? t : Infinity;
}
const facing = (x: number, z: number, to: { x: number; z: number }): Zone => ({ x, z, yaw: Math.atan2(to.x - x, z - to.z) });
export const openers = (): Pair<Zone> => { const [a, b] = ZONES; return [facing(...a, { x: b[0], z: b[1] }), facing(...b, { x: a[0], z: a[1] })]; };
export function zone(foe: { x: number; z: number }, turn: number): Zone {
  const far = ZONES.map(([x, z]) => ({ x, z, d: Math.hypot(x - foe.x, z - foe.z) })).filter(s => s.d >= 120).sort((a, b) => a.d - b.d), s = far[turn % 3]; return facing(s.x, s.z, foe);
}
export function point(aim: { yaw: number; pitch: number }, x: number, y: number, zoom: number, locked: boolean, dt: number) {
  const rate = turnRate(zoom, locked), [across, up] = zoom > 0 ? [rate, rate * 0.8] : [3, 1.7];
  aim.yaw += x * across * dt; aim.pitch = clamp(aim.pitch + y * up * dt, -0.9, 1.25);
}
export function beside({ x, z, yaw }: Zone, free: (x: number, z: number) => boolean): Zone | null {
  for (const far of [2.8, 3.5, 4.2]) for (let k = 0; k < 16; k++) { const a = yaw - Math.PI / 2 + Math.ceil(k / 2) * (k % 2 ? 1 : -1) * Math.PI / 8, at = { x: x + Math.sin(a) * far, z: z - Math.cos(a) * far, yaw }; if (free(at.x, at.z)) return at; }
  return null;
}

type Timers = Pick<Seat, "gun" | "missile">;
interface Sink { push(e: ShotEvent): unknown }
const rides = ({ stance }: Fighter) => stance === "sled" || stance === "air";
function cool(t: Timers, dt: number) { t.gun = Math.max(0, t.gun - dt); t.missile = Math.max(0, t.missile - dt); }
function pull(by: number, me: Fighter, t: Timers, shots: Shot[], out: Sink, launch: (kind: Shot["kind"], speed: number) => Vec) {
  const gun = GUNS[me.stance];
  if (me.fire && t.gun <= 0) { t.gun = gun.every; shots.push({ kind: "bullet", by, at: { ...me.gun }, v: launch("bullet", gun.speed), life: gun.range / gun.speed, damage: gun.damage }); out.push({ kind: "fire", by }); }
  if (me.missile && rides(me) && t.missile <= 0) { t.missile = RELOAD; shots.push({ kind: "missile", by, at: { ...me.gun }, v: launch("missile", MISSILE.speed), life: MISSILE.life, damage: MISSILE.damage }); out.push({ kind: "launch", by }); }
}
function advance(s: Shot, dt: number, stop: number, out: Sink) {
  const big = s.kind === "missile"; if (stop <= 1) { out.push({ kind: big ? "boom" : "spark", at: plus(s.at, s.v, dt * stop) }); return true; }
  s.at = plus(s.at, s.v, dt); s.life -= dt; if (s.life <= 0 && big) out.push({ kind: "boom", at: s.at }); return s.life <= 0;
}

/** Something a practice round can meet. `fired` sees each shot leave the gun. `flew` tests up to the nearer of the wall or maximum range. It returns the fraction of this step at impact, or Infinity for a miss. */
export interface Quarry { fired(s: Shot, me: Fighter): void; flew(s: Shot, to: Vec, wall: number): number }
const launchVelocity = (me: Fighter, speed: number) => plus(me.v, me.aim, speed);
export function practiceEnd(me: Fighter) {
  const { speed, range } = GUNS[me.stance];
  return plus(me.gun, launchVelocity(me, speed), range / speed);
}
export class Practice {
  readonly shots: Shot[] = []; private timers: Pair<Timers> = [{ gun: 0, missile: 0 }, { gun: 0, missile: 0 }];
  constructor(private blocked: Obstacle, private quarry?: Quarry) {}
  missile(i: number) { return this.timers[i].missile; }
  step(dt: number, riders: readonly (Fighter | null)[]): ShotEvent[] {
    const out: ShotEvent[] = [], { shots } = this; if (dt <= 0) return out;
    let kept = 0;
    for (const s of shots) {
      const to = plus(s.at, s.v, dt), wall = this.blocked(s.at, to);
      const hit = this.quarry?.flew(s, to, Math.min(wall, s.life / dt)) ?? Infinity;
      if (!advance(s, dt, Math.min(wall, hit), out)) shots[kept++] = s;
    }
    shots.length = kept;
    this.timers.forEach((t, i) => {
      cool(t, dt);
      const me = riders[i];
      if (!me || me.down || shots.length > CAP - 2) return;
      const n = shots.length;
      pull(i, me, t, shots, out, (_, speed) => launchVelocity(me, speed));
      if (this.quarry) for (let k = n; k < shots.length; k++) this.quarry.fired(shots[k], me);
    });
    return out;
  }
}

export class Match {
  phase: "countdown" | "active" | "victory" = "countdown"; count = COUNT; winner = -1; shots: Shot[] = [];
  seats: Pair<Seat> = [0, 1].map((): Seat => ({ phase: "alive", kills: 0, deaths: 0, hp: HP, wait: 0, shield: SHIELD, gun: 0, missile: 0, locked: false, last: null })) as Pair<Seat>;
  constructor(private blocked: Obstacle) {}
  step(dt: number, fighters: Pair<Fighter>): MatchEvent[] {
    const out: MatchEvent[] = []; if (this.phase === "victory" || dt <= 0) return out;
    if (this.phase === "countdown") {
      const was = Math.ceil(this.count), first = this.count === COUNT; this.count = Math.max(0, this.count - dt); const left = Math.ceil(this.count);
      if (!left) { this.phase = "active"; out.push({ kind: "go" }); } else if (first || left < was) out.push({ kind: "count", left });
      return out;
    }
    for (const shot of this.shots.splice(0)) { const spent = this.fly(shot, dt, fighters, out); if (!spent) this.shots.push(shot); else if (this.over) break; }
    if (this.over) { this.shots = []; return out; }
    this.seats.forEach((s, i) => {
      cool(s, dt); s.shield = Math.max(0, s.shield - dt); s.locked = false;
      if (s.phase === "alive" && !fighters[i].down) this.shoot(i, fighters, out);
    });
    const spots: { x: number; z: number }[] = fighters.map(f => f.at);
    this.seats.forEach((s, i) => {
      s.last = { ...fighters[i].at }; if (s.phase === "alive" || (s.wait -= dt) > 0) return;
      Object.assign(s, { phase: "alive", hp: HP, wait: 0, shield: SHIELD, gun: 0, missile: 0, last: null }); const to = zone(spots[1 - i], s.deaths); spots[i] = to; out.push({ kind: "respawn", seat: i, zone: to });
    });
    return out;
  }
  private get over() { return this.phase === "victory"; }
  private shoot(i: number, fighters: Pair<Fighter>, out: MatchEvent[]) {
    const me = fighters[i], foe = fighters[1 - i], s = this.seats[i], gun = GUNS[me.stance], gap = from(me.gun, foe.at), far = size(gap), across = Math.abs(wrapAngle(bearing(gap) - bearing(me.aim))), up = Math.abs(rise(gap) - rise(me.aim));
    const seen = this.seats[1 - i].phase === "alive" && !foe.down && far < Math.max(gun.range, rides(me) ? MISSILE.range : 0) && this.blocked(me.gun, foe.at) > 1;
    const body = Math.atan2(foe.r, far), within = (g: { yawTolerance: number; pitchTolerance: number; range: number }) => seen && far < g.range && across < g.yawTolerance + body && up < g.pitchTolerance + body;
    s.locked = within(gun);
    const launch = (kind: Shot["kind"], speed: number) => {
      if (!(kind === "bullet" ? s.locked : within(MISSILE))) return plus(me.v, me.aim, speed);
      const drift = from(me.v, foe.v); let to = gap; for (let k = 0; k < 8; k++) to = plus(gap, drift, size(to) / speed); return plus(me.v, unit(to), speed);
    };
    const before = this.shots.length; if (before >= CAP) return;
    pull(i, me, s, this.shots, out, launch); if (this.shots.length > before) s.shield = 0;
  }
  private fly(s: Shot, dt: number, fighters: Pair<Fighter>, out: MatchEvent[]) {
    const seat = 1 - s.by, foe = fighters[seat], target = this.seats[seat], there = target.phase === "alive" && !foe.down, big = s.kind === "missile";
    if (big && there) {
      const v = size(s.v), a = unit(s.v), b = unit(from(s.at, foe.at)), angle = Math.acos(Math.min(1, Math.max(-1, a.x * b.x + a.y * b.y + a.z * b.z)));
      if (angle > 0.001 && angle < Math.PI / 2 && size(from(s.at, foe.at)) < MISSILE.range) s.v = plus({ x: 0, y: 0, z: 0 }, unit(plus(a, from(a, b), Math.min(1, MISSILE.turn * dt / angle))), v);
    }
    const next = plus(s.at, s.v, dt), wall = this.blocked(s.at, next), was = target.last ?? foe.at, foeAt = (k: number) => plus(was, from(was, foe.at), k);
    const exposed = (at: Vec, k: number) => [0, HEAD].some(up => { const body = foeAt(k); return this.blocked(at, { ...body, y: body.y + up }) > 1; });
    let hit = there ? meet(s.at, next, was, foe.at, foe.r + (big ? MISSILE.fuse : 0)) : Infinity; if (hit <= wall && hit <= 1 && !exposed(plus(s.at, s.v, dt * hit), hit)) hit = Infinity;
    const k = Math.min(wall, hit), spent = advance(s, dt, k, out);
    if (k > 1) return spent;
    const at = plus(s.at, s.v, dt * k);
    if (hit <= wall) this.hurt(s.by, s.damage, at, out); else if (big && there && size(from(at, foeAt(k))) < MISSILE.near && exposed(plus(at, unit(s.v), -BEFORE), k)) this.hurt(s.by, MISSILE.splash, at, out);
    return true;
  }
  private hurt(by: number, amount: number, at: Vec, out: MatchEvent[]) {
    const seat = 1 - by, s = this.seats[seat], damage = s.shield > 0 ? 0 : amount; s.hp = Math.max(0, s.hp - damage); out.push({ kind: "hit", by, seat, at, damage }); if (s.hp > 0) return;
    Object.assign(s, { phase: "respawning", wait: RESPAWN, locked: false }); s.deaths++; out.push({ kind: "kill", by, seat });
    if (++this.seats[by].kills >= KILLS) { this.phase = "victory"; this.winner = by; out.push({ kind: "win", by }); }
  }
}

export function obstacles(w: World, cabin: { y: number; bvh: Pick<MeshBVH, "raycastFirst"> }): Obstacle {
  const ray = new THREE.Ray();
  return (a, b) => {
    const d = from(a, b), long = size(d); if (long < 1e-6) return Infinity; let first = Infinity;
    ray.origin.set(a.x, a.y - cabin.y, a.z); ray.direction.set(d.x, d.y, d.z).divideScalar(long);
    const hit = cabin.bvh.raycastFirst(ray, THREE.DoubleSide); if (hit && hit.distance <= long) first = hit.distance / long;
    const parts = Math.max(1, Math.ceil(long / 16));
    for (let i = 0; i < parts && i / parts < first; i++) { const p = plus(a, d, (i + 0.5) / parts); for (const h of w.nearbyHouses(p.x, p.z)) first = Math.min(first, house(h, a, b)); }
    const steps = Math.max(1, Math.ceil(long / 3)), under = (k: number) => { const p = plus(a, d, k); return height(w, p.x, p.z) - p.y; };
    for (let i = 0, was = under(0); i < steps; i++) { if (i / steps > first) break; if (was > 0) return i / steps; const now = under((i + 1) / steps); if (now > 0) return Math.min(first, (i + was / (was - now)) / steps); was = now; }
    return first;
  };
}
function house(h: World["houses"][number], a: Vec, b: Vec) {
  const c = Math.cos(h.yaw), s = Math.sin(h.yaw), deep = h.d / 2 + 0.6, { eave, rise } = roofProfile(h);
  const sides = (p: Vec) => {
    const dx = p.x - h.x, dz = p.z - h.z, x = dx * c - dz * s, z = dx * s + dz * c, up = p.y - h.y - eave - rise;
    return [x - h.w / 2, -x - h.w / 2, z - h.d / 2, -z - h.d / 2, up + rise * z / deep, up - rise * z / deep];
  };
  const p = sides(a), q = sides(b); let enter = 0, leave = 1;
  for (let i = 0; i < p.length; i++) { if (p[i] > 0 && q[i] > 0) return Infinity; if (p[i] > 0) enter = Math.max(enter, p[i] / (p[i] - q[i])); else if (q[i] > 0) leave = Math.min(leave, p[i] / (p[i] - q[i])); }
  return enter <= leave ? enter : Infinity;
}
