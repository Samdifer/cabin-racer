import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Box3, Euler, PerspectiveCamera, Vector3 } from "three";
import type { Cabin } from "../src/cabin";
import { LEVELS } from "../src/levels";
import { STARTERS } from "../src/rider";
import { idle, type Input } from "../src/sim";
import { rng } from "../src/util";
import { Walker } from "../src/walk";
import { buildWorld, height } from "../src/world";

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/world.bin`).arrayBuffer())), w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, LEVELS[0]), /* a cabin without walls */ cabin = { y: height(w, 0, 0), bvh: { shapecast: () => false, raycastFirst: () => null }, leafBox: () => new Box3() } as unknown as Cabin;
const someone = (x: number, z: number, yaw: number) => { const p = new Walker(w, cabin, [], STARTERS[0].look); p.put(x, z, yaw); return p; };
/** Walk about with uneven frames, and see how much the picture shakes: root mean square of the change in speed from frame to frame, in pixels of a 1080 line screen. `body` is the walker, `view` is the horizon. */
function shake(input: (t: number) => Partial<Input>, seconds = 10) {
  const cam = new PerspectiveCamera(), r = rng(5), out = { body: 0, view: 0 }; let n = 0;
  for (const [x, z, yaw] of [[-60, -40, 1], [90, 120, 2.4], [-200, 150, 0.3], [40, -300, 4]]) {
    const p = someone(x, z, yaw), seen: [number, number][] = []; let t = 0;
    for (let f = 0; f < seconds * 60; f++) { const dt = (r() < 0.05 ? 2 : 1) / 60 + (r() - 0.5) * 0.002; t += dt; for (let k = 0; k < 4; k++) p.step({ ...idle(), ...input(t) }, dt / 4); p.look(cam, dt, 16 / 9, false); cam.updateMatrixWorld(); const px = 540 / Math.tan((cam.fov * Math.PI) / 360); seen.push([new Vector3(0, 1.4, 0).add(p.mesh.position).project(cam).y * 540, new Euler().setFromQuaternion(cam.quaternion, "YXZ").x * px]); if (f < 60 || seen.length < 3) continue; const [a, b, c] = seen.slice(-3); out.body += (a[0] - 2 * b[0] + c[0]) ** 2; out.view += (a[1] - 2 * b[1] + c[1]) ** 2; n++; }
  }
  return { body: Math.sqrt(out.body / n), view: Math.sqrt(out.view / n) };
}
test("the picture is steady while you walk, run and turn", () => {
  const walk = shake(() => ({ throttle: 1 })), run = shake(() => ({ throttle: 1, boost: true })), turn = shake(t => ({ throttle: 1, steer: Math.sin(t * 2) > 0 ? 1 : -1 }));
  expect(walk.view).toBeLessThan(0.1); expect(run.view).toBeLessThan(0.1); expect(turn.view).toBeLessThan(0.3); expect(walk.body).toBeLessThan(1.8); expect(run.body).toBeLessThan(4.5);
});
/** The steepest open slope near a spot, facing down it. */
function slope() { let best = { x: 0, z: 0, yaw: 0, fall: 0 }; for (let x = -700; x <= 700; x += 50) for (let z = -700; z <= 700; z += 50) { if (Math.hypot(x, z) < 60) continue; for (let k = 0; k < 8; k++) { const yaw = (k * Math.PI) / 4, a = x + Math.sin(yaw) * 40, b = z - Math.cos(yaw) * 40, fall = height(w, x, z) - height(w, a, b); if (fall > best.fall && fall < 22 && w.trees.x.every((t, i) => Math.hypot(t - (x + a) / 2, w.trees.z[i] - (z + b) / 2) > 26)) best = { x, z, yaw, fall }; } } return best; }
const run = (p: Walker, i: Partial<Input>, seconds: number, f: () => boolean | void = () => {}) => { for (let k = 0; k < seconds * 240; k++) { p.step({ ...idle(), ...i }, 1 / 240); if (f()) return k / 240; } return seconds; };
test("skis run downhill by themselves, the brake stops them, and they come off at the cabin", () => {
  const s = slope(), p = someone(s.x, s.z, s.yaw); p.ski(true); run(p, {}, 4); expect(p.speed).toBeGreaterThan(6); run(p, { brake: 1 }, 5); expect(p.speed).toBeLessThan(2.6);
  const q = someone(0, -30, Math.PI); q.ski(true); run(q, { throttle: 1 }, 6, () => !q.skis); expect(q.skis).toBe(false); expect(q.event?.name).toBe("off");
});
test("running into a tree at speed knocks a skier down, who is up again soon", () => {
  const k = w.trees.x.findIndex((x, i) => Math.hypot(x, w.trees.z[i]) > 100 && Math.hypot(x, w.trees.z[i]) < 700), p = someone(w.trees.x[k], w.trees.z[k] + 6, 0); p.ski(true); p.vz = -20; const at = run(p, {}, 1, () => p.event?.name === "fall"); expect(at).toBeLessThan(1); expect(p.down).toBeGreaterThan(1); run(p, {}, 2); expect(p.down).toBeLessThanOrEqual(0); expect(p.skis).toBe(true);
});
test("jump clears the slope while walking or running uphill and keeps forward speed", () => {
  const hill = slope(), yaw = hill.yaw + Math.PI;
  for (const boost of [false, true]) for (const hz of [120, 240, 480]) {
    const p = someone(hill.x - 20 * Math.sin(yaw), hill.z + 20 * Math.cos(yaw), yaw);
    const i = { ...idle(), throttle: 1, boost };
    for (let j = 0; j < hz / 2; j++) p.step(i, 1 / hz);
    const x = p.x, z = p.z;
    let clearance = 0, takeoffs = 0;
    for (let j = 0; j < hz; j++) {
      const up = p.flying;
      p.step({ ...i, drift: true }, 1 / hz);
      clearance = Math.max(clearance, p.y - height(w, p.x, p.z));
      if (!up && p.flying) takeoffs++;
    }
    expect(takeoffs).toBe(1);
    expect(clearance).toBeGreaterThan(0.55);
    expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThan(boost ? 14 : 8);
    expect(p.flying).toBe(false);
  }
});

test("one press is one jump, on foot and on skis", () => {
  for (const skis of [false, true]) { const p = someone(-60, -40, 1); run(p, {}, 0.5); p.ski(skis); let hops = 0, up = false; run(p, { drift: true }, 4, () => { if (p.flying && !up) hops++; up = p.flying; }); expect(hops).toBe(1); run(p, {}, 0.1); run(p, { drift: true }, 0.2); expect(p.flying).toBe(true); }
});

function skier(v = 16) {
  const flat = {...w, h:new Float32Array(w.h.length), kind:new Uint8Array(w.kind.length), grid:new Map(),houses:[]};
  const p = new Walker(flat,cabin,[],STARTERS[0].look);
  p.put(230,210,0); p.ski(true); p.vz=-v;
  return p;
}
test("a skiing jump spins the body, keeps the camera going down the run, and pays on landing",()=>{
  const p=skier();
  run(p,{drift:true},.06); run(p,{steer:1},.2);
  expect(p.flying).toBe(true); expect(p.yaw).toBeCloseTo(0);
  expect(Math.abs(p.mesh.quaternion.y)).toBeGreaterThan(.5);
  expect(p.tricks.total).toBe(0);
  run(p,{},1);
  expect(p.trick).toMatchObject({name:"180",quality:"clean",points:100});
  expect(p.tricks.switched).toBe(true); expect(p.down).toBe(0);
  run(p,{drift:true},.05); run(p,{brake:1},.15); run(p,{},1);
  expect(p.trick?.name).toBe("Switch Backflip");
  expect(p.trick?.points).toBeGreaterThan(320);
  expect(p.tricks.combo).toBe(2);
});
test("skis support presses, tuck reduces drag, and trick points need forward movement",()=>{
  const p=skier(), fast=skier(), slow=skier(0);
  run(fast,{boost:true},2); run(p,{},2); expect(fast.speed).toBeGreaterThan(p.speed+.5);
  run(p,{look:true,throttle:1},.65);
  expect(p.tricks.pressing).toBe(1); run(p,{},.1); expect(p.trick?.name).toBe("Nose press");
  run(slow,{drift:true},.05); run(slow,{steer:-1},.2); run(slow,{},1);
  expect(slow.tricks.total).toBe(0);
});
test("over-rotating a jump costs the trick without an automatic fall at high speed",()=>{
  const p=skier(48);
  run(p,{},1); expect(p.down).toBe(0); expect(p.yaw).toBeCloseTo(0);
  run(p,{drift:true},.05); run(p,{throttle:1},1);
  expect(p.event?.name).toBe("fall"); expect(p.tricks.total).toBe(0);
});
