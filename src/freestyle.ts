import type { Input } from "./sim";
import { clamp, damp, wrapAngle } from "./util";

const PI = Math.PI, CLEAN = 0.3, CRASH = 0.8, CHAIN = 5;
export interface Landing { kind: "air" | "rail" | "press"; quality: "clean" | "crooked" | "crash"; name: string; points: number; combo: number }

/** Counts in the air only after being let go there: whatever you held on the ramp does nothing. */
class Fresh {
  private ok = false;
  lock(value: number) { this.ok = Math.abs(value) < 0.3; }
  read(v: number) { if (Math.abs(v) < 0.3) this.ok = true; return this.ok && Math.abs(v) > 0.5 ? Math.sign(v) : 0; }
}
/** Turns in whole steps. Let go and the current step finishes; keep holding and another starts. */
class Axis {
  at = 0; goal = 0;
  constructor(private size: number, private rate: number) {}
  get count() { return Math.round(this.at / this.size); }
  reset() { this.at = this.goal = 0; }
  turn(dir: number, left: number, dt: number) {
    // The first step needs enough air. More are your own risk.
    if (dir && this.at === this.goal && (this.goal !== 0 || left > (this.size / this.rate) * 1.1)) this.goal += dir * this.size;
    const d = this.goal - this.at, m = this.rate * dt;
    this.at = Math.abs(d) <= m ? this.goal : this.at + Math.sign(d) * m;
  }
}
/** All angles are relative to the direction of travel. */
export class Freestyle {
  total = 0; combo = 0; switched = false;
  private spin = new Axis(PI, 9.4); private flip = new Axis(PI * 2, 8.6);
  private keys = [new Fresh(), new Fresh(), new Fresh(), new Fresh()];
  private dip = 0; private off = false; private held = 0; private grab = ""; private grabbing = false;
  private shifty = 0; private tweaked = false; private tapped = false;
  private pressTime = 0; private press = 0;
  private timer = 0; private recent: string[] = [];

