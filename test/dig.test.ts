import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import type { Fx } from "../src/fx";
import { Kit } from "../src/kit";
import { LEVELS } from "../src/levels";
import type { Rig } from "../src/rig";
import { DT, idle, type Input, makeSled, Sim, speedOf } from "../src/sim";
import { BRING, dropFor, GONE, HEAVE, HEAVE_ROPED, HOOK, Tom } from "../src/tom";
import { buildWorld } from "../src/world";

const raw = async (f: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${f}.bin`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const w = buildWorld(await raw(LEVELS[0].survey), LEVELS[0]), kit = new Kit(await raw("cabin")), fx = { puff() {}, bricks() {} } as unknown as Fx, rig = { keep() {} } as unknown as Rig;
/** Thrown up at `v` m/s with these controls, starting with the nose `turn` radians off the way it flies. */
function jump(o: { up?: number; turn?: number; human?: number; ice?: boolean; hold?: Partial<Input> }) {
  const s = new Sim(w), a = makeSled(0, { human: o.human ?? 0 }); s.startRide([a]); if (o.ice) s.put(a, 300, -620, 0); else s.place(a, 300, 0); const yaw = a.yaw; a.vx = Math.sin(yaw) * 30; a.vz = -Math.cos(yaw) * 30; a.yaw += o.turn ?? 0; a.vy = o.up ?? 16; a.y += 1; a.grounded = false; a.safe = 0; const names: string[] = [];
  for (let k = 0; k < 8 / DT && !names.includes("land") && !a.buried; k++) { s.step([{ ...idle(), ...(a.air > 0.95 ? o.hold : {}) }]); names.push(...s.events.splice(0).map(e => e.name)); } return a.buried;
}
test("only a bad landing buries a sled, only people, and never on ice", () => {
  expect(jump({})).toBe(false); expect(jump({ turn: 0.8 })).toBe(false); expect(jump({ turn: 1.5 })).toBe(true); expect(jump({ up: 70 })).toBe(true); expect(jump({ hold: { drift: true, brake: 1 } })).toBe(true); expect(jump({ turn: 1.5, human: -1 })).toBe(false); expect(jump({ turn: 1.5, ice: true })).toBe(false);
});
test("a buried sled that is hit and breaks up is not still buried when it comes back", () => { const { s, all: [a] } = hole(); s.dig(a, 0.5); a.safe = 0; s.wreck(a); expect(a.dead).toBeGreaterThan(0); expect(a.buried).toBe(false); expect(a.dug).toBe(0); });
function hole(mode: "race" | "ride" = "ride") { const s = new Sim(w), tom = new Tom(w, kit, s), all = [0, 1].map(i => makeSled(i, { human: i })); if (mode === "race") s.startRace(all, 1); else s.startRide(all); s.phase = "run"; all.forEach((a, i) => { s.place(a, 300, i * 8 - 4); a.surface = "track"; s.bury(a); }); return { s, tom, all }; }
test("pressing gets you out alone, and more than twice as fast with Tom on the rope", () => {
  const { s, all: [a] } = hole(); let n = 0; while (a.buried && n < 99) { s.dig(a, HEAVE); n++; } expect(n).toBeGreaterThan(12); expect(n).toBeLessThan(25); expect(speedOf(a)).toBeGreaterThan(8); expect(a.dug).toBe(0);
  const run = (every: number) => { const { s, tom, all: [a] } = hole("race"), at = [a.x, a.z]; tom.call({ sled: a, rig }); let t = 0; for (; a.buried && t < 30; t += 1 / 60) { tom.update(1 / 60, 1, t, fx); if (every && Math.floor(t / every) !== Math.floor((t - 1 / 60) / every)) s.dig(a, tom.roped(a) ? HEAVE_ROPED : HEAVE); } expect(Math.hypot(a.x - at[0], a.z - at[1])).toBeLessThan(5); expect(a.parked).toBe(false); for (let k = 0; k < (GONE + 0.2) * 60; k++) tom.update(1 / 60, 1, t, fx); expect(tom.busy).toBe(false); expect(tom.sled.parked).toBe(true); return t; };
  const lazy = run(0), quick = run(1 / 6); console.log("out after", lazy.toFixed(1), "s without a press,", quick.toFixed(1), "s with six presses a second"); expect(lazy).toBeGreaterThan(HOOK + 5); expect(lazy).toBeLessThan(14); expect(quick).toBeLessThan(lazy / 2);
});
test("whoever digs free while waiting for Tom is not visited, and an ordinary tow still works", () => {
  const { s, tom, all: [a, b] } = hole(); tom.call({ sled: a, rig }); tom.call({ sled: b, rig }); while (b.buried) s.dig(b, HEAVE); tom.update(1 / 60, 1, 0, fx); expect(tom.helping(b)).toBe(false); expect(tom.helping(a)).toBe(true); expect(b.parked).toBe(false);
  s.dig(a, 1); for (let k = 0; k < 120; k++) tom.update(1 / 60, 1, 0, fx); expect(tom.busy).toBe(false); let freed = 0; tom.onFree = () => freed++; tom.call({ sled: b, rig }); for (let k = 0; k < 240; k++) tom.update(1 / 60, 1, 0, fx); expect(freed).toBe(1); expect(b.parked).toBe(false); expect(Math.abs(b.side)).toBeLessThan(7);
});
test("Tom brings the sled to somebody on foot, leaves it beside them and clear of trees, houses and the cabin, and goes", () => {
  for (const [x, z] of [[300, 200], [-400, 350], [0, 0], [6, 5], [-60, -40]]) {
    const s = new Sim(w), tom = new Tom(w, kit, s), a = makeSled(0, { human: 0 }), to = dropFor(w, x, z); s.startRide([a]); a.parked = true; let there = 0; tom.onBring = () => there++; expect(tom.call({ sled: a, rig, to })).toBe(true);
    for (let k = 0; k < (BRING + 3) * 60; k++) tom.update(1 / 60, 1, 0, fx); expect(there).toBe(1); expect(tom.busy).toBe(false); expect(a.parked).toBe(true); expect(Math.hypot(a.x - x, a.z - z)).toBeLessThan(Math.hypot(x, z) < 22 ? 30 : 4);
    expect(Math.hypot(a.x, a.z)).toBeGreaterThan(20); expect(w.trees.x.every((t, i) => Math.hypot(t - a.x, w.trees.z[i] - a.z) > 1.8)).toBe(true); expect(w.houses.every(h => Math.hypot(h.x - a.x, h.z - a.z) > 9)).toBe(true);
  }
});
test("Tom takes a racing player home from 60 m past the edge, whatever the old 70 m from the middle says", () => {
  for (const [out, lost, home] of [[21, false, false], [59, true, false], [61, false, true]] as const) { const { tom, all: [a] } = hole("race"); a.out = out; a.lost = lost; tom.call({ sled: a, rig }); expect(tom.homing(a)).toBe(home); }
});
test("crashed and out of bounds is one rescue: Tom digs you out, keeps the rope on and takes you to the trail", () => {
  const { s, tom, all: [a] } = hole("race"), t = w.track; s.put(a, t.x[190] - t.tz[190] * 95, t.z[190] + t.tx[190] * 95, a.yaw); a.out = 80; a.surface = "snow"; s.bury(a); expect(a.buried).toBe(true); let hooks = 0, freed = 0, visits = 0, was = false, jump = 0, dug = -1; tom.onHook = () => hooks++; tom.onFree = () => freed++;
  tom.call({ sled: a, rig }); let x = 0, z = 0; for (let k = 0; k < 20 * 60 && (tom.busy || !k); k++) { if (tom.roped(a) && k % 10 === 0) s.dig(a, HEAVE_ROPED); tom.update(1 / 60, 1, k / 60, fx); if (tom.busy && !was) visits++; was = tom.busy; if (!a.buried && dug < 0) dug = k; if (dug >= 0 && !freed) { if (x) jump = Math.max(jump, Math.hypot(tom.sled.x - x, tom.sled.z - z)); x = tom.sled.x; z = tom.sled.z; expect(tom.helping(a)).toBe(true); expect(a.parked).toBe(true); } }
  expect(visits).toBe(1); expect(hooks).toBe(1); expect(freed).toBe(1); expect(jump).toBeLessThan(1); expect(a.parked).toBe(false); expect(a.buried).toBe(false); expect(Math.abs(a.side)).toBeLessThan(7); expect(a.away).toBe(0); expect(tom.busy).toBe(false);
});
