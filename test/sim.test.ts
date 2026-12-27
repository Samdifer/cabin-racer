import { expect, test, setDefaultTimeout } from "bun:test";
import { gunzipSync } from "bun";
import { LEVELS } from "../src/levels";
import { Wildlife, type Mover } from "../src/wildlife";
import { buildWorld, CELL, HALF, height, ICE, kindAt, N, TRACK, type World } from "../src/world";
import { DT, idle, makeSled, Sim, speedOf } from "../src/sim";
import { park } from "../src/park";
import { STEP } from "../src/track";
/** Whole races, run while fifteen other files run theirs. */
setDefaultTimeout(20000);

const worlds: World[] = []; for (const L of LEVELS) { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${L.survey}.bin`).arrayBuffer())); worlds.push(buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L)); }
const w = worlds[0], each = worlds.map(v => [v.level.id, v] as const), field = () => Array.from({ length: 8 }, (_, i) => makeSled(i, { skill: 0.94 + i * 0.01, lane: (i % 3) * 3 - 3 })), movers = (s: Sim): Mover[] => s.sleds.filter(q => q.dead <= 0);

test("the land matches the survey: lake flat, cabin above it, ridge and hill higher", () => {
  expect(height(w, 300, -600)).toBe(0); expect(kindAt(w, 500, -700)).toBe(ICE);
  expect(w.cabinY).toBeGreaterThan(40); expect(height(w, -900, 700)).toBeGreaterThan(w.cabinY);
  let bad = 0; for (const v of w.h) if (!Number.isFinite(v) || v < -1) bad++; expect(bad).toBe(0);
});
test.each(each)("%s: the loop stays within half a mile, closes, and never doubles back on itself", (_, w) => {
  const t = w.track; console.log("loop", Math.round(t.length), "m; trees", w.trees.n);
  let tight = 1e9; for (let i = 0; i < t.n; i++) { expect(Math.hypot(t.x[i], t.z[i])).toBeLessThan(805); tight = Math.min(tight, 1 / Math.max(1e-6, Math.abs(t.curve[i]))); }
  console.log("tightest radius", Math.round(tight)); expect(tight).toBeGreaterThan(34);
  for (let i = 0; i < t.n; i += 5) for (let j = i + 60; j < t.n; j += 5) if (i + t.n - j > 60) expect(Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j])).toBeGreaterThan(t.half[i] + t.half[j] + 6);
});
test.each(each)("%s: nothing solid stands on the trail", (_, w) => {
  const t = w.track, s = new Sim(w); s.solids.push(...park(w).solids);
  for (let i = 0; i < t.n; i++) for (const c of s.solids) expect(Math.hypot(t.x[i] - c.x, t.z[i] - c.z)).toBeGreaterThan(c.r + t.half[i]);
  for (let k = 0; k < w.trees.n; k++) expect(w.kind[Math.floor((w.trees.z[k] + HALF) / CELL) * N + Math.floor((w.trees.x[k] + HALF) / CELL)] & 127).not.toBe(TRACK);
});
test.each(each)("%s: eight sleds finish a two lap race among the animals under their own steam", (_, w) => {
  const s = new Sim(w), wild = new Wildlife(w, () => {}); s.hazards = wild.hazards; s.solids.push(...wild.solids); s.startRace(field(), 2);
  const count: Record<string, number> = {}; let top = 0, air = 0;
  for (let k = 0; k < 280 / DT && s.sleds.some(q => !q.done); k++) { if (k % 2 === 0) wild.update(DT * 2, movers(s)); s.step([]); for (const e of s.events) count[e.name] = (count[e.name] ?? 0) + 1; s.events.length = 0; for (const q of s.sleds) { top = Math.max(top, speedOf(q)); air = Math.max(air, q.air); } }
  console.log("best laps", s.sleds.map(q => q.best.toFixed(1)).join(" "), "top", top.toFixed(0), "m/s, longest air", air.toFixed(2), count);
  expect(s.sleds.filter(q => q.done).length).toBe(8);
  for (const q of s.sleds) { expect(Number.isFinite(q.x + q.y + q.z)).toBe(true); expect(q.best).toBeGreaterThan(45); expect(q.best).toBeLessThan(130); }
});
test("boost is safe, overdrive burns the engine, snow cools and ice does not", () => {
  const s = new Sim(w), p = makeSled(0, { human: 0, charge: 1 }); s.startRide([p]); s.place(p, 200, 0); p.safe = 0;
  const run = (sec: number, boost: boolean) => { let dead = false; for (let k = 0; k < sec / DT; k++) { const a = s.autopilot(p); s.step([{ ...a, drift: false, boost }]); dead ||= p.dead > 0; } return dead; };
  expect(run(3.5, true)).toBe(false); expect(p.charge).toBeLessThan(0.2); run(0.05, false); p.charge = 0; expect(run(6, true)).toBe(true);
  const cool = (x: number, z: number) => { s.put(p, x, z, 0); p.heat = 0.6; for (let k = 0; k < 120; k++) s.step([idle()]); return 0.6 - p.heat; };
  p.dead = 0; p.heat = 0; const ice = cool(300, -620); expect(cool(150, 420)).toBeGreaterThan(ice * 3);
});
test("cutting across the lake does not count as a lap", () => {
  const s = new Sim(w), p = makeSled(0, { human: 0 }); s.startRace([p], 1); s.phase = "run"; p.x = 300; p.z = 640; for (let k = 0; k < 240; k++) s.step([idle()]);
  expect(p.lost).toBe(true); expect(p.laps).toBeLessThan(1); s.recover(p); expect(Math.abs(p.side)).toBeLessThan(7);
});
test("a full spin in the air pays out, landing half way round costs speed", () => {
  const s = new Sim(w), p = makeSled(0, { human: 0, charge: 0 }); s.startRide([p]); s.put(p, 300, -620, 0); p.y = 30; p.grounded = false; p.vz = -50; const names: string[] = [];
  for (let k = 0; k < 3 / DT; k++) { s.step([{ ...idle(), throttle: 1, drift: p.air < 0.6, steer: p.air < 0.6 ? 1 : 0 }]); names.push(...s.events.map(e => e.name)); s.events.length = 0; }
  expect(names).toContain("trick"); expect(names).toContain("land"); expect(p.charge).toBeGreaterThan(0.25); expect(STEP).toBe(1.6);
});
test("moose cross and stand their ground, antelope run and come home, a skier turns to bricks and back", () => {
  let across = 0, off = 0; const v = worlds[1], a = new Wildlife(v, () => {}), t = v.track; for (let k = 0; k < 90 * 30; k++) { a.update(1 / 30, []); across += Number(a.hazards.length > 0); off += Number(a.hazards.length === 0); } expect(across).toBeGreaterThan(200); expect(off).toBeGreaterThan(200);
  let still = false; for (let k = 0; k < 60 * 30 && !still; k++) { a.update(1 / 30, []); const h = a.hazards.find(q => Math.abs(q.side) < 5); if (!h) continue; const i = Math.round(h.along / STEP), back = (i - 25 + t.n) % t.n, m: Mover = { x: t.x[back], z: t.z[back], vx: 0, vz: 0, human: 0 }, near = a.hard.find(c => Math.hypot(c.x - t.x[i], c.z - t.z[i]) < 12)!, x = near.x; for (let q = 0; q < 240; q++) a.update(1 / 30, [m]); still = near.x === x; expect(still).toBe(true); expect(a.sights.length).toBeGreaterThan(0); } expect(still).toBe(true);
  const home = a.dots().filter(d => d.color === "#e0a457")[0], from = () => { const h = a.dots().filter(d => d.color === "#e0a457")[0]; return Math.hypot(h.x - home.x, h.z - home.z); }, m: Mover = { x: home.x - 60, z: home.z, vx: 25, vz: 0, human: 0 }; let far = 0; for (let k = 0; k < 8 * 30; k++) { m.x += 25 / 30; a.update(1 / 30, [m]); far = Math.max(far, from()); } expect(far).toBeGreaterThan(40); for (let k = 0; k < 60 * 30; k++) a.update(1 / 30, []); expect(from()).toBeLessThan(12);
  let burst = 0; const b = new Wildlife(worlds[3], () => { burst++; }), skier = b.solids.find(c => c.soft)!, hit = makeSled(0, { human: 0 }); skier.soft!(hit); skier.soft!(hit); expect(burst).toBe(1); expect(skier.r).toBeLessThan(0); for (let k = 0; k < 7 * 30; k++) b.update(1 / 30, []); expect(skier.r).toBe(1);
});
test("alone in a free ride the boost is quicker, runs out and fills up again", () => {
  const go = (boost: boolean, seconds: number) => { const s = new Sim(w), a = makeSled(0, { human: 0 }); s.startRide([a]); s.place(a, 300, 0); a.charge = 1; let top = 0; for (let t = 0; t < seconds; t += DT) { s.step([{ ...idle(), throttle: 1, boost }]); top = Math.max(top, speedOf(a)); } return { s, a, top }; };
  const plain = go(false, 2.5), fast = go(true, 2.5); console.log("top", plain.top.toFixed(1), fast.top.toFixed(1)); expect(fast.top).toBeGreaterThan(plain.top + 3); expect(fast.a.charge).toBeLessThan(0.3);
  const before = fast.a.charge; for (let t = 0; t < 8; t += DT) fast.s.step([idle()]); expect(fast.a.charge).toBeGreaterThan(before + 0.3);
});
