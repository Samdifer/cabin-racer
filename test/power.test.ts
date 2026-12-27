import { expect, setDefaultTimeout, test } from "bun:test";
import { type Course, layRings } from "../src/course";
import { tierOf } from "../src/difficulty";
import { Flight } from "../src/flight";
import { GOLD_TIME } from "../src/helmet";
import { crossing, layStations, PIN_TIME, PINS, type PowerKind, REACH, type Station, touched } from "../src/power";
import { realistic, type Route } from "../src/real";
import { BLAST, DT, idle, type Input, makeSled, Sim, type Sled } from "../src/sim";
import { STEP } from "../src/track";
import { levelOf, MAPS } from "../src/valley";
import { buildWorld, type World } from "../src/world";

setDefaultTimeout(60000);
const open = async (L: World["level"]) => { const g = Bun.gunzipSync(await Bun.file(`${import.meta.dir}/../${L.route ? "src/real" : `assets/${L.survey ?? "world"}`}.bin`).bytes()); return buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L); };
const quay = await open(levelOf("quay")), rows = layStations(quay, null), valley = await open(levelOf("valley")), course = layRings(valley), hoops = layStations(valley, course);

function start(count = 1, w = quay, c: Course | null = null) {
  const s = new Sim(w), sleds = Array.from({ length: count }, (_, i) => makeSled(i, { human: i })); s.startRace(sleds, 3, c); s.phase = "run"; for (const q of sleds) { q.laps = 0; q.safe = 0; } return { s, sleds, me: sleds[0], o: sleds[1] };
}
const run = (s: Sim, sec: number, input: Partial<Input> = {}) => { for (let k = 0; k < sec / DT; k++) s.step(s.sleds.map((_, i) => ({ ...idle(), ...(i ? {} : input) }))); };
const heard = (s: Sim, name: string) => s.events.filter(e => e.name === name);
const push = (q: Sled, v: number) => { q.safe = 0; q.vx = Math.sin(q.yaw) * v; q.vz = -Math.cos(q.yaw) * v; };
function ride(s: Sim, row: Station, sides: [Sled, number][], v = 60, input: Partial<Input> = {}) {
  for (const [q, side] of sides) { s.place(q, Math.round(row.at / STEP) - 3, side); push(q, v); }
  s.events.length = 0; run(s, 9 / v, input); return heard(s, "powerup").map(e => e.item);
}
function soar(s: Sim, q: Sled, row: Station, off: number, short = 1) {
  const flat = Math.hypot(row.nx, row.nz); Object.assign(q, { x: row.x - row.nx * short - row.nz / flat * off, y: row.y - row.ny * short, z: row.z - row.nz * short + row.nx / flat * off, yaw: Math.atan2(row.nx, -row.nz), flight: new Flight(60, 0), grounded: false, air: 1, safe: 0, ring: row.ring });
  q.flight!.pitch = Math.asin(row.ny); s.events.length = 0;
}

const all = [...MAPS.filter(L => !L.route), ...(["circuit", "road", "trail"] as Route[]).map(realistic)];
test.each(all.map(L => [L.route ?? L.id, L] as const))("%s: every row is on the trail with room to see it, and offers a fair choice", async (_, L) => {
  const w = await open(L), t = w.track, list = layStations(w, null), far = (at: number, spots: number[]) => Math.min(...spots.map(i => Math.abs(i * STEP - at))), seen = new Set<PowerKind>(); expect(list.length).toBeGreaterThan(3);
  list.forEach((p, row) => {
    const why = `row ${row}`, kinds = p.items.map(i => i.kind), half = t.half[Math.round(p.at / STEP)]; kinds.forEach(k => seen.add(k));
    expect(p.items.every(i => i.row === row), why).toBe(true); expect(kinds.length, why).toBeGreaterThan(0); expect(new Set(kinds).size, why).toBe(kinds.length); if (row) expect(p.at - list[row - 1].at, why).toBeGreaterThan(300);
    expect(far(p.at, t.jumps), why).toBeGreaterThan(70); expect(far(p.at, t.pads), why).toBeGreaterThan(30); expect(far(p.at, t.gates), why).toBeGreaterThan(50);
    for (const a of p.items) { expect(Math.abs(a.side), why).toBeLessThan(half - 1); for (const b of p.items) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z), why).toBeGreaterThan(3); }
  });
  expect([...seen].sort()).toEqual(["gold", "pin", "smore"]);
});
test("a flown race has its items inside wide golden rings, and a free ride has none", async () => {
  for (const [w, many] of [[valley, 8], [await open(realistic("circuit")), 11]] as const) {
    const c = layRings(w), list = layStations(w, c); expect(list).toHaveLength(many);
    for (const p of list) { const r = c.rings[p.ring]; expect(r.kind).toBe("gold"); expect(r.r).toBeGreaterThanOrEqual(14); for (const i of p.items) expect(Math.abs(i.side)).toBeLessThan(r.r - 3); }
  }
  const s = new Sim(quay), me = makeSled(0, { human: 0 }); s.startRace([me], 3); expect(s.pickups.length).toBeGreaterThan(8); expect(s.pickups.every(p => s.available(me, p))).toBe(true); s.startRide([me]); expect(s.pickups).toHaveLength(0);
});

