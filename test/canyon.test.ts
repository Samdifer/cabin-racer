import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Raycaster, Vector3 } from "three";
import { aim, bed, ceiling, coach, CROSSINGS, DAYLIGHT, FORK, GAP, LANE, locate, nearestLine, offset, place, RETRY, RIDGE, RIM, road, STRIP } from "../src/canyon";
import { tierOf } from "../src/difficulty";
import { dress } from "../src/dress";
import { scatterSets, trail } from "../src/props";
import { Chase } from "../src/rig";
import { DT, idle, makeSled, MPH, Sim, type SimEvent, type Sled, speedOf } from "../src/sim";
import { STUNTS } from "../src/stunts";
import { STEP } from "../src/track";
import { buildWorld, height } from "../src/world";

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/valley.bin`).arrayBuffer()));
const canyon = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, STUNTS[2]), rush = canyon.cast!.rush!, { gates } = canyon.track;
const SIX = CROSSINGS.flatMap((X, c) => X.lines.map((l, k) => ({ c, k, l, name: `${X.way > 0 ? "east" : "west"} ${l.name}` }))), CALLS = ["cleared", "short", "long", "retry"];
type Drive = (s: Sled) => Partial<ReturnType<typeof idle>>;
type Call = Pick<SimEvent, "name" | "crossing" | "line" | "wide" | "rough" | "power"> & { id: number };
const crossing = (s: Sled) => locate(s.x, s.z), earned = (along: number) => gates.filter(q => q * STEP <= along).length;
function ride(fast: boolean, riders: { c: number; k: number; d?: number; clears?: number; side?: number; model?: Sled["model"] }[], laps = 3) {
  const sim = new Sim(canyon), people = riders.map(({ model = "Aspen" }, i) => makeSled(i, { human: i, tuned: fast, model })), calls: Call[] = [], names: string[] = []; sim.fast = fast; sim.startRace(people, laps); sim.phase = "run"; sim.count = 0;
  riders.forEach(({ c, k, d = -RETRY, clears = c, side = 0 }, i) => { const s = people[i]; sim.place(s, Math.round((rush.lips[c] + d) / STEP), offset(CROSSINGS[c].lines[k], d) + side); s.laps = 0; s.line = k; s.clears = clears; s.safe = 0; s.passed = earned(s.along); });
  const run = (seconds: number, drive: Drive[], stop: () => boolean = () => false) => { for (let k = 0; k < seconds / DT && !stop(); k++) { sim.step(people.map((s, i) => ({ ...idle(), ...drive[i]?.(s) }))); for (const e of sim.events.splice(0)) { names.push(e.name); if (CALLS.includes(e.name)) calls.push({ name: e.name, crossing: e.crossing, line: e.line, wide: e.wide, rough: e.rough, power: e.power, id: e.sled.id }); } } };
  return { sim, people, s: people[0], calls, names, run };
}
const hold = (k: number, mph: number): Drive => s => {
  const at = crossing(s), v = speedOf(s) * MPH; if (!at) return { throttle: 1 };
  const X = CROSSINGS[at.c], l = X.lines[k], p = place(X, at.d + 60, offset(l, at.d + 60)), off = Math.atan2(p.x - s.x, s.z - p.z) - s.yaw - s.turn * 0.12;
  return { throttle: v < mph ? 1 : 0, brake: v > mph + 1.5 && s.grounded ? 0.4 : 0, boost: at.d > -230 && mph > (l.low + l.high) / 2 + 1 && v < mph, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(off), Math.cos(off)) * 3)) };
};
const coast: Drive = () => ({});

test("one table shapes the road, the ground and the rock, and no lane has a floor over the chasm", () => {
  expect(CROSSINGS.map(X => X.way)).toEqual([1, -1]); expect(CROSSINGS[0].lines.map(l => l.name)).toEqual(CROSSINGS[1].lines.map(l => l.name).reverse());
  for (const { c, l, name } of SIX) {
    const at = (d: number, v: number) => { const p = place(CROSSINGS[c], d, offset(l, d) + v); return height(canyon, p.x, p.z); };
    for (let d: number = FORK[0]; d < DAYLIGHT; d += 7) if (d < -2 || d > GAP + 2) for (const v of [-11, 0, 11]) if (nearestLine({ c, d, u: offset(l, d) + v }) === CROSSINGS[c].lines.indexOf(l)) expect(Math.abs(at(d, v) - road(rush, c, d) - bed(l, d)), `${name} ${d} ${v}`).toBeLessThan(0.7);
    for (let d = 6; d < GAP - 6; d += 6) for (const v of [-15, 0, 15]) expect(at(d, v), `${name} ${d}`).toBeLessThan(110);
    for (let d = l.mouth + 4; d < DAYLIGHT; d += 9) expect(ceiling(c, d, offset(l, d)) - bed(l, d), `${name} ${d}`).toBeGreaterThan(3.9);
  }
  for (let i = 0; i < canyon.trees.x.length; i++) { const at = locate(canyon.trees.x[i], canyon.trees.z[i]); if (at && (at.d < 0 || at.d > GAP)) for (const l of CROSSINGS[at.c].lines) expect(Math.abs(at.u - offset(l, at.d))).toBeGreaterThan(LANE + 1); }
});

for (const { c, k, l, name } of SIX) test(`${name}: both classes land the same window and ride out into daylight`, () => {
  for (const fast of [false, true]) for (const mph of [l.low, (l.low + l.high) / 2, l.high]) {
    const r = ride(fast, [{ c, k }]), why = `${fast} ${mph}`; r.run(20, [hold(k, mph)], () => r.calls.length > 0);
    expect(r.calls, `${why} ${JSON.stringify(r.calls)}`).toMatchObject([{ name: "cleared", crossing: c, line: k }]); expect(Math.abs(r.calls[0].power * MPH - mph), why).toBeLessThan(5); expect(r.s.grounded, why).toBe(true);
    r.run(20, [s => ({ ...r.sim.autopilot(s), boost: false })], () => !crossing(r.s)); expect(crossing(r.s), why).toBeNull(); expect(r.calls, why).toHaveLength(1); for (const bad of ["wreck", "buried"]) expect(r.names, why).not.toContain(bad); expect(r.s.passed, why).toBe(earned(r.s.along));
  }
});

test("a cliff hit ends the trick multiplier before the next attempt", () => {
  const r = ride(true, [{ c: 0, k: 1 }]), full = hold(1, 520);
  const spin: Drive = s => s.air > 0.2 && s.air < 0.3 ? { ...full(s), drift: true, steer: 1 } : full(s);
  for (let attempt = 1; attempt <= 2; attempt++) {
    const score = r.s.score;
    r.run(20, [spin], () => r.calls.length >= attempt * 2);
    expect(r.calls.slice(-2).map(e => e.name)).toEqual(["long", "retry"]);
    expect(r.names.filter(n => n === "trick")).toHaveLength(attempt);
    expect(r.s.score - score).toBe(250);
  }
});

for (const { c, k, l, name } of SIX) test(`${name}: too slow falls, 500 mph stops at the cliff, and the retry can clear it`, () => {
  for (const fast of [false, true]) for (const [mph, want] of [[l.low - 75, "short"], [520, "long"]] as const) {
    const r = ride(fast, [{ c, k }]), { s } = r, why = `${fast} ${want}`, before = [s.passed, s.score]; r.run(20, [hold(k, mph)], () => r.calls.length > 0);
    expect(r.calls, `${why} ${JSON.stringify(r.calls)}`).toMatchObject([{ name: want, crossing: c, line: k, wide: false }]);
    if (want === "long") {
      expect(r.calls[0].power * MPH, why).toBeGreaterThan(fast ? 495 : l.high + 9); const hit = crossing(s)!; expect(Math.abs(hit.d - l.mouth), why).toBeLessThan(6); expect(speedOf(s), why).toBeLessThan(20);
      for (let q = 0; q < 1.5 / DT && r.calls.length < 2; q++) { r.run(DT, [coast]); if (r.calls.length < 2) expect(crossing(s)!.d, why).toBeLessThan(l.mouth + 1); }
    }
    r.run(4, [coast], () => r.calls.length > 1); expect(r.calls.map(e => e.name), why).toEqual([want, "retry"]); const at = crossing(s)!; expect(at.c, why).toBe(c); expect(Math.abs(at.d + RETRY), why).toBeLessThan(STEP * 2); expect(nearestLine(at), why).toBe(k); expect([s.passed, s.score], why).toEqual(before);
    r.run(20, [hold(k, aim(l) * MPH)], () => r.calls.length > 2); expect(r.calls[2], why).toMatchObject({ name: "cleared", line: k });
  }
});

test("where a tick falls on the broken edge of a ramp does not change the jump", () => {
  for (const { c, k, l, name } of SIX) for (const [mph, want] of [[500, "long"], [aim(l) * MPH, "cleared"]] as const) {
    const jump = (shift: number) => {
      const r = ride(true, [{ c, k, d: -100 }]), { s } = r, X = CROSSINGS[c], v = mph / MPH; s.x += shift * X.way; s.y = height(canyon, s.x, s.z); s.vx = v * X.way; s.vz = 0; s.vy = 20; let edge = -100;
      r.run(6, [q => { const d = crossing(q)!.d; if (edge < -canyon.cell / 2) edge = d; return { throttle: speedOf(q) < v ? 1 : 0 }; }], () => r.calls.length > 0); return { edge, calls: r.calls };
    };
    const lined = -canyon.cell / 2 - jump(0).edge, edges: number[] = [];
    for (let mm = 0.5; mm < 5; mm += want === "long" ? 0.1 : 0.5) { const { edge, calls } = jump(lined + mm / 1000); edges.push((edge + canyon.cell / 2) * 1000); expect(calls, `${name} ${mph.toFixed(0)} mph, ${edges.at(-1)} mm`).toMatchObject([{ name: want, crossing: c, line: k }]); }
    expect(Math.min(...edges), name).toBeLessThan(2.5); expect(Math.max(...edges), name).toBeGreaterThan(4);
  }
}, 20000);

test("off the side of a shelf is a side miss, and a wrong shelf does not count", () => {
  for (const { c, k, l, name } of SIX) for (const steer of [-1, 1]) {
    const r = ride(true, [{ c, k }]), go = hold(k, aim(l) * MPH), { s } = r; r.run(20, [q => (crossing(q)?.d ?? 0) < -260 ? go(q) : { throttle: 1, steer: steer * 0.6 }], () => r.calls.length > 0);
    const why = `${name} ${steer} ${JSON.stringify(r.calls)} ${s.side}`; expect(["short", "long"], why).toContain(r.calls[0].name); expect(r.calls[0].wide, why).toBe(true); expect(s.clears & (1 << c), why).toBe(0);
  }
});

test("with steering assist, a nudge at the fork picks any ramp and the gas alone clears it in the standard class", () => {
  for (const { c, k, name } of SIX) {
    const r = ride(false, [{ c, k: RIDGE, d: FORK[0] - 90 }]), { s } = r; r.sim.steerAssist = [true, true]; let worst = 0;
    r.run(40, [q => { const at = crossing(q); if (at && at.d > -STRIP) worst = Math.max(worst, Math.abs(at.u - offset(CROSSINGS[c].lines[k], at.d))); return { throttle: 1, steer: k !== RIDGE && at && at.d < -1080 && at.d > -1300 ? (k - 1) * 0.35 : 0 }; }], () => r.calls.length > 0);
    expect(r.calls, `${name} ${worst.toFixed(1)} ${JSON.stringify(r.calls)}`).toMatchObject([{ name: "cleared", line: k }]); expect(worst, name).toBeLessThan(LANE); expect(Math.abs(crossing(s)!.u - offset(CROSSINGS[c].lines[k], crossing(s)!.d)), `${name} lands near the middle`).toBeLessThan(4); expect(s.dead).toBe(0);
  }
});

for (const fast of [false, true]) for (const c of [0, 1]) test(`with steering assist, two riders nudge to the outer lines and settle before the lip, ${c ? "west" : "east"}, ${fast ? "500 mph" : "standard"} class`, () => {
  for (const models of [["Aspen", "Comet"], ["Comet", "Aspen"]] as const) {
    const r = ride(fast, models.map((model, i) => ({ c, k: RIDGE, d: -1900, side: i * 6 - 3, model }))), lips: { u: number; slide: number }[] = []; r.sim.steerAssist = [true, true];
    const nudge = (i: number): Drive => s => {
      const at = crossing(s), k = i * 2, l = CROSSINGS[c].lines[k], v = speedOf(s) * MPH; if (!at || s.clears & (1 << c)) return { ...r.sim.autopilot(s), boost: false };
      if (at.d < 0) lips[i] = { u: at.u - offset(l, at.d), slide: s.vz };
      const most = at.d > -STRIP ? aim(l) * MPH : 999; return { throttle: v < most ? 1 : 0, brake: v > most + 1.5 && s.grounded ? 0.5 : 0, steer: at.d > -1300 && at.d < -1080 ? (k - RIDGE) * 0.35 : 0 };
    };
    r.run(60, [nudge(0), nudge(1)], () => r.calls.length > 1);
    const why = `${models} ${JSON.stringify([lips, r.calls])}`; expect(r.calls.map(e => [e.id, e.name, e.line]).sort(), why).toEqual([[0, "cleared", 0], [1, "cleared", 2]]);
    for (const { u, slide } of lips) { expect(Math.abs(u), why).toBeLessThan(2); expect(Math.abs(slide), why).toBeLessThan(3); } for (const bad of ["buried", "wreck", "short", "long"]) expect(r.names, why).not.toContain(bad);
  }
});

test("with steering assist and hands off, a rider in the middle stays on Centre Ridge out of the bend, both ways", () => {
  for (const fast of [false, true]) for (const c of [0, 1]) for (const side of [-3, 0, 3]) {
    const r = ride(fast, [{ c, k: RIDGE, d: -1900, side }]); r.sim.steerAssist = [true, true]; const seen = new Set<number>(), l = CROSSINGS[c].lines[RIDGE];
    r.run(60, [s => { const at = crossing(s), v = speedOf(s) * MPH; if (!at) return { ...r.sim.autopilot(s), boost: false }; seen.add(s.line); const most = at.d > -STRIP ? aim(l) * MPH : 999; return { throttle: v < most ? 1 : 0, brake: v > most + 1.5 && s.grounded ? 0.5 : 0 }; }], () => r.calls.length > 0);
    const why = `${fast} ${c} ${side} ${JSON.stringify(r.calls)}`; expect(r.calls, why).toMatchObject([{ name: "cleared", line: RIDGE }]); expect([...seen], why).toEqual([RIDGE]);
  }
});

function descend(fast: boolean, c: number, k: number, { d, u, up, slide, fall }: { d: number; u: number; up: number; slide: number; fall: number }) {
  const r = ride(fast, [{ c, k }]), { s } = r, X = CROSSINGS[c], l = X.lines[k], p = place(X, d, offset(l, d) + u), v = aim(l);
  Object.assign(s, { x: p.x, z: p.z, y: RIM + l.shelf + up, vx: v * X.way, vz: slide * X.way, vy: -fall, yaw: (X.way * Math.PI) / 2, grounded: false, air: 2, leap: 1, launch: v, charge: 0.2 }); return r;
}
test("at the edge of a shelf every flight ends once: a clear, or one miss that pays nothing", () => {
  const ends = new Set<string>();
  for (const fast of [false, true]) for (const { c, k, l, name } of SIX) for (const u of [-14.5, -13, -11.5, 0, 11.5, 13, 14.5]) for (const slide of [-9, 0, 9]) for (const [d, up] of [[GAP - 6, 0.6], [GAP - 3, 0.3], [GAP - 1, 0.1], [GAP - 1, -0.6], [GAP - 1, -2], [GAP + 1, 0.2]] as const) for (const fall of [4, 14]) {
    const r = descend(fast, c, k, { d, u, up, slide, fall }), { s } = r, why = `${fast} ${name} ${JSON.stringify({ u, slide, d, up, fall })}`, was = [s.score, s.passed]; r.run(3, [coast], () => r.calls.length > 0); r.run(0.5, [coast]);
    expect(r.calls, `${why} ${r.names}`).toHaveLength(1); const [end] = r.calls; ends.add(`${end.name} ${end.wide ?? ""}`); expect(r.names, why).not.toContain("buried");
    if (end.name === "cleared") { expect(s.clears & (1 << c), why).toBeGreaterThan(0); expect(Math.abs(crossing(s)!.u - offset(l, GAP)), why).toBeLessThan(LANE + 2); continue; }
    for (const pay of ["land", "trick"]) expect(r.names, why).not.toContain(pay); expect([s.score, s.passed, s.clears & (1 << c)], why).toEqual([...was, 0]); expect(s.charge, why).toBeLessThan(0.28); expect(speedOf(s), why).toBeLessThan(20);
  }
  expect([...ends].sort()).toEqual(["cleared ", "long true", "short false", "short true"]);
}, 20000);

test("a tumble or a sideways sled on the right shelf is one rough miss, and the retry clears it", () => {
  for (const fast of [false, true]) for (const { c, k, l, name } of SIX) for (const botch of [{ spinWant: Math.PI * 2, spin: Math.PI }, { yaw: 0 }]) {
    const r = descend(fast, c, k, { d: GAP + 4, u: 0, up: 1, slide: 0, fall: 14 }), { s } = r, why = `${fast} ${name} ${JSON.stringify(botch)}`, was = [s.score, s.passed]; Object.assign(s, botch);
    r.run(4, [coast], () => r.calls.length > 1); expect(r.calls.map(e => e.name), `${why} ${r.names}`).toEqual(["short", "retry"]); expect(r.calls[0].rough, why).toBe(true); expect([s.score, s.passed], why).toEqual(was); for (const no of ["buried", "land", "trick"]) expect(r.names, why).not.toContain(no);
    r.run(20, [hold(k, aim(l) * MPH)], () => r.calls.length > 2); expect(r.calls[2], why).toMatchObject({ name: "cleared", line: k });
  }
});

test("two riders take different heights, and one retries without touching the other", () => {
  for (const fast of [false, true]) for (const c of [0, 1]) {
    const high = CROSSINGS[c].lines.findIndex(l => l.rise === 32), low = 2 - high, r = ride(fast, [{ c, k: high }, { c, k: low }]), of = (id: number) => r.calls.filter(e => e.id === id).map(e => e.name), [a, b] = r.people;
    r.run(40, [s => s.clears & (1 << c) ? { ...r.sim.autopilot(s), boost: false } : hold(high, aim(CROSSINGS[c].lines[high]) * MPH)(s), s => hold(low, of(1).length ? aim(CROSSINGS[c].lines[low]) * MPH : 520)(s)], () => of(1).length > 2);
    const why = `${fast} ${c}`; expect(of(0), why).toEqual(["cleared"]); expect(of(1), why).toEqual(["long", "retry", "cleared"]); expect(a.line, why).toBe(high); expect(b.line, why).toBe(low); expect(a.dead + b.dead, why).toBe(0);
  }
});

test("nobody gets past a crossing, or paid, without landing it", () => {
  const between = gates.filter(q => rush.lips.some(lip => q * STEP > lip + FORK[0] && q * STEP < lip + DAYLIGHT)); expect(between).toEqual([]);
  for (const fast of [false, true]) for (const c of [0, 1]) {
    const r = ride(fast, [{ c, k: RIDGE }]), { s } = r, start = [s.passed, s.score, s.laps]; r.run(75, [hold(RIDGE, 330)], () => r.calls.length >= 6); expect(r.calls.map(e => e.name)).toEqual(["short", "retry", "short", "retry", "short", "retry"]); expect([s.passed, s.score, s.laps]).toEqual(start);
    const skip = ride(fast, [{ c, k: RIDGE, d: DAYLIGHT + 4 }]), q = skip.s, was = [q.passed, q.score]; skip.run(6, [() => ({ throttle: 1 })], () => q.along < rush.lips[c]); expect(crossing(q)?.d, `${fast} ${c}`).toBeLessThan(-STRIP); expect([q.passed, q.score]).toEqual(was); expect(q.clears & (1 << c)).toBe(0);
    const back = ride(fast, [{ c, k: RIDGE, d: GAP + 160 }]), b = back.s; b.yaw += Math.PI; back.run(14, [() => ({ throttle: 1 })], () => back.names.includes("retry")); expect(back.names).not.toContain("cleared"); expect(back.names).not.toContain("gate"); expect(b.clears & (1 << c)).toBe(0);
  }
});

test("a tow or a rebuild stays at its own crossing: before it short of the strip, after it where the sled was", () => {
  for (const c of [0, 1]) for (const k of [0, 1, 2]) for (const how of ["tow", "wreck"] as const) {
    for (const [d, clear] of [[-1100, false], [-600, false], [-40, false], [120, false], [GAP + 20, true], [700, true], [1100, true]] as const) {
      const r = ride(true, [{ c, k, d, clears: c | (clear ? 1 << c : 0) }]), { s, sim } = r, why = `${c} ${k} ${how} ${d}`, was = [s.passed, s.score, s.clears]; if (d === 120) s.y = RIM + 20;
      if (how === "wreck") { sim.wreck(s); r.run(5, [coast], () => r.names.includes("rebuild") || r.names.includes("retry")); } else sim.toTrail(s);
      const at = crossing(s)!; expect(at?.c, why).toBe(c); expect(s.dead, why).toBe(0); expect([s.passed, how === "wreck" ? was[1] : s.score, s.clears], why).toEqual(was); expect(Math.abs(at.u - offset(CROSSINGS[c].lines[nearestLine(at)], at.d)), why).toBeLessThan(LANE);
      if (clear) { expect(at.d, why).toBeGreaterThan(GAP); r.run(25, [q => ({ ...sim.autopilot(q), boost: false })], () => !crossing(s)); expect(crossing(s), why).toBeNull(); expect(r.calls, why).toEqual([]); }
      else { expect(at.d, why).toBeLessThan(-STRIP); r.run(25, [hold(nearestLine(at), aim(CROSSINGS[c].lines[nearestLine(at)]) * MPH)], () => r.calls.some(e => e.name === "cleared")); expect(r.calls.at(-1), why).toMatchObject({ name: "cleared", crossing: c }); }
    }
  }
});

for (const fast of [false, true]) for (const tier of [0, 1, 2, 3]) test(`${tierOf(tier).name} rivals and both riders jump both ways for three laps, ${fast ? "500 mph" : "standard"} class`, () => {
  const sim = new Sim(canyon); sim.fast = fast; sim.tier = tierOf(tier);
  const people = [0, 1].map(i => makeSled(i, { human: i, tuned: fast, lane: i ? 3 : -3 })), rivals = [2, 3, 4, 5].map(i => makeSled(i, { skill: sim.tier.skill, lane: (i - 3.5) * 5 })), all = [...rivals, ...people], calls: string[] = [], lines = new Set<string>();
  sim.startRace(all, 3); sim.phase = "run"; sim.count = 0; const clears = all.map(() => 0);
  for (let k = 0; k < 900 / DT && all.some(s => !s.done); k++) { sim.pace(); sim.step(people.map(s => sim.autopilot(s))); for (const e of sim.events.splice(0)) { if (e.name === "cleared") { clears[all.indexOf(e.sled)]++; lines.add(`${e.crossing} ${e.line}`); } if (["short", "long"].includes(e.name)) calls.push(`${e.sled.id} ${e.name}`); } }
  const why = `done ${all.map(s => s.done.toFixed(0))} clears ${clears} missed ${calls}`; expect(all.every(s => s.done > 0), why).toBe(true); expect(clears.every(n => n >= 6), why).toBe(true); expect(calls.length, why).toBeLessThan(7); expect(lines.size, why).toBe(6);
}, 60000);

test("in the free ride the cliff, the tunnels and the top of the rock are just as solid", () => {
  for (const { c, k, l, name } of SIX) {
    const sim = new Sim(canyon), s = makeSled(0, { human: 0, tuned: true }), go = hold(k, 520); sim.fast = true; sim.mode = "ride"; sim.sleds = [s]; sim.phase = "run"; sim.place(s, Math.round((rush.lips[c] - RETRY) / STEP), offset(l, -RETRY)); s.vx = Math.sin(s.yaw) * 200; s.vz = -Math.cos(s.yaw) * 200; let face = false;
    for (let q = 0; q < 14 / DT; q++) { const was = crossing(s)?.d ?? 0; sim.step([{ ...idle(), ...go(s) }]); const at = crossing(s); if (!at || s.dead > 0) continue; if (was < l.mouth && at.d > l.mouth - 6 && speedOf(s) < 20) face = true; if (at.d > l.mouth + 6 && Math.abs(at.d) < DAYLIGHT) { expect(face, name).toBe(true); expect(s.y - road(rush, c, at.d), `${name} ${at.d}`).toBeLessThan(ceiling(c, at.d, at.u)); } }
    expect(face, name).toBe(true); const p = place(CROSSINGS[c], 880, -150); sim.put(s, p.x, p.z, Math.atan2(0, -CROSSINGS[c].way)); let top = 1e9; for (let q = 0; q < 8 / DT; q++) { sim.step([{ ...idle(), throttle: 1 }]); const at = crossing(s); if (at && Math.abs(at.u) < 50) top = Math.min(top, s.y - RIM); } expect(top, name).toBeGreaterThan(40); expect(top, name).toBeLessThan(200);
  }
});

test("a finisher who rolls on earns nothing more and never sticks in the rock", () => {
  const r = ride(true, [{ c: 0, k: 0, d: -1000 }], 1), { s, sim } = r; s.done = 90; const was = [s.passed, s.score, s.done]; let still = 0, longest = 0;
  r.run(60, [q => sim.autopilot(q)], () => { still = speedOf(s) < 1 && s.fell <= 0 && s.dead <= 0 ? still + DT : 0; longest = Math.max(longest, still); return false; }); expect([s.score, s.done]).toEqual(was.slice(1)); expect(r.names).not.toContain("cleared"); expect(r.s.clears).toBeGreaterThan(0); expect(longest).toBeLessThan(5);
});

for (const { c, k, l, name } of SIX) test(`${name}: the camera stays out of the rock, from the ramp to daylight and at the cliff`, () => {
  for (const [mph, looks] of [[aim(l) * MPH, [[0, 0], [0, 0.7], [0, -0.5], [1.6, 0.3], [-1.6, 0.3], [3.1, 0]]], [520, [[0, 0], [0, 0.7]]]] as const) for (const [yaw, pitch] of looks) {
    const r = ride(true, [{ c, k, d: -400 }]), { s, sim } = r, cam = new PerspectiveCamera(), chase = new Chase(cam, canyon), at = new Vector3(); s.vx = Math.sin(s.yaw) * 170; s.vz = -Math.cos(s.yaw) * 170; let clock = 0;
    r.run(22, [q => q.clears & (1 << c) ? { ...sim.autopilot(q), boost: false } : hold(k, mph)(q)], () => {
      at.set(s.x, s.y, s.z); chase.update(at, s.yaw, s, DT, 1.78, false, clock += DT, 0, { yaw, pitch }); const p = locate(cam.position.x, cam.position.z), why = `${mph.toFixed(0)} look ${yaw} ${pitch} sled ${crossing(s)?.d.toFixed(0)} cam ${p?.d.toFixed(1)} ${p?.u.toFixed(1)} ${(cam.position.y - RIM).toFixed(1)}`;
      if (p && cam.position.y < height(canyon, cam.position.x, cam.position.z) + 0.3) throw Error(`in the ground: ${why}`);
      if (p && p.d > CROSSINGS[c].lines[nearestLine(p)].mouth && p.d < DAYLIGHT && cam.position.y - road(rush, c, p.d) > ceiling(c, p.d, p.u) - 0.2) throw Error(`in the roof: ${why}`);
      return r.calls.some(e => e.name === "retry") || !crossing(s);
    });
    expect(r.calls[0].name).toBe(mph === 520 ? "long" : "cleared");
  }
});

test("signs, lamps, lining and curbs stay out of every lane, and the tunnels are closed all round", () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, "document"), words: string[] = [];
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText(text: string) { words.push(text); } }) }) } });
  try {
    const show = dress(canyon)!, tracks = trail(canyon).group, curbs = scatterSets(canyon)[2], v = new Vector3(), m = new Matrix4(); let looked = 0; expect(show.group.children.length).toBeLessThanOrEqual(8);
    for (const l of CROSSINGS[0].lines) { expect(words).toContain(l.name.toUpperCase()); expect(words).toContain(`${l.low} TO ${l.high} MPH`); }
    const check = (why: string) => { const at = locate(v.x, v.z, 70); if (!at) return; const { c, d, u } = at; looked++; if (d > 3 && d < GAP - 3) { if (v.y > RIM - 60) throw Error(`${why} over the gap at ${d.toFixed(0)} ${u.toFixed(0)}`); return; }
      for (const l of CROSSINGS[c].lines) { const up = v.y - road(rush, c, d) - bed(l, d), side = Math.abs(u - offset(l, d)); if (side < LANE - 0.3 && up > 0.4 && up < (d < l.mouth ? d < 0 ? 9.5 : 3.4 : Math.min(9.5, ceiling(c, d, u) - bed(l, d) - 0.7))) throw Error(`${why} in ${l.name} at ${d.toFixed(1)}, side ${side.toFixed(1)}, up ${up.toFixed(1)}`); } };
    for (const [n, o] of [...show.group.children, ...tracks.children].entries()) if (o instanceof Mesh) { const p = o.geometry.getAttribute("position"), q = o.geometry.index; for (let i = 0; i < (q ?? p).count; i++) { v.fromBufferAttribute(p, q ? q.getX(i) : i).applyMatrix4(o.matrixWorld); check(`mesh ${n}`); } }
    curbs.group.traverse(o => { if (o instanceof InstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.setFromMatrixPosition(m); check("curb"); } }); expect(looked).toBeGreaterThan(10000);
    show.group.updateMatrixWorld(true); const ray = new Raycaster(), from = new Vector3(), lining = show.group.children[5];
    for (const { c, k, l, name } of SIX) for (let d = l.mouth + 3; d < DAYLIGHT; d += 67) if (nearestLine({ c, d, u: offset(l, d) }) === k) { const p = place(CROSSINGS[c], d, offset(l, d)); from.set(p.x, road(rush, c, d) + bed(l, d) + 2, p.z);
      for (let a = 0.1; a < 3.1; a += 0.42) { ray.set(from, v.set(0, Math.sin(a), Math.cos(a))); expect(ray.intersectObject(lining)[0]?.distance ?? 999, `${name} ${d.toFixed(0)} ${a.toFixed(2)}`).toBeLessThan(75); } }
    show.pulse(3);
  } finally { if (was) Object.defineProperty(globalThis, "document", was); else Reflect.deleteProperty(globalThis, "document"); }
}, 20000);

test("the road and the curbs of every line stop at the lip and start again at the shelf", () => {
  const tracks = trail(canyon).group, curbs = scatterSets(canyon)[2], cam = new PerspectiveCamera(90, 1, 0.1, 4000), ray = new Raycaster(); tracks.updateMatrixWorld(true);
  for (const { c, l, name } of SIX) {
    const m = place(CROSSINGS[c], GAP / 2, offset(l, 0)); cam.position.set(m.x, 700, m.z); cam.lookAt(m.x, 0, m.z - 0.01); cam.updateMatrixWorld(); curbs.update(cam, 0, 4); curbs.group.traverse(o => { if (o instanceof InstancedMesh) o.boundingSphere = null; });  // three keeps the first one
    for (const v of [-LANE - 0.75, 0, LANE + 0.75]) { const over = (d: number) => { const p = place(CROSSINGS[c], d, offset(l, d) + v); ray.set(new Vector3(p.x, 500, p.z), new Vector3(0, -1, 0)); return ray.intersectObjects(v ? [curbs.group] : [tracks], true).length; }; for (let d = 2; d < GAP - 1; d += 24) expect(over(d), `${name} ${d} ${v}`).toBe(0); for (const d of [-60, -4, GAP + 4, GAP + 60]) expect([d - STEP, d, d + STEP].some(a => over(a) > 0), `${name} ${d} ${v}`).toBe(true); }
  }
}, 20000);

test("the rider hears the lines at the fork, then one target, and nothing over the gap", () => {
  for (const { c, k, l, name } of SIX) {
    const at = (d: number, mph: number, compact = false) => coach({ c, d, u: offset(l, d) }, k, mph, compact); expect(at(-1290, 300)?.text).toStartWith("Pick a line"); expect(at(-1080, 300)?.text).toStartWith("Pick a line"); expect(at(5, 440)).toBeNull();
    for (const [mph, word, short] of [[l.low - 9, "Hold", "Gas"], [(l.low + l.high) / 2, "Good", "Hold"], [l.high + 9, "Too fast", "Brake"]] as const) { expect(at(-200, mph)?.text, name).toStartWith(word); expect(at(-200, mph)?.text, name).toContain(`${l.low} to ${l.high} mph`); expect(at(-200, mph, true)?.text, name).toBe(`${short} · ${l.low}–${l.high} mph`); }
    const r = ride(false, [{ c, k: RIDGE, d: FORK[0] - 90 }]), says: string[] = []; r.sim.steerAssist = [true, true];
    r.run(20, [q => { const p = crossing(q); if (p && p.d < -STRIP) says.push(coach(p, q.line, 300)!.text.startsWith("Pick a line") ? "pick" : CROSSINGS[c].lines[q.line].name); return { throttle: 1, steer: k !== RIDGE && p && p.d < -1080 && p.d > -1300 ? (k - 1) * 0.35 : 0 }; }], () => (crossing(r.s)?.d ?? -9999) > -STRIP);
    expect(says.filter((w, i) => w !== says[i - 1]), name).toEqual(["pick", l.name]);
  }
});
