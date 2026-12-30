import * as THREE from "three";
import { Build } from "./build";
import { person, STANDING } from "./figure";
import type { Fx } from "./fx";
import type { Kit } from "./kit";
import { plastic } from "./light";
import { frame, mount } from "./rig";
import { ERIC, type Look } from "./rider";
import type { Circle } from "./sim";
import { around, type Zone } from "./spots";
import { clamp, lerp, smooth } from "./util";
import type { Walker } from "./walk";
import { edge, height, type World } from "./world";

/** Seconds of game time in each part of a rescue. */
export const PHASES = { approaching: 3, loading: 2.4, evacuating: 3.6 } as const;
export type Phase = keyof typeof PHASES;
export const RESCUE = PHASES.approaching + PHASES.loading + PHASES.evacuating;
const LOADED = PHASES.approaching + PHASES.loading, CUT_TO_CABIN = LOADED + 1.8;
/** `home` is that cut, still evacuating. */
export interface Step { human: number; now: "loading" | "evacuating" | "home" | "done" }
const STEPS: [at: number, now: Step["now"]][] = [[PHASES.approaching, "loading"], [LOADED, "evacuating"], [CUT_TO_CABIN, "home"], [RESCUE, "done"]];
/** Where each player's own sled waits beside Bob's cabin, and where that player stands next to it. No wild animal comes near. */
export const BASE = [3.1, 10].map(z => ({ sled: { x: -20, z, yaw: -Math.PI / 2 }, foot: { x: -20, z: z - 2.6 } }));

const RANGER: Look = { ...ERIC, face: "shades", extra: "none" }, MEDIC: Look = { ...ERIC, hat: "beanie", face: "smile", outfit: "snowsuit", extra: "none", hatColor: 0xb3202c, coat: 0xb3202c, accent: 0x2c5a34, legs: 0x2c5a34, skin: 0xc68642 };
const GREEN = 0x2c5a34, AMBER = 0xf2a900, RED = 0xb3202c, WHITE = 0xf4f8ff, STEEL = 0x8b929b, BLACK = 0x23262c;
const TOW_LENGTH = 6.9 * STANDING, PICKUP_OFFSET = 2.6, APPROACH_DISTANCE = 44, DEPARTURE_DISTANCE = 30, RETURN_DISTANCE = 34;
const FOOT_OFFSET = 1, BED_HEIGHT = 0.78 * STANDING;

interface Lane { x: number; z: number; yaw: number; side: 1 | -1 }
interface Call { human: number; patient: Walker; age: number; scene: Lane; home: Lane; startPosition: THREE.Vector3; startRotation: THREE.Quaternion; snow: number }
interface Unit { group: THREE.Group; sled: THREE.Group; toboggan: THREE.Group; straps: THREE.Mesh; medic: THREE.Group; call: Call | null }

const along = ({ x, z, yaw, side }: Lane, a: number, b: number) => ({ x: x + Math.sin(yaw) * a + Math.cos(yaw) * side * b, z: z - Math.cos(yaw) * a + Math.sin(yaw) * side * b });
function rescueMotion(age: number): { home: boolean; a: number; speed: number } {
  if (age < PHASES.approaching) { const k = 1 - age / PHASES.approaching; return { home: false, a: -APPROACH_DISTANCE * k * k, speed: 2 * APPROACH_DISTANCE * k / PHASES.approaching }; }
  if (age < LOADED) return { home: false, a: 0, speed: 0 };
  if (age < CUT_TO_CABIN) { const long = CUT_TO_CABIN - LOADED, k = (age - LOADED) / long; return { home: false, a: DEPARTURE_DISTANCE * k * k, speed: 2 * DEPARTURE_DISTANCE * k / long }; }
  const long = RESCUE - CUT_TO_CABIN - 0.2, k = Math.max(0, 1 - (age - CUT_TO_CABIN) / long); return { home: true, a: -RETURN_DISTANCE * k * k, speed: 2 * RETURN_DISTANCE * k / long };
}

