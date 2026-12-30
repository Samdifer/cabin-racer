import * as THREE from "three";
import { Build } from "./build";
import { flagArm, person, SHOULDER, STANDING } from "./figure";
import type { Fx } from "./fx";
import type { Kit } from "./kit";
import { plastic } from "./light";
import { Rig } from "./rig";
import { TOM } from "./rider";
import { makeSled, type Sim, type Sled } from "./sim";
import { gateHalf, STEP } from "./track";
import { clamp, damp, lerp, smooth, wrapAngle } from "./util";
import { height, key, type World } from "./world";

/** Where the referee stands: this many samples past the start line, on a box beside the trail. */
export const BOX = 6;
export const refereeSpot = (w: World) => { const t = w.track, i=t.gates[0]+BOX, side=t.wide === 2 ? gateHalf(t,t.gates[0])+3 : t.half[i]+2.4; return {x:t.x[i]-t.tz[i]*side,z:t.z[i]+t.tx[i]*side,r:.9}; };
/** Seconds into a rescue: Tom is alongside, the rope comes tight, the tow ends, Tom is gone. */
export const HOOK = 1.25, FREE = 2, GONE = 3.4;
/** Digging: what one press is worth alone and with the rope on, and what Tom's pulling does in a second. */
export const HEAVE = 0.042, HEAVE_ROPED = 0.1, PULL = 0.11;
export interface Stuck { sled: Sled; rig: Rig; /** Buried: Tom holds the rope until the rider has dug it free. */ dig?: boolean; /** Tom brings the empty sled here, to somebody on foot. */ to?: Drop }
export interface Drop { x: number; z: number; yaw: number }
/** Seconds until the sled Tom is bringing stands beside you, and how far behind him it runs. */
export const BRING = 2.6; const ROPE = 8.4;
/** Where to leave a sled for somebody at x, z: clear of the cabin, a step to the side, along the line with the fewest trees and houses on it. */
export function dropFor(w: World, x: number, z: number): Drop {
  const r = Math.hypot(x, z); if (r < 22) { const k = r > 1 ? 24 / r : 0; [x, z] = k ? [x * k, z * k] : [0, -24]; }
  let best: Drop = { x, z, yaw: 0 }, low = Infinity;
  for (let n = 0; n < 24; n++) {
    const yaw = (n / 24) * Math.PI * 2, fx = Math.sin(yaw), fz = -Math.cos(yaw), at = { x: x - fz * 3, z: z + fx * 3, yaw }; let cost = 0;
    for (let d = -60; d <= 24; d += 3) { const a = at.x + fx * d, b = at.z + fz * d, close = Math.abs(d) < 5 ? 40 : 1; for (const t of w.grid.get(key(a, b)) ?? []) if (Math.hypot(w.trees.x[t] - a, w.trees.z[t] - b) < 2.6) cost += close; if (w.houses.some(h => Math.hypot(h.x - a, h.z - b) < 10)) cost += 15 * close; if (Math.hypot(a, b) < 19) cost += 15 * close; }
    cost += Math.abs(height(w, at.x + fx * 4, at.z + fz * 4) - height(w, at.x - fx * 4, at.z - fz * 4)) * 0.5; if (cost < low) { low = cost; best = at; }
  }
  return best;
}
export type Flag = "up" | "down" | "wave";

