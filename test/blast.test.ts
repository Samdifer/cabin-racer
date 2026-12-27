import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Craters, stamp } from "../src/crater";
import { layRings } from "../src/course";
import { Flight } from "../src/flight";
import { LEVELS } from "../src/levels";
import { BLAST, BOMB, DT, idle, makeSled, Sim, type Sled, speedOf } from "../src/sim";
import { Slide } from "../src/slide";
import { STEP } from "../src/track";
import { restore } from "../src/ui";
import { VALLEY } from "../src/valley";
import { buildWorld, cellAt, CRATER, height, kindAt, PAD, type World } from "../src/world";

const open = async (L: World["level"]) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${L.survey}.bin`).arrayBuffer())); return buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L); };
const w = await open(LEVELS[0]), t = w.track, at = 300;
/** A thrower on the trail, and somebody else; a snowball then falls `from` metres straight down, `off` metres from the other one. */
function drop({ off = 0, from = 0.01, boom = true, up = 0, tweak = () => {}, sec = 0.2 }: { off?: number; from?: number; boom?: boolean; /** How high the other one flies. */ up?: number; tweak?: (o: Sled) => void; sec?: number }) {
  const s = new Sim(w), me = makeSled(0, { human: 0 }), o = makeSled(1, { human: 1 }), holes: number[] = []; s.boom = boom; s.crater = (_x, _z, r) => holes.push(r); s.startRide([me, o]); s.place(me, at - 60, 0); s.place(o, at, 0); me.safe = o.safe = 0; o.vx = Math.sin(o.yaw) * 40; o.vz = -Math.cos(o.yaw) * 40;
  if (up) { o.flight = new Flight(60); o.y += up; o.grounded = false; } tweak(o); s.toss(me); const b = s.balls[0], x = o.x - t.tz[at] * off, z = o.z + t.tx[at] * off; Object.assign(b, { x, z, y: (up ? o.y : height(w, x, z)) + from, vx: 0, vy: 0, vz: 0, aim: null });
  const run = (n: number) => { for (let k = 0; k < n / DT; k++) s.step([idle(), idle()]); }; const names = () => s.events.map(e => `${e.name} ${e.sled.id}`); run(sec); return { s, me, o, holes, run, names };
}
test("only an explosive takedown requests rescue, with one hit and one crash penalty", () => {
  const plain = drop({ boom:false, from:1.5, sec:DT });
  expect([plain.me.score,plain.o.score]).toEqual([250,-100]);
  const hit = drop({ from:1.5, sec:DT });
  expect([hit.me.score,hit.o.score]).toEqual([500,-350]);
  expect(hit.s.events.filter(e => e.name==="wreck" && e.blast)).toHaveLength(1);
  hit.run(3);
  expect(hit.names().filter(n=>n==="rebuild 1")).toHaveLength(1);
});

test("with the setting off a snowball is a snowball: it slows whoever it hits and leaves no hole", () => {
  const { o, holes, names } = drop({ boom: false, from: 1.5, sec: DT }); expect(names()).toContain("snowed 1"); expect(names()).not.toContain("blast 0"); expect(o.snowed).toBeCloseTo(1.8, 1); expect(speedOf(o)).toBeGreaterThan(40 * 0.66); expect(holes).toEqual([]);
});
test("a snowball from high up comes all the way down, and goes off once", () => {
  for (const boom of [false, true]) { const { s, run, names } = drop({ boom, from: 320, off: 60, sec: 5 }), what = boom ? "blast 0" : "splat 0"; expect(s.balls.length).toBe(1); expect(names()).not.toContain(what); run(4); expect(s.balls.length).toBe(0); expect(names().filter(n => n === what).length).toBe(1); const e = s.events.find(e => `${e.name} 0` === what)!; expect(Math.abs(e.y - height(w, e.x, e.z))).toBeLessThan(0.01); }
});
test("the size is fixed as it leaves the hand: three times as wide from the air", () => {
  const s = new Sim(w), a = makeSled(0, { human: 0 }); s.startRide([a]); s.place(a, at, 0); s.toss(a); s.boom = true; s.toss(a); a.flight = new Flight(60); s.toss(a); a.flight = null; s.boom = false; expect(s.balls.map(b => b.blast)).toEqual([0, BLAST, BOMB]); expect(BOMB).toBe(BLAST * 3);
});
test("close in they come apart and are put back, further out they are slowed twice as much, beyond that nothing happens", () => {
  const near = drop({ off: BLAST - 1 }); expect(near.names()).toContain("wreck 1"); expect(near.names()).toContain("takedown 0"); expect(near.me.dead).toBe(0); for (let k = 0; k < 300 && near.o.dead > 0; k++) near.run(DT); expect(near.names()).toContain("rebuild 1"); expect(near.o.y).toBeCloseTo(height(w, near.o.x, near.o.z), 1); expect(near.o.safe).toBeGreaterThan(1);
  const far = drop({ off: BLAST + 2, sec: DT * 8 }); expect(far.names()).toContain("snowed 1"); expect(far.names()).not.toContain("wreck 1"); expect(far.o.snowed).toBeGreaterThan(1.8 * 2 - 0.2); expect(speedOf(far.o)).toBeLessThan(40 * 0.45);
  const out = drop({ off: BLAST * 2 + 4 }); expect(out.names().filter(n => n.endsWith(" 1"))).toEqual([]); expect(speedOf(out.o)).toBeGreaterThan(30);
});
test("no blast touches the thrower, or anybody just back, parked or finished", () => {
  for (const tweak of [(o: Sled) => { o.safe = 1.5; }, (o: Sled) => { o.parked = true; }, (o: Sled) => { o.done = 1; }]) for (const off of [3, BLAST + 2]) { const { names } = drop({ off, tweak }); expect(names()).toContain("blast 0"); expect(names().filter(n => /^(wreck|snowed) 1/.test(n))).toEqual([]); }
  const s = new Sim(w), a = makeSled(0, { human: 0 }); s.boom = true; s.startRide([a]); s.place(a, at, 0); a.safe = 0; s.toss(a); Object.assign(s.balls[0], { x: a.x, z: a.z, y: a.y + 0.1, vx: 0, vz: 0, vy: 0 }); for (let k = 0; k < 30; k++) s.step([idle()]); expect(s.events.some(e => e.name === "blast")).toBe(true); expect(a.dead).toBe(0); expect(a.snowed).toBeLessThan(0);
});
test("a flyer is hit too: slowed without falling out of the air, or knocked down and put back; high up there is no hole", () => {
  const hit = drop({ up: 150, off: 1 }); expect(hit.names()).toContain("wreck 1"); expect(hit.o.flight).toBeNull(); expect(hit.holes).toEqual([]); for (let k = 0; k < 300 && hit.o.dead > 0; k++) hit.run(DT); expect(hit.o.dead).toBeLessThanOrEqual(0); expect(hit.o.y).toBeCloseTo(height(w, hit.o.x, hit.o.z), 1);
  const v = (o: Sled) => o.flight?.v ?? 0, s = new Sim(w), me = makeSled(0, { human: 0 }), o = makeSled(1, { human: 1 }); s.startRide([me, o]); s.boom = true; s.place(me, 60, 0); s.place(o, at, 0); o.flight = new Flight(60); o.y += 20; o.safe = 0; s.toss(me); Object.assign(s.balls[0], { blast: BOMB, x: o.x, z: o.z, y: height(w, o.x, o.z) - 1, vx: 0, vz: 0, vy: 0, aim: null }); s.step([idle(), idle()]); expect(s.events.some(e => e.name === "snowed")).toBe(true); expect(v(o)).toBeCloseTo(26, 0); expect(o.flight?.stalled).toBe(false);
  const safe = drop({ up: 150, off: 1, tweak: o => { o.safe = 1.5; }, sec: 1 }); expect(safe.names()).not.toContain("wreck 1"); expect(safe.o.safe).toBeLessThan(0.6); expect(safe.o.safe).toBeGreaterThan(0.4);  // the protection runs out in the air as well
});
test("in a ring race whoever is blown up starts again from the last ring they flew through", async () => {
  const v = await open(VALLEY), c = layRings(v), s = new Sim(v), a = makeSled(0, { human: 0 }), b = makeSled(1, { human: 1 }); s.boom = true; s.startRace([a, b], 1, c); s.phase = "run"; const r = c.rings[4]; b.flight = new Flight(60); b.ring = 5; b.safe = 0; b.grounded = false; Object.assign(b, { x: r.x + 90, y: r.y + 30, z: r.z }); a.flight = new Flight(60); s.toss(a); Object.assign(s.balls[0], { x: b.x, y: b.y + 1, z: b.z, vx: 0, vy: 0, vz: 0, aim: null });
  s.step([idle(), idle()]); expect(b.dead).toBeGreaterThan(0); for (let k = 0; k < 300 && b.dead > 0; k++) s.step([idle(), idle()]); expect(b.flight).not.toBeNull(); expect(b.ring).toBe(5); expect(Math.hypot(b.x - r.x, b.y - r.y, b.z - r.z)).toBeLessThan(2); expect(b.safe).toBeGreaterThan(1);
});

const copy = (w: World) => ({ h: w.h.slice(), kind: w.kind.slice() }), same = (w: World, c: ReturnType<typeof copy>) => w.h.every((v, i) => v === c.h[i]) && w.kind.every((v, i) => v === c.kind[i]);
test("every stamp has the same bowl and its own rim", () => { const a = Array(16).fill(0.04), b = a.map((_, i) => 0.04 + i / 300); for (const u of [0, 0.4, 0.8]) expect(stamp(a, u, 0.3)).toBe(stamp(b, u, 0.3)); expect(stamp(a, 0, 0)).toBeLessThan(-0.2); expect(stamp(b, 1.05, 0.6)).toBeGreaterThan(stamp(a, 1.05, 0.6)); expect(stamp(a, 1.3, 0)).toBe(0); });
test("a hole in the trail is really lower, does not get deeper with every ball, and is gone after the start", () => {
  const was = copy(w), dirty: [number, number][][] = [], c = new Craters(w, r => dirty.push(r), () => []), x = t.x[at], z = t.z[at], y = height(w, x, z); expect(w.kind[cellAt(w, x, z)] & 128).toBe(128);
  c.dig(x, z, BLAST); const deep = y - height(w, x, z); expect(deep).toBeGreaterThan(1); expect(deep).toBeLessThan(2); expect(kindAt(w, x, z)).toBe(CRATER); expect(w.kind[cellAt(w, x, z)] & 128).toBe(0);
  const told = new Set(dirty.flat().flatMap(([o, n]) => Array.from({ length: n }, (_, i) => o + i))); w.h.forEach((v, o) => { if ((v !== was.h[o] || w.kind[o] !== was.kind[o]) && !told.has(o)) throw new Error(`cell ${o} changed unseen`); });
  for (let k = 0; k < 20; k++) c.dig(x, z, BLAST); expect(y - height(w, x, z)).toBeCloseTo(deep, 3); c.dig(x + 4, z, BOMB); expect(y - height(w, x, z)).toBeGreaterThan(3); expect(y - height(w, x, z)).toBeLessThan(BOMB * 0.25);
  const s = new Sim(w), a = makeSled(0, { human: 0 }); s.startRide([a]); s.place(a, at, 0); for (let k = 0; k < 4 / DT; k++) s.step([{ ...idle(), throttle: 1 }]); expect(Math.hypot(a.x - x, a.z - z)).toBeGreaterThan(BOMB * 1.5);  // from a standstill at the bottom you can drive out
  c.reset(); expect(same(w, was)).toBe(true); const n = dirty.length; c.reset(); expect(dirty.length).toBe(n);
});
test("trees near a blast fall and stay down until the next start; nothing is dug under what stands, or out of a levelled yard", () => {
  const was = copy(w), T = w.trees, k = T.size.findIndex((v, i) => v > 0 && Math.hypot(T.x[i], T.z[i]) > 200), s = new Sim(w), post = { x: T.x[k] + 5, z: T.z[k], r: 1.5 }, c = new Craters(w, () => {}, () => [post]), y = height(w, post.x, post.z); c.dig(T.x[k], T.z[k], BOMB); T.now = 1e5; expect(T.gone[k]).toBeGreaterThan(T.now); expect(height(w, post.x, post.z)).toBeCloseTo(y, 1);
  const yard = w.kind.findIndex(v => (v & 127) === PAD), px = ((yard % w.cols) + 0.5) * 1.6 + w.x0, pz = (Math.floor(yard / w.cols) + 0.5) * 1.6 + w.z0; c.dig(px, pz, BLAST); w.kind.forEach((v, o) => { if ((was.kind[o] & 127) === PAD && (w.h[o] !== was.h[o] || v !== was.kind[o])) throw new Error("yard was dug"); }); c.reset(); expect(same(w, was)).toBe(true); s.startRide([]); expect(T.gone[k]).toBe(0);
});
test("holes and an avalanche in either order leave the hill as it was", async () => {
  const L = LEVELS.find(l => l.slide)!, v = await open(L), was = copy(v), slide = new Slide(v, L.slide!, () => {}), c = new Craters(v, () => {}, () => []), q = slide.middle, s = new Sim(v), a = makeSled(0, { human: 0 });
  const fall = () => { s.startRide([a]); s.place(a, slide.at - Math.round(200 / STEP), 0); a.vx = Math.sin(a.yaw) * 30; a.vz = -Math.cos(a.yaw) * 30; for (let k = 0; k < 40 * 60 && slide.state !== "lying"; k++) { slide.update(1 / 60, s, null); if (k === 300) c.dig(q.x + 6, q.z, BLAST); } expect(slide.state).toBe("lying"); };
  c.dig(q.x, q.z, BOMB); fall(); const snow = height(v, q.x, q.z); c.dig(q.x, q.z, BLAST); expect(height(v, q.x, q.z)).toBeLessThan(snow - 1); expect(height(v, q.x, q.z)).toBeGreaterThan(snow - 2); c.reset(); slide.reset(); expect(same(v, was)).toBe(true);
});
test("rivals throwing them at each other still get round", () => {
  const was = copy(w), s = new Sim(w), c = new Craters(w, () => {}, () => s.solids); s.boom = true; s.crater = (x, z, r) => c.dig(x, z, r); s.startRace(Array.from({ length: 6 }, (_, i) => makeSled(i, { skill: 0.96, lane: (i % 3) * 3 - 3 })), 2); let blasts = 0; for (let k = 0; k < 420 / DT && s.sleds.some(q => !q.done); k++) { s.step([]); blasts += s.events.filter(e => e.name === "blast").length; s.events.length = 0; } console.log("two laps among rivals:", blasts, "blasts,", Math.round(s.time), "seconds"); expect(blasts).toBeGreaterThan(3); expect(s.sleds.every(q => q.done)).toBe(true); c.reset(); expect(same(w, was)).toBe(true);
});
test("the setting is kept for each map, off at first, and rubbish is thrown out", () => {
  const start = restore(null); expect(start.settings.boom).toEqual([]); const id = LEVELS[1].id, one = structuredClone(start); one.settings.boom = [id]; expect(restore(JSON.parse(JSON.stringify(one)))).toEqual(one); for (const boom of [true, "timber", ["nowhere", 7, null], { 0: id }]) expect(restore({ settings: { boom } }).settings.boom).toEqual([]);
});
