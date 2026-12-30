import { expect, test } from "bun:test";
import { AmbientLight, Light, Mesh, PerspectiveCamera, Scene, Vector3 } from "three";
import type { Door } from "../src/address";
import type { Fixture, FixtureKind, FloorPlan } from "../src/floorPlan";
import { Controls } from "../src/input";
import type { Neighbor } from "../src/neighbors";
import { STARTERS } from "../src/rider";
import { idle, type Input } from "../src/sim";
import { rng } from "../src/util";
import { Visits } from "../src/visits";

const HZ = 1 / 60, LOOKS = [STARTERS[0].look, STARTERS[1].look], host: Neighbor = { id: "n", name: "Nell", job: "Neighbor", color: 0, hello: "Hi", talk: [] };
const door = (id: string): Door => ({ id, name: id, kind: "home", seed: 1, role: "neighbor", x: 900, z: -400, yaw: 1 });
const put = (kind: FixtureKind, x: number, z: number, w: number, d: number, height: number, yaw = 0): Fixture => ({ kind, x, z, w, d, height, yaw });
function plan(): FloorPlan {
  return { layout: "test", width: 20, depth: 16, arrivals: [{ x: -1.2, z: 6, yaw: 0 }, { x: 1.2, z: 6, yaw: 0 }], fixtures: [
    put("exit", 0, 7.9, 2.4, 0.2, 4), put("wall", 4, -3.5, 0.3, 9, 5), put("fire", -9, 0, 1.6, 3, 4.6, Math.PI / 2), put("table", -3, -3, 2.4, 1.6, 1.1),
    put("chair", -3, -1.5, 1, 1, 0.8), put("chair", -3, -4.5, 1, 1, 0.8, Math.PI), put("fridge", 5, -6, 1.4, 1.4, 3, Math.PI / 2), put("range", 8, -7.2, 1.6, 1.4, 1.4, Math.PI), put("host", 7, 3, 1, 1, 2.7), put("shelf", -8, 7, 2, 0.8, 3)] };
}
function town(make = plan) {
  const log: string[] = [], ticks: [string, boolean, boolean][] = [], scenes = new Map<string, Scene>();
  const visits = new Visits(b => { log.push("plan " + b.id); return make(); }, b => { const scene = new Scene(); scenes.set(b.id, scene); log.push("furnish " + b.id); return { scene, update: (_, fridge, cooking) => { ticks.push([b.id, fridge, cooking]); }, dispose: () => { log.push("dispose " + b.id + " with " + scene.children.filter(o => o instanceof Mesh).length); } }; });
  return { visits, log, ticks, scenes };
}
const alone = (make = plan) => { const t = town(make); t.visits.enter(0, door("a"), LOOKS[0], host); return t; };
const go = (v: Visits, i: number, h: Partial<Input>, seconds: number, dual = false, look = [0, 0], dt = HZ) => { for (let t = 0; t < seconds - 1e-9; t += dt) { v.step(i, { ...idle(), ...h }, dual, look[0], look[1], dt); v.update(dt, []); } };
const gap = (f: Fixture, x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x - f.x) - f.w / 2), Math.max(0, Math.abs(z - f.z) - f.d / 2));
const at = (x: number, z: number, yaw = 0, change: (p: FloorPlan) => void = () => {}) => alone(() => { const p = plan(); p.arrivals[0] = { x, z, yaw }; change(p); return p; });
const camera = (v: Visits, i = 0, aspect = 16 / 9) => { const c = new PerspectiveCamera(62, 1, 0.4, 16000); v.view(i, c, aspect); c.updateMatrixWorld(); return c; };
const pick = (v: Visits, kind: FixtureKind, n = 0) => v.get(0)!.plan.fixtures.filter(f => f.kind === kind)[n];