test("two riders each get the same item, once a lap", () => {
  const { s, me, o } = start(2), row = rows[1]; expect(ride(s, row, [[me, -1.8], [o, 1.8]])).toEqual(["smore", "smore"]);
  expect(row.items.some(p => s.available(me, p) || s.available(o, p))).toBe(false); expect(ride(s, row, [[me, 5]])).toEqual([]);
  me.laps = 1; expect(ride(s, row, [[me, 5]])).toEqual(["gold"]); expect(s.available(o, row.items[0])).toBe(false);
  me.laps = 0; expect(ride(s, row, [[me, -5]])).toEqual([]); me.laps = 1; expect(ride(s, row, [[me, -5]])).toEqual([]);
});
test("nothing is picked up wide, backwards, by tow, before the line, as a wreck or after the finish, and a fast pass still counts", () => {
  const row = rows[1], at = Math.round(row.at / STEP), { s, me } = start(); expect(ride(s, row, [[me, 9]])).toEqual([]);
  s.place(me, at + 3, 0); push(me, -60); run(s, 0.15); expect(heard(s, "powerup")).toHaveLength(0);
  s.place(me, at - 3, 0); run(s, DT); s.place(me, at + 3, 0); run(s, 0.1); expect(heard(s, "powerup")).toHaveLength(0);
  me.laps = -1; expect(ride(s, row, [[me, 0]])).toEqual([]); me.laps = 0;
  s.place(me, at - 3, 0); push(me, 60); me.dead = 1; run(s, 0.15); expect(heard(s, "powerup")).toHaveLength(0);
  me.done = 1; expect(s.available(me, row.items[0])).toBe(false); me.done = 0;
  expect(ride(s, row, [[me, 0]], 223)).toEqual(["smore"]);
  expect(crossing(row, { x: row.x - row.nx, y: row.y, z: row.z - row.nz }, row)).not.toBeNull(); expect(REACH).toBeLessThan(2.5);
});
test("a ring gives the item you fly through, and a missed ring gives nothing", () => {
  const row = hoops[0], [first, second] = row.items;
  for (const [off, item] of [[first.side, first.kind], [second.side, second.kind], [-second.side, undefined]] as const) { const { s, me } = start(1, valley, course); soar(s, me, row, off); run(s, 0.1); expect(heard(s, "gate")).toHaveLength(1); expect(heard(s, "powerup")[0]?.item).toBe(item); }
  const { s, me } = start(1, valley, course); soar(s, me, row, 40); run(s, 0.1); expect(heard(s, "missed")).toHaveLength(1); expect(heard(s, "powerup")).toHaveLength(0);
  soar(s, me, hoops[1], 0); run(s, 0.1); expect(heard(s, "powerup")[0]?.item).toBe("smore");
});

