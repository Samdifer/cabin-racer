import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { layRings, middle, through } from "../src/course";
import { DT, idle, type Input, makeSled, Sim } from "../src/sim";
import { VALLEY } from "../src/valley";
import { around } from "../src/spots";
import { buildWorld, edge, height } from "../src/world";

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/valley.bin`).arrayBuffer())), w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, VALLEY), course = layRings(w), { rings, long } = course;
test("the rings go round the valley, a fair flight apart, with room to fly through every one", () => {
  const spacing = rings.slice(1).map((r,k)=>r.at-rings[k].at);
  expect(Math.max(...spacing)).toBeGreaterThan(2.5*Math.min(...spacing));
  expect(new Set(rings.map(r=>r.r)).size).toBeGreaterThan(4);
  expect(rings.some(r=>r.y-height(w,r.x,r.z)<15)).toBe(true);
  const bad: string[] = []; expect(rings.length).toBeGreaterThan(30); expect(long).toBeGreaterThan(10000); expect(rings.at(-1)?.kind).toBe("finish"); expect(new Set(rings.map(r => r.kind)).size).toBe(4);
  rings.forEach((r, k) => {
    const b = rings[k + 1]; if (edge(w, r.x, r.z).past > -100) bad.push(`${k} outside`);
    for (const t of [-40, -20, 0]) { const m = [-1, 0, 1].map(s => ({ x: r.x - r.nz * s * 20 * +(r.kind === "swing"), z: r.z + r.nx * s * 20 * +(r.kind === "swing") })); for (const q of m) { const x = q.x + r.nx * t, z = q.z + r.nz * t, y = r.y + r.ny * t - 6; if (y < height(w, x, z)) bad.push(`${k} in the ground at ${t}`); for (const i of around(w, x, z, 9)) if (w.trees.y[i] + w.trees.size[i] * 12 > y) { bad.push(`${k} in a tree at ${t}`); break; } } }
    if (!b) return; const d = Math.hypot(b.x - r.x, b.y - r.y, b.z - r.z); if (d < 175 || d > 660) bad.push(`${k} is ${d | 0} m from the next`); if (Math.abs(b.y - r.y) / d > 0.6) bad.push(`${k} too steep ${(b.y - r.y) / d}`); if (r.nx * b.nx + r.nz * b.nz < 0.5) bad.push(`${k} too sharp`);
  });
  expect(bad).toEqual([]);
});
test("through the middle counts, beside it is a miss, and far away or backwards is neither", () => {
  const r = rings.find(q => q.kind === "swing")!, m = middle(r, 5), go = (off: number, way = 1) => through(r, { x: m.x - r.nx * way - r.nz * off, y: m.y - r.ny * way, z: m.z - r.nz * way + r.nx * off }, { x: m.x + r.nx * way - r.nz * off, y: m.y + r.ny * way, z: m.z + r.nz * way + r.nx * off }, 5);
  expect([go(0), go(r.r - 1), go(40), go(400), go(0, -1)]).toEqual(["in", "in", "missed", null, null]);
});
const race = (n: number, human = false) => { const sim = new Sim(w), sleds = Array.from({ length: n }, (_, i) => makeSled(i, { name: `R${i}`, human: human && i === 0 ? 0 : -1, skill: 0.96, lane: ((i % 3) - 1) * 5 })); sim.startRace(sleds, 1, course); return { sim, sleds }; };
test("the rivals fly the whole round, nearly always through the middle, and hardly ever into anything", () => {
  const { sim, sleds } = race(6), seen: Record<string, number> = {}, where: string[] = []; for (let t = 0; t < 400 / DT && sleds.some(s => !s.done); t++) { sim.step([]); for (const e of sim.events.splice(0)) { seen[e.name] = (seen[e.name] ?? 0) + 1; if (e.name === "wreck" || e.name === "missed") where.push(`${e.name} ${e.sled.ring}`); } }
  console.log(seen, where.join(", "), sleds.map(s => `${s.done.toFixed(0)}s missed ${s.missed} place ${s.place}`).join(" | ")); for (const s of sleds) { expect(s.done).toBeGreaterThan(150); expect(s.done).toBeLessThan(300); expect(s.missed).toBeLessThan(4); } expect(seen.wreck ?? 0).toBeLessThan(6);
}, 60000);
test("at Go you are in the air, a missed ring costs your boost and your speed, and a crash puts you back at the last ring", () => {
  const { sim, sleds: [s] } = race(1, true), go = (i: Partial<Input>, t: number) => { for (let k = 0; k < t / DT; k++) sim.step([{ ...idle(), ...i }]); }; go({}, 6.3); expect(s.flight).toBeNull(); go({ throttle: 1 }, 1.5); expect(s.flight).not.toBeNull(); expect(s.y).toBeGreaterThan(height(w, s.x, s.z) + 4);
  const at = (k: number, off: number) => { const r = rings[k]; s.ring = k; s.x = r.x - r.nx * 30 - r.nz * off; s.y = r.y - r.ny * 30; s.z = r.z - r.nz * 30 + r.nx * off; s.yaw = Math.atan2(r.nx, -r.nz); s.flight!.pitch = Math.asin(r.ny); s.flight!.v = 60; s.charge = 0.5; s.snowed = -9; };
  at(3, 0); go({ throttle: 1 }, 0.8); expect(s.ring).toBe(4); expect(s.charge).toBeGreaterThan(0.6); expect(s.pad).toBeGreaterThan(0); go({ throttle: 1 }, 1); expect(s.flight!.v).toBeGreaterThan(70);
  at(14, 60); go({ throttle: 1 }, 0.8); expect(s.ring).toBe(15); expect(s.missed).toBe(1); expect(s.charge).toBeLessThan(0.05); go({ throttle: 1 }, 1.5); expect(s.flight!.v).toBeLessThan(55); sim.wreck(s); s.safe = 0; sim.wreck(s); expect(s.dead).toBeGreaterThan(0); s.flight = null; go({ throttle: 1 }, 2.2); const r = rings[14]; expect(s.flight).not.toBeNull(); expect(Math.hypot(s.x - r.x, s.y - r.y, s.z - r.z)).toBeLessThan(50); expect(s.ring).toBe(15);
  at(rings.length - 1, 0); go({ throttle: 1 }, 0.8); expect(s.done).toBeGreaterThan(0); expect(sim.phase).toBe("over");
});