function medicCross(b: Build, x: number, y: number, z: number, size: number, axis: "x" | "z", way: 1 | -1) {
  const plate = (out: number, w: number, h: number, color: number) => axis === "x" ? b.box(x + way * out, y - h / 2, z, 0.05, h, w, color) : b.box(x, y - h / 2, z + way * out, w, h, 0.05, color);
  plate(0, size, size, RED); plate(0.03, size * 0.7, size * 0.22, WHITE); plate(0.035, size * 0.22, size * 0.7, WHITE);
}
function rangerKit() {
  const b = new Build();
  for (const s of [-1, 1] as const) { b.box(s * 0.78, 1.16, 2.75, 0.26, 0.96, 1.5, WHITE, true); medicCross(b, s * 0.93, 1.64, 2.75, 0.8, "x", s); b.bar([s * 0.55, 1.1, 1.98], [s * 0.55, 3.9, 1.98], 0.12, 0.12, STEEL); }
  b.box(0, 3.86, 1.98, 1.7, 0.14, 0.4, BLACK).box(0, 2.3, 2, 1.14, 0.9, 0.08, WHITE); medicCross(b, 0, 2.75, 2.07, 0.8, "z", 1); return b.geometry();
}
const beacon = (x: number) => new Build().box(x, 4, 1.98, 0.62, 0.34, 0.36, 0xffffff).geometry();
function toboggan() {
  const b = new Build().box(0, 0.24, 0.1, 1.5, 0.2, 4, RED).bar([0, 0.34, -1.85], [0, 0.95, -2.4], 1.5, 0.16, RED).box(0, 0.44, 1.12, 0.9, 0.12, 0.6, WHITE).box(0, 0.16, 2.35, 1.2, 0.14, 0.6, BLACK).bar([-0.62, 1.5, 2.2], [0.62, 1.5, 2.2], 0.1, 0.1, BLACK);
  for (const s of [-1, 1] as const) { b.box(s * 0.6, 0, 0, 0.14, 0.26, 4.1, STEEL).box(s * 0.76, 0.44, 0.1, 0.1, 0.42, 3.7, AMBER); medicCross(b, s * 0.83, 0.62, 0.1, 0.62, "x", s); b.bar([s * 0.62, 0.4, 2.05], [s * 0.62, 1.5, 2.2], 0.1, 0.1, STEEL).bar([s * 0.6, 0.45, -1.9], [0, 0.6, -3.35], 0.1, 0.1, STEEL); }
  return b.geometry();
}
function safetyStraps() { const b = new Build(); for (const z of [-0.45, 0.4]) { b.box(0, 1.14, z, 1.3, 0.06, 0.2, AMBER); for (const s of [-1, 1]) b.box(s * 0.66, 0.8, z, 0.06, 0.4, 0.2, AMBER); } return b.geometry(); }
function badge() { const b = new Build(); medicCross(b, 0, 1.95, -0.52, 0.5, "z", -1); medicCross(b, 0, 1.95, 0.5, 0.6, "z", 1); return b.geometry(); }

const Q = new THREE.Quaternion(), BACK = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), V = new THREE.Vector3(), S = new THREE.Object3D();

