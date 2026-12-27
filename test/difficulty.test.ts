import { expect, test, setDefaultTimeout } from "bun:test";
import { tierOf, TIERS } from "../src/difficulty";
import { layRings, middle, type Course } from "../src/course";
import { LEVELS, type Level } from "../src/levels";
import { RIVALS, SLEDS } from "../src/rider";
import { DT, idle, type Input, makeSled, Sim, type Sled, speedOf } from "../src/sim";
import { STEP } from "../src/track";
import { restore } from "../src/ui";
import { clamp, wrapAngle } from "../src/util";
import { VALLEY } from "../src/valley";
import { buildWorld, type World } from "../src/world";

setDefaultTimeout(60000);
async function open(L: Level) { const g = Bun.gunzipSync(await Bun.file(`${import.meta.dir}/../assets/${L.survey}.bin`).bytes()); return buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L); }
const quay = await open(LEVELS[0]), EASIEST = TIERS[0];

function beginner(sim: Sim, me: Sled, top: number) {
  const { track: t } = sim.world, seen: number[] = [], falls = [18, 47];
  return (): Input => {
    const v = speedOf(me), at = Math.round(me.along / STEP);
    if (sim.time > (falls[0] ?? Infinity) || me.away > 2 || me.stuck > 2.2) { if (sim.time > falls[0]) falls.shift(); sim.toTrail(me); return idle(); }
    const k = (at + Math.round((10 + v * 0.5) / STEP)) % t.n; seen.push(wrapAngle(Math.atan2(t.x[k] - me.x, -(t.z[k] - me.z)) - me.yaw));
    let bend = 0.004; for (let q = 4; q < 20 + v * 1.1; q += 3) bend = Math.max(bend, Math.abs(t.curve[(at + q) % t.n]));
    const off = seen[Math.max(0, seen.length - 30)], want = Math.min(top, (0.72 * SLEDS[me.model].turn) / bend), go = sim.time > 2 && sim.time % 11 < 10;
    return { ...idle(), throttle: go && v < want ? 1 : 0, brake: v > want + 3 ? 0.7 : 0, steer: Math.abs(off) > 0.04 ? clamp(off * 2.2, -0.85, 0.85) : 0 };
  };
}
function flier(sim: Sim, me: Sled, course: Course) {
  const seen: [number, number][] = [];
  return (): Input => {
    if (!me.flight || sim.time < 2) return idle();
    const m = middle(course.rings[me.ring % course.rings.length], sim.time), away = Math.hypot(m.x - me.x, m.z - me.z); seen.push([wrapAngle(Math.atan2(m.x - me.x, -(m.z - me.z)) - me.yaw), Math.atan2(m.y - me.y, Math.max(20, away))]);
    const [off, up] = seen[Math.max(0, seen.length - 36)]; return { ...idle(), throttle: sim.time % 9 < 5.5 ? 1 : 0.3, steer: Math.abs(off) > 0.08 ? clamp(off * 2, -0.8, 0.8) : 0, ahead: clamp(up / 0.95, -1, 1) };
  };
}
function race(w: World, id: number, top: number, limit: number, course: Course | null = null) {
  const sim = new Sim(w), me = makeSled(0, { human: 0 }); sim.tier = tierOf(id);
  const ai = RIVALS.slice(0, 6).map((r, i) => makeSled(1 + i, { model: r.sled, lane: ((i * 5) % 7) - 3, skill: sim.tier.skill }));
  sim.startRace([...ai, me], 1, course);
  const drive = !top ? idle : course ? flier(sim, me, course) : beginner(sim, me, top), count: Record<string, number> = {};
  for (let k = 0; k < limit / DT && (top ? sim.sleds : ai).some(s => !s.done); k++) {
    sim.step([sim.phase === "run" ? drive() : idle()]); sim.pace();
    for (const e of sim.events) if (e.sled !== me) count[e.name] = (count[e.name] ?? 0) + 1; sim.events.length = 0;
  }
  return { me, ai, count };
}

