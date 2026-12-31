import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { BufferGeometry, InstancedMesh, Matrix4, Vector3 } from "three";
import { LEVELS } from "../src/levels";
import { cleanName, FIGURES, type Handling, handling, named, OUTFITS, parts, RIVALS, type SledId, STARTERS, STOCK_SLEDS, surprise, tidy, TRAITS } from "../src/rider";
import { keyNames, Lesson, STEPS } from "../src/school";
import { DT, idle, type Input, makeSled, MPH, Sim, type Sled, speedOf } from "../src/sim";
import { shape } from "../src/rig";
import { refereeSpot } from "../src/tom";
import { restore } from "../src/ui";
import { nearest, STEP } from "../src/track";
import { Wildlife } from "../src/wildlife";
import { levelOf } from "../src/valley";
import { buildWorld, SNOW, TRACK, type World } from "../src/world";

const worlds: World[] = []; for (const L of LEVELS) { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${L.survey}.bin`).arrayBuffer())); worlds.push(buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L)); }
const w = worlds[0], sleds = STOCK_SLEDS;

test("whatever is in the browser's store, the settings that come out can start a race", () => {
  const start = restore(null); expect(start.settings).toMatchObject({ track: "quay", steerAssist: [true, true], players: 1, laps: 3 });
  for (const junk of [7, "x", [], { settings: 5 }, { settings: { track: 5, players: 9, laps: "many", rivals: -2, level: 77, night: "no", weather: "toString", sound: null, music: 1e400, riders: [null, 7], met: 1, controls: ["mouse", 5] }, best: { quay: "80", creek: null } }]) expect(restore(junk)).toEqual(start);
  const mine = { settings: { ...start.settings, track: "timber", players: 2, laps: 5, rivals: 0, level: 0, night: true, weather: "blizzard" as const, sound: 0, music: 1, met: true, controls: ["pad", null] as ["pad", null] }, best: { lap: 80.5 } }; mine.settings.track = LEVELS[1].id; expect(restore(JSON.parse(JSON.stringify(mine)))).toEqual(mine as ReturnType<typeof restore>);
  expect(restore({ settings: { sleds: [{ model: "Summit", color: 0x2c7a3f }] } }).settings.riders[0]).toMatchObject({ sled: "Summit", hull: 0x2c7a3f });
});
test("odd names are cut between characters and said as they were typed", () => {
  expect(cleanName(`${"a".repeat(13)}🛷🛷`)).toBe(`${"a".repeat(13)}🛷`); expect(named("Hello %, dear %.", "$& $1 %")).toBe("Hello $& $1 %, dear $& $1 %.");
});
test("trying on many looks throws away only the shapes nobody uses", () => {
  let gone = 0; const make = () => { const g = new BufferGeometry(); g.addEventListener("dispose", () => gone++); return g; }, used = shape("test used", make); for (let i = 0; i < 200; i++) { shape(`test ${i}`, make); expect(shape("test used", make)).toBe(used); }
  expect(gone).toBeGreaterThan(130); let kept = true; used.addEventListener("dispose", () => { kept = false; }); shape("test 199", make); expect(kept).toBe(true);
});
test("an old save keeps its sled and colour, and a damaged one still makes a whole rider", () => {
  const old = tidy({ model: "Summit", color: 0x2c7a3f }, STARTERS[0]); expect(old).toMatchObject({ sled: "Summit", hull: 0x2c7a3f, built: false, look: STARTERS[0].look });
  for (const junk of [null, 7, "x", [], { look: 5 }, { name: 9, sled: "toString", hull: -1, trim: 1.5, look: { hat: "constructor", coat: "red" } }]) expect(tidy(junk, STARTERS[1])).toEqual({ ...STARTERS[1] });
  const mine = { ...RIVALS[2], name: "  Sam   the very long name " }; expect(tidy(JSON.parse(JSON.stringify(mine)), STARTERS[0])).toEqual({ ...mine, name: "Sam the very l" });
});
test("every animal and skier is somewhere, none left behind at the cabin", () => {
  for (const v of worlds) { const b = new Wildlife(v, () => {}); b.update(1 / 30, []); b.group.traverse(o => { if (!(o instanceof InstancedMesh)) return; const m = new Matrix4(), p = new Vector3(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); p.setFromMatrixPosition(m); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(12); } }); }
});
test("surprise always gives a rider that can be saved, painted and drawn", () => { const r = structuredClone(STARTERS[0]); for (let i = 0; i < 300; i++) { surprise(r); expect(tidy(JSON.parse(JSON.stringify(r)), STARTERS[1])).toEqual(r); expect(parts(r.look).length).toBeGreaterThan(1); expect(r.look.figure in FIGURES && r.look.outfit in OUTFITS).toBe(true); expect(r.hull).not.toBe(r.trim); } });
test("every sled is the best at something, and none is at least as good as another at everything", () => {
  const traits = Object.keys(TRAITS) as (keyof Handling)[];
  for (const id of sleds) {
    expect(traits.some(t => sleds.every(o => o === id || handling(id)[t] > handling(o)[t]))).toBe(true);
    for (const o of sleds) if (o !== id) expect(traits.some(t => handling(o)[t] > handling(id)[t]), `${id} beats ${o} at everything`).toBe(true);
  }
});
const flat = await (async () => { const L = levelOf("quay"), g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/world.bin`).arrayBuffer())), v = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L); v.h.fill(0); v.grid.clear(); v.houses = []; v.nearbyHouses = () => []; return v; })();
/** On a flat field: seconds to 60 mph and to 200 m, the top speed, and what is left of a slide and won from a drift in a fixed time. */
function trial(o: Partial<Sled>, kind = TRACK, horses = false) {
  flat.kind.fill(kind);
  const ride = () => { const sim = new Sim(flat), s = makeSled(0, { human: 0, ...o }); sim.horses = horses; sim.startRide([s]); sim.put(s, -320, 350, 0); return { s, go: (i: Partial<Input>) => sim.step([{ ...idle(), throttle: 1, ...i }]) }; };
  const a = ride(), out = { to60: 0, to200: 0, top: 0, slide: 0, charge: 0, exit: 0 };
  for (let k = 1; k <= 10 / DT; k++) { a.go({}); const v = speedOf(a.s) * MPH; if (v >= 60) out.to60 ||= k * DT; if (350 - a.s.z >= 200) out.to200 ||= k * DT; out.top = Math.max(out.top, v); }
  const b = ride(); b.s.vz = -55; b.s.vx = 14; for (let k = 0; k < 0.2 / DT; k++) b.go({ throttle: 0, brake: 1 }); out.slide = Math.abs(b.s.vx);
  const c = ride(); c.s.vz = -45; c.s.charge = 0; for (let k = 0; k < 1.2 / DT; k++) c.go({ steer: 0.85, drift: true }); out.charge = c.s.charge; out.exit = speedOf(c.s);
  return out;
}
test("each sled's strength shows on the snow", () => {
  const [aspen, summit, comet, drifter] = (["Aspen", "Summit", "Comet", "Drifter"] as const).map(model => trial({ model }));
  expect(aspen.to60).toBeLessThan(Math.min(summit.to60, comet.to60, drifter.to60)); expect(comet.to60).toBeGreaterThan(aspen.to60 * 1.1);
  expect(summit.slide).toBeLessThan(0.9 * Math.min(aspen.slide, comet.slide, drifter.slide));
  expect(comet.top).toBeGreaterThan(Math.max(aspen.top, summit.top, drifter.top)); expect(comet.top / aspen.top).toBeLessThan(1.025);
  expect(drifter.charge).toBeGreaterThan(1.2 * Math.max(aspen.charge, summit.charge, comet.charge)); expect(drifter.exit).toBeGreaterThan(Math.max(summit.exit, comet.exit));
  const deep = sleds.map(model => trial({ model }, SNOW).to200); expect(Math.min(...deep)).toBe(deep[sleds.indexOf("Drifter")]);
});
test("a crash hurts the Comet most and the Summit least", () => {
  const hurt = sleds.map(model => { flat.kind.fill(TRACK); const sim = new Sim(flat), a = makeSled(0, { human: 0, model }), b = makeSled(1, { human: 1 }); sim.startRide([a, b]); sim.put(a, -320, 350, 0); sim.put(b, -320, 353, 0); a.safe = b.safe = 0; b.vz = -15; b.mode = 1; let most = 0; for (let k = 0; k < 0.5 / DT; k++) { sim.step([idle(), idle()]); most = Math.max(most, a.damage); } return most; });
  expect(Math.min(...hurt)).toBeGreaterThan(0); expect(hurt.indexOf(Math.max(...hurt))).toBe(sleds.indexOf("Comet")); expect(hurt.indexOf(Math.min(...hurt))).toBe(sleds.indexOf("Summit"));
});
test("horses and borrowed vehicles ride as they always did", () => {
  const horse = (model: SledId) => trial({ model }, TRACK, true);
  for (const [model, top, to200] of [["Aspen", 147.642, 4.5167], ["Summit", 146.166, 4.5333], ["Comet", 154.286, 4.4417], ["Drifter", 145.427, 4.5417]] as const) { const h = horse(model); expect(h.top).toBeCloseTo(top, 2); expect(h.to200).toBeCloseTo(to200, 3); expect(h.to60).toBeCloseTo(0.95, 2); expect(h.slide).toBeCloseTo(4.051, 2); }
  const lent = trial({ model: "Drifter", craft: "snowmobile" }); expect(lent.top).toBeCloseTo(118.986, 2); expect(lent.to200).toBeCloseTo(5.1417, 3); expect(lent.slide).toBeCloseTo(3.593, 2); expect(lent.charge).toBeCloseTo(0.298, 2);
});
test("all four sleds finish, close enough that any of them can win", () => {
  const time = sleds.map((model, i) => { const s = new Sim(w), q = makeSled(i, { model, skill: 1 }); s.startRace([q], 1); for (let k = 0; k < 150 / DT && !q.done; k++) s.step([]); expect(q.done).toBeGreaterThan(30); return q.done; });
  console.log("lap by sled", sleds.map((m, i) => `${m} ${time[i].toFixed(1)}`).join(", ")); expect(Math.max(...time) / Math.min(...time)).toBeLessThan(1.12); expect(new Set(time.map(t => t.toFixed(1))).size).toBeGreaterThan(2);
});

