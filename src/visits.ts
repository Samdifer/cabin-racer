import * as THREE from "three";
import type { Door } from "./address";
import { person, seatBase, STANDING } from "./figure";
import type { Fixture, FixtureKind, FloorPlan, Furnish, Interior, PlanRoom, Point, Pose } from "./floorPlan";
import { Gaze, tilt } from "./gaze";
import type { Neighbor } from "./neighbors";
import { frame, shape } from "./rig";
import type { Look } from "./rider";
import type { Input } from "./sim";
import { bearing, clamp, damp, follow, wrapAngle } from "./util";

const R = 0.5, REACH = 2.4;
const CUSHION_DROP = 0.2;
const HEAD = 1.55, LENS = 0.7, LOW = 0.6, HIGH = 4.3;
const USES: readonly FixtureKind[] = ["exit", "host", "fire", "fridge", "range"];
const BODY = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true });

interface Room { plan: FloorPlan; host: Neighbor; inside: Interior; solids: Fixture[]; walls: Fixture[] }
/** What the game may know about a rider indoors. `pose` is where they stand, or where they will stand once they get up from `seat`. */
export interface Stay { readonly door: Door; readonly plan: FloorPlan; readonly host: Neighbor; readonly pose: Readonly<Pose>; readonly seat?: Fixture; /** Metres per second over the floor, 0 against a wall. */ readonly speed: number }

const onto = (f: Fixture, p: Point): Point => ({ x: clamp(p.x, f.x - f.w / 2, f.x + f.w / 2), z: clamp(p.z, f.z - f.d / 2, f.z + f.d / 2) });
const gap = (f: Fixture, p: Point) => { const q = onto(f, p); return Math.hypot(p.x - q.x, p.z - q.z); };
const within = (plan: FloorPlan, p: Point, r: number): Point => { const w = Math.max(0, plan.width / 2 - r), d = Math.max(0, plan.depth / 2 - r); return { x: clamp(p.x, -w, w), z: clamp(p.z, -d, d) }; };
function push(plan: FloorPlan, things: Fixture[], from: Point, r: number): Point {
  let p = within(plan, from, r);
  for (let n = 0; n < 4; n++) {
    let moved = false;
    for (const f of things) {
      const q = onto(f, p), dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d >= r - 1e-6) continue; moved = true;
      if (d > 0) { p.x = q.x + (dx / d) * r; p.z = q.z + (dz / d) * r; continue; }
      const ox = f.w / 2 + r - Math.abs(p.x - f.x), oz = f.d / 2 + r - Math.abs(p.z - f.z); if (ox < oz) p.x += ox * (Math.sign(p.x - f.x) || 1); else p.z += oz * (Math.sign(p.z - f.z) || 1);
    }
    p = within(plan, p, r); if (!moved) break;
  }
  return p;
}
const free = (room: Room, p: Point) => room.solids.every(f => gap(f, p) >= R - 1e-3);

const box = new THREE.Box3(), ray = new THREE.Ray(), hit = new THREE.Vector3();
function start(f: Fixture, grow: number, top: number) {
  box.min.set(f.x - f.w / 2 - grow, -1, f.z - f.d / 2 - grow); box.max.set(f.x + f.w / 2 + grow, top, f.z + f.d / 2 + grow);
  return box.containsPoint(ray.origin) ? 0 : ray.intersectBox(box, hit)?.distanceTo(ray.origin) ?? Infinity;
}
function sees(room: Room, a: Point, b: Point) {
  const far = Math.hypot(b.x - a.x, b.z - a.z); if (far < 0.05) return true;
  ray.origin.set(a.x, 1, a.z); ray.direction.set((b.x - a.x) / far, 0, (b.z - a.z) / far);
  return room.walls.every(f => start(f, 0, 99) > far - 0.05);
}