/** Park Rangers fetch whoever lost to a bear or a moose: a ranger on a rescue sled, a medic behind, and a toboggan that takes the patient to Bob's cabin. One unit for each player, so nobody waits. Everything seen follows from the age of the call, so when nothing updates it stands still. */
export class Rangers {
  readonly group = new THREE.Group(); private units: Unit[]; private lights = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
  constructor(private w: World, kit: Kit, private fx: Pick<Fx, "puff">, private solids: () => readonly Circle[]) {
    const paint = plastic(), mesh = (g: THREE.BufferGeometry, m: THREE.Material = paint) => { const o = new THREE.Mesh(g, m); o.castShadow = m === paint; return o; };
    const extra = rangerKit(), lamps = [-0.5, 0.5].map(beacon), bed = toboggan(), belt = safetyStraps(), body = person(MEDIC, "stand"), sign = badge();
    this.units = [0, 1].map(() => {
      const group = new THREE.Group(), sled = new THREE.Group(), tow = new THREE.Group(), medic = new THREE.Group(), straps = mesh(belt);
      sled.add(...mount(kit, "Drifter", GREEN, AMBER, RANGER).all, mesh(extra), ...lamps.map((g, k) => mesh(g, this.lights[k]))); tow.add(mesh(bed), straps); medic.add(mesh(body), mesh(sign)); medic.scale.setScalar(STANDING);
      sled.scale.setScalar(STANDING); tow.scale.setScalar(STANDING);
      sled.name = "ranger"; tow.name = "toboggan"; medic.name = "medic"; group.add(sled, tow, medic); group.visible = false; this.group.add(group); return { group, sled, toboggan: tow, straps, medic, call: null };
    });
  }
  /** Send them to somebody on foot. `clear` is what else stands about: sleds and the other player. False while they are on their way to this player already. */
  begin(human: number, patient: Walker, clear: readonly Zone[] = []): boolean {
    const u = this.units[human]; if (!u || u.call) return false;
    const m = patient.mesh, other = this.units[1 - human].call, otherCrew: Zone[] = other ? ([[other.scene, APPROACH_DISTANCE, DEPARTURE_DISTANCE + TOW_LENGTH], [other.home, RETURN_DISTANCE, TOW_LENGTH + 3]] as const).flatMap(([l, from, to]) => { const out: Zone[] = []; for (let a = -from; a <= to; a += 3) out.push({ ...along(l, a, 0), r: 2 }); return out; }) : [];
    const keep = [...this.solids().filter(c => c.r > 0), ...clear];
    u.call = { human, patient, age: 0, scene: this.sceneLane(patient, keep, otherCrew), home: this.homeLane(human, keep, otherCrew), startPosition: m.position.clone(), startRotation: m.quaternion.clone(), snow: 0 };
    u.group.visible = true; this.pose(u); return true;
  }
  /** What the Rangers are doing for this player: the phase, the seconds until it is over, their speed in m/s, and where the sled (`at`, `yaw`) and the toboggan (`bed`) are. Null when they are not needed. */
  helping(human: number) {
    const u = this.units[human], c = u?.call; if (!c) return null; const phase: Phase = c.age < PHASES.approaching ? "approaching" : c.age < LOADED ? "loading" : "evacuating", end = phase === "approaching" ? PHASES.approaching : phase === "loading" ? LOADED : RESCUE, { home, speed } = rescueMotion(c.age);
    return { phase, left: end - c.age, speed, at: u.sled.position, size: STANDING, yaw: (home ? c.home : c.scene).yaw, bed: u.toboggan.position };
  }
  /** One frame of game time. Says once what begins; at `done` they are gone and the player is free. */
  update(dt: number, clock: number): Step[] {
    const left = Math.sin(clock * Math.PI * 4) > 0; this.lights.forEach((m, k) => (left === !k ? m.color.setRGB(6, 2.5, 0.15) : m.color.setRGB(0.45, 0.17, 0.02)));
    return this.units.flatMap(u => {
      const c = u.call; if (!c || dt <= 0) return []; const was = c.age; c.age += dt; const steps = STEPS.filter(([at]) => was < at && c.age >= at).map(([, now]): Step => ({ human: c.human, now }));
      if (c.age >= RESCUE) { this.burst(u.toboggan.position); this.free(u); return steps; }
      this.pose(u); this.spray(u, dt); if (steps.some(s => s.now === "home")) this.burst(u.toboggan.position); return steps;
    });
  }
  /** Nobody is hurt and nobody is out there. */
  reset() { this.units.forEach(u => this.free(u)); }
  private free(u: Unit) { u.call = null; u.group.visible = false; }

