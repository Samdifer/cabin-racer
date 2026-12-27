import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { LEVELS } from "../src/levels";
import { AWAY, DT, HANDFUL, idle, type Input, makeSled, Sim, speedOf } from "../src/sim";
import { nextGate, STEP } from "../src/track";
import { buildWorld, height, type World } from "../src/world";

const worlds: World[] = []; for (const L of LEVELS) { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${L.survey}.bin`).arrayBuffer())); worlds.push(buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L)); }
const w = worlds[0], each = worlds.map(v => [v.level.id, v] as const);
/** Two riders 32 m apart, both driving at 40 m/s. The first throws (once, however long the button is held). */
function chase(i: number, input: Partial<Input>, seconds: number, ahead = false) {
  const s = new Sim(w), me = makeSled(0, { human: 0 }), other = makeSled(1, { human: 1 }), names: string[] = []; s.startRide([me, other]); s.place(me, ahead ? i + 20 : i, 0); s.place(other, ahead ? i : i + 20, 0); for (const q of [me, other]) { q.safe = 0; q.vx = Math.sin(q.yaw) * 40; q.vz = -Math.cos(q.yaw) * 40; }
  for (let k = 0; k < seconds / DT; k++) { s.step([{ ...s.autopilot(me), boost: false, ...(k < 60 ? input : {}) }, { ...s.autopilot(other), boost: false }]); names.push(...s.events.map(e => `${e.name} ${e.sled.id}`)); s.events.length = 0; }
  return { me, other, names, hit: names.includes("snowed 1") };
}
const spots = Array.from({ length: 40 }, (_, k) => 60 + k * 80), rate = (o: Partial<Input>, ahead: boolean) => spots.filter(i => chase(i, o, 1.5, ahead).hit).length / spots.length;
test("a snowball thrown at the rider in front usually hits, slows them, and wears off", () => {
  expect(rate({ toss: true }, false)).toBeGreaterThan(0.7); const i = spots.find(i => chase(i, { toss: true }, 1.5).hit)!, at = (o: Partial<Input>, sec: number) => chase(i, o, sec); expect(speedOf(at({ toss: true }, 1.5).other)).toBeLessThan(speedOf(at({}, 1.5).other) * 0.75); expect(speedOf(at({ toss: true }, 6).other)).toBeGreaterThan(40); expect(at({ toss: true }, 1.5).me.score).toBe(250);
});
test("holding the button throws once; throwing at somebody behind needs the look-back button", () => {
  expect(chase(300, { toss: true }, 1).names.filter(n => n === "toss 0").length).toBe(1); expect(rate({ toss: true }, true)).toBe(0); expect(rate({ toss: true, look: true }, true)).toBeGreaterThan(0.7);
});
test("hands run empty, deep snow fills them faster, and nobody is hit twice in a row", () => {
  const s = new Sim(w), a = makeSled(0, { human: 0 }), b = makeSled(1, { human: 1 }); s.startRide([a, b]); s.place(a, 300, 0); for (let i = 0; i < 9; i++) s.toss(a); expect(s.balls.length).toBe(HANDFUL); expect(a.balls).toBe(0);
  const pack = (x: number, z: number) => { s.put(a, x, z, 0); a.balls = 0; for (let k = 0; k < 120; k++) s.step([idle(), idle()]); return a.balls; }; const ice = pack(300, -620); expect(pack(150, 420)).toBeGreaterThan(ice * 2);
  s.balls = []; s.place(a, 300, 0); s.place(b, 306, 0); b.safe = 0; a.balls = HANDFUL; let hits = 0; for (let i = 0; i < 3; i++) { s.toss(a); for (let k = 0; k < 60; k++) { b.safe = 0; s.step([idle(), idle()]); } hits += s.events.filter(e => e.name === "snowed").length; s.events.length = 0; } expect(hits).toBe(1);
});
test("too far off the trail for two seconds calls for a reset, a short trip into the snow does not", () => {
  const s = new Sim(w), a = makeSled(0, { human: 0 }), t = w.track, i = 300, out = (m: number, sec: number) => { s.place(a, i, t.half[i] + m); for (let k = 0; k < sec / DT; k++) s.step([idle()]); return a.away; }; s.startRace([a], 1); s.phase = "run";
  expect(out(50, 5)).toBe(0); expect(out(75, 1)).toBeLessThan(AWAY); expect(out(75, 2.2)).toBeGreaterThan(AWAY); expect(out(145, 0.7)).toBeGreaterThan(AWAY); s.toTrail(a); s.step([idle()]); expect(a.away).toBe(0); expect(Math.abs(a.side)).toBeLessThan(7);
});
test("ride school leaves you two full seconds once you are lost, and none before; free ride has no checkpoints", () => {
  const s = new Sim(w), a = makeSled(0, { human: 0 }), t = w.track, i = 300; s.startRide([a]); s.place(a, i, t.half[i] + 28); for (let k = 0; k < 4 / DT; k++) s.step([idle()]); expect(a.away).toBe(0); s.place(a, i, t.half[i] + 90); for (let k = 0; k < 1 / DT; k++) s.step([idle()]); expect(a.lost).toBe(true); expect(a.away).toBeGreaterThan(0.9); expect(a.away).toBeLessThan(1.1);
  s.place(a, i, 0); s.events.length = 0; let gates = 0; const from = a.passed; for (let k = 0; k < 40 / DT; k++) { s.step([s.autopilot(a)]); gates += s.events.filter(e => e.name === "gate").length; s.events.length = 0; } expect(a.passed).toBeGreaterThan(from); expect(gates).toBe(0);
});
/** Find a point the requested distance from the closest part of the trail. */
function beside(v: World, metres: number, human = 0) {
  const s = new Sim(v), a = makeSled(0, { human }), t = v.track;
  for (let i = 60; i < t.n - 60; i += 20) {
    s.startRace([a], 1); s.phase = "run"; s.time = 60; s.place(a, i, t.half[i] + metres); s.step([idle()]);
    if (Math.abs(a.out - metres) < 0.4) return { s, a };
  }
  throw Error(`Nowhere is ${metres} m clear of the trail`);
}
test.each(each)("%s: a player is fetched from 60 m past the edge of the trail, four times as soon from 135 m, and a rival as before", (_, v) => {
  for (const [metres, haste] of [[21, 0], [46, 0], [59, 0], [61, 1], [134, 1], [136, 4]] as const) {
    const { s, a } = beside(v, metres); expect(s.haste(a), `${metres} m`).toBe(haste); expect(a.away, `${metres} m`).toBeCloseTo(haste * DT, 9); expect(s.astray(a), `${metres} m`).toBe(haste > 0);
  }
  for (const [metres, haste] of [[19, 0], [21, 1], [44, 1], [46, 4]] as const) { const { s, a } = beside(v, metres, -1); expect(s.haste(a), `rival ${metres} m`).toBe(haste); }
});
test("on wide ice 70 to 74 m from the middle is still within the 60, and the trail is still followed there", () => {
  const t = w.track, i = t.half.findIndex((h, k) => h > 13.9 && k > 100 && [0, 20, 40, 60, 80, 100, 120].every(d => t.half[k + d] > 13.9 && Math.abs(t.curve[k + d]) < 0.004)); expect(i).toBeGreaterThan(0);
  const s = new Sim(w), a = makeSled(0, { human: 0 }); s.startRace([a], 1); s.phase = "run"; s.place(a, i, 72);
  for (let k = i; k < i + 120; k++) { const { along } = a; Object.assign(a, { x: t.x[k] - t.tz[k] * 72, z: t.z[k] + t.tx[k] * 72, vx: 0, vz: 0, grounded: true }); a.y = height(w, a.x, a.z); s.step([idle()]); expect(a.lost).toBe(false); expect(a.out).toBeLessThan(60); expect(a.away).toBe(0); expect(Math.abs(a.along - along)).toBeLessThan(4 * STEP); }
  expect(a.along).toBeGreaterThan((i + 110) * STEP);
});
test("whoever has finished is left alone", () => { const hits = (done: boolean) => { const s = new Sim(w), a = makeSled(0, { human: 0 }), b = makeSled(1, { human: 1 }); s.startRide([a, b]); s.place(a, 300, 0); s.place(b, 306, 0); s.toss(a); b.done = done ? 1 : 0; b.safe = 0; let n = 0; for (let k = 0; k < 60; k++) { s.step([idle(), idle()]); b.safe = 0; } n = s.events.filter(e => e.name === "snowed").length; return n; }; expect(hits(false)).toBe(1); expect(hits(true)).toBe(0); });
test("a tow just short of the finish clears a groomer across the lap line", () => {
  const sim = new Sim(w), me = makeSled(0, { human: 0 });
  sim.startRace([me], 1);
  sim.phase = "run";
  me.laps = 0;
  sim.place(me, w.track.n - 4, 0);
  sim.step([idle()]);
  const passed = me.passed;
  sim.hazards.push({ along: 0, side: 0, r: 6 });
  sim.toTrail(me);
  sim.step([idle()]);
  expect(w.track.length - me.along).toBeGreaterThan(9);
  expect(me.along).toBeGreaterThan(w.track.length - 24);
  expect(me.passed).toBe(passed);
  expect(me.done).toBe(0);
  expect(me.score).toBe(0);
});

test("a tow stops before the next wicket even with the groomer in the way", () => {
  const sim = new Sim(w), me = makeSled(0, { human: 0 });
  sim.startRace([me], 1);
  sim.phase = "run";
  me.laps = 0;
  const gate = w.track.gates[1];
  sim.place(me, gate - 4, 0);
  sim.step([idle()]);
  sim.hazards.push({ along: gate * STEP, side: 0, r: 6 });
  sim.toTrail(me);
  sim.step([idle()]);
  expect(me.along).toBeLessThan(gate * STEP - 7.2);
  expect(me.score).toBe(0);
  sim.hazards.length = 0;
  sim.place(me, gate + 1, 0);
  sim.step([idle()]);
  expect(me.score).toBe(100);
  sim.place(me, gate - 4, 0);
  sim.step([idle()]);
  sim.place(me, gate + 1, 0);
  sim.step([idle()]);
  expect(me.score).toBe(100);
});

test.each(each)("%s: checkpoints come in order, once each, clear of ramps, and are not too far apart", (_, w) => {
  const t = w.track, G = t.gates; expect(G[0]).toBe(0); for (let g = 0; g < G.length; g++) { const gap = ((G[(g + 1) % G.length] - G[g] + t.n) % t.n) * STEP; expect(gap).toBeGreaterThan(250); expect(gap).toBeLessThan(650); if (g) for (const j of t.jumps) expect(Math.abs(G[g] - j)).toBeGreaterThanOrEqual(28); expect(nextGate(t, G[g] * STEP + 1)).toBe((g + 1) % G.length); }
  const s = new Sim(w), a = makeSled(0), seen: number[] = []; s.startRace([a], 2); for (let k = 0; k < 280 / DT && !a.done; k++) { s.step([]); for (const e of s.events) if (e.name === "gate") seen.push(e.power % G.length); s.events.length = 0; }
  const lap = G.slice(1).map((_, i) => (i + 2) % G.length); expect(seen).toEqual([...lap, ...lap]);
});
test.each(each)("%s: rivals throw now and then, and hit each other", (_, w) => {
  const s = new Sim(w), count: Record<string, number> = {}; s.startRace(Array.from({ length: 7 }, (_, i) => makeSled(i, { skill: 0.96, lane: (i % 3) * 3 - 3 })), 9); for (let k = 0; k < 60 / DT; k++) { s.step([]); for (const e of s.events) count[e.name] = (count[e.name] ?? 0) + 1; s.events.length = 0; } console.log("a minute among rivals", count.toss, "thrown,", count.snowed, "hit"); expect(count.toss).toBeGreaterThan(4); expect(count.toss).toBeLessThan(60); expect(count.snowed ?? 0).toBeGreaterThan(0);
});