class Guest implements Stay {
  readonly pose: Pose; readonly mesh: THREE.Mesh; readonly plan: FloorPlan; readonly host: Neighbor; seat?: Fixture; speed = 0;
  private pace = 0; private spin = 0; private stride = 0; private dual = false; private back = false; private gaze = new Gaze(); private camYaw: number; private wasYaw: number; private away = 0; private lag = new THREE.Vector3(); private readonly eye = new THREE.Vector3(); private readonly aim = new THREE.Vector3(); private near = false;
  constructor(readonly room: Room, readonly door: Door, private readonly look: Look, at: Pose) {
    this.plan = room.plan; this.host = room.host; this.pose = { ...push(room.plan, room.solids, at, R), yaw: at.yaw }; this.camYaw = this.wasYaw = at.yaw;
    this.mesh = new THREE.Mesh(undefined, BODY); this.mesh.scale.setScalar(STANDING); this.mesh.rotation.order = "YXZ"; this.mesh.castShadow = true; this.place(); this.film(0, true);
  }
  private get at(): Pose { return this.seat ?? this.pose; }
  private get lift() { return this.seat ? Math.max(0, seatBase(this.seat.height - CUSHION_DROP)) : 0; }
  private get loose() { return this.dual && !this.seat; }
  private place() {
    const { x, z, yaw } = this.at, gait = Math.min(1, this.speed / 5), stance = this.seat ? "rest" : "stand";
    this.mesh.geometry = shape(`${stance} ${JSON.stringify(this.look)}`, () => person(this.look, stance));
    this.mesh.position.set(x, this.lift + (1 - Math.cos(this.stride * 2)) * 0.06 * gait, z); this.mesh.rotation.set(0, -yaw, Math.sin(this.stride) * 0.08 * gait);
  }
  private turn() { this.wasYaw = this.at.yaw; this.camYaw = this.wasYaw + wrapAngle(this.camYaw - this.wasYaw); }
  settle(seat?: Fixture) {
    const { x, z } = this.at, y = this.lift;
    this.seat = seat; this.pace = this.spin = this.speed = 0; this.lag.x += x - this.at.x; this.lag.y += y - this.lift; this.lag.z += z - this.at.z; this.turn(); this.place();
  }
  step(h: Input, dual: boolean, lookX: number, lookY: number, dt: number) {
    if (dt <= 0) return; if (dual !== this.dual) { this.dual = dual; this.turn(); }
    this.back = !!h.look; if (this.back) this.gaze.clear(); else this.gaze.turn(lookX, lookY, this.loose ? 0 : this.speed, dt);
    if (this.seat) return; if (this.loose) { this.camYaw += this.gaze.yaw; this.gaze.yaw = 0; }
    const p = this.pose, quick = h.boost ? 15 : 8.5, up = Math.max(h.throttle, h.ahead ?? 0), down = Math.max(h.brake, -(h.ahead ?? 0)); let steer = h.steer, want = up - down * 0.6;
    if (dual) {
      const y = up - down, m = Math.min(1, Math.hypot(h.steer, y)), off = wrapAngle(this.camYaw + Math.atan2(h.steer, y) - p.yaw);
      if (m < 0.02) steer = want = 0; else { steer = clamp(off * 0.5, -1, 1); want = m * clamp(Math.cos(off) + 0.1, 0, 1); }
    }
    this.spin += (steer * (dual ? 11 : 2.7) - this.spin) * damp(14, dt); p.yaw += this.spin * dt; this.pace += (want * quick - this.pace) * damp(10, dt);
    const x = p.x, z = p.z, n = Math.ceil((Math.abs(this.pace) * dt) / 0.2), s = (this.pace * dt) / (n || 1), sx = Math.sin(p.yaw) * s, sz = -Math.cos(p.yaw) * s;
    for (let k = 0; k < n; k++) { const q = push(this.plan, this.room.solids, { x: p.x + sx, z: p.z + sz }, R); if (!free(this.room, q) && free(this.room, p)) break; p.x = q.x; p.z = q.z; }
    const went = Math.hypot(p.x - x, p.z - z); this.speed = went / dt; this.stride += went * 1.7; this.place();
  }
  film(dt: number, snap = false) {
    const { x, z, yaw } = this.at, { plan, eye, aim, lag } = this, { walls, solids } = this.room, pitch = this.back ? 0 : this.gaze.pitch;
    if (!this.loose) this.camYaw = follow(this.camYaw, this.wasYaw, yaw, 5.5, dt); this.wasYaw = yaw; lag.multiplyScalar(Math.exp(-6 * dt));
    const turn = this.camYaw + (this.back ? Math.PI : this.gaze.yaw), s = Math.sin(turn), c = Math.cos(turn), [away, over] = tilt(-7.5, 1.6, pitch), [ahead, rise] = tilt(2 + Math.max(0, pitch) * 10, -0.3, pitch);
    const from = push(plan, walls, { x: x + lag.x, z: z + lag.z }, LENS), y = HEAD + this.lift + lag.y, dir = ray.direction.set(s * away, over, -c * away), far = dir.length(); dir.normalize(); ray.origin.set(from.x, y, from.z);
    const w = plan.width / 2 - LENS, d = plan.depth / 2 - LENS, side = (o: number, v: number, lo: number, hi: number) => (v ? Math.max(0, ((v > 0 ? hi : lo) - o) / v) : Infinity);
    let wall = Math.min(far, side(from.x, dir.x, -w, w), side(from.z, dir.z, -d, d), side(y, dir.y, LOW, HIGH)); for (const f of walls) wall = Math.min(wall, start(f, LENS - 0.25, 99));
    let room = wall; for (const f of solids) if (f !== this.seat && f.kind !== "wall") { const t = start(f, 0.3, f.height + 0.3); if (t > 0) room = Math.min(room, t); }
    this.away = snap ? room : Math.min(wall, this.away + (room - this.away) * damp(room < this.away ? 22 : 3.5, dt));
    eye.copy(ray.origin).addScaledVector(dir, this.away); const clear = push(plan, walls, eye, LENS); eye.x = clear.x; eye.z = clear.z; eye.y = clamp(eye.y, LOW, HIGH);
    aim.set(from.x + s * ahead, y + rise, from.z - c * ahead); const close = Math.hypot(eye.x - x, eye.y - HEAD - this.lift, eye.z - z); this.near = close < (this.near ? 2.6 : 2.2);
  }
  show(cam: THREE.PerspectiveCamera, aspect: number) {
    this.mesh.visible = !this.near; cam.position.copy(this.eye); cam.up.set(0, 1, 0); cam.lookAt(this.aim);
    frame(cam, clamp((Math.atan(Math.tan((25 * Math.PI) / 180) / aspect) * 360) / Math.PI, 74, 95), aspect);
  }
}

