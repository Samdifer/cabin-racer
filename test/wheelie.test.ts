import { afterEach, expect, spyOn, test } from "bun:test";
import { gunzipSync } from "bun";
import { Vector3, type Mesh } from "three";
import { Controls, HELP } from "../src/input";
import { Kit } from "../src/kit";
import { LEVELS } from "../src/levels";
import { Rig } from "../src/rig";
import { type SledId, SLEDS, STARTERS } from "../src/rider";
import { DT, idle, type Input, makeSled, Sim, type Sled, speedOf, strain } from "../src/sim";
import { Touch } from "../src/touch";
import { buildWorld, height } from "../src/world";

const read = async (name: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${name}.bin`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const w = buildWorld(await read(LEVELS[0].survey), LEVELS[0]), kit = new Kit(await read("cabin"));

function lake(o: Partial<Sled> = {}, v = 30) {
  const sim = new Sim(w), sleds = [0, 1].map(i => makeSled(i, { human: i, charge: 1, ...o })); sim.startRide(sleds);
  sleds.forEach((s, i) => { sim.put(s, 280 + i * 40, -560, 0); s.vz = -v; });
  const go = (seat: number, i: Partial<Input>, seconds: number, f: () => void = () => {}) => { for (let k = Math.round(seconds / DT); k > 0; k--) { sim.step([0, 1].map(n => ({ ...idle(), throttle: 1, ...(n === seat ? i : {}) }))); f(); } };
  const hit = (seat: number, times: number, i: Partial<Input> = {}) => { for (let k = 0; k < times; k++) { if (k) go(seat, i, 0.12); go(seat, { ...i, boost: true }, 0.08); } };
  return { sim, sleds, go, hit };
}
const up = (s: Sled) => s.nose > 0.99;

test.each([0, 1])("seat %i: the third quick hit lifts the skis, the boost goes on without the button, and it all settles", seat => {
  const { sim, sleds, go, hit } = lake(), s = sleds[seat], other = sleds[1 - seat];
  hit(seat, 2); expect(s.nose).toBe(0); go(seat, {}, 0.12); expect(s.mode).toBe(0);
  hit(seat, 1); expect(s.mode).toBe(1);
  let thrust = 0, high = 0, jump = 0, was = s.nose; const v = speedOf(s);
  go(seat, { throttle: 0 }, 3, () => { thrust += s.mode === 1 ? DT : 0; high += up(s) ? DT : 0; jump = Math.max(jump, Math.abs(s.nose - was)); was = s.nose; expect(s.grounded).toBe(true); expect(strain(s)).toBe(0); if (s.mode) expect(speedOf(s)).toBeGreaterThan(v - 1); });
  expect(thrust).toBeCloseTo(1.42, 1); expect(high).toBeGreaterThan(0.9); expect(jump).toBeLessThan(0.03); expect(s.nose).toBe(0); expect(s.mode).toBe(0);
  expect(other.nose + other.mode).toBe(0); expect(sim.events.some(e => e.name === "land" || e.name === "overdrive")).toBe(false);
});
test("one hit, two hits, slow hits and a hold are the boost they always were", () => {
  const one = lake(); one.hit(0, 1); one.go(0, {}, DT); expect(one.sleds[0].mode).toBe(0);
  const slow = lake(); for (let k = 0; k < 4; k++) { slow.hit(0, 1); slow.go(0, {}, 0.5, () => expect(slow.sleds[0].nose + slow.sleds[0].mode).toBe(0)); }
  const long = lake(); long.go(0, { boost: true }, 2, () => expect(long.sleds[0].nose).toBe(0)); expect(long.sleds[0].mode).toBe(1);
});
test("holding the third hit gives one wheelie and then plain boost, and more hits during it change nothing", () => {
  const a = lake(), s = a.sleds[0]; a.hit(0, 2); a.go(0, {}, 0.12); a.go(0, { boost: true }, 0.6); expect(up(s)).toBe(true); a.go(0, { boost: true }, 1.6); expect(s.nose).toBe(0); expect(s.mode).toBe(1); a.go(0, {}, DT); expect(s.mode).toBe(0);
  const b = lake({ charge: 0.45 }), t = b.sleds[0]; b.hit(0, 3); b.sim.events.length = 0; b.go(0, {}, 0.12); b.hit(0, 5); b.go(0, {}, 1.2); expect(t.nose + t.mode).toBe(0); expect(b.sim.events.some(e => e.name === "overdrive")).toBe(false);
});
test("it costs what boost costs: charge runs down and ends it, an empty tank and a hot engine play by the old rules", () => {
  const full = lake(), held = lake(); full.hit(0, 3); held.hit(0, 3); const a = full.sleds[0], b = held.sleds[0]; full.go(0, {}, 1); held.go(0, { boost: true }, 1); expect(a.charge).toBeCloseTo(b.charge, 5); expect(a.heat).toBeCloseTo(b.heat, 5); expect(speedOf(a)).toBeCloseTo(speedOf(b), 5);
  const low = lake({ charge: 0.3 }), s = low.sleds[0]; low.hit(0, 3); let thrust = 0; low.go(0, {}, 1.5, () => { thrust += s.mode ? DT : 0; }); expect(thrust).toBeGreaterThan(0.2); expect(thrust).toBeLessThan(0.8); expect(s.nose).toBe(0);
  const dry = lake({ charge: 0 }), d = dry.sleds[0]; dry.hit(0, 3); expect(d.mode).toBe(2); expect(d.nose).toBe(0); dry.go(0, {}, DT); expect(d.mode).toBe(0);
  const hot = lake(), h = hot.sleds[0]; hot.hit(0, 3); h.safe = 0; h.heat = 0.99; hot.go(0, {}, 0.5); expect(h.dead).toBeGreaterThan(0);
});
test("you steer as you do on plain boost", () => {
  const turned = (hits: number) => { const a = lake(); a.hit(0, hits); a.go(0, { steer: 0.5, boost: true }, 1); return a.sleds[0].yaw; };
  expect(turned(3)).toBeGreaterThan(0.2); const plain = lake(); plain.go(0, {}, 0.48); plain.go(0, { steer: 0.5, boost: true }, 1); expect(turned(3)).toBeCloseTo(plain.sleds[0].yaw, 1);
});
const ends: [string, (sim: Sim, s: Sled) => Partial<Input> | void][] = [
  ["the brake", () => ({ brake: 1 })], ["taking off", (sim, s) => { sim.wings(s); }], ["a crash", (sim, s) => { s.safe = 0; sim.wreck(s); }], ["a drop", (_, s) => { s.y += 25; s.grounded = false; }],
  ["getting off", (_, s) => { s.parked = true; }], ["being buried", (sim, s) => { s.surface = "snow"; expect(sim.bury(s)).toBe(true); }], ["a snowball", (_, s) => { s.mode = 0; }],
];
test.each(ends)("%s ends it at once", (_, end) => {
  const a = lake(), s = a.sleds[0]; a.hit(0, 3); a.go(0, {}, 0.5); expect(up(s)).toBe(true);
  const i = end(a.sim, s) ?? {}; a.go(0, i, 0.25); expect(s.wheelie).toBe(0); expect(s.nose).toBeLessThan(0.99); a.go(0, i, 0.6); expect(s.nose).toBe(0); if (!s.flight && s.dead <= 0) expect(s.mode).toBe(0);
});
test("a reset or a restart leaves nothing behind, not even two of the three hits", () => {
  const a = lake(), s = a.sleds[0]; a.hit(0, 3); a.go(0, {}, 0.5); a.sim.recover(s); expect([s.wheelie, s.nose, s.mode]).toEqual([0, 0, 0]); a.go(0, {}, 0.2); expect(s.nose + s.mode).toBe(0);
  const b = lake(), t = b.sleds[0]; b.hit(0, 2); b.sim.put(t, 280, -560, 0); t.vz = -30; b.go(0, {}, 0.1); b.hit(0, 1); b.go(0, {}, 0.1); expect(t.nose + t.mode).toBe(0);
  const c = lake(), r = c.sleds[0]; c.hit(0, 3); c.sim.startRace(c.sleds, 1); expect([r.wheelie, r.nose, r.mode]).toEqual([0, 0, 0]);
});
test("not standing still, not on a horse, and never for a rival", () => {
  const still = lake({}, 0); still.hit(0, 3, { throttle: 0 }); expect(still.sleds[0].wheelie).toBe(0);
  const horse = lake(); horse.sim.wheelies = false; horse.hit(0, 3); expect(horse.sleds[0].mode).toBe(1); horse.go(0, {}, DT); expect(horse.sleds[0].nose + horse.sleds[0].mode).toBe(0);
  const sim = new Sim(w), field = Array.from({ length: 6 }, (_, i) => makeSled(i, { skill: 1, charge: 1 })); sim.startRace(field, 1); for (let k = 0; k < 40 / DT; k++) { sim.step([]); for (const s of field) expect(s.wheelie + s.nose).toBe(0); }
});
test("it works in a race, on the trail", () => {
  const sim = new Sim(w), s = makeSled(0, { human: 1, charge: 1 }); sim.startRace([s], 1); const go = (sec: number, boost: boolean) => { for (let k = 0; k < sec / DT; k++) sim.step([null, { ...sim.autopilot(s), drift: false, boost }]); };
  go(9, false); expect(sim.phase).toBe("run"); expect(speedOf(s)).toBeGreaterThan(20); for (let k = 0; k < 3; k++) { go(0.08, true); go(0.12, false); } go(0.4, false); expect(s.mode).toBe(1); expect(s.nose).toBeGreaterThan(0.9);
});
test.each(Object.keys(SLEDS) as SledId[])("%s: the skis go up by about thirty degrees with the rider, and the end of the track stays on the snow", id => {
  const s = makeSled(0, { human: 0, model: id }); s.x = 300; s.z = -620; s.y = height(w, s.x, s.z); const rig = new Rig(s, kit, w, STARTERS[0].look, 0xffffff), low = () => {
    rig.group.updateMatrixWorld(true); const mesh = rig.rider.parent!.children[0] as Mesh, p = mesh.geometry.attributes.position, v = new Vector3(); let floor = 1e9, back = -1e9, front = 1e9, ski = 0;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const z = v.z, flat = v.y < 0.12; v.applyMatrix4(mesh.matrixWorld); floor = Math.min(floor, v.y); if (flat && z > back) back = z; if (flat && z < front) { front = z; ski = v.y; } } return { floor: floor - s.y, ski: ski - s.y, rider: rig.rider.getWorldPosition(new Vector3()), nose: new Vector3(0, 0, -1).transformDirection(rig.rider.matrixWorld) }; };
  rig.sync(1, 0, 0); const flat = low(); s.nose = 1; rig.keep(); rig.sync(1, 0, 0); const high = low(), angle = (Math.asin(high.nose.y) * 180) / Math.PI;
  expect(flat.ski).toBeLessThan(0.15); expect(angle).toBeGreaterThan(28); expect(angle).toBeLessThan(34); expect(high.ski).toBeGreaterThan(2); expect(Math.abs(high.floor)).toBeLessThan(0.12); expect(high.rider.y).toBeGreaterThan(flat.rider.y); expect(s.grounded).toBe(true); expect(s.y).toBe(height(w, s.x, s.z));
  s.nose = 0; rig.keep(); rig.sync(1, 0, 0); expect(low().ski).toBeCloseTo(flat.ski, 5);
});

const globals = ["window", "document", "Element"] as const, before = globals.map(k => Object.getOwnPropertyDescriptor(globalThis, k));
afterEach(() => globals.forEach((k, i) => { const d = before[i]; if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); }));
const place = (k: (typeof globals)[number], value: unknown) => Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
const presses = (seen: boolean[]) => seen.filter((on, i) => on && !seen[i - 1]).length;
test("three short taps on the phone's Boost are three hits at any frame rate, and a held thumb is one", () => {
  class Node { id = ""; hidden = false; innerHTML = ""; textContent = ""; style = {}; classList = { toggle() {} }; private parts = new Map<string, Node>(); firstElementChild = this as Node; querySelector(q: string) { const n = this.parts.get(q) ?? new Node(); this.parts.set(q, n); return n; } contains() { return false; } closest() { return null; } }
  const on = new Map<string, (e: unknown) => void>(); place("Element", Node); place("document", { createElement: () => new Node(), addEventListener: (k: string, f: (e: unknown) => void) => { if (!on.has(k)) on.set(k, f); }, elementFromPoint: () => ({ id: "t-boost" }) });
  let now = 0; const clock = spyOn(performance, "now").mockImplementation(() => now);
  try {
    for (const fps of [30, 60, 120]) for (const [down, gap] of [[20, 90], [60, 45], [90, 35], [100, 60]]) for (const phase of [0, 5, 11]) {
      const touch = new Touch(); touch.root.hidden = false; const feel = (type: string, held: boolean) => on.get(type)!({ type, cancelable: false, target: touch.root, touches: held ? [{ identifier: 1, clientX: 0, clientY: 0, target: touch.root }] : [], changedTouches: [] });
      const play = (events: [number, boolean][]) => { const start = now, seen: boolean[] = []; for (let t = phase; t < 900; t += 1000 / fps) { while (events.length && events[0][0] <= t) { const [at, held] = events.shift()!; now = start + at; feel(held ? "touchstart" : "touchend", held); } now = start + t; seen.push(touch.read().boost); } now = start + 1000; return seen; };
      expect(presses(play([0, 1, 2].flatMap((k): [number, boolean][] => [[k * (down + gap), true], [k * (down + gap) + down, false]]))), `${fps} ${down} ${gap} ${phase}`).toBe(3);
      const held = play([[0, true], [600, false]]); expect(presses(held)).toBe(1); expect(held.at(-1)).toBe(false); on.clear();
    }
  } finally { clock.mockRestore(); }
});
test("each player's own buttons: either Shift alone, one Shift each together, Cross on a controller, and the help says so", () => {
  const on = new Map<string, (e: { code: string; preventDefault(): void }) => void>(); place("window", { addEventListener: (k: string, f: (e: { code: string }) => void) => { on.set(k, f); } }); place("document", { body: { classList: { remove() {} } } });
  const c = new Controls(); c.playing = true; const key = (k: "keydown" | "keyup", code: string) => on.get(k)!({ code, preventDefault() {} }), boost = (p: number) => c.read(p, 1 / 60).boost;
  c.kinds = ["keys"]; for (const code of ["ShiftLeft", "ShiftRight"]) { key("keydown", code); expect(boost(0)).toBe(true); key("keyup", code); expect(boost(0)).toBe(false); }
  c.kinds = ["keys", "keys"]; key("keydown", "ShiftRight"); expect([boost(0), boost(1)]).toEqual([false, true]); key("keyup", "ShiftRight"); key("keydown", "ShiftLeft"); expect([boost(0), boost(1)]).toEqual([true, false]);
  const row = HELP.find(r => r[0].startsWith("Wheelie"))!; expect(row.slice(1).every(cell => /three times/.test(cell))).toBe(true); expect(row[1]).toContain("Left Shift"); expect(row[2]).toContain("Right Shift"); expect(row[3]).toContain("Cross"); expect(row[4]).toContain("Boost");
});
