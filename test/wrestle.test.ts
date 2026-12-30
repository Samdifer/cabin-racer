import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { InstancedMesh, Vector3 } from "three";
import type { Cabin } from "../src/cabin";
import { Horses } from "../src/horse";
import { Controls } from "../src/input";
import { LEVELS } from "../src/levels";
import { outing } from "../src/outing";
import { STARTERS } from "../src/rider";
import { idle, type Input } from "../src/sim";
import { nearest, STEP } from "../src/track";
import { Walker } from "../src/walk";
import { BOUT, LEAVE, type Mover, REACH, TAPS, Wildlife } from "../src/wildlife";
import { buildWorld, height, type World } from "../src/world";

const worlds: World[] = []; for (const L of LEVELS) { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${L.survey}.bin`).arrayBuffer())); worlds.push(buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L)); }
const DT = 1 / 60;
type Beast = NonNullable<ReturnType<Wildlife["near"]>>;
const adults = (w: World, kind: string) => w.level.animals.filter(a => a.kind === kind);
const withCubs = worlds.find(w => w.level.animals.some(a => a.kind === "bear" && a.cubs))!, withMoose = worlds.find(w => adults(w, "moose").length)!;
const places = { bear: withCubs, moose: withMoose };
const beasts = (wild: Wildlife, kind: string) => wild.dots().filter(d => d.color === (kind === "bear" ? "#8a4b22" : "#5b3a26")).map(d => wild.near(d.x, d.z)).filter((b): b is Beast => b?.kind === kind);
const mover = (o: { x: number; z: number }, human = 0): Mover => ({ x: o.x, z: o.z, vx: 0, vz: 0, human });
const beside = (b: Beast, far = 3) => ({ x: b.x + far, z: b.z });
function scene(kind: "bear" | "moose") {
  const w = places[kind], wild = new Wildlife(w, () => {}), cabin = { y: w.cabinY, bvh: { shapecast: () => false, raycastFirst: () => null } } as unknown as Cabin, p = new Walker(w, cabin, wild.hard, STARTERS[0].look);
  const beast = beasts(wild, kind).find(b => kind === "moose" || b.cubs.length) ?? beasts(wild, kind)[0], at = beside(beast); p.put(at.x, at.z, 0);
  const frame = (i: Partial<Input> = {}) => { wild.update(DT, [mover(p)]); for (let k = 0; k < 4; k++) p.step({ ...idle(), ...i }, DT / 4); wild.follow(DT); };
  const win = () => { for (let k = 0; k < TAPS[kind]; k++) { if (wild.grapple(beast, 0)) p.saddle(beast); frame(); } };
  return { w, wild, p, beast, frame, win, run: (i: Partial<Input>, s: number) => { for (let k = 0; k < s / DT; k++) frame(i); } };
}

test.each(["bear", "moose"] as const)("quick presses beat an adult %s, and the same animal is ridden", kind => {
  const { wild, p, beast, win } = scene(kind), shown = wild.group.children.map(o => o instanceof InstancedMesh ? o.count : 0);
  expect(wild.near(p.x, p.z)).toBe(beast); win();
  expect(p.mount).toBe(beast); expect(beast.state.kind).toBe("mounted"); expect(wild.lost).toEqual([]); expect(wild.bout(0)).toBeNull(); expect(wild.near(p.x, p.z)).toBeNull();
  expect(wild.group.children.map(o => o instanceof InstancedMesh ? o.count : 0)).toEqual(shown); expect(beast.meshes).toEqual([]);
});
test.each([["bear", 8], ["moose", 16]] as const)("a %s gives in to press %i and not to the one before", (kind, presses) => {
  const { wild, beast, frame } = scene(kind);
  for (let k = 1; k < presses; k++) { expect(wild.grapple(beast, 0)).toBe(false); frame(); expect(wild.bout(0)?.done).toBe(k / presses); }
  expect(beast.state.kind).toBe("wrestling"); expect(wild.grapple(beast, 0)).toBe(true); expect(beast.state.kind).toBe("released"); expect(wild.bout(0)).toBeNull();
});
test.each([["bear", 1 / 8], ["moose", 1 / 16]] as const)("against a %s a held button counts once and loses; the same button pressed again and again wins", (kind, once) => {
  const buttons = Array.from({ length: 18 }, () => ({ value: 0, pressed: false })), pad = { index: 0, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons };
  Object.assign(globalThis, { window: { addEventListener() {} } }); Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
  const play = (down: (frame: number) => boolean) => {
    const c = new Controls(); c.kinds = ["pad"]; c.playing = true; const { wild, beast, p, frame } = scene(kind); let won = false, most = 0;
    for (let k = 0; k < (BOUT + 1) / DT && !won && !wild.lost.length; k++) { buttons[3].value = down(k) ? 1 : 0; if (c.read(0, DT, "foot", true, 0).use) won = wild.grapple(beast, 0); most = Math.max(most, wild.bout(0)?.done ?? 0); frame(); }
    buttons[3].value = 0; expect(p.mount).toBeNull(); return { won, most, lost: [...wild.lost] };
  };
  expect(play(() => true)).toEqual({ won: false, most: once, lost: [0] });
  expect(play(k => k % 14 < 6)).toMatchObject({ won: true, lost: [] });
});
test.each(["bear", "moose"] as const)("too slow against a %s: one loss for that player, and the animal goes back to its crossing without a jump", kind => {
  const { wild, p, beast, frame } = scene(kind), from = { x: beast.x, z: beast.z }; wild.grapple(beast, 0); let k = 0; while (!wild.lost.length && k++ < 1000) frame();
  expect(k * DT).toBeCloseTo(BOUT, 0); expect(wild.lost).toEqual([0]); expect(beast.state.kind).toBe("wild"); expect(Math.hypot(beast.x - from.x, beast.z - from.z)).toBeLessThan(0.1); expect(p.mount).toBeNull();
  for (let n = 0; n < 60; n++) frame(); expect(wild.lost).toEqual([0]);
});
test("walking away from a started bout is a loss; walking past without a press is nothing", () => {
  const { wild, p, beast } = scene("bear"); for (let k = 0; k < 600; k++) wild.update(DT, [mover(p)]); expect(wild.lost).toEqual([]); expect(wild.bout(0)).toBeNull();
  wild.grapple(beast, 0); wild.update(DT, [mover(beside(beast, LEAVE - 0.5))]); expect(wild.lost).toEqual([]); wild.update(DT, [mover(beside(beast, LEAVE + 0.5))]); expect(wild.lost).toEqual([0]); expect(beast.state.kind).toBe("wild");
});
test("one animal takes one player at a time, and a bystander loses nothing", () => {
  const { wild, beast } = scene("bear"), two = [mover(beside(beast)), mover(beside(beast, -3), 1)]; wild.grapple(beast, 0);
  expect(wild.near(two[1].x, two[1].z)).toBeNull(); for (let k = 0; k < TAPS.bear * 2; k++) expect(wild.grapple(beast, 1)).toBe(false); expect(wild.bout(0)?.done).toBe(1 / TAPS.bear); expect(wild.bout(1)).toBeNull();
  for (let k = 0; k < (BOUT + 1) / DT; k++) wild.update(DT, two); expect(wild.lost).toEqual([0]);
});
test("time stands still while nothing updates, and a new outing forgets the bout, the loss and the tame animal", () => {
  const a = scene("bear"); a.wild.grapple(a.beast, 0); a.frame(); const left = a.wild.bout(0)!.left; expect(a.wild.bout(0)!.left).toBe(left);
  a.wild.reset(); expect(a.wild.bout(0)).toBeNull(); expect(a.wild.lost).toEqual([]);
  a.wild.grapple(a.beast, 0); a.wild.update(DT, []); expect(a.wild.lost).toEqual([0]); a.wild.reset(); expect(a.wild.lost).toEqual([]);
  const b = scene("bear"), home = { x: b.beast.x, z: b.beast.z }; b.win(); b.run({ throttle: 1 }, 3); expect(Math.hypot(b.beast.x - home.x, b.beast.z - home.z)).toBeGreaterThan(10);
  b.wild.reset(); expect(b.beast.state.kind).toBe("wild"); expect(b.beast.solid.r).toBe(1.8); expect(b.beast.cubs.every(c => c.solid.r === 0.9)).toBe(true); expect(b.beast.x).toBeCloseTo(home.x); expect(b.beast.z).toBeCloseTo(home.z);
});
test("only adult bears and moose can be wrestled, never cubs, antelope or skiers", () => {
  for (const w of worlds) {
    const wild = new Wildlife(w, () => {}), all = new Set([...beasts(wild, "bear"), ...beasts(wild, "moose")]); expect(all.size).toBe(adults(w, "bear").length + adults(w, "moose").length);
    for (const b of all) for (const c of b.cubs) { const got = wild.near(c.x, c.z); if (got) { expect(all.has(got)).toBe(true); expect(Math.hypot(got.x - c.x, got.z - c.z)).toBeLessThan(REACH); } }
    for (const a of w.level.animals) if (a.kind === "antelope") expect(wild.near(a.at[0], -a.at[1])).toBeNull();
  }
});
test.each(["bear", "moose"] as const)("a ridden %s carries its rider at its own height, jumps, and never flies", kind => {
  const { w, wild, p, beast, win, frame, run } = scene(kind); win(); p.fly(); expect(p.flight).toBeNull(); const from = { x: p.x, z: p.z }; let hop = 0;
  for (let k = 0; k < 240; k++) {
    frame({ throttle: 1, boost: k > 60, steer: k % 80 > 40 ? 0.4 : 0, drift: k === 120 }); hop = Math.max(hop, beast.y - height(w, beast.x, beast.z));
    expect([beast.x, beast.y, beast.z, beast.yaw]).toEqual([p.x, p.y, p.z, p.yaw]); expect(p.mesh.position.x).toBe(beast.x); expect(p.mesh.position.y - beast.y).toBeGreaterThanOrEqual(beast.seat); expect(p.mesh.position.y - beast.y).toBeLessThan(beast.seat + 0.21);
    expect(beast.solid.r).toBeLessThan(0); expect(beast.cubs.every(c => c.solid.r < 0)).toBe(true); expect(wild.dots().some(d => d.x === beast.x && d.z === beast.z)).toBe(true);
  }
  expect(Math.hypot(p.x - from.x, p.z - from.z)).toBeGreaterThan(15); expect(hop).toBeGreaterThan(0.8); run({}, 5); expect(p.speed).toBeLessThan(4); expect(beast.seat + 1.18 * p.mesh.scale.y).toBeGreaterThan(kind === "bear" ? 2.5 : 3.45);
  for (const c of beast.cubs) expect(Math.hypot(c.x - beast.x, c.z - beast.z)).toBeLessThan(10);
});
test.each(["bear", "moose"] as const)("a %s stays where you get off, blocks the trail there and not at its old crossing, and can be ridden again without a fight", kind => {
  const { w, wild, p, beast, win, run, frame } = scene(kind), t = w.track; win(); expect(wild.hazards.some(h => h.along === beast.i * STEP && h.r > 1)).toBe(false);
  const far = (beast.i + Math.round(t.n / 3)) % t.n; p.x = t.x[far]; p.z = t.z[far]; p.y = height(w, p.x, p.z); frame(); run({}, 3); const spot = { x: beast.x, z: beast.z }; p.saddle(null);
  expect(Math.hypot(p.x - beast.x, p.z - beast.z)).toBeGreaterThan(beast.solid.r + 0.5); expect(beast.state.kind).toBe("released"); run({}, 2);
  expect(Math.hypot(beast.x - spot.x, beast.z - spot.z)).toBeLessThan(0.01); expect(beast.y).toBeCloseTo(height(w, beast.x, beast.z), 1); expect(beast.solid).toMatchObject({ x: beast.x, z: beast.z, r: kind === "bear" ? 1.8 : 2.1 });
  const on = nearest(t, beast.x, beast.z) * STEP; expect(wild.hazards.some(h => h.along === on && h.r === beast.solid.r)).toBe(true); expect(wild.hazards.some(h => h.along === beast.i * STEP && h.r > 1)).toBe(false);
  expect(wild.near(p.x, p.z)).toBe(beast); p.saddle(beast); frame(); expect(beast.state.kind).toBe("mounted"); expect(wild.bout(0)).toBeNull();
});
test("horses keep their saddle, their wings and their place beside the rider", () => {
  const w = worlds[0], herd = new Horses(w, outing(w).horses), h = herd.all[0], p = new Walker(w, { y: w.cabinY, bvh: { shapecast: () => false, raycastFirst: () => null } } as unknown as Cabin, herd.solids, STARTERS[0].look);
  p.put(h.x + 1.5, h.z, 0); p.saddle(h); p.step(idle(), DT); expect(h.ridden).toBe(true); expect(p.mesh.position.y - h.y + 0.87 * p.mesh.scale.y).toBeCloseTo(2.48); expect(p.eyes(new Vector3()).y - p.y).toBeCloseTo(3.46, 1);
  p.saddle(null); expect(h.ridden).toBe(false); expect(Math.hypot(p.x - h.x, p.z - h.z)).toBeCloseTo(1.9); p.saddle(h); p.fly(); expect(p.flight).not.toBeNull();
});
test("where the Rangers bring somebody no wild animal is ever within reach", () => {
  for (const w of worlds) { const wild = new Wildlife(w, () => {}); for (let k = 0; k < 120 * 10; k++) { wild.update(0.1, []); for (const z of [0.5, 7.4]) expect(wild.near(-20, z)).toBeNull(); } }
});
