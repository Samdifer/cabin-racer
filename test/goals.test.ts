import { afterAll, expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { layRings } from "../src/course";
import { awards, called, type Goal, goalFor, goalStat, goalText, newRun, note, PERFECT, type Run } from "../src/goals";
import { Logbook } from "../src/logbook";
import { DT, idle, makeSled, Sim, type SimEvent, type Sled } from "../src/sim";
import { STUNTS } from "../src/stunts";
import { STEP } from "../src/track";
import { awardTable, results } from "../src/ui";
import { VALLEY } from "../src/valley";
import { buildWorld, height } from "../src/world";

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/valley.bin`).arrayBuffer())), raw = g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer;
const valley = buildWorld(raw, VALLEY), [lake, , canyon] = STUNTS.map(l => buildWorld(raw, l)), lips = lake.track.jumps.map(j => j * STEP);
function aloft(up = 14, tweak: (s: Sled) => void = () => {}, w = valley) {
  const sim = new Sim(w), s = makeSled(0, { human: 0 }); sim.startRace([s], 1); sim.phase = "run"; sim.count = 0; sim.place(s, 40, 0);
  Object.assign(s, { safe: 0, charge: 0.2, vx: Math.sin(s.yaw) * 30, vz: -Math.cos(s.yaw) * 30, y: height(w, s.x, s.z) + up, vy: 5, grounded: false }); tweak(s);
  const heard: SimEvent[] = [], run = (sec: number, drive: (s: Sled) => Partial<ReturnType<typeof idle>> = () => ({}), stop = () => false) => { for (let k = 0; k < sec / DT && !stop(); k++) { sim.step([{ ...idle(), ...drive(s) }]); heard.push(...sim.events.splice(0)); } };
  return { sim, s, heard, run, of: (name: string) => heard.filter(e => e.name === name) };
}
const flips = (n: number) => (s: Sled) => (!s.grounded && s.tricks < n && s.flip === s.flipWant ? { drift: true, brake: 1 } : {});
const tell = (s: Sled, name: SimEvent["name"], power = 1, more: Partial<SimEvent> = {}) => note({ name, sled: s, x: 0, y: 0, z: 0, power, ...more }, 3);
const rider = (goal?: Goal) => { const s = makeSled(0, { human: 0 }); s.run = newRun(goal); return s; };
const aim = (kind: Goal["kind"], target: number): Goal => ({ kind, target, value: 0, streak: 0, closed: false, won: false });

test("a trick says its name, the points and the charge it gave, and a chain pays more", () => {
  const r = aloft(14, s => { s.vy = 20; }); r.run(4, flips(2), () => r.s.grounded); const tricks = r.of("trick");
  expect(tricks.map(e => [e.what, e.power, e.paid])).toEqual([["Backflip", 1, 250], ["Backflip", 2, 500]]);
  for (const e of tricks) expect(e.gain).toBeCloseTo(0.25, 5);
  const [landed] = r.of("landed"); expect(landed.paid).toBe(PERFECT); expect(r.s.run.trick).toEqual({ name: "Backflip x2", points: 750 + PERFECT }); expect(r.s.run.trickStreak).toBe(1);
  const land = r.of("land")[0]; expect(land.bad).toBe(false); expect(r.s.run.air).toBeGreaterThan(1);
});

test("a full tank gains nothing, and the event says so", () => {
  const r = aloft(14, s => { s.charge = 1; }); r.run(4, flips(1), () => r.s.grounded); expect(r.of("trick")[0].gain).toBeCloseTo(0, 5);
});

test("+500 is only for a finished trick landed straight", () => {
  const plain = aloft(); plain.run(4, undefined, () => plain.s.grounded); expect(plain.of("landed")).toEqual([]); expect(plain.s.run.air).toBeGreaterThan(0.8);
  const crooked = aloft(14, s => { s.yaw += 0.5; }); crooked.run(4, flips(1), () => crooked.s.grounded); expect(crooked.of("landed").map(e => e.paid)).toEqual([0]); expect(crooked.s.run.trickStreak).toBe(1);
  const half = aloft(14, s => { s.tricks = 1; s.flip = 0; s.flipWant = Math.PI * 2; s.run.trickStreak = 2; s.vy = -20; }); half.run(4, undefined, () => half.s.grounded);
  expect(half.of("landed")).toEqual([]); expect(half.s.run.trickStreak).toBe(0); expect(half.s.run.mistakes).toBeGreaterThan(0);
});

test("a wreck in the air takes the tricks of that jump with it", () => {
  const r = aloft(40); r.run(3, flips(1), () => r.s.tricks === 1); r.sim.wreck(r.s); expect(r.s.tricks).toBe(0); r.run(4); expect(r.of("landed")).toEqual([]); expect(r.s.run).toMatchObject({ rescued: true, trickStreak: 0, crashes: 1 }); expect(r.s.run.crash).toBeGreaterThan(20);
});

test("three landed in a row, and a botch starts again but keeps the best", () => {
  const s = rider(); for (let k = 0; k < 3; k++) { tell(s, "trick", 1, { what: "Backflip", paid: 250 }); tell(s, "landed", 1, { paid: 0 }); }
  expect(s.run.bestTrickStreak).toBe(3); tell(s, "land", 1, { bad: true }); expect([s.run.trickStreak, s.run.bestTrickStreak]).toEqual([0, 3]);
  for (const name of ["wreck", "buried", "short", "long", "rebuild", "retry"] as const) { const q = rider(); tell(q, "landed"); tell(q, name); expect(q.run.trickStreak, name).toBe(0); expect(q.run.rescued, name).toBe(true); }
});

test("each course has its own goal", () => {
  expect(goalFor(lake, null)).toMatchObject({ kind: "points", target: 1000 }); expect(goalFor(canyon, null)).toMatchObject({ kind: "jumps", target: 2 });
  const course = layRings(valley), rings = goalFor(valley, course), gates = goalFor(valley, null); expect(rings.kind).toBe("rings"); expect(rings.target).toBeLessThanOrEqual(course.rings.length); expect(gates.kind).toBe("gates"); expect(gates.target).toBeLessThan(valley.track.gates.length);
  for (const q of [rings, gates]) { expect(q.target).toBeGreaterThan(0); expect(q.target).toBeLessThanOrEqual(8); }
});

test("Lake Launch counts the score at the third checkpoint, its own pay included, and nothing after it", () => {
  for (const trick of [false, true]) {
    const sim = new Sim(lake), s = makeSled(0, { human: 0 }); sim.startRace([s], 1); sim.phase = "run"; sim.count = 0; let at = 0, decided = 0;
    for (let k = 0; k < 60 / DT && !s.run.goal.closed; k++) { const flip = trick && !s.grounded && !s.tricks && s.along > lips[2]; sim.step([{ ...idle(), throttle: 1, brake: flip ? 1 : 0, drift: flip }]); for (const e of sim.events.splice(0)) { if (e.name === "gate" && e.power === 4) at = s.score; if (e.name === "goal") decided++; } }
    expect(s.passed).toBe(4); expect(decided).toBe(1); expect(s.run.goal).toMatchObject({ value: at, closed: true, won: at >= 1000 }); expect(s.run.goal.won).toBe(trick);
    const was = { ...s.run.goal }; s.score += 5000; for (let k = 0; k < 1 / DT; k++) sim.step([{ ...idle(), throttle: 1 }]); expect(s.run.goal).toEqual(was);
  }
});

test("going round the third checkpoint still closes the Lake goal, without its pay", () => {
  const s = rider(aim("points", 1000)); s.score = 900; expect(tell(s, "gate", 3)).toBe(false); expect(tell(s, "gate", 4, { wide: true })).toBe(true); expect(s.run.goal).toMatchObject({ value: 900, closed: true, won: false }); expect(s.run.mistakes).toBe(1);
  s.score = 4000; expect(tell(s, "gate", 5)).toBe(false); expect(s.run.goal.value).toBe(900);
});

test("a streak breaks on a miss or a rescue, is won once, and keeps its best", () => {
  for (const kind of ["gates", "rings"] as const) {
    const s = rider(aim(kind, 3)); tell(s, "gate"); tell(s, "gate"); tell(s, kind === "gates" ? "gate" : "missed", 1, { wide: kind === "gates" }); expect(s.run.goal).toMatchObject({ value: 2, streak: 0, won: false });
    expect([1, 2, 3, 4].map(() => tell(s, "gate"))).toEqual([false, false, true, false]); expect(s.run.goal).toMatchObject({ value: 4, won: true, closed: false });
    called(s); expect(s.run.goal).toMatchObject({ value: 4, streak: 0, won: true }); tell(s, "finish"); expect(s.run.goal.closed).toBe(true);
  }
});

test("a clean canyon is every jump of every lap, and no help", () => {
  const lap = (n: number, spoil: (s: Sled) => void = () => {}) => { const s = rider(aim("jumps", 2)); spoil(s); for (let k = 0; k < n; k++) tell(s, "cleared"); expect(s.run.cleanCanyon).toBe(false); tell(s, "finish"); return s.run; };
  expect(lap(6)).toMatchObject({ cleanCanyon: true, rescued: false, goal: { value: 6, won: true, closed: true } }); expect(lap(5).cleanCanyon).toBe(false);
  for (const spoil of [called, (s: Sled) => tell(s, "short"), (s: Sled) => tell(s, "retry"), (s: Sled) => tell(s, "wreck"), (s: Sled) => tell(s, "buried"), (s: Sled) => tell(s, "land", 1, { bad: true })]) expect(lap(6, s => { spoil(s); }).cleanCanyon).toBe(false);
});

test("a tow by Tom and a silent return to the trail are both rescues", () => {
  const towed = rider(); called(towed); expect(towed.run).toMatchObject({ rescued: true, mistakes: 1 }); const again = rider(); again.dead = 1; called(again); expect(again.run.mistakes).toBe(0);
  const r = aloft(); expect(r.s.run.rescued).toBe(false); r.sim.toTrail(r.s); expect(r.s.run.rescued).toBe(true);
});

test("both kinds of hit count for the thrower, and never for a finished one", () => {
  for (const boom of [false, true]) for (const done of [0, 50]) {
    const sim = new Sim(valley), me = makeSled(0, { human: 0 }), o = makeSled(1, { human: 1 }); sim.boom = boom; sim.startRide([me, o]); sim.place(me, 240, 0); sim.place(o, 300, 0); me.safe = o.safe = 0; me.done = done; sim.toss(me);
    Object.assign(sim.balls[0], { x: o.x, z: o.z, y: height(valley, o.x, o.z) + 1.5, vx: 0, vy: 0, vz: 0, aim: null }); sim.step([idle(), idle()]); expect(sim.events.some(e => e.name === (boom ? "wreck" : "snowed"))).toBe(true); expect([me.run.hits, o.run.hits]).toEqual([done ? 0 : 1, 0]);
    if (boom) expect(o.run).toMatchObject({ rescued: true, mistakes: 0 });
  }
});

test("a finisher's figures stand still, and a new race starts with new ones", () => {
  const r = aloft(); r.run(1); r.s.done = 60; const was = structuredClone({ ...r.s.run, was: 0 }), { score } = r.s; r.run(3, flips(1)); r.sim.wreck(r.s); expect({ ...r.s.run, was: 0 }).toEqual(was); expect(r.s.score).toBe(score);
  r.sim.startRace([r.s], 1); expect(r.s.run).toEqual(newRun(goalFor(valley, null))); r.s.run.rescued = true; r.sim.startRide([r.s]); expect(r.s.run.rescued).toBe(false); expect(makeSled(1).run).not.toBe(makeSled(2).run);
});

const did = (o: Partial<Run>): Run => ({ ...newRun(aim("gates", 3)), ...o });
test("six awards: shared ties, no winner where nobody did it, and nobody unfinished is clean", () => {
  const of = (a: Partial<Run>, b: Partial<Run>, done = [60, 61]) => Object.fromEntries(awards([{ run: did(a), done: done[0] }, { run: did(b), done: done[1] }]).map(x => [x.title, x]));
  const none = of({}, {}); expect(Object.keys(none)).toEqual(["Biggest Air", "Fastest Speed", "Most Snowball Hits", "Best Trick", "Cleanest Driver", "Most Spectacular Crash"]);
  for (const [title, a] of Object.entries(none)) if (title === "Cleanest Driver") expect(a).toMatchObject({ winners: [0, 1], stats: ["No mistakes", "No mistakes"] }); else expect(a, title).toMatchObject({ winners: [], stats: ["–", "–"] });
  const some = of({ air: 2.004, speed: 40, hits: 2, trick: { name: "Backflip", points: 750 } }, { air: 2.001, speed: 50, hits: 1, crash: 30, mistakes: 1, rescued: true });
  expect(some["Biggest Air"]).toMatchObject({ winners: [0, 1], stats: ["2.00 s", "2.00 s"] }); expect(some["Fastest Speed"].winners).toEqual([1]); expect(some["Most Snowball Hits"].winners).toEqual([0]); expect(some["Best Trick"]).toMatchObject({ winners: [0], stats: ["Backflip +750", "–"] }); expect(some["Cleanest Driver"]).toMatchObject({ winners: [0], stats: ["No mistakes", "1 mistake"] }); expect(some["Most Spectacular Crash"].winners).toEqual([1]);
  expect(of({}, { mistakes: 3 }, [0, 60])["Cleanest Driver"]).toMatchObject({ winners: [1], stats: ["DNF", "3 mistakes"] }); expect(of({}, {}, [0, 0])["Cleanest Driver"].winners).toEqual([]); expect(of({ rescued: true }, {})["Cleanest Driver"].winners).toEqual([1]);
});

test("the goal reads as progress, as won, as missed, and next to the best before", () => {
  const q = aim("points", 1000); q.value = 340; expect(goalText(q, 1250)).toBe("Goal 340 of 1,000 pts by checkpoint 3 · Best 1,250"); expect(goalStat(q, 0)).toBe("340 · Not finished");
  q.closed = true; expect(goalText(q, 0)).toBe("Goal missed · 340 of 1,000 pts by checkpoint 3"); expect(goalStat(q, 1250)).toBe("Missed · 340 · Best 1,250");
  q.value = 1300; q.won = true; expect(goalText(q, 1250)).toBe("Goal! 1,300 pts by checkpoint 3"); expect(goalStat(q, 1250)).toBe("Won · 1,300 · New best");
});

test("saves keep each rider's goals, and drop damaged ones", () => {
  const packs = [{ balance: 5, goals: { "lap-lake": 1300, "lap-3": -2, rings: "7", "a b": 4, "rings-1": 6.5, "lap-canyon-3": 6 } }, { balance: 7 }], book = new Logbook({ packs });
  expect(book.packs[0].goals).toEqual({ "lap-lake": 1300, "lap-canyon-3": 6 }); expect(book.packs[1].goals).toBeUndefined(); expect(book.packs[1].balance).toBe(7);
  for (const goals of [null, 3, "x", []]) expect(new Logbook({ packs: [{ goals }] }).packs[0]).not.toHaveProperty("goals");
});

const had = Object.getOwnPropertyDescriptor(globalThis, "document"); afterAll(() => { if (had) Object.defineProperty(globalThis, "document", had); else Reflect.deleteProperty(globalThis, "document"); });
test("the results put both riders, told apart by number, next to the six awards", () => {
  class Bit { kids: (Bit | string)[] = []; append(...k: (Bit | string)[]) { this.kids.push(...k); } setAttribute() {} toggleAttribute() {} addEventListener() {} get text(): string { return this.kids.map(k => typeof k === "string" ? k : k.text).join("|"); } }
  Object.assign(globalThis, { document: { createElement: () => new Bit() } });
  const sam = { name: "Sam", done: 60, before: 0 }, runs = [did({ hits: 2 }), did({ hits: 1 })], row = { name: "Sam", time: 60, best: 60, points: 10, human: true };
  const show = (n: number) => (results([row, row].slice(0, n), "", [], () => {}, () => {}, awardTable(runs.slice(0, n).map(run => ({ ...sam, run })))) as unknown as Bit).text;
  expect(show(2)).toContain("P1 Sam|P2 Sam"); expect(show(2)).toContain("Most Snowball Hits|★ 2|1"); expect(show(2)).toContain("Race again"); expect(show(1)).toContain("Most Snowball Hits|2"); expect(show(1)).not.toContain("★");
});
