import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { levelOf } from "../src/valley";
import { DT, makeSled, Sim, speedOf } from "../src/sim";
import { depth, REACH, Slide } from "../src/slide";
import { STEP } from "../src/track";
import { buildWorld, height } from "../src/world";

const L = levelOf("sand"), g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/sand.bin`).arrayBuffer())), w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L), t = w.track;
const make = () => new Slide(w, L.slide!, () => {});

test("you go over the top of it, then through a slot", () => {
  expect(depth(-15, 0)).toBeGreaterThan(3); for (const s of [-13, 13]) expect(depth(16, s) - depth(16, 0)).toBeGreaterThan(3); for (const u of [-REACH, REACH]) expect(depth(u, 0)).toBe(0);
  let steep = 0; for (let u = -REACH; u < REACH; u++) steep = Math.max(steep, Math.abs(depth(u + 1, 1.5 * Math.sin((u + 1) / 11)) - depth(u, 1.5 * Math.sin(u / 11)))); expect(steep).toBeLessThan(0.36);
});
test("the hill is on the left, and nothing that matters gets buried", () => {
  const s = make(), side = (k: number) => height(w, t.x[s.at] - t.tz[s.at] * k, t.z[s.at] + t.tx[s.at] * k); expect(side(-100) - side(0)).toBeGreaterThan(50); expect(side(40)).toBeLessThan(side(0));
  for (const i of [...t.gates, ...t.jumps, ...t.pads]) expect(Math.abs(i - s.at) * STEP).toBeGreaterThan(REACH);
});
test("it comes down once, on the second lap, everybody gets through, and a new start puts the hill back", () => {
  const before = w.h.slice(), kinds = w.kind.slice(), sim = new Sim(w), s = make(), all = Array.from({ length: 6 }, (_, i) => makeSled(i, { human: i === 5 ? 0 : -1, lane: (i % 5) * 1.5 - 3, skill: 0.96 })), me = all[5]; let cracks = 0, lapOfCrack = -1, dug = 0; s.onCrack = () => { cracks++; lapOfCrack = me.laps; }; sim.startRace(all, 3);
  const through = new Map<number, number[]>(), into = new Map<number, number>(); let wrecks = 0;
  for (let k = 0; k < 260 / DT && !all.every(q => q.done); k++) {
    sim.hazards = s.state === "lying" ? s.hazards : []; sim.step([{ ...sim.autopilot(me), boost: false, drift: false }]); if (k % 2) s.update(DT * 2, sim, null); if (me.buried) { dug += DT; sim.dig(me, DT / 2); }
    for (const e of sim.events.splice(0)) if (e.name === "wreck" && Math.abs(e.sled.along - s.at * STEP) < 90) wrecks++;
    if (s.state === "lying") for (const q of all) { const u = q.along - s.at * STEP; if (u > -90 && u < -80) into.set(q.id, sim.time); const a = into.get(q.id); if (u > 80 && u < 90 && a !== undefined) { through.set(q.id, [...(through.get(q.id) ?? []), sim.time - a]); into.delete(q.id); } }
  }
  const times = [...through.values()].flat(); console.log(`crack on lap ${lapOfCrack + 1}, me buried ${dug.toFixed(1)} s, wrecks there ${wrecks}, seconds through 170 m:`, times.map(x => x.toFixed(1)).join(" "), "| finished", all.filter(q => q.done).length, speedOf(me).toFixed(0));
  expect(cracks).toBe(1); expect(lapOfCrack).toBe(1); expect(all.every(q => q.done > 0)).toBe(true); expect(times.length).toBeGreaterThan(5); expect(Math.max(...times)).toBeLessThan(9);
  s.reset(); expect(w.h).toEqual(before); expect(w.kind).toEqual(kinds); expect(s.state).toBe("quiet");
});
