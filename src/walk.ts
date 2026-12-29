import * as THREE from "three";
import { parkRails, type ParkRail } from "./chairlift";
import { Cabin } from "./cabin";
import type { Lodge } from "./lodge";
import { plastic } from "./light";
import { person, type Pose } from "./figure";
import type { Look } from "./rider";
import { Flight } from "./flight";
import { Freestyle, type Landing } from "./freestyle";
import { clearFloor, HEADROOM, isGarage } from "./garage";
import { AHEAD, tilt } from "./gaze";
import { type Mount, SADDLE } from "./horse";
import type { Input } from "./sim";
import { clamp, damp, follow, smooth, wrapAngle } from "./util";
import { frame, shape } from "./rig";
import { wing, WING } from "./steed";
import { CHAIRS, PORCH_Z } from "./porch";
import { edge, height, type House, ICE, key, kindAt, wall, type World } from "./world";

const SIZE = 0.7, R = 0.5, BODY = plastic();
/** The stove and the two rocking chairs, in cabin metres: x, z and how close you get. */
const FURNITURE = [[2.8, 2, 1.6], ...CHAIRS.map(x => [x, PORCH_Z, 1.35])];
/** On skis: gravity, how fast a push or skating gets you on the flat, and how hard you may hit a tree and stay up. */
const G = 18, PUSH = 11, STAND = 10;
const EDGE = 70;
const RIDGE = 10.6, CLEAR = 0.5, CLOSE = 2.5;
export type ViewBox = Pick<House, "x" | "y" | "z" | "yaw" | "w" | "d"> & { halfHeight?: number; open?: () => boolean };
function toHouse(h: ViewBox, from: THREE.Vector3, dir: THREE.Vector3) {
  const c = Math.cos(h.yaw), s = Math.sin(h.yaw), x = from.x - h.x, z = from.z - h.z; let enter = -Infinity, leave = Infinity;
  for (const [p, d, half] of [[x * c - z * s, dir.x * c - dir.z * s, h.w / 2], [x * s + z * c, dir.x * s + dir.z * c, h.d / 2], [from.y - h.y, dir.y, h.halfHeight ?? RIDGE]]) {
    const gap = Math.abs(p) - half, r = half + (gap > 0 ? Math.min(CLEAR, gap / 2) : CLEAR);
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= r) return Infinity; continue; }
    enter = Math.max(enter, -p / d - r / Math.abs(d)); leave = Math.min(leave, -p / d + r / Math.abs(d));
  }
  return enter > 0 && enter <= leave ? enter : Infinity;
}
/** A rider on foot. Turns with left and right, walks with forward and back, hops with the drift key. With two sticks (`dual`) the right one turns the view and the left one walks wherever you point it on the screen. On skis the hill does the work. */
export class Walker {
  x = 0; y = 0; z = 0; yaw = 0; vy = 0; private pace = 0; private stride = 0; private spin = 0; private pressed = false; readonly mesh: THREE.Mesh; onFoot = false; private ground = true; private seg = new THREE.Line3(); private box = new THREE.Box3(); private ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)); private feet: THREE.BufferGeometry; private skier: (pose?: "ski"|"grab"|"tuck"|"rest") => THREE.BufferGeometry; private rider: () => THREE.BufferGeometry; /** The horse, bear or moose under this walker. */ mount: Mount | null = null; /** That horse, flying. */ flight: Flight | null = null; /** What it flew into, until somebody looks. */ struck: Flight["hit"] = null; private wings: THREE.Mesh[] | null = null; /** Playing with a controller. */ dual = false; strafing = false; private side = 0;
  private rails: ParkRail[];
  private slide: {rail: ParkRail; start:number; along:number; speed:number; lean:number} | null = null;
  readonly meal = { seconds: 0 };
  /** Releases this rider's room or seat if a rescue or a reset moves them. */
  sheltered?: () => void;
  entrances: readonly ViewBox[] = [];
  tricks = new Freestyle();
  trick: Landing | null = null;
  private turn = new THREE.Euler();
  private twist = new THREE.Quaternion();
  private pivot = new THREE.Vector3();
  /** Skis on the feet, and how fast they go. */ skis = false; vx = 0; vz = 0; /** Seconds until you are back up after a fall. */ down = 0; /** How hard the edges bite, 0 to 1. */ carve = 0; private climb = 0; private tilt = 0; private lean = 0; private t = 0; /** How long this fall lasts. */ private flat = 1.5;
  /** What just happened on skis; whoever reads it sets it back to null. */ event: { name: "fall" | "land" | "off"; power: number } | null = null;
  constructor(private w: World, private cabin: Cabin, private huts: { x: number; z: number; r: number }[], look: Look, stance: Pose = "stand", private lodge?: Lodge) { this.rails = w.level.route ? parkRails(w) : []; this.lumps = [{ x: 0, z: 0, r: 18 }, ...huts, ...(lodge?.solids ?? [])]; this.feet = shape(`${stance} ${JSON.stringify(look)}`, () => person(look, stance)); const poses: Record<string,THREE.BufferGeometry> = {};
    this.skier = (pose = "ski") => poses[pose] ??= shape(pose + " " + JSON.stringify(look), () => person(look,pose)); this.rider = () => shape(`ride ${JSON.stringify(look)}`, () => person(look, "ride")); this.mesh = new THREE.Mesh(this.feet, BODY); this.mesh.rotation.order = "YXZ"; this.mesh.scale.setScalar(SIZE); this.mesh.castShadow = true; this.mesh.visible = false; }
  private readonly lumps: { x:number; z:number; r:number }[];
  sit(x:number, y:number, z:number, yaw:number) {
    this.x = x; this.y = y; this.z = z; this.face(yaw);
    this.mesh.geometry = this.skier("rest");
    this.mesh.position.set(x,y,z); this.mesh.rotation.set(0,-yaw,0);
  }
  put(x: number, z: number, yaw: number, y = -1e9) { this.sheltered?.(); this.sheltered = undefined; this.saddle(null); this.mesh.geometry = this.feet; this.yaw = yaw; this.y = Math.max(y, height(this.w, x, z)); [this.x, this.z] = clearFloor(x, this.y - this.cabin.y, z); this.vy = this.pace = this.side = this.spin = 0; this.ground = true; this.onFoot = this.mesh.visible = true; this.ski(false); this.fresh = true; }
  /** Get on a mount, or off to its left. */
  saddle(h: Mount | null) { const was = this.mount; if (was) { this.flight = was.air = null; this.spread(0); was.seated(false); this.x = was.x - Math.cos(was.yaw) * was.side; this.z = was.z - Math.sin(was.yaw) * was.side; } this.mount = h; if (h) { this.ski(false); h.seated(true); this.x = h.x; this.z = h.z; this.yaw = h.yaw; } if (was || h) { this.pace = this.spin = this.vy = 0; this.mesh.geometry = h ? this.rider() : this.feet; } }
  leave() { this.sheltered?.(); this.sheltered = undefined; this.saddle(null); this.onFoot = this.mesh.visible = false; this.ski(false); }
  get speed() { return this.skis ? Math.hypot(this.vx, this.vz) : Math.hypot(this.pace, this.side); }
  get flying() { return !this.ground; }
  /** Room to ski: anywhere but in and around the cabin. */
  get open() { return !this.sheltered && !this.inside() && !this.mount && this.lodge?.ground(this.x, this.z) == null; }
  /** Put the skis on or take them off. */
  ski(on: boolean) { if (on === this.skis) return; const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw); if (on) { this.vx = fx * this.pace; this.vz = fz * this.pace; } else { this.pace = clamp(this.vx * fx + this.vz * fz, -5, 15); this.vx = this.vz = 0; } this.skis = on; this.slide = null; this.tricks = new Freestyle(); this.trick = null; this.down = this.carve = this.climb = this.tilt = this.lean = 0; this.mesh.geometry = on ? this.skier() : this.feet; }
  /** The view is yours alone: it does not swing back behind you. */ get free() { return (this.dual || this.strafing) && !this.skis && !this.flight; }
  /** Which way you look: on a controller that is the camera, else where you walk. */ get facing() { return this.free ? this.camYaw : this.yaw; }
  face(yaw: number) { if (!this.mount) this.yaw = yaw; if (this.free) this.camYaw = yaw; }
  /** Where the left stick points on the screen, as a turn of the body and a pace. */
  private aimed(i: Input, quick: number, least: number): Input { const y = i.throttle - i.brake, m = Math.min(1, Math.hypot(i.steer, y)); if (m < 0.02) return { ...i, steer: 0, throttle: 0, brake: 0 }; const off = wrapAngle(this.camYaw + Math.atan2(i.steer, y) - this.yaw); return { ...i, steer: clamp(off * quick, -1, 1), throttle: m * clamp(Math.cos(off) + 0.1, least, 1), brake: 0 }; }
  private inside() { return Cabin.near(this.x, this.z); }
  /** Slide round houses, trees and huts. Says how squarely you ran into one, as speed. */
  private around(x: number, z: number) {
    let hit = 0; const off = (cx: number, cz: number, r: number) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); if (d >= r || d === 0) return; const nx = dx / d, nz = dz / d, into = -(this.vx * nx + this.vz * nz); x = cx + nx * r; z = cz + nz * r; if (into > 0) { hit = Math.max(hit, into); this.vx += nx * into; this.vz += nz * into; } };
    for (const h of this.w.nearbyHouses(x,z)) {
      if (!this.w.level.route) { off(h.x,h.z,7.4); continue; }
      const contact=wall(h,x,z,R);
      if (contact) off(x-contact.nx,z-contact.nz,1+contact.amount);
    }
    for (const k of this.w.grid.get(key(x, z)) ?? []) if (this.w.trees.gone[k] <= this.w.trees.now) {
      const a = this.w.trees.x[k], b = this.w.trees.z[k];
      if (this.skis && !this.ground && this.speed > 5 && Math.hypot(a-x,b-z) < 1.8 && this.y > this.w.trees.y[k]+.5) this.tricks.tap();
      off(a,b,1.1);
    } for (const h of this.huts) if (h.r > 0) off(h.x, h.z, h.r + R);
    if (this.lodge?.near(x, z)) {
      const obstacles = this.skis || this.mount ? this.lodge.solids : this.lodge.walkSolids;
      for (const h of obstacles) if (Math.abs(h.x - x) < h.r + R) off(h.x, h.z, h.r + R);
    }
    const rim = edge(this.w, x, z), over = rim.past - EDGE, out = this.vx * rim.x + this.vz * rim.z;
    if (over > 0) { x -= rim.x * over; z -= rim.z * over; if (out > 0) { this.vx -= rim.x * out; this.vz -= rim.z * out; } }
    this.x = x; this.z = z; return hit;
  }
  step(hands: Input, dt: number) {
    /* One press, one jump. */ const i = { ...hands, drift: hands.drift && !this.pressed }; this.pressed = hands.drift; if (this.mount) return this.flight ? this.soar(this.mount, this.flight, hands, dt) : this.canter(this.mount, this.free ? this.aimed(i, 1.5, 0.3) : i, dt);
    if (this.skis) { if (!this.inside()) return this.glide(i, dt); this.ski(false); this.event = { name: "off", power: 0 }; }
    const quick = i.boost ? (this.meal.seconds > 0 ? 20 : 15) : 8.5; let o = i, side = 0;
    if (this.strafing) { const y = i.throttle - i.brake, m = Math.max(1, Math.hypot(i.steer, y)); o = { ...i, steer: 0, throttle: y / m, brake: 0 }; side = i.steer / m; this.spin = 0; }
    else if (this.free) o = this.aimed(i, 0.5, 0);
    this.side += (side * quick - this.side) * damp(10, dt); this.spin += (o.steer * (this.free ? 11 : 2.7) - this.spin) * damp(14, dt); this.yaw += this.spin * dt; const want = (o.throttle - o.brake * 0.6) * quick; this.pace += (want - this.pace) * damp(10, dt);
    const jump = i.drift && this.ground, from = jump ? height(this.w, this.x, this.z) : 0;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.around(this.x + (s * this.pace + c * this.side) * dt, this.z + (s * this.side - c * this.pace) * dt); if (this.inside()) this.squeeze(); let floor = this.lodge?.ground(this.x, this.z) ?? height(this.w, this.x, this.z);
    if (this.inside()) { this.ray.origin.set(this.x, this.y - this.cabin.y + 0.9, this.z); const hit = this.cabin.bvh.raycastFirst(this.ray, THREE.DoubleSide); if (hit) floor = Math.max(floor, hit.point.y + this.cabin.y); const F = Cabin.FLOOR; if (this.y - this.cabin.y > F.y - 0.9 && this.x > F.x0 && this.x < F.x1 && this.z > F.z0 && this.z < F.z1) floor = Math.max(floor, this.cabin.y + F.y); }
    if (jump) {
      // The smoothed body can trail the snow. Launch from the step, carrying uphill speed.
      this.vy = 9.5 + (this.inside() || dt <= 0 ? 0 : clamp((floor - from) / dt, 0, 9));
      this.y = Math.max(this.y, floor); this.ground = false;
    }
    this.vy -= 25 * dt; this.y += this.vy * dt; if (this.inGarage && this.y > this.cabin.y + HEADROOM) { this.y = this.cabin.y + HEADROOM; this.vy = Math.min(0, this.vy); } if (this.y <= floor + (this.ground && this.vy <= 0 ? 0.55 : 0)) { this.y = this.ground || this.y < floor ? floor + (this.y - floor) * Math.exp(-22 * dt) : floor; this.vy = 0; this.ground = true; } else this.ground = false;
    this.stride += this.speed * dt * 1.7; const gait = this.ground ? Math.min(1, this.speed / 5) : 0; this.mesh.position.set(this.x, this.y + (1 - Math.cos(this.stride * 2)) * 0.06 * gait, this.z); this.mesh.rotation.set(0, -this.yaw, Math.sin(this.stride) * 0.08 * gait);
  }
  get canFly() { return !!this.mount?.flies; }
  /** Take off on this horse, or glide down again. */
  fly() { if (this.flight) this.flight.land(); else if (this.canFly) { this.flight = new Flight(this.speed); this.ground = false; } }
  strain(at: { x: number; z: number }, heave: number) {
    const dx = at.x - this.x, dz = at.z - this.z, d = Math.hypot(dx, dz) || 1, m = this.mesh;
    m.position.x += (dx / d) * heave * 0.7; m.position.z += (dz / d) * heave * 0.7; m.position.y += heave * 0.15;
    m.rotation.set(-0.18 - heave * 0.35, -Math.atan2(dx, -dz), Math.sin(heave * Math.PI) * 0.2);
  }
  /** A farm horse has wings only while it flies. */
  private spread(k: number) {
    if (!this.wings) { if (!k) return; const g = shape("wing", wing); this.wings = [-1, 1].map(s => { const m = new THREE.Mesh(g, WING); m.position.set((s * 0.42) / SIZE, 0.6 / SIZE, -0.5 / SIZE); m.renderOrder = 6; this.mesh.add(m); return m; }); }
    this.wings.forEach((m, i) => { const s = i ? 1 : -1; m.visible = k > 0; m.scale.set((s * k) / SIZE, k / SIZE, k / SIZE); m.rotation.set(0, s * 0.1, s * (0.42 + Math.sin(this.t * 9) * 0.3)); });
  }
  private soar(h: Mount, f: Flight, i: Input, dt: number) {
    this.t += dt; f.step(this, i, dt, this.w, this.lumps); this.stride += dt * 7; this.pace = f.v; h.x = this.x; h.y = this.y; h.z = this.z; h.yaw = this.yaw; h.pace = f.v; h.stride = this.stride; h.air = { up: f.pitch + f.loop, roll: f.bank + f.roll }; this.spread(1);
    if (f.hit) { this.struck = f.hit; if (f.hit.tree >= 0) this.w.trees.gone[f.hit.tree] = this.w.trees.now + 14; if (f.hit.hard) { this.vx *= 0.3; this.vz *= 0.3; f.tumble(); } }
    if (f.down) { if (f.falling) { this.event = { name: "fall", power: 1 }; this.pace = 0; } this.flight = h.air = null; this.ground = true; this.vy = this.vx = this.vz = this.spin = 0; this.spread(0); }
    this.mesh.position.set(this.x, this.y + h.seat, this.z); this.mesh.rotation.set(f.pitch + f.loop, -this.yaw, -(f.bank + f.roll));
  }
  /** One step on a mount: slow to gather speed, wide in the turns, and it will not go indoors. */
  private canter(h: Mount, i: Input, dt: number) {
    const v = Math.abs(this.pace), fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw), up = (height(this.w, this.x + fx * 2, this.z + fz * 2) - height(this.w, this.x - fx * 2, this.z - fz * 2)) / 4; this.spin += (i.steer * (2.4 - Math.min(1, v / 23) * 1.1) - this.spin) * damp(8, dt); this.yaw += this.spin * dt;
    const want = (i.throttle * (i.boost ? 23 : 12) - i.brake * 4) * clamp(1 - Math.max(0, up) * 0.8, 0.45, 1); this.pace += (want - this.pace) * damp(Math.abs(want) > v ? 1.5 : i.brake ? 4 : 2.2, dt);
    const ox = this.x, oz = this.z; this.around(ox + fx * this.pace * dt, oz + fz * this.pace * dt); const d = Math.hypot(this.x, this.z); if (d < 16) { this.x *= 16 / (d || 1); this.z *= 16 / (d || 1); } const rim = edge(this.w, this.x, this.z); if (rim.past > 20) { this.x -= rim.x * (rim.past - 20); this.z -= rim.z * (rim.past - 20); } /* Against a tree it stops. */ const went = Math.hypot(this.x - ox, this.z - oz) / dt + 0.4; this.pace = clamp(this.pace, -went, went);
    const floor = height(this.w, this.x, this.z);
    if (i.drift && this.ground && v > 1) { this.vy = 9 + clamp(up * this.pace, 0, 9); this.y = Math.max(this.y, floor); this.ground = false; }
    this.vy -= 22 * dt; this.y += this.vy * dt; if (this.y <= floor + (this.ground && this.vy <= 0 ? 0.6 : 0)) { this.y = this.ground || this.y < floor ? floor + (this.y - floor) * Math.exp(-20 * dt) : floor; this.vy = 0; this.ground = true; } else this.ground = false;
    this.stride += Math.abs(this.pace) * dt * (0.95 - Math.min(1, v / 23) * 0.35) * h.gait; h.x = this.x; h.y = this.y; h.z = this.z; h.yaw = this.yaw; h.pace = this.pace; h.stride = this.stride; const bob = Math.abs(Math.sin(this.stride)) * 0.2 * Math.min(1, v / 9);
    this.mesh.position.set(this.x, this.y + h.seat + bob, this.z); this.mesh.rotation.set(-Math.min(1, v / 23) * 0.12, -this.yaw, -this.spin * Math.min(1, v / 20) * 0.08);
  }
  /** One step on skis. Edges turn sideways speed into forward speed, so a carved turn keeps its pace and a hard one scrubs it. */
  get sliding() { return this.slide?.rail.name ?? ""; }
  private grind(i: Input, dt: number) {
    if (!this.slide && !this.down && !i.drift && this.speed >= 4) {
      for (const rail of this.rails) {
        const dx = this.x-rail.x, dz = this.z-rail.z;
        const along = dx*rail.fx + dz*rail.fz;
        if (along < 0 || along > rail.length*.3 || Math.abs(dx*rail.fz-dz*rail.fx) > rail.width/2+.5) continue;
        const gap = this.y - (rail.y + along / rail.length * rail.rise);
        const speed = this.vx*rail.fx + this.vz*rail.fz;
        if (speed < this.speed*.78 || gap < -1.7 || gap > .4 || (!this.ground && this.vy > 0)) continue;
        if (!this.ground) {
          const result = this.tricks.land(wrapAngle(this.yaw - Math.atan2(rail.fx,-rail.fz)));
          if (result.quality === "crash") { this.fall(.5); return false; }
          if (result.name) this.trick = result;
        }
        this.slide = {rail, along, start:along, speed, lean:0};
        this.ground = true;
        this.spin = this.carve = this.vy = 0;
        break;
      }
    }
    const ride = this.slide;
    if (!ride) return false;
    const r = ride.rail, slope = r.rise/r.length;
    this.tricks.ground(dt);
    ride.speed = Math.max(2, ride.speed - (G*slope + .6 + 9*i.brake)*dt);
    ride.along = Math.min(r.length,ride.along + dt*ride.speed);
    ride.lean = ride.lean*Math.exp(-dt*1.6) + i.steer*dt*2.8;
    this.x = r.x + r.fx*ride.along;
    this.z = r.z + r.fz*ride.along;
    this.y = r.y + ride.along*slope;
    this.vx = r.fx*ride.speed; this.vz = r.fz*ride.speed;
    this.yaw = Math.atan2(r.fx,-r.fz);
    this.tilt = Math.atan(slope); this.lean = -ride.lean*.6;
    this.mesh.geometry = this.skier("tuck");
    this.mesh.position.set(this.x,this.y,this.z);
    this.mesh.rotation.set(this.tilt,-this.yaw,this.lean);
    this.mesh.rotateY(Math.PI/2*smooth(0,3,Math.min(ride.along-ride.start, r.length-ride.along)));
    const slip = Math.abs(ride.lean) > .95;
    if (ride.along >= r.length || slip || i.drift) {
      this.slide = null;
      const travelled = ride.along-ride.start;
      if (!slip && travelled >= r.length*.55) this.trick = this.tricks.slide(r.name,travelled);
      this.tricks.takeoff(i,i.drift);
      this.ground = false;
      this.vy = i.drift ? 8.6 : ride.speed*slope;
      this.climb = 0;
      if (slip) this.fall(.45);
    }
    return true;
  }
  private glide(i: Input, dt: number) {
    if (dt <= 0) return;
    if (this.down > 0) {
      this.down = Math.max(0, this.down - dt);
      i = { ...i, throttle: 0, brake: 0, steer: 0, boost: false, drift: false, look:false };
    }
    const w = this.w, speed = this.speed;
    this.t += dt;
    if (this.rails.length && this.grind(i,dt)) return;
    const bite = clamp(speed / 30, 0, 1);
    if (this.ground) {
      const rate = (2.5 - bite * 1.2) * (i.boost ? .7 : 1);
      this.spin += (i.steer * rate - this.spin) * damp(10, dt);
      this.yaw += this.spin * dt;
    } else this.spin *= Math.exp(-12 * dt);
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const h = (a: number, b: number) => height(w, this.x + a, this.z + b);
    const up = (h(fx * 1.6, fz * 1.6) - h(-fx * 1.6, -fz * 1.6)) / 3.2;
    const side = (h(-fz * 1.6, fx * 1.6) - h(fz * 1.6, -fx * 1.6)) / 3.2;
    this.carve *= Math.exp(-6 * dt);
    if (this.ground) {
      this.tricks.ground(dt);
      const press = i.look && speed > 5 ? Math.sign(i.throttle - i.brake) : 0;
      const points = this.tricks.balance(press,dt);
      if (points) this.trick = points;
      const pull = G * dt / (1 + up * up + side * side), ice = kindAt(w,this.x,this.z) === ICE;
      let along = this.vx * fx + this.vz * fz - up * pull * (1 + clamp(-up * 6,0,.65));
      const across = -this.vx * fz + this.vz * fx - side * pull;
      const edging = Math.min(1,Math.abs(this.spin) * .58 + i.brake * .45);
      const grip = this.down ? 1 : ice ? 1.75 : i.boost || press ? 4.5 : 6.5 + 4 * edging;
      const slip = across * Math.exp(-grip * dt);
      const transfer = .95 - .62 * edging * edging;
      along = Math.sign(along || 1) * Math.sqrt(along * along + (across * across - slip * slip) * transfer);
      if (!ice) this.carve = Math.max(this.carve, clamp((Math.abs(across) - 1) / 6,0,1));
      if (!press && along < PUSH) along += i.throttle * 10 * dt * (1 - Math.max(0,along) / PUSH);
      if (!press && i.brake > 0) {
        if (along > 0) {
          if (along > 5) this.carve = Math.max(this.carve, i.brake * .8);
          along = Math.max(0,along - i.brake * 18 * dt);
        } else along = Math.max(-2.5,along - i.brake * 5 * dt);
      }
      const drag = .48 + along * along * (i.boost ? .00145 : .0038) + (this.down ? 12 : 0);
      along -= Math.sign(along) * Math.min(Math.abs(along),drag * dt);
      this.vx = fx * along - fz * slip;
      this.vz = fz * along + fx * slip;
    }
    const rim = edge(w,this.x,this.z);
    if (rim.past > 0) {
      const p = rim.past * 3.6 * dt;
      this.vx -= rim.x * p; this.vz -= rim.z * p;
    }
    const hit = this.around(this.x + this.vx * dt,this.z + this.vz * dt);
    const floor = height(w,this.x,this.z), rise = (floor - this.y) / dt;
    if (hit > STAND && !this.down) this.fall(clamp(hit / 24,.4,1.3));
    if (this.ground) {
      const launch = !this.down && (i.drift || (this.climb - rise > 2.7 && speed > 7));
      if (launch) {
        this.tricks.takeoff(i,i.drift);
        this.vy = i.drift ? 8.6 + Math.max(this.climb, rise, 0) : this.climb;
        this.y = Math.max(this.y,floor) + this.vy * dt;
        this.ground = false;
      } else {
        this.climb += (rise - this.climb) * damp(12,dt); this.y = floor;
      }
    } else {
      this.vy -= G * dt;
      this.y += this.vy * dt;
      const grade = up * (this.vx * fx + this.vz * fz) + side * (this.vz * fx - this.vx * fz);
      const rel = this.vy - grade, gap = this.y - floor;
      if (gap > 0) {
        const left = (rel + Math.sqrt(rel * rel + 2 * G * gap)) / G;
        if (!this.down && speed > 3) this.tricks.air(i,this.pressed,left,dt);
      } else {
        this.y = floor; this.climb = grade; this.vy = 0; this.ground = true;
        if (!this.down) {
          const drop = clamp(-rel / 24,0,1);
          const slip = this.speed > 9 ? wrapAngle(this.yaw - Math.atan2(this.vx,-this.vz)) : 0;
          const result = this.tricks.land(slip,drop);
          if (result.name || result.quality !== "clean") this.trick = result;
          if (result.quality === "crash") this.fall(.6);
          else {
            if (result.quality === "crooked") { this.vx *= .85; this.vz *= .85; }
            if (drop > .25) this.event = {name:"land",power:drop};
          }
        }
      }
    }
    const lie = clamp(Math.min(this.down, this.flat - this.down) * 5,0,1);
    const over = this.flat > 2 && this.down > 0 ? -Math.PI * 4 * smooth(0,.75,1-this.down/this.flat) : 0;
    this.tilt += ((this.ground ? Math.atan(up) : clamp(this.vy * .02,-.35,.3)) - this.tilt) * damp(14, dt);
    this.lean += ((this.ground ? Math.atan(side) * .7 : 0) - clamp(this.spin * speed * .014,-.6,.6) - this.lean) * damp(9,dt);
    const press = this.tricks.pressing, pose = this.tricks.pose;
    this.mesh.position.set(this.x,this.y + lie * .35 + (1-Math.cos(over))*.9 + Math.abs(press)*.24,this.z);
    this.mesh.rotation.set(this.tilt + over - press*.16, -this.yaw,this.lean + lie*1.35);
    const q = this.twist.setFromEuler(this.turn.set(pose.x,pose.y,pose.z));
    this.pivot.set(0,-.9,0).applyQuaternion(q); this.pivot.y += .9;
    this.mesh.position.add(this.pivot.applyQuaternion(this.mesh.quaternion));
    this.mesh.quaternion.multiply(q);
    this.mesh.geometry = this.skier(this.tricks.grabbed ? "grab" : i.boost && this.ground ? "tuck" : "ski");
  }
  private fall(power: number) {
    this.tricks.bail(); this.trick = null;
    this.down = this.flat = power > 1 ? 2.6 : 1.5;
    this.vx *= .35; this.vz *= .35; this.event = { name:"fall", power };
  }
  /** Push the body out of walls, sideways only, so stairs and door sills are stepped over. */
  private squeeze() {
    const y = this.y - this.cabin.y, lo = y + 1.1, hi = y + 1.9, s = this.seg, tp = new THREE.Vector3(), cp = new THREE.Vector3();
    for (let n = 0; n < 3; n++) {
      s.start.set(this.x, lo, this.z); s.end.set(this.x, hi, this.z); this.box.makeEmpty().expandByPoint(s.start).expandByPoint(s.end).expandByScalar(R); let px = 0, pz = 0, deep = 0;
      this.cabin.bvh.shapecast({ intersectsBounds: b => b.intersectsBox(this.box), intersectsTriangle: t => { const d = t.closestPointToSegment(s, tp, cp); if (d < R) { const dx = cp.x - tp.x, dz = cp.z - tp.z, l = Math.hypot(dx, dz); if (l > 1e-4 && R - d > deep) { deep = R - d; px = dx / l; pz = dz / l; } } return false; } });
      if (deep <= 0) break; this.x += px * deep; this.z += pz * deep;
    }
    const round = (cx: number, cz: number, r: number) => { const dx = this.x - cx, dz = this.z - cz, d = Math.hypot(dx, dz); if (d < r && d > 0) { this.x = cx + (dx / d) * r; this.z = cz + (dz / d) * r; } };
    if (y > 4 && y < 8) for (const [cx, cz, r] of this.cabin.tree ? [...FURNITURE, this.cabin.tree] : FURNITURE) round(cx, cz, r);
    for (const f of this.cabin.fixtures ?? []) if (y > f.y - 1 && y < f.y + 3) round(f.x, f.z, f.r);
    const D = Cabin.STAIRS, dz = this.z - D.door + 0.7; if (this.cabin.open < 0.4 && y > 4 && y < 9 && Math.abs(this.x - D.x) < 1.7 && Math.abs(dz) < R) this.z += Math.sign(dz || 1) * R - dz;
  }
  /** Standing in the upper room. */
  get upstairs() { const F = Cabin.FLOOR, y = this.y - this.cabin.y; return this.onFoot && y > F.y - 0.5 && y < F.y + 5 && this.x > F.x0 && this.x < F.x1 && this.z > F.z0 && this.z < F.z1; }
  get inGarage() { return this.onFoot && !this.mount && isGarage(this.x, this.y - this.cabin.y, this.z); }
  get inLodge() { return this.onFoot && !this.mount && !!this.lodge?.contains(this.x, this.z); }
  get indoors() { return !!this.sheltered || this.upstairs || this.inGarage || this.inLodge; }
  /** The camera is too close to show you, so whoever draws this view leaves you out. */
  get atEyes() { return this.walled || this.room < CLOSE && !this.mount && !!this.lodge?.near(this.x, this.z); }
  /** Where the camera is: behind you at `camYaw`, `eye` for its height, `room` for how far back, `lift` over a rise in the ground, `cosy` from outdoors (0) to indoors (1). The last frame's `was` keeps the distance steady. */
  private camYaw = 0; private eye = 0; private room = 0; private short = 0; private walled = false; private lift = 0; private cosy = 0; private run = 0; /** Up on a horse, 0 to 1. */ private high = 0; /** What your hands are working on: the camera steps to one side to show it. */ focus: THREE.Vector3 | null = null; private work = new THREE.Vector3(); private aside = 0; private hand = 1; private was = { yaw: 0, y: 0, free: false }; private fresh = true;
  look(cam: THREE.PerspectiveCamera, dt: number, aspect: number, back: boolean, gaze: { yaw: number; pitch: number } = AHEAD) {
    const free = this.free; if (free !== this.was.free) { this.camYaw = this.yaw + wrapAngle(this.camYaw - this.yaw); this.was.free = free; } const v = this.speed, way = this.skis && v > 6 ? this.yaw + clamp(wrapAngle(Math.atan2(this.vx, -this.vz) - this.yaw), -0.7, 0.7) * 0.6 : this.yaw, yaw = way + (back ? Math.PI : 0), snap = this.fresh; if (snap) { this.camYaw = this.was.yaw = yaw; this.eye = this.was.y = this.y; this.cosy = this.indoors ? 1 : 0; this.lift = this.run = 0; }
    /* A flick to look back is a jump, not a turn: only real turning is trailed. */ const turned = Math.abs(yaw - this.was.yaw) > 1; if (!free) this.camYaw = follow(this.camYaw, turned ? yaw : this.was.yaw, yaw, 5.5, dt); else if (gaze !== AHEAD) { this.camYaw += gaze.yaw; gaze.yaw = 0; } this.eye = follow(this.eye, Math.abs(this.y - this.was.y) > 3 ? this.y : this.was.y, this.y, this.skis ? 11 : 7, dt); this.was.yaw = yaw; this.was.y = this.y;
    this.cosy += ((this.indoors ? 1 : 0) - this.cosy) * damp(4, dt); this.run += (clamp((v - 9) / 24, 0, 1) * (this.skis || this.mount ? 1 : 0) - this.run) * damp(3, dt); this.high += ((this.mount ? this.mount.seat / SADDLE : 0) - this.high) * damp(4, dt); if (this.focus) { this.work.copy(this.focus); if (this.aside < 0.02) { const side = (k: number) => Math.hypot(this.x - Math.sin(this.camYaw + k) * 5, this.z + Math.cos(this.camYaw + k) * 5); this.hand = this.indoors && side(-1) < side(1) ? -1 : 1; } } this.aside += ((this.focus ? 1 : 0) - this.aside) * damp(3.5, dt); const turn = this.camYaw + this.aside * this.hand + (back ? (free ? Math.PI : 0) : gaze.yaw), pitch = back ? 0 : gaze.pitch, s = Math.sin(turn), c = Math.cos(turn), up = 2.7 - 1.1 * this.cosy + this.run * 0.3 + this.high * 0.6, head = this.eye + 2 + this.high * 1.3, [away, over] = tilt(-7.5 - this.high * 2.4 - this.boom * (1 - this.cosy), up, pitch), [ahead, rise] = tilt(2 + Math.max(0, pitch) * 10, -0.3 * this.cosy, pitch), from = new THREE.Vector3(this.x, head, this.z), to = new THREE.Vector3(s * away, over, -c * away), far = to.length() + this.run * 2.5; to.normalize();
    let room = this.inside() ? this.reach(from, to, far) : far;
    for (const h of this.huts) { const dx = h.x - this.x, dz = h.z - this.z, l = Math.hypot(to.x, to.z), along = (dx * to.x + dz * to.z) / l, off = Math.abs(dx * to.z - dz * to.x) / l, r = h.r + 0.4; /* People, posts and horses are too thin to hide you. */ if (h.r > 1.5 && along > 0 && off < r) room = Math.min(room, Math.max(1.4, (along - Math.sqrt(r * r - off * off)) / l)); }
    this.room = snap ? room : this.room + (room - this.room) * damp(room < this.room ? 22 : 3.5, dt);
    if (this.lodge?.near(this.x, this.z) && !this.flight) {
      const flat = Math.hypot(to.x, to.z);
      if (flat > .001) this.room = this.lodge.reach(this.x, this.z, to.x / flat, to.z / flat, this.room * flat) / flat;
    }
    to.multiplyScalar(this.room).add(from); const land = height(this.w, to.x, to.z), want = Math.max(0, land + 1.1 - to.y); this.lift = snap ? want : this.lift + (want - this.lift) * damp(want > this.lift ? 9 : 3, dt);
    cam.position.set(to.x, Math.max(to.y + this.lift, land + 0.4), to.z);
    if (this.lodge && this.lodge.ground(to.x, to.z) !== null && this.inLodge)
      cam.position.y = Math.min(cam.position.y, this.lodge.floor + 4.5);
    cam.up.set(0, 1, 0); this.aim.set(this.x + s * ahead, head + rise, this.z - c * ahead).lerp(this.work, this.aside * 0.7); cam.lookAt(this.aim); frame(cam, 62 + 12 * this.cosy + 16 * this.run, aspect); this.fresh = false;
    const sight = to.subVectors(cam.position, from), long = sight.length(); sight.normalize(); let clear = Infinity;
    for (const h of this.w.nearbyHouses(this.x, this.z)) clear = Math.min(clear, toHouse(h, from, sight));
    for (const h of this.entrances) {
      if (Math.abs(h.x - this.x) > 24 || Math.abs(h.z - this.z) > 24 || h.open?.() === false) continue;
      clear = Math.min(clear, toHouse(h, from, sight));
    }
    this.short = Math.max(snap || this.short < 0.01 ? 0 : this.short * Math.exp(-3.5 * dt), long - (clear < CLOSE ? 0 : clear));
    this.walled = long - this.short < CLOSE && (this.short > 0 || !this.inside() && !this.mount);
    if (this.short > 0) { cam.position.addScaledVector(sight, -Math.min(this.short, long)); cam.position.y = Math.max(cam.position.y, height(this.w, cam.position.x, cam.position.z) + 0.4); }
  }
  private aim = new THREE.Vector3(); /** Metres further back than usual, outdoors. */ boom = 0;
  /** Where the eyes are, for the binoculars. */
  eyes(out: THREE.Vector3) { return out.set(this.x, this.y + (this.mount ? this.mount.seat + 2.28 : 2.4), this.z); }
  /** How far the camera can back away before it meets a wall or the roof. */
  private reach(from: THREE.Vector3, dir: THREE.Vector3, far: number) { const h = this.cabin.bvh.raycastFirst(new THREE.Ray(from.clone().setY(from.y - this.cabin.y), dir), THREE.DoubleSide); return clamp((h?.distance ?? 99) - 0.6, 1.2, far); }
}
