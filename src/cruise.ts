import type { Course } from "./course";
import { STEP, type Track } from "./track";
import { wrapAngle } from "./util";
import { ICE, kindAt, type World } from "./world";

export const SNOW_BRAKING_MPS2 = 25, AIR_BRAKING_MPS2 = 30, AIR_TURN_RADPS = 0.95;
const FREE_MPS = 400, JUMP_MPS = 80, RUNOUT_MPS = 12;
const LOOP_TURN_RADPS = 0.72, OPEN_TURN_RADPS = 0.66, SNOW_GRIP_MPS2 = 58, ICE_GRIP_MPS2 = 40;
const CREST_SAMPLES = 16, CREST_MIN_MPS = 60, CREST_FALL_MPS2 = 25, DESCENT_MPS = 27;
const AIR_TURN_LAG_S = 0.3;

function crestSpeed(t: Track, i: number) {
  const heightAt = (j: number) => t.y[t.open ? Math.max(0, Math.min(t.n - 1, j)) : (j + t.n) % t.n];
  const span = CREST_SAMPLES * STEP, before = heightAt(i - CREST_SAMPLES), after = heightAt(i + CREST_SAMPLES);
  const curvature = (2 * t.y[i] - before - after) / span ** 2, descent = (before - after) / (2 * span);
  const fallSpeed = Math.sqrt(CREST_FALL_MPS2 / Math.max(1e-6, curvature)), descentSpeed = DESCENT_MPS / Math.max(1e-6, descent);
  return Math.max(CREST_MIN_MPS, Math.min(fallSpeed, descentSpeed));
}

/** How fast a 500 mph sled may pass each sample of the trail and still make everything after it. */
export function cruise(w: World): Float32Array {
  const t = w.track, max = new Float32Array(t.n);
  for (let i = 0; i < t.n; i++) {
    const curve = Math.max(1e-6, Math.abs(t.curve[i])), ice = kindAt(w, t.x[i], t.z[i]) === ICE;
    const turnSpeed = (t.open ? OPEN_TURN_RADPS : LOOP_TURN_RADPS) / curve, gripSpeed = Math.sqrt((ice ? ICE_GRIP_MPS2 : SNOW_GRIP_MPS2) / curve);
    max[i] = Math.min(FREE_MPS, turnSpeed, gripSpeed);
  }
  for (const j of t.jumps) for (let k = -2; k <= 2; k++) { const i = (j + k + t.n) % t.n; max[i] = Math.min(max[i], JUMP_MPS); }
  const jumped = (i: number) => w.cast?.leaps.some(l => i * STEP > l.back && i * STEP < l.land) || t.jumps.some(j => Math.abs(i - j) < 2 * CREST_SAMPLES);
  if (t.open) max.fill(RUNOUT_MPS, t.gates[t.gates.length - 1]);
  const brakingPerSample = 2 * SNOW_BRAKING_MPS2 * STEP;
  for (let k = (t.open ? 1 : 2) * t.n - 2; k >= 0; k--) {
    const i = k % t.n, next = max[(i + 1) % t.n];
    max[i] = Math.min(max[i], Math.sqrt(next * next + brakingPerSample));
    if (!jumped(i)) max[i] = Math.min(max[i], crestSpeed(t, i));
  }
  return max;
}

/** How fast to fly through each ring and still turn for the next, all the way round. */
export function flow({ rings }: Course): Float32Array {
  const max = new Float32Array(rings.length).fill(FREE_MPS);
  for (let k = rings.length - 2; k >= 0; k--) {
    const b = rings[k], c = rings[k + 1], a = rings[k - 1], distance = Math.hypot(c.x - b.x, c.z - b.z);
    const bend = a ? Math.abs(wrapAngle(Math.atan2(c.x - b.x, b.z - c.z) - Math.atan2(b.x - a.x, a.z - b.z))) : 0;
    const turnSpeed = (AIR_TURN_RADPS * distance) / (2 * Math.sin(Math.min(bend, Math.PI / 2)) + AIR_TURN_RADPS * AIR_TURN_LAG_S);
    const brakingSpeed = Math.sqrt(max[k + 1] ** 2 + 2 * AIR_BRAKING_MPS2 * distance);
    max[k] = Math.min(FREE_MPS, turnSpeed, brakingSpeed);
  }
  return max;
}
