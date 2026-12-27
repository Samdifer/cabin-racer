import * as THREE from "three";
import { shared } from "./light";
import { airspeed, MPH, type Sled, speedOf } from "./sim";
import { open } from "./stunts";
import { STEP } from "./track";
import { clamp, hash2, smooth } from "./util";
import { height, type World } from "./world";

export const WEATHER = { fair: "Fair", storm: "Now and then a storm", blizzard: "Blizzard all the way" };
export type Weather = keyof typeof WEATHER;
/** Seconds of weather that get at most one storm. */
const SPELL = 360;
/** How hard it blows, 0 to 1, `t` seconds after the start. Under "storm" about every other six minutes brings one, at any moment, 20 to 65 seconds long and seldom equally hard. `seed` is the ride's own luck. */
export function gale(kind: Weather, t: number, seed = 0) {
  if (kind === "fair") return 0; if (kind === "blizzard") return smooth(1, 7, t);
  const n = Math.floor(t / SPELL), luck = (k: number) => hash2(seed + k * 7919, n); if (luck(0) > 0.5) return 0;
  const long = 20 + 45 * luck(1), from = 40 + (SPELL - 60 - long) * luck(2), k = t - n * SPELL - from; return (0.55 + 0.45 * luck(3)) * smooth(0, 9, k) * (1 - smooth(long, long + 12, k));
}
/** No bird is heard in a blizzard, or once anybody goes over 150 mph: at a groomer's levers, on foot, skis or a mount, or on the sled under them, never one they left parked. */
export const birdsMuted = (kind: Weather, wind: number, riders: readonly { walker: { onFoot: boolean; speed: number }; sled: Sled }[], groomer: { driver: number | null; speed: number }) =>
  kind === "blizzard" || wind > 0 || riders.some(({ walker: w, sled }, i) => (groomer.driver === i ? Math.abs(groomer.speed) : w.onFoot ? w.speed : airspeed(sled)) > 150 / MPH);
/** Extra fast is in your face: 1 is a boost, 2 is overdrive. */
export const blast = (mode: number) => (mode === 2 ? 1.4 : mode === 1 ? 0.75 : 0);
/** How fast snow lands on a rider's screen, in screens a second: boosting, deep snow, sliding, somebody's plume ahead, wind and an avalanche's cloud. Clear ice and a groomed trail throw nothing. */
export function spray(s: Sled, others: Sled[], wind: number, cloud: number) {
  const v = speedOf(s), run = clamp(v / 45, 0, 1.2); let k = wind * (0.05 + 0.13 * run) + cloud * 0.9; if (s.dead > 0) return k;
  if (s.grounded && v > 8) { if (s.surface === "snow") k += 0.75 * run; if (s.surface !== "ice") k += 0.5 * clamp(s.slip, 0, 1) * run; }
  k += blast(s.mode); const fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  for (const o of others) { if (o === s || o.dead > 0 || !o.grounded || o.surface === "ice" || speedOf(o) < 12) continue; const dx = o.x - s.x, dz = o.z - s.z, ahead = dx * fx + dz * fz, off = Math.abs(dx * fz - dz * fx); if (ahead > 2 && ahead < 25 && off < 3.5) k += (o.surface === "snow" ? 1 : 0.55) * (1 - ahead / 25); }
  return k;
}
/** The snow on the screen a moment later: it builds up towards full and slides off in about two seconds. */
export const soak = (now: number, rate: number, dt: number) => clamp(now + (rate * (1 - now) - 0.5 * now - (rate > 0 ? 0 : 0.06)) * dt, 0, 1);

/** Two glowing ropes along the trail, blue on the left and amber on the right, with pulses running the way you should go. They are the last thing a storm hides. */
export class Outline {
  readonly mesh: THREE.Mesh; private at: { x: number; z: number; y: number }[] = []; private power = { value: 0 };
  constructor(private w: World) {
    const t = w.track, info: number[] = [], idx: number[] = [], n = Math.floor(t.n / 2);
    for (const s of [-1, 1]) for (let q = 0; q <= n; q++) { const i = q === n ? 0 : q * 2, off = s * (t.half[i] + 0.75), bank = w.bank[i], o = this.at.length * 2; this.at.push({ x: t.x[i] - t.tz[i] * off, z: t.z[i] + t.tx[i] * off, y: t.y[i] - off * bank + 0.42 }); info.push(0, q * 2 * STEP, s, 1, q * 2 * STEP, s); if (q < n && !open(w.cast, i) && !open(w.cast, (i + 2) % t.n)) idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.at.length * 6), 3)); g.setAttribute("info", new THREE.Float32BufferAttribute(info, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { clock: shared.clock, power: this.power },
      vertexShader: "attribute vec3 info; varying vec2 v; void main(){ v = info.yz; vec3 p = position; p.y += info.x*(.16+distance(p,cameraPosition)*.0042); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }",
      fragmentShader: "uniform float clock, power; varying vec2 v; void main(){ float run = fract(v.x/38.4-clock*1.5); vec3 c = v.y<0. ? vec3(.12,.85,1.) : vec3(1.,.50,.06); gl_FragColor = vec4(c*power*(1.+2.2*pow(run,7.)),1.); }" }));
    this.mesh.frustumCulled = false; this.seat(); this.light(0);
  }
  /** Lay the ropes on the ground as it is now; an avalanche lifts them. */
  seat() { const a = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute; this.at.forEach(({ x, z, y }, k) => { const top = Math.max(y, height(this.w, x, z) + 0.1); a.setXYZ(k * 2, x, top, z); a.setXYZ(k * 2 + 1, x, top, z); }); a.needsUpdate = true; }
  light(power: number) { this.power.value = power; this.mesh.visible = power > 0.02; }
}
