import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { layRings } from "../src/course";
import { tierOf } from "../src/difficulty";
import { FAST, Logbook } from "../src/logbook";
import { realistic } from "../src/real";
import { RIVALS } from "../src/rider";
import { airspeed, DT, idle, makeSled, MPH, Sim, type Sled, SONIC, speedOf } from "../src/sim";
import { gateHalf } from "../src/track";
import { fastRace, restore } from "../src/ui";
import { levelOf, MAPS, VALLEY } from "../src/valley";
import { buildWorld, height } from "../src/world";

const read = async (name: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../${name}.bin`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const valley = buildWorld(await read("assets/valley"), VALLEY), canyon = buildWorld(await read("assets/valley"), levelOf("canyon")), LANE = [-422.61, -2248.348, 2.02458] as const, mph = (s: Sled) => airspeed(s) * MPH;
function grid(fast: boolean, w = valley, rings = false) {
  const sim = new Sim(w), both = [0, 1].map(i => makeSled(i, { human: i, tuned: true })), rival = makeSled(2, { tuned: true });
  sim.fast = fast; sim.startRace([rival, ...both], 1, rings ? layRings(w) : null); sim.phase = "run"; sim.count = 0;
  return { sim, both, rival };
}
function lake(fast: boolean, change: (sim: Sim) => void = () => {}) {
  const g = grid(fast), booms: number[] = [], top = [0, 0]; change(g.sim); g.both.forEach((s, i) => g.sim.put(s, LANE[0] + 14 * i, LANE[1] + 28 * i, LANE[2]));
  for (let k = 0; k < 12 / DT; k++) { g.sim.step(g.both.map(() => ({ ...idle(), throttle: 1 }))); g.both.forEach((s, i) => { top[i] = Math.max(top[i], speedOf(s)); }); for (const e of g.sim.events.splice(0)) if (e.name === "sonic") booms.push(e.sled.human); }
  return { ...g, booms, top: top.map(v => v * MPH) };
}

test("each map starts at the speed it was designed for, and a choice is kept for that map only", () => {
  for (const raw of [null, {}, { settings: { fast: false } }, { settings: { toured: true, track: "lake", speed: { lake: 1, canyon: "false", valley: null } } }, { settings: { speed: "fast" } }, { settings: { speed: { nowhere: true, valley: true, quay: false } } }]) {
    const { settings } = restore(raw); expect(settings.speed).toEqual({}); expect(MAPS.filter(l => fastRace(settings, l.id)).map(l => l.id).sort()).toEqual(["canyon", "valley"]);
  }
  const speed = { lake: true, canyon: false }, { settings } = restore(JSON.parse(JSON.stringify(restore({ settings: { toured: true, track: "lake", speed } }))));
  expect(settings.speed).toEqual(speed); expect((["lake", "canyon", "valley", "quay"] as const).map(id => fastRace(settings, id))).toEqual([true, false, true, false]);
});

test("an older save with the one tick keeps it for the map it was on", () => {
  const old = (track: string, fast: unknown) => restore({ settings: { toured: true, track, fast } }).settings.speed;
  expect(old("quay", true)).toEqual({ quay: true }); expect(old("canyon", true)).toEqual({});
  for (const fast of [false, "true", 1, {}, null]) for (const track of ["quay", "canyon"]) expect(old(track, fast)).toEqual({});
  expect(restore({ settings: { toured: true, track: "quay", fast: true, speed: {} } }).settings.speed).toEqual({});
});

test("horses keep every race stock, and the map's speed comes back with the snowmobiles", () => {
  for (const track of ["lake", "iceway", "canyon", "valley", "real"] as const) {
    const { settings } = restore({ settings: { track, toured: true, horses: true, speed: { [track]: true } } });
    expect(settings.track).toBe(track); expect(fastRace(settings)).toBe(false);
    settings.horses = false; expect(fastRace(settings)).toBe(true);
    settings.speed[track] = false; expect(fastRace(settings)).toBe(false);
  }
});

test("in a 500 mph race both riders get there on the gas alone, with one boom each", () => {
  const { booms, top } = lake(true);
  for (const v of top) expect(v).toBeCloseTo(500, 1);
  expect(booms.sort()).toEqual([0, 1]);
});

test("a normal race, and a 500 mph race on horses, leave the engines stock", () => {
  for (const { booms, top } of [lake(false), lake(true, sim => { sim.wheelies = false; })]) { expect(Math.max(...top)).toBeLessThan(170); expect(booms).toEqual([]); }
});

test("everybody has the engine of the race class: 500 mph, Standard, horses, stunt vehicles and the free ride", () => {
  for (const fast of [true, false]) { const { sim, both, rival } = grid(fast); for (const s of [...both, rival]) { expect(sim.souped(s)).toBe(fast); expect(s.tuned).toBe(fast); } }
  const sim = new Sim(valley), me = makeSled(0, { human: 0, tuned: true }), boat = makeSled(1, { human: 1, craft: "iceboat" }), rival = makeSled(2);
  sim.fast = true; sim.startRace([me, boat, rival], 1); expect([me, boat, rival].map(s => sim.souped(s) && s.tuned)).toEqual([true, false, true]);
  sim.wheelies = false; sim.startRace([me, rival], 1); expect([me, rival].map(s => sim.souped(s) || s.tuned)).toEqual([false, false]);
  const ride = new Sim(valley), mine = makeSled(0, { human: 0, tuned: true }), other = makeSled(1, { tuned: true }); ride.sleds = [mine, other]; expect([mine, other].map(s => ride.souped(s))).toEqual([true, false]);
});

function alone(w: typeof valley, tier: number, rings = false) {
  const sim = new Sim(w), me = makeSled(0, { human: 0 }), rivals = RIVALS.slice(0, 3).map((r, i) => makeSled(i + 1, { model: r.sled, lane: (i * 5) % 7 - 3 })), peak = rivals.map(() => 0); let hurt = 0;
  sim.fast = true; sim.tier = tierOf(tier); sim.startRace([...rivals, me], 1, rings ? layRings(w) : null); sim.phase = "run"; sim.count = 0;
  for (let k = 0; k < 400 / DT && rivals.some(s => !s.done); k++) { if (k % 2 === 0) sim.pace(); sim.step([idle()]); rivals.forEach((s, i) => { if (!s.done) peak[i] = Math.max(peak[i], mph(s)); }); for (const e of sim.events.splice(0)) if (e.name === "wreck") hurt++; }
  return { rivals, peak, hurt };
}
test("Quick and Fierce rivals reach 500 mph on a long straight, even when they lead, and brake for the bends", () => {
  for (const tier of [1, 2]) { const { rivals, peak, hurt } = alone(canyon, tier); expect(rivals.every(s => s.done > 0)).toBe(true); expect(Math.max(...peak)).toBeGreaterThan(499); expect(Math.min(...peak)).toBeGreaterThan(450); expect(Math.max(...peak)).toBeLessThanOrEqual(500.001); expect(hurt).toBeLessThanOrEqual(1); }
});
test("Quick and Fierce rivals reach 500 mph between the rings, and hardly miss one", () => {
  for (const tier of [1, 2]) { const { rivals, peak } = alone(valley, tier, true); expect(rivals.every(s => s.done > 0)).toBe(true); expect(Math.min(...peak)).toBeGreaterThan(499); expect(Math.max(...peak)).toBeLessThanOrEqual(500.001); expect(Math.max(...rivals.map(s => s.missed))).toBeLessThanOrEqual(1); }
});
test("gentler rivals ask less of the same engine, on the snow and in the air", () => {
  for (const [w, rings] of [[canyon, false], [valley, true]] as const) {
    const [extra, easy, quick] = [3, 0, 1].map(tier => alone(w, tier, rings)), quickest = (r: typeof extra) => Math.min(...r.rivals.map(s => s.done));
    for (const r of [extra, easy]) expect(r.rivals.every(s => s.done > 0)).toBe(true);
    expect(quickest(extra)).toBeGreaterThan(quickest(easy)); expect(quickest(easy)).toBeGreaterThan(quickest(quick));
    if (rings) expect(Math.max(...extra.peak)).toBeLessThan(300);
  }
});

test("a 500 mph ring race is finished by everybody, and the sleds calm down after the last ring", () => {
  const { sim, both, rival } = grid(true, valley, true), top = [0, 0]; let late = 0, calm = 0;
  for (let k = 0; k < 400 / DT && calm < 8 / DT; k++) {
    sim.step(both.map(s => sim.autopilot(s))); both.forEach((s, i) => { top[i] = Math.max(top[i], mph(s)); });
    if ([...both, rival].every(s => s.done)) calm++; for (const e of sim.events.splice(0)) if (e.name === "sonic" && e.sled.done) late++;
  }
  for (const s of [...both, rival]) { expect(s.done).toBeGreaterThan(0); expect(mph(s)).toBeLessThan(160); }
  expect(Math.min(...top)).toBeGreaterThan(450); expect(Math.max(...top)).toBeLessThanOrEqual(SONIC * MPH + 1e-6); expect(late).toBe(0);
});

test("a finish line on the narrow single-track counts at 500 mph, at any part of its width", async () => {
  const w = buildWorld(await read("src/real"), realistic("trail")), t = w.track, last = t.gates.length - 1, i = t.gates[last];
  for (const side of [-0.95, 0, 0.95]) for (const back of [12, 12.7, 13.4]) {
    const { sim, both: [s] } = grid(true, w), yaw = Math.atan2(t.tx[i], -t.tz[i]); sim.place(s, i - 6, 0); s.passed = last; s.yaw = yaw;
    s.x = t.x[i] - t.tz[i] * side * t.half[i] - t.tx[i] * back; s.z = t.z[i] + t.tx[i] * side * t.half[i] - t.tz[i] * back; s.vx = Math.sin(yaw) * SONIC; s.vz = -Math.cos(yaw) * SONIC;
    for (let k = 0; k < 0.3 / DT; k++) sim.step([{ ...idle(), throttle: 1 }]);
    expect(s.done).toBeGreaterThan(0);
  }
});

function slant(w: typeof valley, k: number, side: number, turn: number, back: number) {
  const { sim, both: [s] } = grid(true, w), t = w.track, i = t.gates[k], yaw = Math.atan2(t.tx[i], -t.tz[i]) + turn, off = side - back * Math.tan(turn);
  sim.place(s, i - 2, off); Object.assign(s, { x: t.x[i] - t.tx[i] * back - t.tz[i] * off, z: t.z[i] - t.tz[i] * back + t.tx[i] * off, yaw, vx: Math.sin(yaw) * SONIC, vz: -Math.cos(yaw) * SONIC, laps: 0, passed: k, score: 0 });
  s.y = height(w, s.x, s.z); sim.events.length = 0;
  for (let n = 0; n < 4; n++) sim.step([{ ...idle(), throttle: 1 }]);
  return { s, paid: sim.events.filter(e => e.name === "gate" && !e.wide).length, home: sim.events.filter(e => e.name === "finish").length };
}
const TURN = Math.PI / 15, BACKS = Array.from({ length: 8 }, (_, k) => 2.35 + (k / 8) * SONIC * DT);

test("a slanted pass at 500 mph pays once just inside the beams and never just outside, wherever the steps fall", () => {
  const half = gateHalf(valley.track, valley.track.gates[1]);
  for (const turn of [-TURN, TURN]) for (const edge of [-1, 1]) for (const back of BACKS) {
    const at = (gap: number) => { const { s, paid } = slant(valley, 1, edge * (half + gap), turn, back); return { paid, score: s.score, passed: s.passed }; };
    expect(at(-0.12)).toEqual({ paid: 1, score: 100, passed: 2 });
    expect(at(0.12)).toEqual({ paid: 0, score: 0, passed: 2 });
  }
});

test("a slanted finish at 500 mph counts just inside the double-wide beams of the single-track, and one just outside does not", async () => {
  const w = buildWorld(await read("src/real"), realistic("trail")), t = w.track, last = t.gates.length - 1, half = gateHalf(t, t.gates[last]);
  for (const turn of [-TURN, TURN]) for (const edge of [-1, 1]) for (const back of BACKS) {
    const inside = slant(w, last, edge * (half - 0.12), turn, back), wide = slant(w, last, edge * (half + 0.12), turn, back);
    expect(inside.home).toBe(1); expect(inside.s.done).toBeGreaterThan(0);
    expect(wide.home).toBe(0); expect(wide.s.passed).toBe(last);
  }
});

test("its runs have lists of their own", () => {
  const book = new Logbook(null), run = (route: string, time: number) => book.record({ track: "quay", route, name: "Sam", points: 0, time });
  run("1 lap", 80); run("1 lap" + FAST, 70);
  expect(book.top("quay", "1 lap", "time").map(r => r.time)).toEqual([80]); expect(book.top("quay", "1 lap" + FAST, "time").map(r => r.time)).toEqual([70]);
});
