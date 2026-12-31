import { expect, test, setDefaultTimeout } from "bun:test";
import { layRings } from "../src/course";
import { LEVELS, type Level } from "../src/levels";
import { realistic } from "../src/real";
import { DT, idle, type Input, makeSled, Sim, type Sled } from "../src/sim";
import { restore } from "../src/ui";
import { clamp, rng } from "../src/util";
import { VALLEY } from "../src/valley";
import { buildWorld, type World } from "../src/world";

setDefaultTimeout(60000);
async function open(path: string, L: Level) {
  const g = Bun.gunzipSync(await Bun.file(`${import.meta.dir}/../${path}`).bytes());
  return buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L);
}
const quay = await open("assets/world.bin", LEVELS[0]), trail = await open("src/real.bin", realistic("trail"));
const worlds = [["loop", quay, 25], ["single-track", trail, 14]] as const;

function straight({ track: t }: World) {
  let best = 0, long = 0, from = 60;
  for (let i = 60; i < t.n - 60; i++) { if (Math.abs(t.curve[i]) > 0.003) from = i + 1; if (i - from > long) { long = i - from; best = Math.round((i + from) / 2); } }
  return best;
}
function riding(w: World, side: number, off = 0, v = 20, human = 0) {
  const sim = new Sim(w), s = makeSled(0, { human }); sim.startRace([s], 1); sim.phase = "run"; sim.count = 0;
  sim.place(s, straight(w), side); s.yaw += off; s.vx = Math.sin(s.yaw) * v; s.vz = -Math.cos(s.yaw) * v; s.passed = w.track.gates.length - 1; sim.steerAssist = [human === 0, human === 1];
  return { sim, s };
}
const gas = (steer = 0): Input => ({ ...idle(), throttle: 1, steer });
const inputs = (s: Sled, input: Input) => (s.human ? [null, input] : [input]);
function both(make: () => ReturnType<typeof riding>, input: Input) {
  const on = make(), off = make(); off.sim.steerAssist = [false, false];
  on.sim.step(inputs(on.s, input)); off.sim.step(inputs(off.s, input)); return { on: on.s, off: off.s };
}

test("old and damaged saves start with assist on for both riders, and each choice is kept", () => {
  for (const steerAssist of [undefined, null, false, "on", 1, {}, [], ["false", 0], { 0: false }]) expect(restore({ settings: { steerAssist } }).settings.steerAssist).toEqual([true, true]);
  expect(restore(null).settings.steerAssist).toEqual([true, true]);
  for (const steerAssist of [[false, false], [true, false], [false, true], [true, true]]) expect(restore(JSON.parse(JSON.stringify(restore({ settings: { steerAssist } })))).settings.steerAssist).toEqual(steerAssist as [boolean, boolean]);
  expect(restore({ settings: { steerAssist: [false, "yes", false] } }).settings.steerAssist).toEqual([false, true]);
});

for (const [name, w, v] of worlds) {
  const half = w.track.half[straight(w)];
  test.each([[1, "right"], [-1, "left"]] as const)(`${name}: heading off the edge on side %d (%s) turns the sled back in`, side => {
    const { on, off } = both(() => riding(w, side * half * 0.85, side * 0.12, v), gas());
    expect(off.assist).toBe(0); expect(on.assist * side).toBeLessThan(-0.1); expect((on.turn - off.turn) * side).toBeLessThan(0);
  });
  test.each([1, -1])(`${name}: hands off the bars from the edge, side %d, the sled stays on with assist and leaves without`, side => {
    const out = (assist: boolean) => { const { sim, s } = riding(w, side * half * 0.8, side * 0.1, v); sim.steerAssist = [assist, false]; let far = 0; for (let k = 0; k < 2 / DT; k++) { sim.step([{ ...idle(), throttle: 0.5 }]); far = Math.max(far, s.out); } return far; };
    expect(out(false)).toBeGreaterThan(1); expect(out(true)).toBeLessThan(0.5);
  });
  test(`${name}: in the middle of a straight every steer is the rider's own`, () => {
    for (const steer of [-1, -0.4, 0, 0.4, 1]) { const { on, off } = both(() => riding(w, 0, 0, v), gas(steer)); expect(on).toEqual(off); }
  });
  test(`${name}: a rider already turning hard away from the edge is left alone`, () => {
    for (const side of [1, -1]) { const { on, off } = both(() => riding(w, side * half * 0.9, side * 0.05, v), gas(-side)); expect(on).toEqual(off); }
  });
}