/** A pupil who does what Tom says. Drives with the rivals' own driver and adds the thing being taught. */
function pupil(s: Sim, at: number, i: number): Input {
  const me = s.sleds[i], a = { ...s.autopilot(me), boost: false, drift: false }, wave = Math.sin(s.time * 3);
  switch (at) { case 1: return { ...a, throttle: 0.7, steer: wave * 0.6 }; case 2: return { ...idle(), brake: 1 }; case 3: return { ...a, throttle: 1, steer: Math.sign(wave) * 0.6, drift: speedOf(me) > 18 }; case 4: return { ...a, boost: true }; case 5: return { ...a, boost: s.time % 1.2 > 0.3 }; default: return a; }
}
test.each(worlds.map(v => [v.level.id, v] as const))("%s: a pupil gets through the whole lesson, and Tom stays in sight", (_, w) => {
  const s = new Sim(w), tom = makeSled(99, { model: "Comet" }), me = makeSled(0, { human: 0 }), lesson = new Lesson(keyNames(0), "Sam"); s.startRide([tom, me]); s.guide = tom; s.place(me, 2, 0); s.place(tom, 12, 0);
  const took: number[] = []; let far = 0, n = 0, calls = 0;
  for (let k = 0; k < 240 / DT && !lesson.over; k++) { const i = pupil(s, lesson.at, 1); s.step([i]); if (lesson.at === 7 && ++calls === 240) lesson.towed(); if (lesson.update(me, i, DT)) took.push(Math.round(s.time)); if (s.time > 8) { n++; if (Math.hypot(tom.x - me.x, tom.z - me.z) > 130) far++; } }
  console.log("lesson steps done at", took.join(" ")); expect(lesson.at).toBe(STEPS.length); expect(far / n).toBeLessThan(0.15);
});
test("a sled that cannot move, or lies buried, asks for a tow; one that waits does not", () => {
  const s = new Sim(w), a = makeSled(0, { human: 0 }), go = { ...idle(), throttle: 1 }, run = (sec: number, i: Input) => { for (let k = 0; k < sec / DT; k++) { a.vx = a.vz = 0; s.step([i]); } };
  s.startRide([a]); s.place(a, 300, 0); run(4, idle()); expect(a.stuck).toBe(0); run(3, go); expect(a.stuck).toBeGreaterThan(2.2); s.toTrail(a); expect(a.stuck).toBe(0); a.buried = true; run(1, idle()); expect(a.stuck).toBeGreaterThan(2.2); s.toTrail(a); expect(a.buried).toBe(false);
});
test("coming back never lands inside something", () => {
  const s = new Sim(w), a = makeSled(0, { human: 0 }); s.startRide([a]); for (const c of s.solids) { a.lost = false; s.put(a, c.x + c.r + 1, c.z, 0); s.recover(a); for (const o of [c]) expect(Math.hypot(a.x - o.x, a.z - o.z)).toBeGreaterThan(o.r + 1.3); }
  s.place(a, 400, 0); s.hazards = [{ along: 400 * STEP + 5, side: 0, r: 2 }]; s.toTrail(a); expect(a.along).toBeGreaterThan(400 * STEP + 9);
});
test.each(worlds.map(v => [v.level.id, v] as const))("%s: Tom's box stands beside the trail, not on it, and not in a house", (_, w) => {
  const p = refereeSpot(w), t = w.track, i = nearest(t, p.x, p.z); expect(Math.hypot(t.x[i] - p.x, t.z[i] - p.z)).toBeGreaterThan(t.half[i] + p.r); for (const h of w.houses) expect(Math.hypot(h.x - p.x, h.z - p.z)).toBeGreaterThan(9); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(16);
});