test("pinned snowballs need no ammo, go one a press, always explode and leave no hole or harm to the thrower", () => {
  const { s, me } = start(), holes: number[] = []; s.boom = false; s.crater = (_x, _z, r) => holes.push(r); expect(ride(s, rows[0], [[me, 0]])).toEqual(["pin"]); expect(me.power.pins).toBe(PINS);
  me.vx = me.vz = me.balls = 0; s.events.length = 0; run(s, 0.3, { toss: true }); expect(me.power.pins).toBe(PINS - 1); expect(s.balls.map(b => [b.pinned, b.blast])).toEqual([[true, BLAST]]);
  for (let k = 0; k < 4; k++) { run(s, 0.05); me.balls = 0; run(s, 0.05, { toss: true }); } expect(heard(s, "toss")).toHaveLength(PINS); expect(me.power.pins).toBe(0);
  run(s, 3); expect(heard(s, "blast").map(e => e.power)).toEqual([BLAST, BLAST, BLAST]); expect(holes).toHaveLength(0); expect(me.dead).toBe(0);
  Object.assign(me.power, { pins: 2, pinTime: PIN_TIME }); run(s, PIN_TIME - 0.5); expect(me.power.pins).toBe(2); run(s, 1); expect(me.power.pins).toBe(0);
});
test("a pinned hit takes a rider down, unless they wear the helmet", () => {
  for (const gold of [0, GOLD_TIME]) {
    const { s, me, o } = start(2), at = Math.round(rows[1].at / STEP); s.place(me, at, 0); s.place(o, at + 20, 0); o.safe = 0; Object.assign(me.power, { pins: 1, pinTime: 9 }); o.power.gold = gold; s.events.length = 0;
    run(s, DT, { toss: true }); run(s, 1.5); expect(heard(s, "blast")).toHaveLength(1); expect(heard(s, "takedown").map(e => e.sled.id)).toEqual(gold ? [] : [0]); expect(heard(s, "snowed")).toHaveLength(0);
  }
});

/** Seconds of boost in a held press. Standing still, so nothing else gets in the way. */
function burn(s: Sim, me: Sled, on: () => boolean) { const at = { x: me.x, y: me.y, z: me.z, yaw: me.yaw }; let k = 0; me.heat = 0; do { s.step([{ ...idle(), boost: true }]); Object.assign(me, at, { vx: 0, vz: 0 }); k++; } while (on() && k < 20 / DT); return k * DT; }
test("a s'more fills the bar and waits for the next press, which lasts twice as long until you let go", () => {
  const { s, me } = start(); me.charge = 0.3; expect(ride(s, rows[1], [[me, 0]], 60, { boost: true })).toEqual(["smore"]); expect(me.power.primed).toBe(true); expect(me.power.extended).toBe(false);
  me.vx = me.vz = 0; run(s, 0.05); const long = burn(s, me, () => me.mode === 1); expect(long).toBeCloseTo(1 / 0.18, 1); expect(me.power.primed).toBe(false);
  run(s, 0.05); me.charge = 1; expect(burn(s, me, () => me.mode === 1)).toBeCloseTo(1 / 0.36, 1);
  run(s, 0.05); me.heat = 0; me.power.primed = true; run(s, 0.5, { boost: true }); expect(me.power.extended).toBe(true); run(s, DT); expect(me.power.extended).toBe(false); run(s, DT, { boost: true }); expect(me.power.extended).toBe(false);
});
test("a s'more lasts twice as long in the air as well", () => {
  for (const [primed, sec] of [[true, 5], [false, 2.5]] as const) { const { s, me } = start(1, valley, course); soar(s, me, hoops[0], 0, 100); me.y += 60; me.charge = 1; me.power.primed = primed; expect(burn(s, me, () => me.charge > 0)).toBeCloseTo(sec, 1); }
});

test("a golden helmet clears trouble and keeps it off until it runs out", () => {
  const { s, me } = start(); expect(ride(s, rows[1], [[me, 5]])).toEqual(["gold"]); expect(me.power.gold).toBeGreaterThan(GOLD_TIME - 0.2); expect([me.heat, me.damage]).toEqual([0, 0]);
  s.wreck(me); expect(me.dead).toBe(0); expect(s.bury(me)).toBe(false); me.heat = 2; me.vx = me.vz = 0; run(s, 0.1); expect(me.dead).toBe(0); expect(me.heat).toBeLessThan(0.1);
  run(s, GOLD_TIME); expect(me.power.gold).toBe(0); me.safe = 0; s.wreck(me); expect(me.dead).toBeGreaterThan(0);
});
test("touching a vulnerable rider with the helmet on is one takedown, riding or flying", () => {
  const at = Math.round(rows[1].at / STEP);
  for (const fly of [false, true]) for (const [tweak, hit] of [[() => {}, true], [(o: Sled) => { o.power.gold = GOLD_TIME; }, false], [(o: Sled) => { o.safe = 1; }, false], [(o: Sled) => { o.done = 1; }, false], [(o: Sled) => { o.parked = true; }, false]] as const) {
    const { s, me, o } = fly ? start(2, valley, course) : start(2); if (fly) { soar(s, me, hoops[0], 0, 100); soar(s, o, hoops[0], 3, 100); me.y += 60; o.y += 60; } else { s.place(me, at, 0); s.place(o, at, 2); o.safe = 0; }
    me.power.gold = GOLD_TIME; tweak(o); const { score } = me; s.events.length = 0; run(s, 0.2); expect(o.dead > 0).toBe(hit); expect(me.dead).toBe(0); expect(heard(s, "takedown").map(e => e.sled.id)).toEqual(hit ? [0] : []); expect(me.score - score).toBe(hit ? 500 : 0);
  }
  expect(touched({ x: -6, y: 0, z: 1 }, { x: 6, y: 0, z: 1 }, false)).toBe(true); expect(touched({ x: 0, y: -8, z: 0 }, { x: 0, y: 8, z: 0 }, true)).toBe(true); expect(touched({ x: 0, y: 5, z: 0 }, { x: 1, y: 5, z: 0 }, false)).toBe(false);
});