/** Tom Collins: referee on his box, teacher out in front, and the one who pulls you out of the snow. */
export class Tom {
  readonly group = new THREE.Group(); readonly sled: Sled; rig: Rig; readonly spot: { x: number; z: number; r: number };
  /** Called when a sled he brought is there. */ onBring: (s: Sled) => void = () => {}; /** Called when the rope comes tight and when the rider is back on the trail. */ onHook: (s: Sled) => void = () => {}; onFree: (s: Sled) => void = () => {};
  flag: Flag = "down"; private arm: THREE.Group; private referee = new THREE.Group(); private rope: THREE.Mesh; private raise = 1; private calls: Stuck[] = []; private t = 0; private from = { x: 0, z: 0, yaw: 0 };
  constructor(private w: World, private kit: Kit, private sim: Sim) {
    this.sled = makeSled(99, { name: TOM.name, model: TOM.sled, color: TOM.hull }); this.rig = new Rig(this.sled, kit, w, TOM.look, TOM.trim);
    const t = w.track, stand = new Build().box(0, -1, 0, 2.2, 1.9, 1.8, 0x7a4b2c, true).box(0, 0.3, -0.92, 1.9, 0.24, 0.06, 0xd9a93a), body = new THREE.Mesh(person(TOM.look, "referee"), plastic()), box = new THREE.Mesh(stand.geometry(), plastic()), arm = new THREE.Mesh(flagArm(TOM.look), plastic());
    this.arm = new THREE.Group(); this.arm.add(arm); this.arm.position.set(...SHOULDER); body.add(this.arm); body.position.y = 0.95; body.scale.setScalar(STANDING); body.castShadow = arm.castShadow = box.castShadow = box.receiveShadow = true; this.spot = refereeSpot(w);
    this.referee.add(box, body); this.referee.position.set(this.spot.x, height(w, this.spot.x, this.spot.z), this.spot.z); this.referee.rotation.y = -Math.atan2(-t.tx[t.gates[0]+BOX], t.tz[t.gates[0]+BOX]);
    this.rope = new THREE.Mesh(new Build().box(0, -0.5, 0, 0.12, 1, 1, 0xf2a900).geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })); this.rope.visible = false; this.rope.frustumCulled = false;
    this.group.add(this.referee, this.rope, this.rig.group, this.rig.tracks.mesh); this.reset(false);
  }
  /** On his sled, or on a horse like everybody else. */
  saddle(horse: boolean) { if (this.rig.horse === horse) return; this.group.remove(this.rig.group, this.rig.tracks.mesh); this.rig.dispose(); this.rig = new Rig(this.sled, this.kit, this.w, TOM.look, TOM.trim, horse); this.group.add(this.rig.group, this.rig.tracks.mesh); }
  /** `teach`: Tom is out on his sled as the guide, so nobody stands on the box. */
  reset(teach: boolean) { this.calls = []; this.t = 0; this.flag = "down"; this.rope.visible = false; this.sled.parked = !teach; this.teaching = teach; this.sim.guide = teach ? this.sled : null; }
  private teaching = false;
  helping(s: Sled) { return this.calls.some(c => c.sled === s); }
  /** The one he is with now; the others wait their turn. */ saving(s: Sled) { return this.calls[0]?.sled === s; }
  /** Out of the snow, but too far from the trail: he keeps the rope on and takes this one back. */ homing(s: Sled) { return this.saving(s) && !this.calls[0].to && this.sim.astray(s); }
  get busy() { return this.calls.length > 0; }
  /** Seconds into the rescue that is going on. */ get time() { return this.t; }
  /** Ask for a tow. The sled waits where it is. False if Tom cannot help just now. */
  call(c: Stuck) { if (this.helping(c.sled) || c.sled.dead > 0 || c.sled.done) return false; c.sled.parked = true; c.sled.vx = c.sled.vz = c.sled.vy = 0; c.sled.mode = 0; c.sled.throttle = 0; c.dig = c.sled.buried; this.calls.push(c); if (this.calls.length === 1) this.begin(); return true; }
  /** The rope is on this one. */ roped(s: Sled) { return this.saving(s) && this.t >= HOOK && this.t < FREE; }
  private begin() { const s = this.calls[0].sled; this.t = 0; this.from = { x: s.x, z: s.z, yaw: s.yaw }; this.sled.parked = true; this.sled.dead = 0; }

  update(dt: number, a: number, clock: number, fx: Fx) {
    const want = this.flag === "up" ? 2.85 : this.flag === "wave" ? 2.1 + Math.sin(clock * 7) * 0.55 : 0.75; this.raise += (want - this.raise) * damp(this.flag === "down" ? 16 : 8, dt); this.arm.rotation.z = this.raise; this.arm.rotation.y = this.flag === "wave" ? Math.sin(clock * 3.5) * 0.3 : 0;
    this.calls = this.calls.filter((c, i) => !i || !c.dig || c.sled.buried); const c = this.calls[0]; this.referee.visible = !this.teaching && !c;
    if (c) this.tow(c, dt, fx); else if (this.teaching) { this.rig.sync(a, dt, clock, fx); return; }
    // Parked keeps the physics away from him; he still throws snow while he drives himself.
    if (c) { this.rig.keep(); this.sled.throttle = 1; this.sled.parked = false; this.rig.sync(1, dt, clock, fx); this.sled.parked = this.calls.length > 0 || !this.teaching; } else this.rig.group.visible = false;
  }
  private set(x: number, z: number, yaw: number, dt: number) { const s = this.sled, d = Math.max(dt, 1e-3); s.vx = clamp((x - s.x) / d, -60, 60); s.vz = clamp((z - s.z) / d, -60, 60); s.x = x; s.z = z; s.y = height(this.w, x, z); s.yaw = yaw; s.grounded = true; const f = Math.sin(yaw) * 2, g = -Math.cos(yaw) * 2; s.pitch = Math.atan2(height(this.w, x + f, z + g) - height(this.w, x - f, z - g), 4); }
  private tow({ sled: s, rig, dig, to }: Stuck, dt: number, fx: Fx) {
    if (to) return this.bring(s, rig, to, dt, fx); if (dig) return this.pull(this.calls[0], dt, fx); const o = this.from, fx0 = Math.sin(o.yaw), fz0 = -Math.cos(o.yaw), was = this.t; this.t += dt; const t = this.t;
    if (t < FREE) {  // in from behind on the right, past the rider, then the rope comes tight and both roll forward
      const k = smooth(0, HOOK, t), pull = smooth(HOOK, FREE, t) * 4, ahead = lerp(-46, 6.8, 1 - (1 - k) ** 1.6) + pull, side = 7 * (1 - smooth(0.55, 1, k)); this.set(o.x + fx0 * ahead - fz0 * side, o.z + fz0 * ahead + fx0 * side, o.yaw - 0.35 * smooth(0.5, 0.8, k) * (1 - smooth(0.8, 1, k)), dt);
      if (was < HOOK && t >= HOOK) this.onHook(s);
      if (t >= HOOK) { s.x = o.x + fx0 * pull; s.z = o.z + fz0 * pull; s.y = height(this.w, s.x, s.z); rig.keep(); this.lash(s); if (Math.random() < dt * 40) fx.puff(s.x, s.y + 0.4, s.z, (Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 6, 1, 0.9, 0, 0.5); }
      return;
    }
    const w = this.w.track;
    if (was < FREE) {
      this.rope.visible = false; for (let i = 0; i < 26; i++) fx.puff(s.x + (Math.random() - 0.5) * 6, s.y + Math.random() * 3, s.z + (Math.random() - 0.5) * 6, 0, 3, 0, 1.6, 1, 0, 0.6);
      s.parked = false; this.sim.toTrail(s); s.vx = Math.sin(s.yaw) * 20; s.vz = -Math.cos(s.yaw) * 20; s.charge = Math.max(s.charge, 0.35); s.safe = 3; rig.keep(); this.lead = s.along + 9; this.onFree(s);
    }
    this.lead += (30 + (t - FREE) * 26) * dt; const i = w.open ? Math.min(w.n-1,Math.round(this.lead/STEP)) : Math.round(this.lead / STEP) % w.n, off = 3.4; this.set(w.x[i] - w.tz[i] * off, w.z[i] + w.tx[i] * off, Math.atan2(w.tx[i], -w.tz[i]), dt); this.sled.along = i * STEP; this.sled.lost = false;
    if (t >= GONE) this.vanish(fx);
  }
  /** A buried sled: the same way in, but the rope stays tight until it is dug out. Then the rider goes on from there, or, out of bounds, straight back to the trail on the same rope. */
  private pull(c: Stuck, dt: number, fx: Fx) {
    const { sled: s, rig } = c, o = this.from, was = this.t; this.t += dt;
    if (this.t < FREE && s.buried) {
      const held = this.t >= HOOK, k = smooth(0, HOOK, this.t), side = 7 * (1 - smooth(0.55, 1, k));
      let tug = held ? s.dug * 1.6 + Math.abs(Math.sin((this.tug += dt) * 5)) * 0.35 : 0;
      const track = this.w.track, gate = track.gates[s.passed];
      if (held && this.sim.mode === "race" && track.wide === 2 && gate !== undefined) {
        const left = (track.x[gate] - o.x) * track.tx[gate] + (track.z[gate] - o.z) * track.tz[gate];
        if (left >= 0) tug = Math.min(tug, Math.max(0, left - .05));
      }
      if (held) { this.t = HOOK; if (was < HOOK) this.onHook(s); if (!s.lost && this.sim.mode === "race") { const t = this.w.track, i = Math.round(s.along / STEP) % t.n; o.yaw += wrapAngle(Math.atan2(t.tx[i], -t.tz[i]) - o.yaw) * damp(2.5, dt); } }
      const x = Math.sin(o.yaw), z = -Math.cos(o.yaw), ahead = lerp(-46, 6.8, 1 - (1 - k) ** 1.6) + tug; this.set(o.x + x * ahead - z * side, o.z + z * ahead + x * side, o.yaw - 0.35 * smooth(0.5, 0.8, k) * (1 - smooth(0.8, 1, k)), dt);
      if (!held) return; s.x = o.x + x * tug; s.z = o.z + z * tug; s.y = height(this.w, s.x, s.z); s.yaw = o.yaw; rig.keep(); this.lash(s); if (Math.random() < dt * 30) fx.puff(s.x, s.y + 0.4, s.z, (Math.random() - 0.5) * 6, 3, (Math.random() - 0.5) * 6, 1, 0.9, 0, 0.5); this.sim.dig(s, dt * PULL); return;
    }
    if (was < FREE && this.homing(s)) { c.dig = false; o.x = s.x; o.z = s.z; s.vx = s.vz = 0; s.parked = true; this.t = Math.max(HOOK, was); return; }
    if (was < FREE) { this.t = FREE; this.rope.visible = false; this.from = { x: this.sled.x, z: this.sled.z, yaw: this.sled.yaw }; return; }
    const far = (this.t - FREE) * (30 + (this.t - FREE) * 14); this.set(o.x + Math.sin(o.yaw) * far, o.z - Math.cos(o.yaw) * far, o.yaw, dt); if (this.t < GONE) return; this.vanish(fx);
  }
  /** The rider is on foot: Tom comes with the empty sled on the rope, leaves it and drives on. */
  private bring(s: Sled, rig: Rig, to: Drop, dt: number, fx: Fx) {
    const was = this.t, x = Math.sin(to.yaw), z = -Math.cos(to.yaw), k = Math.min(1, (this.t += dt) / BRING), at = -58 * (1 - k) ** 1.7, on = this.t < BRING ? 0 : (this.t - BRING) * (6 + (this.t - BRING) * 16), tom = at + ROPE + on; this.set(to.x + x * tom, to.z + z * tom, to.yaw, dt);
    if (was < BRING) { s.x = to.x + x * at; s.z = to.z + z * at; s.y = height(this.w, s.x, s.z); s.yaw = to.yaw; s.pitch = this.sled.pitch; s.buried = s.lost = false; s.safe = 0; rig.keep(); this.lash(s); if (Math.random() < dt * 30 * (1 - k)) fx.puff(s.x, s.y + 0.4, s.z, 0, 3, 0, 1, 0.9, 0, 0.5); if (this.t >= BRING) { this.rope.visible = false; this.onBring(s); } }
    if (this.t >= BRING + 1.6) this.vanish(fx);
  }
  private tug = 0;
  /** Gone in a cloud of snow, on to whoever is next. */
  private vanish(fx: Fx) { for (let k = 0; k < 14; k++) fx.puff(this.sled.x, this.sled.y + 1, this.sled.z, (Math.random() - 0.5) * 8, Math.random() * 5, (Math.random() - 0.5) * 8, 1.6, 1, 0, 0.5); this.calls.shift(); if (this.calls.length) this.begin(); }
  private lead = 0;
  /** The tow rope, from Tom's back bumper to the other sled's nose. */
  private lash(s: Sled) {
    const a = this.sled, front = this.rig.size, back = this.calls[0].rig.size;
    const A = this.a.set(a.x - Math.sin(a.yaw) * 3 * front, a.y + 0.9 * front, a.z + Math.cos(a.yaw) * 3 * front);
    const B = this.b.set(s.x + Math.sin(s.yaw) * 2.6 * back, s.y + 0.8 * back, s.z - Math.cos(s.yaw) * 2.6 * back);
    this.rope.visible = true; this.rope.position.copy(A).add(B).multiplyScalar(0.5); this.rope.lookAt(B); this.rope.scale.set(1, 0.12, A.distanceTo(B));
  }
  private a = new THREE.Vector3(); private b = new THREE.Vector3();
}
