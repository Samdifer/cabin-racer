import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Box3 } from "three";
import { callOf, Birds, KINDS } from "../src/birds";
import type { Cabin } from "../src/cabin";
import { Triple } from "../src/flight";
import { Horses } from "../src/horse";
import { Controls, round } from "../src/input";
import { LEVELS } from "../src/levels";
import { outing } from "../src/outing";
import { STARTERS } from "../src/rider";
import { DT, idle, type Input, makeSled, Sim, speedOf } from "../src/sim";
import { rng, wrapAngle } from "../src/util";
import { Walker } from "../src/walk";
import { buildWorld, EDGE, height } from "../src/world";

const files = new Map(await Promise.all([...new Set(LEVELS.map(l => l.survey))].map(async s => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${s}.bin`).arrayBuffer())); return [s, g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer] as const; }))), worlds = LEVELS.map(l => buildWorld(files.get(l.survey)!, l)), w = worlds[0];
const cabin = { y: height(w, 0, 0), bvh: { shapecast: () => false, raycastFirst: () => null }, leafBox: () => new Box3() } as unknown as Cabin;
const rider = (world = w) => { const sim = new Sim(world), s = makeSled(0, { name: "Sam", human: 0 }); sim.startRide([s]); sim.put(s, 60, 60, 1); return { sim, s, fly: (i: Partial<Input>, seconds: number, f: () => void = () => {}) => { for (let k = 0; k < seconds / DT; k++) { sim.step([{ ...idle(), ...i }]); f(); } } }; };

test("three quick presses count, slow ones and tricks do not", () => {
  const t = new Triple(), tap = (now: number, busy = false) => { const hit = t.press(true, now, busy); t.press(false, now + 0.05); return hit; };
  expect([0, 0.25, 0.5].map(n => tap(n))).toEqual([false, false, true]); expect([1, 1.6, 2.2, 2.8].some(n => tap(n))).toBe(false); expect([4, 4.2, 4.4].some(n => tap(n, true))).toBe(false); t.press(true, 6); expect([6.1, 6.2, 6.3].some(n => t.press(true, n))).toBe(false);
});
test("a sled takes off, climbs, dives, rolls, loops and lands on its feet", () => {
  const { sim, s, fly } = rider(), up = () => s.y - height(w, s.x, s.z); sim.wings(s); expect(s.flight).not.toBeNull(); fly({ throttle: 1 }, 1.5); expect(up()).toBeGreaterThan(5);
  fly({ throttle: 1, ahead: 1 }, 3); const high = up(); expect(high).toBeGreaterThan(50); fly({ throttle: 1, ahead: -1 }, 1); expect(up()).toBeLessThan(high); fly({ throttle: 1, ahead: 0.5 }, 3); fly({ throttle: 1 }, 3); expect(Math.abs(s.flight!.pitch)).toBeLessThan(0.05); const flat = s.y; fly({ throttle: 1 }, 1); expect(Math.abs(s.y - flat)).toBeLessThan(1);
  fly({ throttle: 1 }, 8); const fast = s.flight!.v; expect(fast).toBeGreaterThan(55); fly({ boost: true }, 5); expect(s.flight!.v).toBeGreaterThan(fast * 1.3); const quick = s.flight!.v; fly({ brake: 1 }, 1); expect(s.flight!.v).toBeLessThan(quick - 20);
  fly({ throttle: 1 }, 2); let turned = 0, last = 0; const spun = () => { turned += Math.abs(wrapAngle(s.spin - last)); last = s.spin; }; fly({ throttle: 1, drift: true, steer: 1 }, 0.05, spun); fly({ throttle: 1, drift: true }, 1.5, spun); expect(turned).toBeCloseTo(Math.PI * 2, 1); expect(s.flight!.done).toEqual(["roll"]); expect(s.spin).toBe(0);
  fly({ throttle: 1, ahead: 0.5 }, 2); fly({ throttle: 1 }, 2); const before = s.y; let top = 0; fly({ throttle: 1, drift: true, ahead: 1 }, 0.05); fly({ throttle: 1 }, 2.5, () => { top = Math.max(top, s.y); }); expect(top).toBeGreaterThan(before + 10); expect(s.flight!.done).toEqual(["roll", "loop"]); expect(s.flip).toBe(0); expect(Math.abs(s.y - before)).toBeLessThan(12);
  sim.wings(s); fly({}, 25); expect(s.flight).toBeNull(); expect(s.grounded).toBe(true); expect(up()).toBeLessThan(0.5); expect(s.buried).toBe(false); expect(s.dead).toBe(0); fly({ throttle: 1 }, 3); expect(speedOf(s)).toBeGreaterThan(8);
});
test("throttle holds you up and releasing it produces a gradual, recoverable glide", () => {
  const high = (v: number, up = 200) => { const r = rider(); r.sim.wings(r.s); r.fly({ throttle: 1 }, 1.6); w.trees.gone.fill(1e9); r.s.x = 200; r.s.z = -200; r.s.y = height(w, 200, -200) + up; r.s.flight!.v = v; r.s.flight!.pitch = 0; return r; };
  const a = high(50), y = a.s.y;
  let maxDrop = 0, prior = 0, maxAccel = 0, partial = 0;
  a.fly({}, 2);
  expect(a.s.flight!.v).toBeLessThan(44);
  expect(a.s.y).toBeGreaterThan(y-1);
  a.fly({}, 10, () => {
    const speed = -a.s.vy;
    maxDrop = Math.max(maxDrop, speed);
    maxAccel = Math.max(maxAccel, Math.abs(speed-prior)/DT);
    if (a.s.flight && a.s.flight.hold < .98 && a.s.flight.hold > .3) partial += DT;
    prior = speed;
  });
  expect(a.s.y).toBeLessThan(y-40);
  expect(partial).toBeGreaterThan(5);
  expect(maxDrop).toBeLessThan(15);
  expect(maxAccel).toBeLessThan(8);
  a.fly({throttle:1}, 2.5);
  expect(a.s.flight!.v).toBeGreaterThan(40);
  expect(a.s.vy).toBeGreaterThan(-1);
  const b = high(8); b.fly({}, 1.5); expect(b.s.y).toBeLessThan(y - 5); expect(b.s.flight!.pitch).toBeLessThan(-0.4); b.fly({}, 2); expect(b.s.flight!.v).toBeGreaterThan(25); b.fly({ throttle: 1, ahead: 0.3 }, 2); expect(b.s.flight!.stalled).toBe(false); const saved = b.s.y; b.fly({ throttle: 1, ahead: 0.3 }, 2); expect(b.s.y).toBeGreaterThan(saved);
  const after = (ahead: number) => { const r = high(55); r.fly({ throttle: 1, ahead }, 2.5); return r.s.flight!.v; }; expect(after(1)).toBeLessThan(after(0) - 8); expect(after(-0.7)).toBeGreaterThan(after(0) + 6);
  const c = high(8, 5); c.fly({ brake: 1 }, 3); expect(c.s.flight).toBeNull(); expect(c.s.dead).toBe(0); expect(c.s.grounded).toBe(true); const d = high(8, 150); d.fly({ brake: 1 }, 8); expect(d.sim.events.some(e => e.name === "wreck")).toBe(true); w.trees.gone.fill(0);
});
/** Flying level at `v` with things solid, `back` metres short of x, z and `up` above it. */
const aim = (world: typeof w, x: number, y: number, z: number, v: number, back = 40, off = 0) => { const r = rider(world); r.sim.wings(r.s); r.fly({ throttle: 1, ahead: 0.5 }, 1.6); const { s } = r; s.yaw = 0; s.x = x + off; s.z = z + back; s.y = y; s.flight!.v = v; s.flight!.pitch = s.flight!.turn = 0; return r; };
/** A tree standing by itself, so that nothing else gets in the way. */
const alone = (world: typeof w, kind: number) => { const t = world.trees; for (let k = 0; k < t.n; k++) { if (t.kind[k] !== kind || t.size[k] < 1 || Math.hypot(t.x[k], t.z[k]) > EDGE - 100 || Math.hypot(t.x[k], t.z[k]) < 60 || Math.abs(height(world, t.x[k], t.z[k] + 40) - t.y[k]) > 3) continue; let free = true; for (let q = 0; q < t.n && free; q++) if (q !== k && Math.abs(t.x[q] - t.x[k]) < 9 && t.z[q] - t.z[k] < 45 && t.z[q] - t.z[k] > -40) free = false; if (free) return k; } return -1; };
test("a tree in the way ends the flight, a branch knocks you aside, and above it there is nothing", () => {
  const t = w.trees, k = alone(w, 0); expect(k).toBeGreaterThan(-1); const at = (up: number, v: number, off = 0) => { const r = aim(w, t.x[k], t.y[k] + up * t.size[k], t.z[k], v, v > 40 ? 40 : 3, off); let least = 1e9; r.fly({ throttle: v > 40 ? 1 : 0 }, v > 40 ? 1.4 : 0.35, () => { least = Math.min(least, r.s.flight?.v ?? 1e9); }); return { ...r, least, gone: t.gone[k] > r.sim.time, seen: r.sim.events.map(e => e.name) }; };
  const hit = at(5, 60); expect(hit.gone).toBe(true); expect(hit.s.flight).toBeNull(); expect(hit.s.dead).toBeGreaterThan(0); expect(hit.seen).toContain("wreck"); expect(hit.seen).toContain("smash"); const { x, z } = hit.s; hit.fly({}, 4); expect(hit.s.dead).toBe(0); expect(hit.s.y - height(w, hit.s.x, hit.s.z)).toBeLessThan(3); expect(Math.hypot(hit.s.x - x, hit.s.z - z)).toBeLessThan(80); hit.sim.wings(hit.s); expect(hit.s.flight).not.toBeNull();
  const tip = at(5, 60, 0.8 + t.size[k] * 1.1); expect(tip.gone).toBe(true); expect(tip.s.flight).not.toBeNull(); expect(tip.s.dead).toBe(0); expect(tip.least).toBeLessThan(50); const over = at(14, 60); expect(over.gone).toBe(false); expect(over.s.flight).not.toBeNull(); const slow = at(5, 15); expect(slow.gone).toBe(true); expect(slow.s.dead).toBe(0);
});
test("a dive into the snow is a crash, a gentle one skims, and with the engine on you ride over every hill to the edge of every map", () => {
  for (const world of worlds) {
    const a = rider(world); a.sim.wings(a.s); a.fly({ throttle: 1, ahead: 1 }, 3); a.fly({ throttle: 1, ahead: -1 }, 6); expect(a.sim.events.some(e => e.name === "wreck"), world.level.id).toBe(true);
    for (const yaw of [0, 1.3, 2.6, 3.9, 5.2]) for (const boost of [false, true]) { const { sim, s, fly } = rider(world); world.trees.gone.fill(1e9); sim.wings(s); s.yaw = yaw; let far = 0, low = 1e9, t = 0; fly({ throttle: 1, boost }, 20, () => { t += DT; if (t > 2) low = Math.min(low, s.y - height(world, s.x, s.z)); far = Math.max(far, Math.hypot(s.x, s.z)); }); expect(s.flight, `${world.level.id} ${yaw} ${boost}`).not.toBeNull(); expect(low).toBeGreaterThanOrEqual(0.99); expect(far).toBeLessThan(EDGE + 61); world.trees.gone.fill(0); }
  }
  const { sim, s, fly } = rider(); w.trees.gone.fill(1e9); sim.wings(s); fly({ throttle: 1 }, 1.6); fly({ ahead: -0.2 }, 3); expect(s.flight).not.toBeNull(); w.trees.gone.fill(0);
}, 30000);
test("you can take off in the middle of a forest, and houses are solid", () => {
  const t = w.trees, k = alone(w, 0), a = rider(); a.sim.put(a.s, t.x[k], t.z[k] + 12, 0); a.sim.wings(a.s); a.fly({}, 1.4); expect(a.s.flight).not.toBeNull();
  for (const h of w.houses.slice(0, 3)) { for (const up of [3, 18]) { const r = aim(w, h.x, h.y + up, h.z, 60, 14); w.trees.gone.fill(1e9); r.s.flight!.pitch = 0; r.fly({ ahead: up > 5 ? 0 : -0.16, throttle: 1 }, 0.5); expect(r.s.flight === null, `${up}`).toBe(up < 5); w.trees.gone.fill(0); } }
  const h = w.houses[0], c = Math.cos(h.yaw), n = Math.sin(h.yaw), beside = (x: number, z: number) => { const r = aim(w, h.x + x * c + z * n, h.y + 3, h.z - x * n + z * c, 0, 0); w.trees.gone.fill(1e9); r.fly({ brake: 1, ahead: -0.2 }, DT); w.trees.gone.fill(0); return r.s.flight === null; }; expect(beside(h.w / 2, 0)).toBe(true); expect(beside(0, h.w / 2)).toBe(false);
});
test("a building made of circles, like the lodge at the Outpost, is solid up to its roof", () => {
  const t = w.trees, k = alone(w, 0), x = t.x[k], z = t.z[k], g = t.y[k]; for (const up of [6, 13]) { const r = aim(w, x, g + up, z, 60, 14); r.sim.solids.push({ x, z, r: 5.8, top: g + 10 }); w.trees.gone.fill(1e9); r.fly({ throttle: 1 }, 0.5); w.trees.gone.fill(0); expect(r.s.flight === null, `${up}`).toBe(up < 10); }
});
test("a horse that hits a tree tumbles down and stands up again with its rider", () => {
  const t = w.trees, k = alone(w, 0), herd = new Horses(w, outing(w).horses), h = herd.all[0], p = new Walker(w, cabin, [], STARTERS[0].look), run = (i: Partial<Input>, s: number, f = () => {}) => { for (let q = 0; q < s * 240; q++) { p.step({ ...idle(), ...i }, 1 / 240); f(); } }; t.now = 0; t.gone.fill(0);
  p.put(h.x + 1.5, h.z, 0); p.saddle(h); p.fly(); run({ throttle: 1 }, 1.6); p.x = t.x[k]; p.z = t.z[k] + 40; p.y = t.y[k] + 6 * t.size[k]; p.yaw = 0; p.flight!.pitch = 0; run({ throttle: 1 }, 1.4); expect(p.struck).toEqual({ tree: k, hard: true }); expect(t.gone[k]).toBeGreaterThan(0); run({}, 4); expect(p.flight).toBeNull(); expect(h.air).toBeNull(); expect(p.mount).toBe(h); expect(p.event?.name).toBe("fall"); expect(p.y - height(w, p.x, p.z)).toBeLessThan(0.6); p.fly(); expect(p.flight).not.toBeNull(); t.gone.fill(0);
});
test("only the free ride has the sky for it", () => { const sim = new Sim(w), s = makeSled(0, { name: "Sam", human: 0 }); sim.startRace([s], 3); sim.wings(s); expect(s.flight).toBeNull(); });
test("a farm horse flies with its rider and stands on the snow afterwards", () => {
  const herd = new Horses(w, outing(w).horses), h = herd.all[0], p = new Walker(w, cabin, [], STARTERS[0].look), run = (i: Partial<Input>, s: number) => { for (let k = 0; k < s * 240; k++) p.step({ ...idle(), ...i }, 1 / 240); };
  p.put(h.x + 1.5, h.z, 0); p.fly(); expect(p.flight).toBeNull(); p.saddle(h); p.fly(); run({ throttle: 1, ahead: 1 }, 3); expect(h.y - height(w, h.x, h.z)).toBeGreaterThan(30); herd.update(0.01, 0); expect(h.y).toBe(p.y); run({ throttle: 1 }, 1.5); run({ throttle: 1, drift: true, steer: -1 }, 0.05); expect(h.air!.roll).toBeLessThan(0); run({ throttle: 1 }, 1); expect(p.flight!.done).toEqual(["roll"]);
  p.fly(); run({}, 25); expect(p.flight).toBeNull(); expect(h.air).toBeNull(); expect(p.y - height(w, p.x, p.z)).toBeLessThan(0.6); run({ throttle: 1 }, 2); expect(p.speed).toBeGreaterThan(4); expect(p.speed).toBeLessThan(14);
});
test("with two sticks you walk where you point on the screen, and the view stays where you left it", () => {
  const p = new Walker(w, cabin, [], STARTERS[0].look), cam = { position: { set() {} }, up: { set() {} }, lookAt() {}, updateProjectionMatrix() {}, fov: 60, aspect: 1 } as unknown as Parameters<Walker["look"]>[0], gaze = { yaw: 0, pitch: 0 }; p.dual = true; p.put(120, 120, 0); p.look(cam, 1 / 60, 1.7, false, gaze);
  const go = (steer: number, ahead: number, s: number) => { for (let k = 0; k < s * 60; k++) { for (let j = 0; j < 4; j++) p.step({ ...idle(), steer, throttle: Math.max(0, ahead), brake: Math.max(0, -ahead) }, 1 / 240); p.look(cam, 1 / 60, 1.7, false, gaze); } };
  gaze.yaw = 1.2; p.look(cam, 1 / 60, 1.7, false, gaze); expect(gaze.yaw).toBe(0); expect(p.facing).toBeCloseTo(1.2, 5); go(0, 1, 1); expect(p.yaw).toBeCloseTo(1.2, 1); expect(p.facing).toBeCloseTo(1.2, 5);
  for (const [x, y, off] of [[1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2], [0.7, 0.7, Math.PI / 4]] as const) { go(x, y, 1); expect(Math.abs(wrapAngle(p.yaw - 1.2 - off))).toBeLessThan(0.1); expect(p.facing).toBeCloseTo(1.2, 5); expect(p.speed).toBeGreaterThan(5); }
  go(0, 0, 1); expect(p.speed).toBeLessThan(0.1); p.dual = false; p.look(cam, 1 / 60, 1.7, false, gaze); go(0, 1, 3); expect(p.facing).toBe(p.yaw);
});
test("a stick is the same all the way round: a loose one is nothing, the rim is everything", () => { expect(round(0.09, 0.09, 1.5)).toEqual([0, 0]); for (let a = 0; a < 6.3; a += 0.3) expect(Math.hypot(...round(Math.cos(a) * 0.96, Math.sin(a) * 0.96, 1.5))).toBeCloseTo(1, 5); const [x, y] = round(0.4, 0.4, 1.5); expect(x).toBeCloseTo(y, 9); expect(x).toBeLessThan(0.4); });
test("in the air you pull the stick back to climb, and the triggers set the speed", () => {
  const buttons = Array.from({ length: 18 }, () => ({ value: 0, pressed: false })), pad = { index: 0, id: "DualSense", connected: true, mapping: "standard", axes: [0, -1, 0, 0], buttons }; Object.assign(globalThis, { window: { addEventListener() {} } }); Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] }); const c = new Controls(); c.kinds = ["pad"]; c.playing = true;
  let h = c.read(0, 0.1, "fly"); expect(h.ahead).toBe(-1); expect(c.read(0, 0.1, "foot").ahead).toBe(1); expect(h.throttle).toBe(0); pad.axes[1] = 1; buttons[7].value = 1; buttons[1].value = 1; h = c.read(0, 0.1, "fly"); expect(h.ahead).toBe(1); expect(h.throttle).toBe(1); expect(h.drift && h.wing).toBe(true); expect(h.boost).toBe(false); buttons[0].value = 1; expect(c.read(0, 0.1, "fly").boost).toBe(true); expect(c.read(0, 0.1, "foot").wing).toBe(true);
  buttons[7].value = 0; c.kinds = ["keys"]; expect(c.read(0, 0.1, "fly").throttle).toBe(0); expect(c.read(0, 0.1).throttle).toBe(0);
});
test("speed alone never steers or throws a skier", () => {
  const hill = { ...w, h: new Float32Array(w.h.length), grid: new Map(), houses: [] };
  const p = new Walker(hill, cabin, [], STARTERS[0].look);
  p.put(250, 400, 0); p.ski(true);
  for (let k = 0; k < 2400; k++) {
    p.vz = -75; p.step({ ...idle(), boost: true }, 1 / 240);
    expect(p.down).toBeLessThanOrEqual(0);
    expect(p.yaw).toBe(0);
  }
  expect(p.z).toBeLessThan(-340);
});
test("the hawk is on the wing like the eagle, apart from her", () => {
  for (const world of worlds) { const b = new Birds(world); b.reset(4); const sky = (id: string) => b.all.filter(q => KINDS[q.kind].id === id); expect(sky("hawk").every(q => q.round && q.wings)).toBe(true); for (const h of sky("hawk")) for (const e of sky("eagle")) expect(Math.hypot(h.round!.x - e.round!.x, h.round!.z - e.round!.z), world.level.id).toBeGreaterThan(70); }
});
test("a bird calls for one visit in five, once, and has to be left alone before it thinks again", () => {
  const dice = Math.random, b = new Birds(w), away = { x: 0, y: 5000, z: 0 }, heard = new Set<string>(), see = (e: typeof away) => { b.update(1 / 60, 1, [e]); return b.calls; };
  try {
    Math.random = () => 0.19; expect(see(away).length).toBe(0); for (const q of b.all) { for (const c of see({ x: q.x + 12, y: q.y, z: q.z })) heard.add(callOf(c.bird)); see(away); } expect(heard.size).toBe(9);
    const q = b.all.find(o => o.tree >= 0)!, by = { x: q.x + 12, y: q.y, z: q.z }, mine = (e: typeof away) => see(e).some(c => c.bird === q); expect(mine(by)).toBe(true); expect(mine(by)).toBe(false); expect(mine({ ...by, x: q.x + 60 })).toBe(false); expect(mine(by)).toBe(false); see(away); expect(mine(by)).toBe(true);
    Math.random = rng(5); let n = 0; for (let k = 0; k < 2000; k++) { see(away); for (let f = 0; f < 5; f++) if (mine(by)) n++; } expect(n / 2000).toBeGreaterThan(0.17); expect(n / 2000).toBeLessThan(0.23);
  } finally { Math.random = dice; }
});
test("landing is over within six seconds anywhere, downhill too", () => {
  for (const world of worlds) for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, { sim, s, fly } = rider(world); s.x = Math.sin(a) * 420; s.z = -Math.cos(a) * 420; s.yaw = a * 5; s.y = height(world, s.x, s.z); sim.wings(s); fly({ throttle: 1, ahead: 0.6 }, 3); sim.wings(s); let t = 0; fly({}, 6, () => { if (s.flight) t += DT; }); expect(s.flight).toBeNull(); expect(t).toBeLessThan(6); }
});

test("the promise of taking off is true exactly when a sled or a horse then does", () => {
  for (const [why, change, can] of [["free", {}, true], ["parked", { parked: true }, false], ["buried", { buried: true }, false], ["wrecked", { dead: 1 }, false], ["a rival", { human: -1 }, false]] as const) { const { sim, s } = rider(); Object.assign(s, change); expect(sim.canFly(s), why).toBe(can); sim.wings(s); expect(!!s.flight, why).toBe(can); }
  const race = new Sim(w), s = makeSled(0, { human: 0 }); race.startRace([s], 1); expect(race.canFly(s)).toBe(false); race.wings(s); expect(s.flight).toBeNull();
  for (const flies of [undefined, false, true]) { const p = new Walker(w, cabin, [], STARTERS[0].look); if (flies !== undefined) p.mount = { flies } as unknown as Walker["mount"]; expect(p.canFly).toBe(!!flies); p.fly(); expect(!!p.flight).toBe(!!flies); }
});