  /** Film it for this player: from ahead as they arrive, from the side while they load, then alongside. Depends only on the age of the call. */
  view(human: number, cam: THREE.PerspectiveCamera, aspect: number) {
    const c = this.units[human]?.call; if (!c) return; const w = this.w, { home, a } = rescueMotion(c.age), lane = home ? c.home : c.scene, start = home ? CUT_TO_CABIN : 0, long = home ? RESCUE - CUT_TO_CABIN : PHASES.approaching, s = smooth(0.5, 1, (c.age - start) / long), leaving = Math.max(0, a);
    const eye = along(lane, lerp(12, 3, s) + leaving * 0.9, lerp(7, 10.5, s)), near = home ? { a: 0, b: 0 } : { a: FOOT_OFFSET, b: PICKUP_OFFSET }, far = 0.35 * (1 - s);
    const at = along(lane, lerp(lerp(near.a, a + TOW_LENGTH, far), 2 + leaving, s), lerp(near.b * (1 - far), 0.8, s)), low = along(lane, near.a + leaving, near.b), y = (height(w, at.x, at.z) + height(w, low.x, low.z)) / 2 + 1; let up = Math.max(y + 3, height(w, eye.x, eye.z) + 2);
    for (const k of [0.25, 0.5, 0.75]) up = Math.max(up, (height(w, lerp(eye.x, at.x, k), lerp(eye.z, at.z, k)) + 0.8 - y * k) / (1 - k));
    cam.position.set(eye.x, up, eye.z); cam.up.set(0, 1, 0); cam.lookAt(at.x, y, at.z); frame(cam, Math.max(54, (Math.atan(0.65 / aspect) * 360) / Math.PI), aspect);
  }

