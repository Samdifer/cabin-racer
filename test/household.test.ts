import { expect, setDefaultTimeout, test } from "bun:test";
import { gunzipSync } from "bun";
import { Box3, DoubleSide, type Object3D, PerspectiveCamera, Raycaster, Scene, Vector3 } from "three";
import { Cabin } from "../src/cabin";
import { CABIN_RACK, GARAGE_BENCH, isGarage, STALLS } from "../src/garage";
import { Household, type HomeUse } from "../src/household";
import { Kit } from "../src/kit";
import { CENTER, Lodge } from "../src/lodge";
import { realistic } from "../src/real";
import { STARTERS } from "../src/rider";
import { idle } from "../src/sim";
import { Walker } from "../src/walk";
import { buildWorld } from "../src/world";
setDefaultTimeout(120_000);

const read = async (n: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../${n}`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
/* Signs draw on a canvas, and there is none here. */ const page = globalThis.document; Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => null }) } });
const w = buildWorld(await read("src/real.bin"), realistic("circuit")), cabin = new Cabin(new Kit(await read("assets/cabin.bin")), w.cabinY), lodge = new Lodge(w), bare = lodge.walkSolids.length; Object.assign(globalThis, { document: page });
const house = new Household(cabin, lodge), stage = new Scene(); stage.add(house.group); const UP = cabin.y + Cabin.FLOOR.y;
const use = (id: string) => house.all.find(u => u.id === id)!, bob = house.all.filter(u => u.id.startsWith("bob-")), slo = house.all.filter(u => u.id.startsWith("slo-"));
const walker = (x: number, z: number, y?: number, yaw = 0) => { const p = new Walker(w, cabin, [], STARTERS[0].look, "stand", lodge); p.put(x, z, yaw, y); return p; };
const kinds = (all: HomeUse[]) => [...new Set(all.map(u => u.kind))].sort();
function roam(p: Walker, inside: (p: Walker) => boolean, see: (p: Walker) => void) {
  const key = (x: number, z: number) => `${Math.round(x / 0.4)} ${Math.round(z / 0.4)}`, seen = new Set([key(p.x, p.z)]), todo = [[p.x, p.y, p.z]];
  for (let at = todo.pop(); at; at = todo.pop()) {
    p.put(at[0], at[2], 0, at[1]); see(p);
    for (let d = 0; d < 4; d++) {
      p.put(at[0], at[2], d * Math.PI / 2, at[1]); for (let i = 0; i < 24 && Math.hypot(p.x - at[0], p.z - at[2]) < 0.4; i++) p.step({ ...idle(), throttle: 1 }, 1 / 60);
      const k = key(p.x, p.z); if (inside(p) && !seen.has(k)) { seen.add(k); todo.push([p.x, p.y, p.z]); }
    }
  }
  return seen.size;
}

test("both homes have a kitchen, a fire, chairs and somebody to talk to, and other maps only Bob's", () => {
  expect(new Set(house.all.map(u => u.id)).size).toBe(house.all.length); expect(kinds(bob)).toEqual(["chair", "fire", "fridge", "mechanic", "range"]); expect(kinds(slo)).toEqual(["chair", "cook", "fire", "fridge", "range"]);
  expect(new Household(cabin, null).all).toEqual(bob); expect([use("bob-dale").name, use("slo-celia").name]).toEqual(["Dale Korhonen", "Celia Morales"]);
  for (const [i, a] of house.all.entries()) for (const b of house.all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z, a.y - b.y), `${a.id} ${b.id}`).toBeGreaterThan(1.2);
  for (const u of bob) expect(u.kind === "mechanic" ? isGarage(u.x, u.y - cabin.y, u.z) : u.x > Cabin.FLOOR.x0 && u.x < Cabin.FLOOR.x1 && u.z > Cabin.FLOOR.z0 && u.z < Cabin.FLOOR.z1, u.id).toBe(true);
  for (const u of slo) expect(lodge.contains(u.x, u.z), u.id).toBe(true);
  for (const u of house.all) expect(u.y - (u.id === "bob-dale" ? cabin.y : u.id.startsWith("bob") ? UP : lodge.floor), u.id).toBeCloseTo(u.kind === "chair" ? 0.61 : 0.02, 1);
});
test("you can walk to everything upstairs, and nobody falls through at the south wall", () => {
  const found = new Set<string>(), p = walker(-1, -1.5, UP);
  const cells = roam(p, q => q.y > UP - 1 && q.z > -2.6, q => { expect(q.upstairs, `${q.x} ${q.y - cabin.y} ${q.z}`).toBe(true); const u = house.near(q); if (u) found.add(u.id); if (Math.hypot(q.x - CABIN_RACK.x, q.z - CABIN_RACK.z) < CABIN_RACK.radius) expect(u).toBeUndefined(); });
  expect(cells).toBeGreaterThan(300); expect([...found].sort()).toEqual(bob.filter(u => u.kind !== "mechanic").map(u => u.id).sort());
});
test("you can walk to Dale in the garage, clear of the bench and both sleds", () => {
  const found = new Set<string>(), p = walker(-3, 0.8, cabin.y);
  roam(p, q => q.inGarage, q => { const u = house.near(q); if (u) found.add(u.id); if (Math.hypot(q.x - GARAGE_BENCH.x, q.z - GARAGE_BENCH.z) < GARAGE_BENCH.radius) expect(u).toBeUndefined(); });
  expect([...found]).toEqual(["bob-dale"]); for (const s of STALLS) expect(Math.hypot(s.x - use("bob-dale").x, s.z - use("bob-dale").z)).toBeGreaterThan(6);
});
test("you can walk from the lodge door to everything inside and to both counters", () => {
  const found = new Set<string>(), served = new Set<string>(), p = walker(lodge.door.x, lodge.door.z - 1);
  roam(p, q => q.inLodge, q => { const u = house.near(q), c = lodge.counter(q.x, q.z); if (u) found.add(u.id); if (c) { served.add(c); expect(u).toBeUndefined(); } });
  expect([...found].sort()).toEqual(slo.map(u => u.id).sort()); expect(served.size).toBe(2);
});
test("each place to stand is clear, faces its thing, and offers that thing and not the one somebody has", () => {
  const hit = new Raycaster(); hit.camera = new PerspectiveCamera(); stage.updateMatrixWorld(true);
  for (const u of house.all) {
    const p = walker(u.x, u.z, u.kind === "chair" ? u.y - 0.58 : u.y); expect(house.near(p)?.id, u.id).toBe(u.id); expect(house.near(p, u)?.id, u.id).not.toBe(u.id); if (u.kind === "chair") continue;
    p.step(idle(), 1 / 60); expect(Math.hypot(p.x - u.x, p.z - u.z), u.id).toBeLessThan(0.02); if (u.kind === "fire") continue;
    hit.set(new Vector3(u.x, u.y + 0.7, u.z), new Vector3(Math.sin(u.yaw), 0, -Math.cos(u.yaw))); const far = hit.intersectObject(house.group)[0]?.distance; expect(far, u.id).toBeLessThan(1.6);
    hit.ray.origin.y -= cabin.y; if (u.id.startsWith("bob")) expect(cabin.bvh.raycastFirst(hit.ray, DoubleSide)?.distance ?? 99, `${u.id} is inside a wall`).toBeGreaterThan(far + 0.3);
  }
});
test("nothing is offered on another floor, outside, in the air or on horseback", () => {
  const f = use("bob-fridge"); expect(house.near(walker(4.6, 2.6, cabin.y))).toBeUndefined(); expect(house.near(walker(f.x, f.z + 9))).toBeUndefined();
  const p = walker(f.x, f.z, UP); expect(house.near(p)?.id).toBe(f.id); p.y += 2; expect(house.near(p)).toBeUndefined(); p.y -= 2; p.onFoot = false; expect(house.near(p)).toBeUndefined();
});
test("a fridge door swings into the room, shows the food, and leaves the other one shut", () => {
  const doors = (house as unknown as { doors: Map<string, Object3D> }).doors, box = (id: string) => { stage.updateMatrixWorld(true); return new Box3().setFromObject(doors.get(id)!); }, bobShut = box("bob-fridge"), sloShut = box("slo-fridge");
  for (let i = 0; i < 120; i++) house.update(1 / 60, ["bob-fridge"]); expect(box("bob-fridge").min.z).toBeLessThan(bobShut.min.z - 0.7); expect(box("slo-fridge").equals(sloShut)).toBe(true);
  for (let i = 0; i < 120; i++) house.update(1 / 60, ["slo-fridge"]); expect(box("bob-fridge").min.z).toBeCloseTo(bobShut.min.z, 2); expect(box("slo-fridge").max.x).toBeGreaterThan(sloShut.max.x + 0.7);
  for (let i = 0; i < 120; i++) house.update(1 / 60, []); expect(box("slo-fridge").max.x).toBeCloseTo(sloShut.max.x, 2);
});
test("the furniture is solid while it is on the stage, and gone from the race", () => {
  const push = (x: number, z: number, y: number) => { const p = walker(x, z, y); p.z = z; p.step(idle(), 1 / 60); return Math.hypot(p.x - x, p.z - z); }, spots = [[7.8, 5.7, UP], [4.6, 7.6, UP], [-5.15, 2.65, cabin.y], [CENTER.x - 3, CENTER.z - 4.05, lodge.floor], [CENTER.x + 0.6, CENTER.z - 5.6, lodge.floor]];
  for (const [x, z, y] of spots) expect(push(x, z, y), `${x} ${z}`).toBeGreaterThan(0.25); stage.remove(house.group); expect(lodge.walkSolids.length).toBe(bare); expect(cabin.fixtures).toBeNull();
  for (const [x, z, y] of spots) expect(push(x, z, y), `${x} ${z}`).toBeLessThan(0.05); stage.add(house.group); expect(lodge.walkSolids.length).toBeGreaterThan(bare); expect(push(7.8, 5.7, UP)).toBeGreaterThan(0.3);
});
