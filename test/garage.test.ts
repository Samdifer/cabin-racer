import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Box3, type InstancedMesh, PerspectiveCamera, Ray, Vector3 } from "three";
import { Cabin } from "../src/cabin";
import { CABIN_RACK, dismount, GARAGE_BENCH, isGarage, type Spot, STALLS } from "../src/garage";
import { Kit } from "../src/kit";
import { LEVELS } from "../src/levels";
import { Chase } from "../src/rig";
import { STARTERS } from "../src/rider";
import { DT, idle, type Input, makeSled, Sim, type Sled } from "../src/sim";
import { Walker } from "../src/walk";
import { buildWorld } from "../src/world";

const read = async (n: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${n}.bin`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const kit = new Kit(await read("cabin")), w = buildWorld(await read(LEVELS[0].survey), LEVELS[0]), cabin = new Cabin(kit, w.cabinY), S = Cabin.STAIRS;
const walker = (x: number, z: number, yaw = 0, y?: number, on = cabin, world = w) => { const p = new Walker(world, on, [], STARTERS[0].look); p.put(x, z, yaw, y); return p; };
function go(p: Walker, x: number, z: number, seconds = 6, boost = false) { for (let k = 0; k < seconds * 240; k++) { if (Math.hypot(p.x - x, p.z - z) < 0.3) return true; p.face(Math.atan2(x - p.x, p.z - z)); p.step({ ...idle(), throttle: 1, boost }, 1 / 240); } return false; }
const inside = (p: Walker, y = cabin.y) => isGarage(p.x, p.y - y, p.z), at = (p: Walker, s: Spot) => Math.hypot(p.x - s.x, p.z - s.z) < s.radius, spot = (p: Walker) => `${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}`;
const stuck = (p: Walker, r = 0.45) => { const y = p.y - cabin.y, b = new Box3(); b.min.set(p.x - r * 0.7, y + 1.1, p.z - r * 0.7); b.max.set(p.x + r * 0.7, y + 1.9, p.z + r * 0.7); return cabin.bvh.shapecast({ intersectsBounds: q => q.intersectsBox(b), intersectsTriangle: t => b.intersectsTriangle(t) }); };

test("on every map you walk in through the garage door, up to the bench, past both stalls and out again", async () => {
  for (const l of LEVELS) {
    const world = buildWorld(await read(l.survey), l), on = new Cabin(kit, world.cabinY), p = walker(-18, 0.8, Math.PI / 2, undefined, on, world); expect(inside(p, on.y)).toBe(false);
    for (const [x, z] of [[-7, 0.8], [GARAGE_BENCH.x, GARAGE_BENCH.z]]) expect(go(p, x, z), `${l.id} ${spot(p)}`).toBe(true); expect(inside(p, on.y) && at(p, GARAGE_BENCH)).toBe(true); expect(Math.abs(p.y - on.y)).toBeLessThan(0.1); expect(p.indoors && p.inGarage && !p.upstairs).toBe(true);
    for (const [x, z] of [[2.5, 0.8], [9.4, STALLS[0].z], [8.6, STALLS[1].z], [2.5, 0.8], [-7, 0.8]]) expect(go(p, x, z), `${l.id} ${spot(p)}`).toBe(true); expect(inside(p, on.y)).toBe(false); expect(go(p, -18, 0.8), l.id).toBe(true);
  }
}, 60000);
test("the front stairs still lead to the upper room, and there to the rifles", () => {
  cabin.open = cabin.wantOpen = 1; const p = walker(-17, S.z, Math.PI / 2); for (const [x, z] of [[S.x, S.z], [S.x, -1.5], [CABIN_RACK.x, CABIN_RACK.z]]) expect(go(p, x, z), spot(p)).toBe(true);
  expect(p.indoors && at(p, CABIN_RACK)).toBe(true); expect(inside(p)).toBe(false); go(p, -5.4, CABIN_RACK.z, 1); expect(p.x).toBeGreaterThan(-4.8); expect(go(p, S.x, -1.5) && go(p, S.x, S.z)).toBe(true);
});
test("the bench, the shelves, the posts, the spare sleds and the walls stop you, also when you run", () => {
  for (const [x, z, tx, tz, hit] of [[-1.6, 2, -1.6, 4.6, "bench"], [-2.8, 0.5, -2.8, -2.3, "chest"], [-0.4, 0.5, -0.4, -2.3, "shelf"], [-1, 0.8, 1.2, 3.6, "post"], [5.9, 2, 5.9, 6, "spare sleds"], [9.4, 1, 9.55, 4, "compressor"], [6, 0, 14, 0, "east wall"], [6, 0, 6, -6, "north wall"]] as const) { const p = walker(x, z); expect(inside(p), hit).toBe(true); expect(go(p, tx, tz, 2, true), `${hit} ${spot(p)}`).toBe(false); expect(inside(p), `${hit} ${spot(p)}`).toBe(true); }
  const p = walker(-1, 1); let top = 0; for (let k = 0; k < 480; k++) { p.step({ ...idle(), drift: k % 120 < 20 }, 1 / 240); top = Math.max(top, p.y - cabin.y); } expect(top).toBeGreaterThan(0.5); expect(top).toBeLessThan(2.5); expect(inside(p)).toBe(true);
});
function ride() { const sim = new Sim(w), sleds = [0, 1].map(human => makeSled(human, { human })); sim.startRide(sleds); sim.solids = [{ x: 0, z: 0, r: 18, soft: (s: Sled) => cabin.block(s) }]; return { sim, sleds }; }
function drive(sim: Sim, i: number, s: Sled, z: number, input: (s: Sled) => Partial<Input>, seconds: number, done: (s: Sled) => boolean) { for (let k = 0; k < seconds / DT; k++) { if (done(s)) return true; const back = s.vx * Math.sin(s.yaw) < 0, want = Math.PI / 2 + Math.max(-0.6, Math.min(0.6, (z - s.z) * 0.6)) * (back ? -1 : 1), off = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw)), all = [idle(), idle()]; all[i] = { ...idle(), steer: Math.max(-1, Math.min(1, off * 3)) * (back ? -1 : 1), ...input(s) }; sim.step(all); } return false; }
test("two sleds drive in, park next to each other, let the riders off on clear floor, and back out", () => {
  const { sim, sleds } = ride(), speed = (s: Sled) => Math.hypot(s.vx, s.vz); sim.put(sleds[1], -40, 30, 0);
  STALLS.forEach((stall, i) => {
    const s = sleds[i]; sim.put(s, -24, 0.8, Math.PI / 2); const why = () => `stall ${i + 1}: ${s.x.toFixed(2)} ${s.z.toFixed(2)} yaw ${s.yaw.toFixed(2)} v ${speed(s).toFixed(1)}`;
    expect(drive(sim, i, s, stall.z, q => ({ throttle: speed(q) < 6 ? 0.6 : 0 }), 12, q => q.x > stall.x - 1.2), why()).toBe(true); drive(sim, i, s, stall.z, q => (q.vx > 0.3 ? { brake: 1 } : {}), 1.5, q => speed(q) < 0.4);
    expect(Math.abs(s.x - stall.x) < 1 && Math.abs(s.z - stall.z) < 0.3 && Math.abs(s.yaw - stall.yaw) < 0.2, why()).toBe(true); s.vx = s.vz = 0; s.parked = true;
    const p = walker(...dismount(s, cabin.y), s.yaw, s.y); expect(inside(p) && !stuck(p), `off at ${spot(p)}`).toBe(true); expect(go(p, 2.5, 0.8) && go(p, GARAGE_BENCH.x, GARAGE_BENCH.z), spot(p)).toBe(true);
  });
  expect(Math.abs(sleds[0].z - sleds[1].z)).toBeGreaterThan(2.1);
  for (const s of sleds) {
    const p = walker(...dismount(s, cabin.y), s.yaw, s.y);
    expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeLessThan(4.6);
    for (const other of sleds) expect(Math.hypot(other.x - p.x, other.z - p.z)).toBeGreaterThan(2.5);
  }
  for (const [i, s] of sleds.entries()) { s.parked = false; expect(drive(sim, i, s, 0.8, () => ({ brake: 1 }), 12, q => q.x < -13), `out ${i + 1}: ${s.x.toFixed(2)} ${s.z.toFixed(2)}`).toBe(true); s.parked = true; }
}, 20000);
test("getting off anywhere in the garage, facing either way, leaves you on clear floor with a way out", () => {
  for (let x = -7; x <= 6.2; x += 0.6) for (const z of [-0.6, 0.8, 2.2]) for (const yaw of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) { const p = walker(...dismount({x, y: cabin.y, z, yaw}, cabin.y), yaw, cabin.y), why = `${x.toFixed(1)} ${z} ${yaw.toFixed(1)} -> ${spot(p)}`; expect(stuck(p), why).toBe(false); if (p.x > -5) expect(inside(p), why).toBe(true); if (Math.abs(p.x) > 2.2) expect(go(p, p.x < 0 ? -4 : 2.5, 0.8) && go(p, -7, 0.8), why).toBe(true); }
});
test("a sled comes in only through the door, and stops at the back wall", () => {
  for (const [x, z, vx, vz] of [[-11, -5, 9, 0], [-11, 6, 9, 0], [2, 9.7, 0, -9], [13, 1, -9, 0], [2, -9.3, 0, 9]]) { const s = { x, y: cabin.y, z, vx, vz } as Sled; for (let k = 0; k < 240; k++) { s.x += s.vx / 240; s.z += s.vz / 240; cabin.block(s); expect(isGarage(s.x, 0, s.z), `${x} ${z}`).toBe(false); } }
  const s = { x: -12, y: cabin.y, z: 0.8, vx: 30, vz: 4 } as Sled; let far = -12; for (let k = 0; k < 480; k++) { s.x += s.vx / 240; s.z += s.vz / 240; cabin.block(s); far = Math.max(far, s.x); if (s.x > -11) expect(Math.abs(s.z - 0.8)).toBeLessThan(1.41); } expect(far).toBeCloseTo(6.2, 1);
});
test("inside the garage the camera stays under the ceiling, with nothing between it and you", () => {
  for (const [x, z] of [[GARAGE_BENCH.x, GARAGE_BENCH.z], [5, 0.5], [9, 3]]) for (let yaw = 0; yaw < 6; yaw += 1) {
    const p = walker(x, z, yaw), cam = new PerspectiveCamera(), head = new Vector3(p.x, p.y - cabin.y + 2.2, p.z); for (let k = 0; k < 90; k++) p.look(cam, 1 / 60, 16 / 9, k === 0);
    const to = cam.position.clone().setY(cam.position.y - cabin.y).sub(head), hit = cabin.bvh.raycastFirst(new Ray(head, to.clone().normalize()), 2), why = `${x} ${z} ${yaw}: ${to.toArray().map(v => v.toFixed(1))}`; expect(head.y + to.y, why).toBeLessThan(4.6); expect(hit?.distance ?? 99, why).toBeGreaterThan(to.length());
  }
});
test("the garage is the ground floor only, and it makes way for the kit's own 391 bricks", () => {
  expect([isGarage(0, 0, 1), isGarage(0, 5.12, 1), isGarage(-8, 0, 1), isGarage(0, 0, 6), isGarage(6, 0, 6), isGarage(0, 0, -5)]).toEqual([true, false, false, false, true, false]);
  const [solid, bricks] = cabin.group.children; for (const [step, whole] of [[5, false], [cabin.steps + 1, true]] as const) { cabin.step = step; cabin.update(0.1, 0, 0); expect([solid.visible, bricks.visible]).toEqual([whole, !whole]); } expect(bricks.children.reduce((n, m) => n + (m as InstancedMesh).count, 0)).toBe(391);
});

test("the sled camera keeps the rider in view all the way in and while backing out of either stall", () => {
  const { sim, sleds: [s] } = ride(), cam = new PerspectiveCamera(), view = new Chase(cam, w);
  let missed = 0, blocked = 0, high = 0;
  for (const z of [-.58, .8, 2.18]) for (let x = -10.5; x < 6.21; x += .8) {
    for (const yaw of [0, .4, 1.2, Math.PI/2, 2.1, 3, 4, -Math.PI/2]) for (const back of [false,true]) {
      sim.put(s,x,z,yaw); view.reset();
      const at = new Vector3(s.x,s.y,s.z);
      view.update(at, yaw, s, 1/60, 16/9, back, 0, 0);
      cam.updateMatrixWorld();
      const head = at.clone().add(new Vector3(0,2.1,0)), ndc = head.clone().project(cam);
      if (Math.abs(ndc.x) > .72 || Math.abs(ndc.y) > .85 || Math.abs(ndc.z) > 1) missed++;
      if (cam.position.y > cabin.y + 4.5) high++;
      const to = cam.position.clone().sub(head); head.y -= cabin.y;
      const hit = cabin.bvh.raycastFirst(new Ray(head,to.clone().normalize()),2);
      if (hit && hit.distance < to.length()) blocked++;
    }
  }
  expect({ missed, blocked, high }).toEqual({ missed:0, blocked:0, high:0 });
});