  private pose(u: Unit) {
    const c = u.call; if (!c) return; const w = this.w, t = c.age, { home, a } = rescueMotion(t), lane = home ? c.home : c.scene, { yaw, side } = lane, m = c.patient.mesh, k = clamp((t - PHASES.approaching) / PHASES.loading, 0, 1);
    const rest = (o: THREE.Object3D, a: number, b: number, long: number, wide: number, lift = 0) => {
      const h = (da: number, db: number) => { const p = along(lane, a + da, b + db); return height(w, p.x, p.z); }, n = h(long, 0), s = h(-long, 0), p = along(lane, a, b);
      o.position.set(p.x, Math.max(h(0, 0), (n + s) / 2) + lift, p.z); o.rotation.set(Math.atan2(n - s, 2 * long), -yaw, side * Math.atan2(h(0, wide) - h(0, -wide), 2 * wide), "YXZ");
    };
    rest(u.sled, a + TOW_LENGTH, 0, 2.4 * STANDING, 0.9 * STANDING); rest(u.toboggan, a, 0, 1.8 * STANDING, 0.7 * STANDING); u.straps.visible = k > 0.86;
    const bed = V.set(0, BED_HEIGHT, -FOOT_OFFSET).applyQuaternion(u.toboggan.quaternion).add(u.toboggan.position), lift = smooth(0.35, 0.74, k), fall = smooth(0, 0.7, t); rest(S, FOOT_OFFSET, PICKUP_OFFSET, 1.2, 0.6, 0.33);
    m.position.lerpVectors(c.startPosition, S.position, fall).lerp(bed, lift); m.position.y += Math.sin(lift * Math.PI) * 0.8;
    m.quaternion.slerpQuaternions(c.startRotation, S.quaternion.multiply(BACK), fall).slerp(Q.copy(u.toboggan.quaternion).multiply(BACK), lift); c.patient.x = m.position.x; c.patient.y = m.position.y - 0.33; c.patient.z = m.position.z; c.patient.yaw = yaw;
    const out = smooth(0, 0.26, k), back = smooth(0.35, 0.74, k), off = out - back, going = k < 0.26 ? Math.sin((k / 0.26) * Math.PI) : 0, bend = smooth(0.24, 0.34, k) * (1 - smooth(0.7, 0.84, k));
    rest(u.medic, a - 2.35 * STANDING, off * (PICKUP_OFFSET + 0.1), 0.6, 0.5, lerp(0.3 * STANDING, 0, clamp(off * 3, 0, 1)) + Math.abs(Math.sin(k * 42)) * 0.12 * going); u.medic.rotation.set(-0.55 * bend - (k > 0 && k < 1 ? 0 : 0.12), -yaw - side * 1.35 * going, Math.sin(k * 42) * 0.08 * going, "YXZ");
  }
  private spray(u: Unit, dt: number) {
    const c = u.call; if (!c) return; const { home, a, speed } = rescueMotion(c.age), lane = home ? c.home : c.scene, fx = Math.sin(lane.yaw), fz = -Math.cos(lane.yaw);
    for (c.snow += dt * Math.min(speed, 26) * 2.2; c.snow > 1; c.snow--) { const s = Math.random() < 0.5 ? -1 : 1, p = along(lane, a + Math.random() * 8 - 2, s * 0.9), v = 1.5 + Math.random() * 3; this.fx.puff(p.x, height(this.w, p.x, p.z) + 0.25, p.z, fx * speed * 0.3 - fz * s * v, 1.5 + Math.random() * 3, fz * speed * 0.3 + fx * s * v, 0.5 + Math.random() * 0.7, 0.6 + Math.random() * 0.6, 0, 0.36); }
  }
  private burst(p: THREE.Vector3) { for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; this.fx.puff(p.x + Math.cos(a) * 1.5, p.y + 0.4 + (k % 3), p.z + Math.sin(a) * 2.5, Math.cos(a) * 5, 2 + (k % 3), Math.sin(a) * 5, 1.6, 1, 0, 0.6); } }

  private clearestLane(lanes: (Lane & { cost: number })[], from: number, to: number, keep: readonly Zone[], otherCrew: readonly Zone[]): Lane {
    const w = this.w, { gone, now, size } = w.trees; let clearestLane: Lane = lanes[0], low = Infinity; const meets = (p: { x: number; z: number }, r: number, zones: readonly Zone[]) => zones.some(c => Math.hypot(c.x - p.x, c.z - p.z) < c.r + r);
    const price = (p: { x: number; z: number }, r: number) => around(w, p.x, p.z, r + 0.6).filter(k => size[k] > 0 && gone[k] <= now).length * 4 + (w.nearbyHouses(p.x, p.z).some(h => Math.hypot(h.x - p.x, h.z - p.z) < Math.hypot(h.w, h.d) / 2 + r) ? 40 : 0) + (meets(p, r, keep) ? 40 : 0) + (edge(w, p.x, p.z).past > -10 ? 100 : 0);
    for (const l of lanes) {
      let cost = l.cost, last = NaN; for (let a = -from; a <= to && cost < low; a += 3) { const p = along(l, a, 0), y = height(w, p.x, p.z); cost += price(p, 1.2) + (meets(p, 1.2, otherCrew) ? 60 : 0) + (Math.abs(y - last) > 2 ? 8 : 0); last = y; }
      for (const [a, b] of [[12, 7], [7.5, 8.7], [3, 10.5], [7, 5], [3, 5.5]]) if (cost < low) cost += price(along(l, a, b), 1); for (let a = 8; a < to - TOW_LENGTH && cost < low; a += 5) cost += price(along(l, a, 10.5), 0.8);
      if (cost < low) { low = cost; clearestLane = { x: l.x, z: l.z, yaw: l.yaw, side: l.side }; }
    }
    return clearestLane;
  }
  private sceneLane({ x, z }: { x: number; z: number }, keep: readonly Zone[], otherCrew: readonly Zone[]) {
    const lanes: (Lane & { cost: number })[] = []; for (let n = 0; n < 24; n++) for (const side of [1, -1] as const) { const yaw = (n / 24) * Math.PI * 2; lanes.push({ ...along({ x, z, yaw, side }, -FOOT_OFFSET, -PICKUP_OFFSET), yaw, side, cost: 0 }); } return this.clearestLane(lanes, APPROACH_DISTANCE, DEPARTURE_DISTANCE + TOW_LENGTH, keep, otherCrew);
  }
  private homeLane(human: number, keep: readonly Zone[], otherCrew: readonly Zone[]) {
    const { foot } = BASE[human], lanes: (Lane & { cost: number })[] = [], taken = [...keep, ...BASE.flatMap(b => [{ ...b.sled, r: 2.4 }, { ...b.foot, r: 0.8 }])];
    for (const far of [5, 7.5]) for (let q = 0; q < 8; q++) for (let n = 0; n < 12; n++) for (const side of [1, -1] as const) { const way = (q / 8) * Math.PI * 2, l: Lane = { x: foot.x + Math.cos(way) * far, z: foot.z + Math.sin(way) * far, yaw: (n / 12) * Math.PI * 2, side }, eye = along(l, 3, 10.5); lanes.push({ ...l, cost: far / 2 + Math.max(0, Math.hypot(l.x, l.z) + 6 - Math.hypot(eye.x, eye.z)) }); }
    return this.clearestLane(lanes, RETURN_DISTANCE, TOW_LENGTH + 3, taken, otherCrew);
  }
}