test("real keys and a real controller walk the way they point", () => {
  const listeners: Record<string, (e: unknown) => void> = {}, buttons = Array.from({ length: 18 }, () => ({ value: 0, pressed: false })), pad = { index: 0, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons };
  Object.assign(globalThis, { window: { addEventListener: (n: string, f: (e: unknown) => void) => { listeners[n] = f; } }, HTMLInputElement: class {} }); Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
  const c = new Controls(); c.playing = true; const drive = (v: Visits, dual: boolean, seconds: number) => { for (let t = 0; t < seconds; t += HZ) { const h = c.read(0, HZ, "foot"); v.step(0, h, dual, h.aimX, h.aimY, HZ); v.update(HZ, []); } }, key = (code: string, down: boolean) => listeners[down ? "keydown" : "keyup"]({ code, repeat: false, preventDefault() {} });
  c.kinds = ["keys"]; const k = at(0, 5).visits, p = k.get(0)!.pose;
  key("KeyW", true); drive(k, false, 0.5); expect(p.z).toBeLessThan(2.5); expect(p.x).toBeCloseTo(0, 5); key("KeyD", true); drive(k, false, 0.3); expect(p.yaw).toBeGreaterThan(0.3); key("KeyW", false); key("KeyD", false); drive(k, false, 1); expect(k.get(0)!.speed).toBeLessThan(0.05);
  const z = p.z; key("KeyS", true); drive(k, false, 0.4); expect(p.z).toBeGreaterThan(z + 0.5); key("KeyS", false);
  c.kinds = ["pad"]; const d = at(0, 5).visits, q = d.get(0)!.pose;
  pad.axes = [-1, 0, 0, 0]; drive(d, true, 1); expect(q.x).toBeLessThan(-3); expect(q.z).toBeGreaterThan(3.5); pad.axes = [0, -1, 0, 0]; drive(d, true, 0.6); expect(q.z).toBeLessThan(2); pad.axes = [0, 0, 0, 0]; drive(d, true, 1);
  pad.axes = [0, 0, 1, 0]; drive(d, true, 0.5); const view = camera(d).getWorldDirection(new Vector3()); expect(view.x).toBeGreaterThan(0.8); const x = q.x; pad.axes = [0, -1, 0, 0]; drive(d, true, 0.6); expect(q.x).toBeGreaterThan(x + 2);
});
test("nobody gets through walls, partitions or furniture, however uneven the frames, and nobody gets stuck", () => {
  const r = rng(7);
  for (let n = 0; n < 24; n++) {
    const dual = n % 2 > 0, v = alone().visits, s = v.get(0)!, solid = s.plan.fixtures.filter(f => f.kind !== "exit"); let walked = 0;
    for (let k = 0; k < 40; k++) {
      const h = { throttle: r() < 0.8 ? 1 : 0, brake: r() < 0.2 ? 1 : 0, steer: r() * 2 - 1, boost: r() < 0.5 }, x = s.pose.x, z = s.pose.z;
      for (let f = 0; f < 20; f++) {
        const dt = r() < 0.05 ? 0.25 : 0.008 + r() * 0.02, cx = s.pose.x, cz = s.pose.z; v.step(0, { ...idle(), ...h }, dual, r() - 0.5, r() - 0.5, dt); v.update(dt, []);
        expect(Math.abs(s.pose.x)).toBeLessThanOrEqual(9.5 + 1e-6); expect(Math.abs(s.pose.z)).toBeLessThanOrEqual(7.5 + 1e-6); for (const o of solid) expect(gap(o, s.pose.x, s.pose.z)).toBeGreaterThan(0.49);
        if (Math.max(s.pose.z, cz) < 0.5) expect(Math.sign(s.pose.x - 4)).toBe(Math.sign(cx - 4));
      }
      walked += Math.hypot(s.pose.x - x, s.pose.z - z);
    }
    expect(walked).toBeGreaterThan(20);
  }
});
test("walking into a wall at a slant slides along it, and the legs stop when the body does", () => {
  const v = at(8, 6, 1).visits, s = v.get(0)!; go(v, 0, { throttle: 1 }, 0.8); expect(s.pose.x).toBeCloseTo(9.5, 3); expect(s.pose.z).toBeLessThan(4); const w = at(9, 6, Math.PI / 2).visits; go(w, 0, { throttle: 1 }, 1); expect(w.get(0)!.speed).toBeLessThan(0.01);
});
function sound(v: Visits, aspect: number) {
  const s = v.get(0)!, c = camera(v, 0, aspect), e = c.position, wall = s.plan.fixtures.find(f => f.kind === "wall")!; expect(Math.abs(e.x)).toBeLessThan(9.31); expect(Math.abs(e.z)).toBeLessThan(7.31); expect(e.y).toBeGreaterThan(0.59); expect(e.y).toBeLessThan(4.31); expect(gap(wall, e.x, e.z)).toBeGreaterThan(0.44);
  for (let k = 0; k <= 1; k += 0.02) expect(gap(wall, e.x + (s.pose.x - e.x) * k, e.z + (s.pose.z - e.z) * k)).toBeGreaterThan(0); return c;
}
test("the camera stays in the room and never looks through a partition", () => {
  const r = rng(3); for (let n = 0; n < 16; n++) { const v = alone().visits; for (let k = 0; k < 50; k++) { const h = { throttle: 1, steer: r() * 2 - 1, look: r() < 0.1 }, a = r() * 2 - 1, b = r() * 2 - 1; for (let f = 0; f < 12; f++) { v.step(0, { ...idle(), ...h }, n % 2 > 0, a, b, HZ); v.update(HZ, []); sound(v, [16 / 9, 0.46, 2.77][n % 3]); } } }
});
test("the camera glides: walking, turning, sitting down and getting up have no jumps", () => {
  const jump = (v: Visits, act: () => void, h: Partial<Input>, seconds: number) => { let most = 0, was = camera(v).position.clone(); act(); for (let t = 0; t < seconds; t += HZ) { go(v, 0, h, HZ); const now = camera(v).position.clone(); most = Math.max(most, now.distanceTo(was)); was = now; } return most; };
  const none = () => {}; expect(jump(at(-6, 5).visits, none, { throttle: 1 }, 1)).toBeLessThan(0.45); const v = at(-4.4, -0.6).visits; go(v, 0, {}, 1);
  expect(jump(v, () => { expect(v.sit(0, pick(v, "chair"))).toBe(true); }, {}, 2)).toBeLessThan(0.5); expect(jump(v, () => v.stand(0), {}, 2)).toBeLessThan(0.5);
});
test("furniture does not stand between you and the camera", () => {
  const v = at(-7, 5, 0, p => { p.fixtures.push(put("shelf", -7, 6.9, 1, 0.6, 4.2)); }).visits; go(v, 0, {}, 2); expect(camera(v).position.z).toBeLessThan(6.6); expect(camera(v).position.z).toBeGreaterThan(5);
  const open = at(-7, 0, 0).visits; go(open, 0, {}, 2); expect(camera(open).position.z).toBeGreaterThan(5.5);
});
test("every shape of picture shows enough of the room", () => {
  const v = alone().visits, wide = (a: number) => { const c = camera(v, 0, a), t = Math.tan((c.fov * Math.PI) / 360); return [c.fov, (Math.atan(t * a) * 360) / Math.PI]; };
  expect(wide(16 / 9)[0]).toBeCloseTo(74, 3); for (const a of [0.46, 0.55, 1, 16 / 9, 2.2, 2.8]) { const [tall, across] = wide(a); expect(tall).toBeLessThan(95.1); expect(across).toBeGreaterThan(49.9); expect(across).toBeLessThan(116.1); }
});
test("the closest thing is offered, the one you face before the one behind you, and nothing through a wall", () => {
  const kind = (x: number, z: number, yaw = 0) => { const { visits } = at(x, z, yaw); return visits.near(0)?.kind; };
  expect(kind(0, 6.5, Math.PI)).toBe("exit"); expect(kind(-7, 0, -Math.PI / 2)).toBe("fire"); expect(kind(7, 1.2, Math.PI)).toBe("host"); expect(kind(6.8, -6, -Math.PI / 2)).toBe("fridge"); expect(kind(8, -5.5)).toBe("range"); expect(kind(-8, 5.8, Math.PI)).toBeUndefined(); expect(kind(0, 2)).toBeUndefined();
  expect(kind(3, -6, Math.PI / 2)).toBeUndefined(); expect(kind(6.9, -6.1, -Math.PI / 2)).toBe("fridge"); expect(kind(6.9, -6.1, Math.PI / 2)).toBe("range");
});
test("a table offers a free chair, also the one across it", () => {
  const { visits: v } = at(-3, -0.3); expect(v.near(0)).toBe(pick(v, "chair")); v.enter(1, door("a"), LOOKS[1], host); for (let n = 0; n < 200 && !v.sit(1, pick(v, "chair")); n++) { const p = v.get(1)!.pose, to = Math.atan2(-2 - p.x, p.z - 0.5); go(v, 1, { throttle: 1, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)) * 3)) }, HZ); }
  expect(v.get(1)!.seat).toBe(pick(v, "chair")); const side = at(-1.2, -3, -Math.PI / 2).visits; expect(side.near(0)?.kind).toBe("chair");
  expect(v.near(0)?.kind).not.toBe("table"); expect(v.near(0)).not.toBe(pick(v, "chair")); expect(v.sit(0, pick(v, "chair"))).toBe(false); expect(v.sit(0, pick(v, "table"))).toBe(false); expect(v.sit(0, { ...pick(v, "chair", 1) })).toBe(false);
});
test("two riders racing for one chair: the first gets it, and it is free again after standing up or leaving", () => {
  const both = () => { const t = town(() => { const p = plan(); p.arrivals = [{ x: -4, z: -0.3, yaw: 0 }, { x: -2, z: -0.3, yaw: 0 }]; return p; }); for (const i of [0, 1]) t.visits.enter(i, door("a"), LOOKS[i], host); return t.visits; };
  const v = both(), c = pick(v, "chair"); expect(v.near(0)).toBe(c); expect(v.near(1)).toBe(c); expect(v.sit(1, c)).toBe(true); expect(v.sit(0, c)).toBe(false); expect(v.get(0)!.seat).toBeUndefined(); expect(v.sit(1, c)).toBe(false); expect(v.near(1)).toBeUndefined(); v.stand(1); expect(v.sit(0, c)).toBe(true); expect(v.sit(1, c)).toBe(false); v.leave(0); expect(v.sit(1, c)).toBe(true);
});
test("sitting puts the hips on the chair facing its way, holds you there, and standing up gives the old spot back", () => {
  const { visits: v, scenes } = at(-3, -0.3, 0.4), c = pick(v, "chair"), was = { ...v.get(0)!.pose }, body = scenes.get("a")!.children.find(o => o instanceof Mesh) as Mesh, standing = body.geometry; c.yaw = 1; v.sit(0, c); go(v, 0, { throttle: 1, steer: 1 }, 1);
  expect(body.position.x).toBe(c.x); expect(body.position.z).toBe(c.z); expect(body.position.y + 0.87 * body.scale.y).toBeCloseTo(0.6, 2); expect(body.rotation.y).toBe(-1); expect(body.geometry).not.toBe(standing); expect(body.scale.x).toBe(0.52);
  v.stand(0); expect(v.get(0)!.pose).toEqual(was); expect(v.get(0)!.seat).toBeUndefined(); expect(body.position.x).toBe(was.x); expect(body.geometry).toBe(standing); v.stand(0); go(v, 0, { brake: 1 }, 0.5); expect(v.get(0)!.pose.z).toBeGreaterThan(was.z + 0.5);
});
test("one room for two at the same address, gone with the last of them, whoever goes first", () => {
  for (const first of [0, 1]) {
    const { visits: v, log, scenes } = town(); v.enter(0, door("a"), LOOKS[0], host); v.enter(1, door("a"), LOOKS[1], { ...host, id: "other" }); expect(log).toEqual(["plan a", "furnish a"]); expect(v.get(0)!.plan).toBe(v.get(1)!.plan); expect(v.get(1)!.host).toBe(host); expect(v.get(0)!.pose).not.toEqual(v.get(1)!.pose); const bodies = scenes.get("a")!.children.filter(o => o instanceof Mesh); expect(bodies.length).toBe(2); expect(bodies[0].geometry).not.toBe(bodies[1].geometry);
    v.leave(first); expect(log.length).toBe(2); expect(v.get(first)).toBeUndefined(); expect(scenes.get("a")!.children.filter(o => o instanceof Mesh).length).toBe(1); const z = v.get(1 - first)!.pose.z; go(v, 1 - first, { throttle: 1 }, 0.5); expect(v.get(1 - first)!.pose.z).toBeLessThan(z - 1);
    v.leave(1 - first); expect(log.slice(2)).toEqual(["dispose a with 0"]); v.leave(0); v.clear(); expect(log.length).toBe(3); v.enter(first, door("a"), LOOKS[0], host); expect(log.length).toBe(5);
  }
});
test("two addresses are two rooms; moving on, clearing and a door entered twice all clean up once", () => {
  const { visits: v, log, scenes, ticks } = town(); v.enter(0, door("a"), LOOKS[0], host); v.enter(1, door("b"), LOOKS[1], host); v.enter(0, door("a"), LOOKS[0], host); expect(log.length).toBe(4); const cam = new PerspectiveCamera(); expect(v.view(0, cam, 1)).toBe(scenes.get("a")); expect(v.view(1, cam, 1)).toBe(scenes.get("b"));
  v.update(HZ, ["fridge", "range"]); expect(ticks).toEqual([["a", true, false], ["b", false, true]]); v.enter(0, door("b"), LOOKS[0], host); expect(log.slice(4)).toEqual(["dispose a with 0"]); ticks.length = 0; v.update(HZ, ["fridge", "range"]); v.update(HZ, [undefined, "range"]); expect(ticks).toEqual([["b", true, true], ["b", false, true]]);
  v.clear(); expect(log.slice(5)).toEqual(["dispose b with 0"]); expect(v.view(0, cam, 1)).toBeUndefined(); expect(v.near(0)).toBeUndefined(); v.step(0, idle(), false, 0, 0, HZ); v.stand(0); v.update(HZ, []); expect(ticks.length).toBe(2);
});
test("a room that fails to build leaves you where you were", () => {
  const t = town(); let broken = false; const v = new Visits(() => plan(), () => { if (broken) throw new Error("no room"); return { scene: new Scene(), update() {}, dispose() { t.log.push("dispose"); } }; }); v.enter(0, door("a"), LOOKS[0], host); broken = true; expect(() => v.enter(0, door("b"), LOOKS[0], host)).toThrow(); expect(v.get(0)!.door.id).toBe("a"); expect(t.log).toEqual([]);
});
test("up close you see past yourself, and only in your own picture", () => {
  const t = town(() => { const p = plan(); p.arrivals = [{ x: -1.2, z: 7.4, yaw: 0 }, { x: 1.2, z: 7.4, yaw: 0 }]; return p; }), v = t.visits, cam = new PerspectiveCamera(); for (const i of [0, 1]) v.enter(i, door("a"), LOOKS[i], host); const [a, b] = t.scenes.get("a")!.children.filter(o => o instanceof Mesh), seen = () => [a.visible, b.visible];
  v.view(0, cam, 1); expect(seen()).toEqual([false, true]); v.view(1, cam, 1); expect(seen()).toEqual([true, false]); go(v, 0, { throttle: 1 }, 0.8); go(v, 0, {}, 1); v.view(0, cam, 1); expect(seen()).toEqual([true, true]); v.view(1, cam, 1); expect(seen()).toEqual([true, false]);
});
test("a room without its own daylight is lit, one with it is left alone", () => {
  const lights = (own: boolean) => { const scene = new Scene(); if (own) scene.add(new AmbientLight()); new Visits(plan, () => ({ scene, update() {}, dispose() {} })).enter(0, door("a"), LOOKS[0], host); return scene.children.filter(o => o instanceof Light).length; }; expect(lights(false)).toBe(1); expect(lights(true)).toBe(1);
});