test("a finish clears one rider's power-ups, the end clears the rest and a restart starts afresh", () => {
  const { s, me, o } = start(2), ball = (by: Sled, pinned: boolean) => ({ x: by.x, y: by.y + 400, z: by.z, vx: 0, vy: 0, vz: 0, left: 0, blast: BLAST, by, aim: null, pinned }); for (const q of [me, o]) Object.assign(q.power, { pins: 3, pinTime: 9, primed: true, gold: 5 });
  s.balls = [ball(me, true), ball(me, false), ball(o, true)]; me.laps = 2; s.place(me, quay.track.n - 2, 0); push(me, 60); run(s, 0.2); expect(me.done).toBeGreaterThan(0);
  expect(me.power).toMatchObject({ pins: 0, primed: false, gold: 0 }); expect(o.power).toMatchObject({ pins: 3, primed: true }); expect(s.balls.map(b => [b.by.id, b.pinned])).toEqual([[0, false], [1, true]]);
  s.end(); expect(o.power).toMatchObject({ pins: 0, primed: false, gold: 0 }); expect(s.balls).toHaveLength(1); expect(s.available(o, s.pickups[0])).toBe(false);
  me.power.taken = 5; s.startRace([me, o], 3); expect(me.power.taken).toBe(0); expect(s.balls).toHaveLength(0);
});
test("a rider full of s'more leaves Boost alone before a table, a double or rollers, and not before a ramp", async () => {
  const w = await open(levelOf("park")), plain = { ...w, level: { ...w.level, jumps: w.level.jumps.map(j => ({ ...j, kind: undefined })) } }, shaped = w.track.jumps.filter((_, i) => (w.level.jumps[i].kind ?? "ramp") !== "ramp"); expect(shaped.length).toBeGreaterThan(2);
  const boosts = (world: World) => { const { s, me } = start(1, world); return shaped.flatMap(j => [110, 90, 70, 50, 30].map(d => { const i = j - Math.round(d / STEP); s.place(me, i, world.track.line[(i + world.track.n) % world.track.n]); push(me, 60); me.charge = 1; me.power.primed = true; return s.autopilot(me).boost; })); };
  expect(boosts(w)).not.toContain(true); expect(boosts(plain)).toContain(true);
});
test("Extra Easy rivals may only have s'mores, and the others race for everything", async () => {
  const s = new Sim(quay), rival = makeSled(1); for (const id of [3, 0, 1, 2]) { s.tier = tierOf(id); s.startRace([makeSled(0, { human: 0 }), rival], 3); for (const p of s.pickups) expect(s.available(rival, p)).toBe(id !== 3 || p.kind === "smore"); }
  const sim = new Sim(await open(levelOf("lake"))), me = makeSled(0, { human: 0, lane: -7.5 }), got = new Set<PowerKind>(); sim.tier = tierOf(0); const rivals = Array.from({ length: 5 }, (_, i) => makeSled(i + 1, { skill: sim.tier.skill, lane: (i - 1.5) * 3 })); sim.startRace([me, ...rivals], 1); sim.phase = "run";
  for (let k = 0; k < 330 / DT && [me, ...rivals].some(q => !q.done); k++) { sim.step([sim.autopilot(me)]); for (const e of sim.events.splice(0)) if (e.item && e.sled !== me) got.add(e.item); }
  expect(rivals.every(q => q.done > 0)).toBe(true); expect([...got].sort()).toEqual(["gold", "pin", "smore"]);
});
