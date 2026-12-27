import type { Input, Sled } from "./sim";
import { STEP, type Track } from "./track";
import { clamp, smooth, wrapAngle } from "./util";

/** The least steer that still holds a drift. */
export const SKID = 0.15;
export interface Lane { /** Metres right of the middle at a sample of the trail. */ offsetAt(sample: number): number; /** Radians a second at full steer. */ turnRate: number; /** Hands off means straight down the middle of the lane. */ held: boolean }
/** How far ahead assist looks on a loop, in metres. */
export const lookahead = (v: number) => 12 + 0.49 * v;
/** Steer assist for new riders: the steer that keeps this sled on the trail. It is the rider's own unless the sled is on the snow, riding forward, and near an edge or about to cross one. */
export function steerClear(s: Sled, t: Track, { steer, drift }: Input, lane?: Lane): number {
  const v = Math.hypot(s.vx, s.vz), at = Math.round(s.along / STEP);
  if (!s.grounded || s.dead > 0 || s.buried || s.vx * Math.sin(s.yaw) - s.vz * Math.cos(s.yaw) < 5 || s.vx * t.tx[at] + s.vz * t.tz[at] < 0.24 * v) return steer;
  const far = t.open ? 6 + 0.46 * v : lookahead(v), next = at + Math.round(far / STEP), look = t.open ? Math.min(t.n - 1, next) : next % t.n, offset = lane?.offsetAt(look) ?? 0;
  const dx = t.x[look] - t.tz[look] * offset - s.x, dz = t.z[look] + t.tx[look] * offset - s.z, time = far / v, ahead = (dx - s.vx * time) * t.tz[look] - (dz - s.vz * time) * t.tx[look], side = s.side - (lane?.offsetAt(at) ?? 0);
  const margin = t.open ? Math.max(1.1, t.half[look] * 0.87) : t.half[look];
  const soon = smooth(margin * 0.48, margin * 1.12, Math.abs(ahead)), now = smooth(margin * 0.72, margin + 1.6, Math.abs(side)), threat = lane?.held && Math.abs(steer) < SKID ? 1 : Math.max(soon, now);
  if (threat === 0) return steer;
  const aim = clamp(lane ? pursue(s, dx, dz, v, far) / lane.turnRate : aimAt(s, dx, dz, !!t.open), -1, 1), inward = -Math.sign(now > soon ? side : ahead);
  if (steer * inward > Math.max(0, aim * inward)) return steer;
  const out = steer + threat * (aim - steer);
  return drift && Math.abs(steer) > SKID && Math.abs(out) <= SKID ? (out < 0 ? -1 : 1) * (SKID + 0.01) : out;
}
function aimAt(s: Sled, dx: number, dz: number, open: boolean) {
  const slide = clamp(wrapAngle(s.yaw - Math.atan2(s.vx, -s.vz)), -0.38, 0.38), off = wrapAngle(Math.atan2(dx, -dz) - s.yaw - s.turn * (open ? 0.055 : 0.13));
  return (off + slide * (open ? 0.48 : 0.23)) * (open ? 4 : 3);
}
/** Seconds from the bars to the way the sled moves. */
const LAG = 0.2;
/** The turn, in radians a second, of the arc through a point `far` metres on, from where the nose will be once the sled answers. It settles at any speed. */
function pursue(s: Sled, dx: number, dz: number, v: number, far: number) {
  return (2 * v * Math.sin(clamp(wrapAngle(Math.atan2(dx, -dz) - s.yaw - s.turn * LAG), -1.5, 1.5))) / far;
}