/** Everybody who is indoors. A room exists while somebody is in it, and two riders at one address share it. */
export class Visits {
  private readonly guests: [Guest?, Guest?] = [];
  constructor(private readonly plan: PlanRoom, private readonly furnish: Furnish) {}
  enter(i: number, door: Door, look: Look, host: Neighbor) {
    const old = this.guests[i], other = this.guests[1 - i]; if (old?.door.id === door.id) return;
    const room = other?.door.id === door.id ? other.room : this.build(door, host), [mine, spare] = i ? [room.plan.arrivals[1], room.plan.arrivals[0]] : room.plan.arrivals, taken = other?.room === room && !other.seat && Math.hypot(other.pose.x - mine.x, other.pose.z - mine.z) < 2 * R;
    const guest = new Guest(room, door, look, taken ? spare : mine); this.leave(i); this.guests[i] = guest; room.inside.scene.add(guest.mesh);
  }
  private build(door: Door, host: Neighbor): Room {
    const plan = this.plan(door), inside = this.furnish(door, plan, host), solids = plan.fixtures.filter(f => f.kind !== "exit"); let lit = false;
    inside.scene.traverse(o => { lit ||= o instanceof THREE.HemisphereLight || o instanceof THREE.AmbientLight; }); if (!lit) inside.scene.add(new THREE.HemisphereLight(0xfff1dc, 0x9a7a5c, 1.6));
    return { plan, host, inside, solids, walls: solids.filter(f => f.kind === "wall") };
  }
  get(i: number): Stay | undefined { return this.guests[i]; }
  step(i: number, h: Input, dual: boolean, lookX: number, lookY: number, dt: number) { this.guests[i]?.step(h, dual, lookX, lookY, dt); }
  private chairs(i: number): Fixture[] {
    const g = this.guests[i]; if (!g || g.seat) return []; const { room, pose } = g, other = this.guests[1 - i], tables = room.solids.filter(f => f.kind === "table" && this.reaches(g, f));
    return room.solids.filter(f => f.kind === "chair" && !(other?.room === room && other.seat === f) && (this.reaches(g, f) || (sees(room, pose, f) && tables.some(t => gap(t, onto(f, t)) < 1))));
  }
  private reaches(g: Guest, f: Fixture) { return gap(f, g.pose) <= REACH && (sees(g.room, g.pose, onto(f, g.pose)) || sees(g.room, g.pose, f)); }
  /** What the Use button is for: the closest thing, and rather one in front than one behind. Nothing while seated; then it is for standing up. */
  near(i: number): Fixture | undefined {
    const g = this.guests[i]; if (!g || g.seat) return; let best: Fixture | undefined, least = Infinity;
    for (const f of [...this.chairs(i), ...g.plan.fixtures.filter(f => USES.includes(f.kind) && this.reaches(g, f))]) { const d = gap(f, g.pose), cost = d + (d > 0.01 ? 1 - Math.cos(bearing(g.pose, onto(f, g.pose))) : 0); if (cost < least) { least = cost; best = f; } }
    return best;
  }
  sit(i: number, chair: Fixture): boolean { if (!this.chairs(i).includes(chair)) return false; this.guests[i]!.settle(chair); return true; }
  stand(i: number) { const g = this.guests[i]; if (g?.seat) g.settle(); }
  leave(i: number) {
    const g = this.guests[i]; if (!g) return; this.guests[i] = undefined;
    g.mesh.removeFromParent(); if (this.guests[1 - i]?.room !== g.room) g.room.inside.dispose();
  }
  clear() { this.leave(0); this.leave(1); }
  /** Once a frame, after the steps. */
  update(dt: number, services: readonly (string | undefined)[]) {
    this.guests.forEach((g, i) => { if (!g) return; g.film(dt); const other = this.guests[1 - i], both = other?.room === g.room; if (both && i) return; const on = (s: string) => services[i] === s || (both && services[1 - i] === s); g.room.inside.update(dt, on("fridge"), on("range")); });
  }
  /** Call right before drawing this player's picture: both riders may be in the scene, and only you look past yourself. */
  view(i: number, cam: THREE.PerspectiveCamera, aspect: number): THREE.Scene | undefined {
    const g = this.guests[i]; if (!g) return; const other = this.guests[1 - i]; if (other) other.mesh.visible = true; g.show(cam, aspect); return g.room.inside.scene;
  }
}