test("only the steer changes: the rider's input, gas, brake, boost, snowball and drift stay as they were", () => {
  const input: Input = Object.freeze({ throttle: 0.7, brake: 0.2, steer: 0.5, boost: true, drift: true, toss: true, look: true, ahead: 0.3 }), { on, off } = both(() => riding(quay, 9, 0.12, 25), input);
  expect(on.assist).toBeLessThan(-0.1); for (const k of ["throttle", "mode", "charge", "heat", "balls", "drifting"] as const) expect(on[k]).toBe(off[k]); expect(on.drifting).toBe(true);
});
test("a held drift never breaks off because of the assist", () => {
  let helped = 0;
  for (let side = -10; side <= 10; side += 0.5) for (let off = -0.3; off <= 0.3; off += 0.02) for (const steer of [-0.9, -0.3, 0.3, 0.9]) { const s = both(() => riding(quay, side, off, 25), { ...gas(steer), drift: true }).on; expect(s.drifting).toBe(true); helped += Number(s.assist !== 0); }
  expect(helped).toBeGreaterThan(100);
});
test("each rider has their own switch, and flipping it counts from the next tick", () => {
  const choice: [boolean, boolean] = [false, true], sim = new Sim(quay), [a, b] = [0, 1].map(human => makeSled(human, { human })); sim.startRace([a, b], 1); sim.phase = "run"; sim.steerAssist = choice;
  const edge = () => { for (const [s, side] of [[a, 9.5], [b, -9.5]] as const) { sim.place(s, straight(quay), side); s.yaw += Math.sign(side) * 0.12; s.vx = Math.sin(s.yaw) * 25; s.vz = -Math.cos(s.yaw) * 25; } sim.step([gas(), gas()]); return [Math.sign(a.assist), Math.sign(b.assist)]; };
  expect(edge()).toEqual([0, 1]); choice[0] = true; choice[1] = false; expect(edge()).toEqual([-1, 0]); choice[0] = false; expect(edge()).toEqual([0, 0]);
});

type Change = (sim: Sim, s: Sled) => void;
const back: Change = (_, s) => { s.vx *= -1; s.vz *= -1; };
const cases: [string, Change][] = [
  ["a rival", (_, s) => { s.human = -1; }], ["after the finish", (_, s) => { s.done = 9; }], ["on the grid", sim => { sim.phase = "grid"; sim.count = 3; }],
  ["in free ride and in lessons", sim => { sim.mode = "ride"; }], ["going the wrong way", (sim, s) => { s.yaw += Math.PI; back(sim, s); }], ["reversing", back], ["sitting still", (_, s) => { s.vx = s.vz = 0; }],
  ["in the air", (_, s) => { s.grounded = false; s.y += 9; s.air = 1; }], ["buried", (_, s) => { s.buried = true; }], ["rebuilding", (_, s) => { s.dead = 1; }], ["parked", (_, s) => { s.parked = true; }],
  ["far off the trail", (_, s) => { s.out = 25; }], ["lost", (_, s) => { s.lost = true; }],
];
test.each(cases)("no help %s", (_, change) => {
  const make = () => { const r = riding(quay, 9.5, 0.12, 25); r.s.assist = 0.5; change(r.sim, r.s); return r; }, { on, off } = both(make, gas());
  expect(on.assist).toBe(0); expect(on).toEqual(off);
});
test("no help in the ring race", async () => {
  const w = await open("assets/valley.bin", VALLEY), fly = (assist: boolean) => { const sim = new Sim(w), s = makeSled(0, { human: 0 }); sim.steerAssist = [assist, assist]; sim.startRace([s], 1, layRings(w)); sim.count = DT; for (let k = 0; k < 3 / DT; k++) sim.step([gas(0.4)]); return s; };
  expect(fly(true)).toEqual(fly(false));
});

function novice(w: World, seed: number, assist: boolean, seconds: number) {
  const sim = new Sim(w), me = makeSled(0, { human: 0 }), R = rng(300 + seed); sim.startRace([me], 1); sim.count = DT; sim.steerAssist = [assist, false];
  let press = idle(), look = 0, slip = 6 + R() * 6, until = 0, jerk = 0, off = 0, tows = 0;
  for (let k = 0; k * DT < seconds && !me.done; k++) {
    const now = k * DT; if (me.dead <= 0 && (me.away > 1.95 || me.buried || me.stuck > 3)) { sim.toTrail(me); tows++; }
    if (now >= slip) { until = now + 0.35; slip = now + 6 + R() * 4; jerk = R() > 0.5 ? 0.9 : -0.9; }
    if (now >= look) { look = now + 0.2; const a = sim.autopilot(me); press = { ...a, boost: false, toss: false, drift: false, steer: clamp(a.steer * 0.9 + (R() - 0.5) * 0.3, -1, 1) }; }
    sim.step([now < until ? { ...press, steer: jerk } : press]); sim.events.length = 0;
    if (me.out > 1) off += DT;
  }
  return { off, tows, along: me.done ? w.track.length : me.laps * w.track.length + me.along };
}
test.each([["loop", quay, 0.7], ["single-track", trail, 0.35]] as const)("%s: a clumsy rider spends far less time off the trail, needs no more tows and gets no less far", (name, w, share) => {
  const run = (assist: boolean) => [0, 1, 2, 3, 4, 5].map(seed => novice(w, seed, assist, 150)), sum = (l: ReturnType<typeof run>, k: "off" | "tows" | "along") => l.reduce((a, r) => a + r[k], 0), off = run(false), on = run(true);
  console.log(name, "seconds off the trail", sum(off, "off").toFixed(1), "->", sum(on, "off").toFixed(1), "tows", sum(off, "tows"), "->", sum(on, "tows"), "metres", sum(off, "along").toFixed(0), "->", sum(on, "along").toFixed(0));
  expect(sum(off, "off")).toBeGreaterThan(20); expect(sum(on, "off")).toBeLessThan(sum(off, "off") * share); expect(sum(on, "tows")).toBeLessThanOrEqual(sum(off, "tows")); expect(sum(on, "along")).toBeGreaterThan(sum(off, "along") * 0.97);
});