test("the menu starts with Extra Easy, and a saved choice keeps its meaning", () => {
  expect(TIERS.map(t => [t.id, t.name])).toEqual([[3, "Extra Easy"], [0, "Easy"], [1, "Quick"], [2, "Fierce"]]);
  for (const { id } of TIERS) expect(restore({ settings: { level: id } }).settings.level).toBe(id);
  for (const level of [undefined, 4, "3", null]) expect(restore({ settings: { level } }).settings.level).toBe(1);
});
test("the first three keep the pace they always had, ahead of the players and behind", () => {
  for (const [id, level] of [[0, 0.88], [1, 0.96], [2, 1.02]]) {
    const sim = new Sim(quay), me = makeSled(0, { human: 0 }), ai = [1, 2, 3].map(i => makeSled(i)); sim.tier = tierOf(id); sim.startRide([me, ...ai]);
    me.s = 1000; ai[0].s = 1500; ai[1].s = 1110; ai[2].s = 0; sim.pace();
    [level + 0.008 - 0.055, level + 0.016 - 0.0275, level + 0.024 + 0.055].forEach((skill, i) => expect(ai[i].skill).toBeCloseTo(skill, 9)); expect(sim.tier.keen).toBe(id); expect(sim.tier.boosts).toBe(true);
  }
});
test("Extra Easy rivals never speed up to catch somebody", () => {
  const sim = new Sim(quay), me = makeSled(0, { human: 0 }), a = makeSled(1); sim.tier = EASIEST; sim.startRide([me, a]);
  me.s = 1000; a.s = 1000; sim.pace(); const level = a.skill; a.s = 0; sim.pace(); expect(a.skill).toBe(level); a.s = 2000; sim.pace(); expect(a.skill).toBeLessThan(level);
});
test.each([48, 40])("somebody new who stays under %d m/s beats every Extra Easy rival, and none of the Easy ones", top => {
  const soft = race(quay, 3, top, 400), hard = race(quay, 0, top, 400);
  console.log("beginner", soft.me.done.toFixed(0), "Extra Easy", soft.ai.map(s => s.done.toFixed(0)).join(" "), "Easy", hard.ai.map(s => s.done.toFixed(0)).join(" "));
  expect(soft.me.place).toBe(1); expect(soft.ai.every(s => s.done > 0)).toBe(true); expect(soft.count.toss ?? 0).toBe(0); expect(soft.count.boost ?? 0).toBe(0);
  expect(hard.me.place).toBe(7); expect(hard.count.toss).toBeGreaterThan(0); expect(hard.count.boost).toBeGreaterThan(0);
});
test("Extra Easy rivals finish even when the player never leaves the start", () => {
  const { ai } = race(quay, 3, 0, 400); for (const s of ai) expect(s.done).toBeGreaterThan(0);
});
test("in the air Extra Easy rivals stay up, reach every ring and lose to somebody new", async () => {
  const w = await open(VALLEY), { me, ai } = race(w, 3, 40, 600, layRings(w));
  console.log("beginner", me.done.toFixed(0), "missed", me.missed, "Extra Easy", ai.map(s => s.done.toFixed(0)).join(" "));
  expect(me.place).toBe(1); for (const s of ai) { expect(s.done).toBeGreaterThan(0); expect(s.missed).toBe(0); }
});

test("Extra Easy gives both humans the front row and a brief clear run before rivals get moving", () => {
  const sim = new Sim(quay), a = makeSled(0, { human: 0 }), b = makeSled(1, { human: 1 }), rival = makeSled(2);
  sim.tier = tierOf(3);
  sim.startRace([rival, a, b], 1);
  expect(Math.min(a.along, b.along)).toBeGreaterThan(rival.along);
  const start = rival.along, first = a.along, second = b.along;
  const ride = { ...idle(), throttle: 1 };
  sim.step([ride, ride]);
  expect([a.place, b.place, rival.place]).toEqual([1, 2, 3]);
  while (sim.phase === "grid" || sim.time < 2) sim.step([ride, ride]);
  expect(rival.place).toBe(3);
  expect(rival.along).toBe(start);
  expect(a.along).not.toBe(first);
  expect(b.along).not.toBe(second);
  while (sim.time < 4.5) sim.step([ride, ride]);
  expect(rival.along).not.toBe(start);
});