  takeoff(input?: Input, jump = true) {
    const [s, f, g, j] = this.keys;
    s.lock(input ? (jump ? 0 : input.steer) : 1);
    f.lock(input ? input.throttle - input.brake : 1);
    g.lock(input ? +input.boost : 1);
    j.lock(+jump);
    this.off = this.grabbing = this.tweaked = this.tapped = false;
    this.dip = this.shifty = 0;
    this.held = this.pressTime = this.press = 0;
    this.spin.reset(); this.flip.reset();
  }
  get pressing() { return this.press; }
  get grabbed() { return this.grabbing; }
  tap() { this.tapped = true; }
  get line() { return this.combo ? `Combo ×${(1 + Math.min(5, this.combo) * .2).toFixed(1)}` : ""; }
  /** `jump` is the held state; `left` is the estimated seconds to touchdown. */
  air(i: Input, jump: boolean, left: number, dt: number) {
    const [s, f, g, j] = this.keys;
    this.spin.turn(s.read(i.steer), left, dt); this.flip.turn(f.read(i.throttle - i.brake), left, dt);
    const tip = j.read(+jump) ? Math.sign(this.spin.goal - this.spin.at) : 0;
    this.dip += (tip - this.dip) * damp(9, dt); if (Math.abs(this.dip) > 0.6) this.off = true;
    this.shifty += ((i.look ? (i.steer < 0 ? -1 : 1) : 0) - this.shifty) * damp(10, dt);
    if (Math.abs(this.shifty) > .8) this.tweaked = true;
    const was = this.grabbing; this.grabbing = g.read(+i.boost) > 0;
    if (this.grabbing) { if (!was) this.grab = i.steer < -0.5 ? "Safety" : i.steer > 0.5 ? "Mute" : "Tail"; this.held += dt; }
  }
  /** The trick so far, or "". */
  get name() {
    const n = Math.abs(this.spin.count), k = Math.abs(this.flip.count), front = this.flip.at > 0, out: string[] = [];
    if (k > 1) out.push(`${k}x`);
    if (this.off && n) out.push(k ? (front ? "Misty" : "Rodeo") : "Cork"); else if (k && n) out.push(front ? "Cork" : "Rodeo"); else if (k) out.push(front ? "Frontflip" : "Backflip");
    if (n) out.push(`${n * 180}`);
    if (this.tapped) out.push("Tree tap");
    if (this.tweaked) out.push("Shifty");
    if (this.held >= 0.25) out.push(`${this.grab} grab`);
    return out.length ? (this.switched ? "Switch " : "") + out.join(" ") : "";
  }
  /** `slip`: body yaw minus travel. `drop`: impact, 0 to 1. */
  land(slip = 0, drop = 0): Landing {
    const name = this.name, n = Math.abs(this.spin.count), k = Math.abs(this.flip.count);
    const miss = Math.max(Math.abs(wrapAngle(2 * (this.spin.at + slip))) / 2, Math.abs(wrapAngle(this.flip.at)), Math.abs(this.dip), Math.abs(this.shifty) * .75);
    if (miss > CRASH) { this.bail(); return { kind: "air", quality: "crash", name, points: 0, combo: 0 }; }
    const clean = miss < CLEAN && !this.grabbing && drop < 0.72;
    let score: Landing = { kind: "air", quality: clean ? "clean" : "crooked", name, points: 0, combo: 0 };
    if (name) {
      const base = (this.tapped ? 180 : 0) + (this.tweaked ? 80 : 0) + n * (80 + 20 * n) + k * (260 + 60 * k) + (this.off && n ? 140 : 0) + (this.held >= 0.25 ? Math.min(this.held, 2) * 150 : 0);
      score = this.credit("air", name, base, clean);
    } else if (!clean) this.combo = 0;
    if (n % 2) this.switched = !this.switched;
    this.spin.at -= this.spin.count * PI; this.settle();
    return score;
  }
  private credit(kind: Landing["kind"], name: string, base: number, clean: boolean): Landing {
    const stale = 0.6 ** this.recent.filter(r => r === name).length;
    const points = Math.round(base * stale * (this.switched ? 1.2 : 1) * (clean ? 1 + 0.2 * Math.min(this.combo, 5) : 0.5));
    this.total += points; this.recent = [...this.recent, name].slice(-6);
    this.combo = clean ? this.combo + 1 : 0; this.timer = CHAIN;
    return { kind, quality: clean ? "clean" : "crooked", name, points, combo: this.combo };
  }
  slide(name: string, metres: number) {
    return this.credit("rail", name, Math.min(20, metres) * 18, true);
  }
  balance(dir: number, dt: number): Landing | null {
    const previous = this.press, held = this.pressTime;
    if (dir && dir === previous) this.pressTime += dt;
    else { this.press = dir; this.pressTime = 0; }
    return dir !== previous && held > .4 ? this.credit("press", previous < 0 ? "Tail press" : "Nose press", 80 * clamp(held, .4, 2), true) : null;
  }
  /** Any fall. Banked points stay. */
  bail() { this.spin.at = wrapAngle(this.spin.at + (this.switched ? PI : 0)); this.switched = false; this.combo = 0; this.settle(); }
  private settle() {
    this.flip.at = wrapAngle(this.flip.at); this.spin.goal = this.flip.goal = 0;
    this.held = this.pressTime = this.press = 0;
    this.off = this.grabbing = this.tweaked = this.tapped = false;
  }
  ground(dt: number) {
    const k = Math.exp(-12 * dt); this.spin.at *= k; this.flip.at *= k; this.dip *= k; this.shifty *= k;
    if (this.combo && (this.timer -= dt) <= 0) { this.combo = 0; this.recent = []; }
  }
  /** Euler "XYZ", applied after the travel rotation. */
  get pose() { return { x: -this.flip.at, y: this.shifty * .85 - this.spin.at - (this.switched ? PI : 0), z: -this.dip * 1.1 }; }
}
