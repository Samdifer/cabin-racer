import type { Vector3 } from "three";
import type { House } from "./world";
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

export type ViewBox = Pick<House, "x" | "y" | "z" | "yaw" | "w" | "d" | "home"> & { halfHeight?: number; open?: () => boolean };
export function toHouse(h: ViewBox, from: Vector3, dir: Vector3) {
  const c = Math.cos(h.yaw), s = Math.sin(h.yaw), x = from.x - h.x, z = from.z - h.z; let enter = -Infinity, leave = Infinity;
  for (const [p, d, half] of [[x * c - z * s, dir.x * c - dir.z * s, h.w / 2], [x * s + z * c, dir.x * s + dir.z * c, h.d / 2], [from.y - h.y, dir.y, h.halfHeight ?? (h.home ? h.home.eave + h.home.rise + 0.65 : 10.6)]]) {
    const gap = Math.abs(p) - half, r = half + (gap > 0 ? Math.min(0.5, gap / 2) : 0.5);
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= r) return Infinity; continue; }
    enter = Math.max(enter, -p / d - r / Math.abs(d)); leave = Math.min(leave, -p / d + r / Math.abs(d));
  }
  return enter > 0 && enter <= leave ? enter : Infinity;
}
