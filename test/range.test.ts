import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { LEVELS } from "../src/levels";
import { CAP, COUNT, type Fighter, Match, type Obstacle, obstacles, Practice, RELOAD, type ShotEvent, type Stance, ZONES } from "../src/pvp";
import { buildWorld, height } from "../src/world";

const DT = 1 / 60, STANCES = ["foot", "scope", "sled", "air"] as const, clear = () => Infinity;
const wall = (z: number): Obstacle => (a, b) => { const k = (z - a.z) / (b.z - a.z); return k >= 0 && k <= 1 ? k : Infinity; };
function rider(stance: Stance = "sled", more: Partial<Fighter> = {}): Fighter {
  return { at: { x: 0, y: 1, z: 0 }, gun: { x: 0, y: 1, z: 0 }, v: { x: 0, y: 0, z: 0 }, r: 2.4, stance, aim: { x: 0, y: 0, z: -1 }, fire: false, missile: false, down: false, ...more };
}
function run(p: Practice, riders: (Fighter | null)[], seconds: number) { const out: (ShotEvent & { t: number })[] = []; for (let k = 0; k < Math.round(seconds / DT); k++) out.push(...p.step(DT, riders).map(e => ({ ...e, t: k * DT }))); return out; }
const kinds = (e: ShotEvent[]) => e.map(x => x.kind);

