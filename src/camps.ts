import { type IceCamp, iceCamp } from "./icefishers";
import type { Circle, Sled } from "./sim";
import { ICE, kindAt, type World } from "./world";
import { isStunt } from "./stunts";
export interface Placed { camp: IceCamp; x: number; z: number; yaw: number; toLocal(x: number, z: number): [number, number]; toWorld(x: number, z: number): [number, number] }
/** Whether an angler has a word for whoever rides past: one time in five, decided once for everybody who comes by within four seconds. */
export function oneInFive(camp: { rolledAt?: number }, now: number) { if (now - (camp.rolledAt ?? -Infinity) < 4) return false; camp.rolledAt = now; return Math.random() < 0.2; }
/** Fishing camps on the real lake: a big one the racers roar past and small ones farther out. Never on the trail. */
export function placeCamps(w: World): Placed[] {
  const t = w.track, clear = (x: number, z: number, r: number) => { for (let a = 0; a < 12; a++) for (const k of [0.5, 1]) if (kindAt(w, x + Math.cos(a * 0.524) * r * k, z + Math.sin(a * 0.524) * r * k) !== ICE) return false; for (let i = 0; i < t.n; i += 3) if (Math.hypot(t.x[i] - x, t.z[i] - z) < r + t.half[i] + 3) return false; return true; };
  const out: Placed[] = [], add = (seed: number, size: "small" | "large", x: number, z: number, yaw: number) => { const camp = iceCamp(seed, size), c = Math.cos(yaw), s = Math.sin(yaw); camp.group.position.set(x, 0, z); camp.group.rotation.y = yaw; out.push({ camp, x, z, yaw, toLocal: (a, b) => [(a - x) * c - (b - z) * s, (a - x) * s + (b - z) * c], toWorld: (a, b) => [x + a * c + b * s, z - a * s + b * c] }); };
  const wet = Array.from({ length: t.n }, (_, i) => i).filter(i => w.wet[i]), mid = wet[Math.floor(wet.length / 2)] ?? 0;
  const beside = (from: number, gap: number, r: number, seed: number, size: "small" | "large") => { for (let k = 0; k < wet.length; k += 5) for (const i of [from + k, from - k]) { const j = ((i % t.n) + t.n) % t.n; if (!w.wet[j]) continue; for (const s of [1, -1]) { const d = s * (t.half[j] + r + gap), x = t.x[j] - t.tz[j] * d, z = t.z[j] + t.tx[j] * d; if (clear(x, z, r) && out.every(o => Math.hypot(o.x - x, o.z - z) > 130)) { add(seed, size, x, z, Math.atan2(-t.tz[j], t.tx[j])); return; } } } };
  if (!isStunt(w.level.id)) { beside(mid, 4, 34, 1, "large"); beside(wet[Math.floor(wet.length * 0.2)] ?? 0, 5, 14, 2, "small"); beside(wet[Math.floor(wet.length * 0.85)] ?? 0, 5, 14, 3, "small"); }
  for (const [x, z] of [[-200, -700], [420, -760], [-420, -560], [150, -820]]) if (out.length < 5 && clear(x, z, 14) && out.every(o => Math.hypot(o.x - x, o.z - z) > 130)) add(10 + out.length, "small", x, z, x);
  return out;
}
/** Physics circles that follow the camp's moving colliders. Hitting one bursts it into bricks and it rebuilds itself later. */
export function campSolids(list: Placed[], burst: (s: Sled, x: number, z: number, colors: number[], kind: "hut" | "fisher" | "prop") => void) {
  const pairs = list.flatMap(p => p.camp.colliders.map((c, i) => ({ p, c, solid: { x: 0, z: 0, r: 0, soft: (s: Sled) => { if (c.r <= 0) return; const colors = p.camp.smash(i); if (!colors.length) return; const k = c.kind === "hut" ? 0.68 : c.kind === "prop" ? 0.86 : 0.94; s.vx *= k; s.vz *= k; burst(s, solidAt(p, c.x, c.z)[0], solidAt(p, c.x, c.z)[1], colors, c.kind); } } as Circle })));
  const solidAt = (p: Placed, x: number, z: number) => p.toWorld(x, z);
  return { solids: pairs.map(q => q.solid), huts: pairs.filter(q => q.c.kind === "hut").map(q => q.solid), sync() { for (const { p, c, solid } of pairs) { [solid.x, solid.z] = p.toWorld(c.x, c.z); solid.r = c.r > 0 ? c.r : -9; } } };
}
