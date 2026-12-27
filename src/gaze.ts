import { clamp, damp, wrapAngle } from "./util";
/** Looking around with the right stick: how far the camera is turned away from straight ahead, and tilted up (above 0) or down. Let go and it stays while you stand still; once you move it swings back to the trail. */
export class Gaze {
  yaw = 0; pitch = 0; private rest = 0;
  clear() { this.yaw = this.pitch = 0; }
  turn(x: number, y: number, speed: number, dt: number) {
    if (x || y) { this.rest = 0; this.yaw = wrapAngle(this.yaw + x * 3 * dt); this.pitch = clamp(this.pitch + y * 1.7 * dt, -0.8, 0.7); return; }
    this.rest += dt; if (speed < 2 || this.rest < 0.35) return; const k = damp(4, dt); this.yaw -= this.yaw * k; this.pitch -= this.pitch * k;
  }
}
/** Tilt a point `ahead` of and `up` from what the camera circles. */
export const tilt = (ahead: number, up: number, pitch: number): [number, number] => { const c = Math.cos(pitch), s = Math.sin(pitch); return [ahead * c - up * s, ahead * s + up * c]; };
export const AHEAD = { yaw: 0, pitch: 0 };