for (const stance of STANCES) for (const [where, blocked] of [["open air", clear], ["a wall", wall(-90)]] as const) test(`${stance} guns shoot into ${where} exactly as they do in PvP`, () => {
  const m = new Match(blocked), p = new Practice(blocked), me = rider(stance, { v: { x: 9, y: 0, z: -20 } }), foe = rider("sled", { at: { x: 0, y: 1, z: -60 }, down: true });
  for (let t = 0; t < COUNT + 0.1; t += DT) m.step(DT, [me, foe]);
  me.fire = me.missile = true; let seen = 0; for (let t = 0; t < RELOAD + 5; t += DT) { const e = p.step(DT, [me]); expect(e).toEqual(m.step(DT, [me, foe]) as ShotEvent[]); expect(p.shots).toEqual(m.shots); expect(p.missile(0)).toBe(m.seats[0].missile); seen += e.length; }
  expect(seen).toBeGreaterThan(10);
});
test("a held trigger keeps the gun's own rate and a tap fires once", () => {
  for (const [stance, every] of [["foot", 0.45], ["scope", 0.6], ["sled", 0.11], ["air", 0.11]] as const) {
    const at = run(new Practice(clear), [rider(stance, { fire: true })], 3).map(e => e.t); expect(at.length).toBeGreaterThan(4); expect(at[0]).toBe(0);
    for (let k = 1; k < at.length; k++) { expect(at[k] - at[k - 1]).toBeGreaterThan(every - 1e-6); expect(at[k] - at[k - 1]).toBeLessThan(every + 2 * DT); }
  }
  const p = new Practice(clear), me = rider("sled", { fire: true }); expect(p.step(DT, [me])).toEqual([{ kind: "fire", by: 0 }]); me.fire = false; expect(run(p, [me], 1)).toEqual([]);
});
test("a bullet flies on every step and is gone without a sound at the end of its range", () => {
  for (const [stance, range] of [["foot", 200], ["scope", 420], ["sled", 240], ["air", 280]] as const) {
    const p = new Practice(clear), me = rider(stance, { fire: true }); p.step(DT, [me]); me.fire = false; const [s] = p.shots; expect(s).toMatchObject({ kind: "bullet", by: 0, at: me.gun });
    let far = 0; for (let k = 0; k < 90 && p.shots.length; k++) { expect(p.step(DT, [me])).toEqual([]); expect(-s.at.z).toBeGreaterThan(far); far = -s.at.z; }
    expect(p.shots).toEqual([]); expect(far).toBeGreaterThan(range - 1e-6); expect(far).toBeLessThan(range + Math.hypot(s.v.x, s.v.y, s.v.z) * DT + 1e-6);
  }
});
test("a wall stops a bullet with a spark and a missile with a boom, right where it stands", () => {
  const p = new Practice(wall(-50)), e = run(p, [rider("sled", { fire: true, missile: true })], DT), rest = run(p, [rider()], 2); expect(kinds(e)).toEqual(["fire", "launch"]); expect(kinds(rest)).toEqual(["spark", "boom"]);
  for (const x of rest) if ("at" in x) { expect(x.at.z).toBeCloseTo(-50, 6); expect(x.at.y).toBe(1); } expect(p.shots).toEqual([]);
});
test("a missile that meets nothing bursts after four seconds, and the next is ready after the reload", () => {
  const p = new Practice(clear), me = rider("air", { missile: true }), e = run(p, [me], RELOAD + 0.1); expect(kinds(e)).toEqual(["launch", "boom", "launch"]);
  expect(e[1].t).toBeGreaterThan(4 - 1e-6); expect(e[1].t).toBeLessThan(4 + 2 * DT); expect(e[2].t).toBeGreaterThan(RELOAD - 1e-6); expect(e[2].t).toBeLessThan(RELOAD + 2 * DT); expect(p.missile(0)).toBeGreaterThan(RELOAD - 0.2);
});
test("only a sled or a flyer has missiles, and nothing leaves a wreck", () => {
  for (const stance of STANCES) expect(kinds(run(new Practice(clear), [rider(stance, { missile: true })], 0.5))).toEqual(stance === "sled" || stance === "air" ? ["launch"] : []);
  const p = new Practice(clear); expect(run(p, [rider("sled", { fire: true, missile: true, down: true })], 1)).toEqual([]); expect(p.shots).toEqual([]); expect(p.missile(0)).toBe(0);
});
test("two riders each have their own gun and reload, and the weapon keeps reloading while it is put away", () => {
  const p = new Practice(clear), a = rider("sled", { missile: true }), b = rider("air", { missile: true }); expect(p.step(DT, [a, null])).toEqual([{ kind: "launch", by: 0 }]); expect(p.missile(0)).toBe(RELOAD); expect(p.missile(1)).toBe(0);
  run(p, [null, null], 2); expect(p.missile(0)).toBeCloseTo(RELOAD - 2, 6); expect(p.shots).toHaveLength(1); expect(p.step(DT, [a, b])).toEqual([{ kind: "launch", by: 1 }]); expect(p.shots.map(s => s.by)).toEqual([0, 1]); expect(p.missile(1)).toBe(RELOAD);
});
test("riders are never aimed at, steered to or hit", () => {
  const p = new Practice(clear), a = rider("sled", { fire: true, missile: true }), b = rider("sled", { at: { x: 1.5, y: 1, z: -60 }, gun: { x: 1.5, y: 1, z: -60 } }); p.step(DT, [a, b]); a.fire = a.missile = false; const shots = [...p.shots];
  for (const s of shots) expect(s.v).toMatchObject({ x: 0, y: 0 }); expect(run(p, [a, b], 1)).toEqual([]); for (const s of shots) { expect(s.at.x).toBe(0); expect(s.at.z).toBeLessThan(-100); }
});
test("no shots means no wall checks, and there are never more shots than can be drawn", () => {
  let asked = 0; const p = new Practice(() => { asked++; return Infinity; }), a = rider("sled", { fire: true, missile: true }); expect(run(p, [rider(), null], 1)).toEqual([]); expect(asked).toBe(0); p.step(0, [a]); expect(p.shots).toEqual([]);
  run(p, [a], DT); run(p, [null], 0.1); expect(asked).toBeGreaterThan(0);
  for (let n = CAP - 3; n <= CAP; n++) { const q = new Practice(clear); for (let k = 0; k < n; k++) q.shots.push({ kind: "bullet", by: 0, at: { x: 0, y: 1, z: 0 }, v: { x: 0, y: 0, z: 0 }, life: 9, damage: 0 }); q.step(DT, [a, a]); expect(q.shots.length).toBeLessThanOrEqual(CAP); }
});
test("on the real mountain a shot into the snow bursts on the snow", async () => {
  const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/world.bin`).arrayBuffer())), w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, LEVELS[0]), solid = obstacles(w, { y: w.cabinY, bvh: { raycastFirst: () => null } });
  for (const [x, z] of ZONES) { const gun = { x, y: height(w, x, z) + 3, z }, p = new Practice(solid), aim = { x: Math.SQRT1_2, y: -Math.SQRT1_2, z: 0 }; run(p, [rider("air", { at: gun, gun, aim, fire: true, missile: true })], DT); const e = run(p, [null], 1); expect(kinds(e).sort()).toEqual(["boom", "spark"]); for (const s of e) if ("at" in s) expect(Math.abs(s.at.y - height(w, s.at.x, s.at.z))).toBeLessThan(0.3); }
});
