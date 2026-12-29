import { expect, test } from "bun:test";
import type { Address, Building } from "../src/address";
import type { Fixture, FloorPlan, Pose } from "../src/floorPlan";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { furnish, planRoom } from "../src/interior";
import { neighbor } from "../src/neighbors";
import { STARTERS } from "../src/rider";
import { Visits } from "../src/visits";
import { DESIGNS, WALL, WINDOW, design } from "../src/roomLayouts";

const R = 0.5, REACH = 2.4, STEP = 0.2;
const KINDS = Object.keys(DESIGNS) as Building[];
const at = (kind: Building, seed: number): Address => ({ id: `${kind}-${seed}`, name: kind, kind, seed, role: "neighbor" });
const rooms = KINDS.flatMap(kind => {
  const found = new Map<string, { b: Address; plan: FloorPlan }>();
  for (let seed = 1; seed <= 400; seed++) { const b = at(kind, seed), plan = planRoom(b), key = JSON.stringify(plan); if (!found.has(key)) found.set(key, { b, plan }); }
  return [...found.values()];
});
const label = ({ b, plan }: typeof rooms[number]) => `${plan.layout} (${b.id})`;
const solid = (p: FloorPlan) => p.fixtures.filter(f => f.kind !== "exit");
const gap = (f: Fixture, x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x - f.x) - f.w / 2), Math.max(0, Math.abs(z - f.z) - f.d / 2));
const free = (p: FloorPlan, x: number, z: number) => Math.abs(x) <= p.width / 2 - R && Math.abs(z) <= p.depth / 2 - R && solid(p).every(f => gap(f, x, z) >= R);
function walk(p: FloorPlan, from: Pose) {
  const seen = new Map<string, { x: number; z: number }>(), todo = [{ i: 0, j: 0 }];
  while (todo.length) {
    const { i, j } = todo.pop()!, k = `${i} ${j}`, x = from.x + i * STEP, z = from.z + j * STEP;
    if (seen.has(k) || !free(p, x, z)) continue; seen.set(k, { x, z });
    todo.push({ i: i + 1, j }, { i: i - 1, j }, { i, j: j + 1 }, { i, j: j - 1 });
  }
  return [...seen.values()];
}
const ahead = (f: Pose, x: number, z: number) => (x - f.x) * Math.sin(f.yaw) - (z - f.z) * Math.cos(f.yaw);
const walled = (p: FloorPlan, f: Fixture, x: number, z: number) => p.fixtures.some(w => w.kind === "wall" && Array.from({ length: 20 }, (_, i) => i / 20).some(t => gap(w, x + (f.x - x) * t, z + (f.z - z) * t) === 0));
const ascii = (p: FloorPlan, spots: { x: number; z: number }[]) => { let s = ""; for (let z = -p.depth / 2 + 0.25; z < p.depth / 2; z += 0.5) { for (let x = -p.width / 2 + 0.125; x < p.width / 2; x += 0.25) { const f = solid(p).find(f => gap(f, x, z) === 0); s += f ? f.kind === "range" ? "R" : f.kind === "fridge" ? "F" : f.kind === "fire" ? "*" : f.kind[0] : spots.some(q => Math.hypot(q.x - x, q.z - z) < 0.2) ? "." : " "; } s += "\n"; } return `\n${s}`; };

test("the same address always gives the same room, and a street gets different ones", () => {
  for (const { b, plan } of rooms) expect(planRoom({ ...b })).toEqual(plan);
  const homes = Array.from({ length: 60 }, (_, i) => planRoom(at("home", i + 1))); expect(new Set(homes.map(p => p.layout)).size).toBe(5); expect(new Set(homes.map(p => p.layout + p.fixtures[0].x)).size).toBeGreaterThan(8);
  const names = KINDS.flatMap(k => DESIGNS[k].map(d => d.layout)); expect(new Set(names).size).toBe(names.length); expect(rooms.length).toBe(names.length * 2);
});

test("you can walk from both arrivals to everything there is to use and back out", () => {
  const bad: string[] = [];
  for (const room of rooms) {
    const { plan } = room, [a, b] = plan.arrivals, spots = walk(plan, a), say = (what: string) => bad.push(`${label(room)}: ${what}${ascii(plan, spots)}`);
    if (Math.hypot(a.x - b.x, a.z - b.z) < 2 * R) say("arrivals overlap");
    if (!spots.some(q => Math.hypot(q.x - b.x, q.z - b.z) < STEP)) say("second arrival cut off");
    for (const f of plan.fixtures) {
      if (f.kind === "wall" || f.kind === "shelf" || f.kind === "table") continue;
      const near = spots.filter(q => Math.hypot(q.x - f.x, q.z - f.z) <= REACH && !walled(plan, f, q.x, q.z) && (f.kind === "chair" || ahead(f, q.x, q.z) > 0.5));
      if (!near.length) say(`${f.kind} at ${f.x},${f.z} out of reach`);
    }
    for (const q of [a, b]) if (Math.hypot(q.x - plan.fixtures.at(-1)!.x, q.z - plan.depth / 2) > REACH) say("exit out of reach on arrival");
  }
  expect(bad.join("\n")).toBe("");
});

test("either rider gets the correct Use prompt from a walkable spot, including every chair and both sides of a shared table", () => {
  const visits = new Visits(planRoom, furnish);
  const missing: string[] = [];
  for (const { b } of rooms) {
    const door = { ...b, x: 24, z: 60, yaw: 0 }, host = neighbor(b.role, b.seed, 0);
    for (const i of [0, 1]) visits.enter(i, door, STARTERS[i].look, host);
    const plan = visits.get(0)!.plan;
    const spots = walk(plan, plan.arrivals[0]);
    for (const i of [0, 1]) {
      const stay = visits.get(i)!;
      expect(stay.plan).toBe(plan);
      for (const f of plan.fixtures) {
        if (f.kind === "wall" || f.kind === "shelf" || f.kind === "table") continue;
        const found = spots.some(({ x, z }) => {
          if (Math.hypot(f.x - x, f.z - z) > REACH || (f.kind !== "chair" && ahead(f, x, z) < .5)) return false;
          Object.assign(stay.pose, { x, z, yaw: Math.atan2(f.x - x, z - f.z) });
          return visits.near(i) === f;
        });
        if (!found) { missing.push(`${b.id} player ${i+1} ${f.kind} at ${f.x},${f.z}`); continue; }
        if (f.kind === "chair") {
          const place = { ...stay.pose };
          expect(visits.sit(i, f)).toBe(true);
          expect(visits.sit(1 - i, f)).toBe(false);
          visits.stand(i);
          expect(stay.pose).toEqual(place);
        }
      }
    }
    visits.clear();
  }
  expect(missing).toEqual([]);
}, 30000);

test("furniture stands inside the walls, clear of each other, the door and the windows", () => {
  const bad: string[] = [];
  for (const room of rooms) {
    const { plan, b } = room, all = solid(plan), exit = plan.fixtures.find(f => f.kind === "exit")!;
    all.forEach((f, i) => {
      const say = (what: string) => bad.push(`${label(room)}: ${f.kind} at ${f.x},${f.z} ${what}`);
      if (Math.abs(f.x) + f.w / 2 > plan.width / 2 + 1e-6 || Math.abs(f.z) + f.d / 2 > plan.depth / 2 + 1e-6) say("sticks through a wall");
      for (const g of all.slice(i + 1)) if (Math.abs(f.x - g.x) < (f.w + g.w) / 2 - 1e-6 && Math.abs(f.z - g.z) < (f.d + g.d) / 2 - 1e-6) say(`overlaps ${g.kind} at ${g.x},${g.z}`);
      if (Math.abs(f.x - exit.x) < f.w / 2 + 1.6 && f.z + f.d / 2 > plan.depth / 2 - 2.6) say("crowds the door");
    });
    for (const [side, o] of design(b).windows) {
      const ns = side === "N" || side === "S", wall = (ns ? plan.depth : plan.width) / 2, sign = side === "S" || side === "E" ? 1 : -1;
      for (const f of all) if (f.kind !== "host" && (f.kind === "range" || f.height > WINDOW.y0 + 0.4) && Math.abs((ns ? f.x : f.z) - o) < (ns ? f.w : f.d) / 2 + WINDOW.w / 2 && wall - sign * (ns ? f.z : f.x) - (ns ? f.d : f.w) / 2 < 0.8) bad.push(`${label(room)}: ${f.kind} hides the ${side} window at ${o}`);
      if (side === "S" && Math.abs(o - exit.x) < (WINDOW.w + exit.w) / 2 + 0.4) bad.push(`${label(room)}: window runs into the door`);
      if (Math.abs(o) + WINDOW.w / 2 > (ns ? plan.width : plan.depth) / 2 - 0.4) bad.push(`${label(room)}: ${side} window at ${o} runs into the corner`);
    }
  }
  expect(bad.join("\n")).toBe("");
});

test("every room has a host, a way out and a table to sit at, and the rooms you eat in have a kitchen and a fire", () => {
  for (const room of rooms) {
    const { plan, b } = room, n = (k: Fixture["kind"]) => plan.fixtures.filter(f => f.kind === k).length, why = label(room);
    expect(n("host"), why).toBe(1); expect(n("exit"), why).toBe(1); expect(n("table"), why).toBeGreaterThan(0); expect(n("chair"), why).toBeGreaterThan(1); expect(n("fridge"), why).toBe(1); expect(n("range"), why).toBe(1); expect(n("fire"), why).toBe(1); void b;
    for (const c of plan.fixtures.filter(f => f.kind === "chair")) {
      const table = plan.fixtures.find(t => t.kind === "table" && gap(t, c.x + Math.sin(c.yaw) * 0.75, c.z - Math.cos(c.yaw) * 0.75) === 0); expect(table, `${why}: chair at ${c.x},${c.z} looks away from its table`).toBeDefined();
      for (const o of plan.fixtures) if (o.kind === "chair" && o !== c && o.z === c.z) expect(Math.abs(o.x - c.x), why).toBeGreaterThan(1.7);
    }
  }
});

const open = ({ b, plan }: typeof rooms[number]) => { const host = neighbor(b.role, b.seed, 0); return { host, ...furnish(b, plan, host) }; };
const run = (update: (dt: number, fridge: boolean, cooking: boolean) => void, seconds: number, fridge: boolean, cooking: boolean) => { for (let i = 0; i < seconds * 60; i++) update(1 / 60, fridge, cooking); };
const part = (scene: THREE.Scene, name: string) => { const o = scene.getObjectByName(name); if (!o) throw new Error(`no ${name}`); return o; };
const meshes = (scene: THREE.Scene) => { const all: (THREE.Mesh | THREE.Points)[] = []; scene.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) all.push(o); }); return all; };
const still = new THREE.Matrix4();

test("what you see stands where the plan says: no furniture in the walking space and none missing from it", () => {
  const bad: string[] = [];
  for (const room of rooms) {
    const { plan } = room, { scene, dispose } = open(room); scene.updateMatrixWorld(true);
    const shapes = ["room", "glow", "host", "fridge door"].map(name => { const m = part(scene, name) as THREE.Mesh; return new MeshBVH(m.geometry.clone().applyMatrix4(m.matrixWorld)); });
    const hit = (x: number, z: number, w: number, d: number, y0: number, y1: number) => shapes.some(s => s.intersectsBox(new THREE.Box3(new THREE.Vector3(x - w / 2, y0, z - d / 2), new THREE.Vector3(x + w / 2, y1, z + d / 2)), still));
    for (const q of walk(plan, plan.arrivals[0])) if (hit(q.x, q.z, 0.7, 0.7, 0.15, 2.73)) bad.push(`${label(room)}: something in the way at ${q.x.toFixed(1)},${q.z.toFixed(1)}`);
    for (const f of solid(plan)) if (!hit(f.x, f.z, f.w, f.d, 0.3, f.height)) bad.push(`${label(room)}: nothing drawn for the ${f.kind} at ${f.x},${f.z}`);
    dispose();
  }
  expect(bad.join("\n")).toBe("");
});

test("a room stays inside its walls and its budget, with the same five lights and no shadows", () => {
  const lights = new Set<string>();
  for (const room of rooms) {
    const { plan } = room, { scene, dispose } = open(room), why = label(room), all = meshes(scene); scene.updateMatrixWorld(true);
    for (const name of ["room", "glow"]) { const { min, max } = new THREE.Box3().setFromObject(part(scene, name)); expect(Math.max(-min.x, max.x), why).toBeLessThan(plan.width / 2 + 0.7); expect(Math.max(-min.z, max.z), why).toBeLessThan(plan.depth / 2 + 0.7); expect(min.y, why).toBeGreaterThan(-0.5); expect(max.y, why).toBeLessThan(WALL + 0.3); }
    let triangles = 0; for (const m of all) { const p = m.geometry.getAttribute("position"); expect((p.array as Float32Array).every(Number.isFinite), why).toBe(true); expect(m.castShadow || m.receiveShadow, why).toBe(false); if (m instanceof THREE.Mesh) triangles += (m.geometry.index?.count ?? p.count) / 3; }
    expect(triangles, why).toBeLessThan(40_000); expect(all.length, why).toBeLessThan(20); const kinds: string[] = []; scene.traverse(o => { if (o instanceof THREE.Light) { kinds.push(o.type); expect(o.castShadow, why).toBeFalsy(); } }); lights.add(kinds.sort().join()); dispose();
  }
  expect([...lights]).toEqual(["DirectionalLight,HemisphereLight,PointLight,PointLight,PointLight"]);
});

test("the fridge opens onto its food, the range cooks only when asked, the fire burns and the host wears their colour", () => {
  for (const room of rooms) {
    const { plan } = room, { scene, update, dispose, host } = open(room), why = label(room), fridge = plan.fixtures.find(f => f.kind === "fridge")!, cooking = part(scene, "cooking"), door = part(scene, "fridge door"), flame = part(scene, "flame");
    const first = (y: number) => { scene.updateMatrixWorld(true); const from = new THREE.Vector3(fridge.x + Math.sin(fridge.yaw) * 1.4, y, fridge.z - Math.cos(fridge.yaw) * 1.4), ray = new THREE.Raycaster(from, new THREE.Vector3(-Math.sin(fridge.yaw), 0, Math.cos(fridge.yaw))); return ray.intersectObjects([door, part(scene, "room")])[0]?.object.name; };
    run(update, 0.2, false, false); for (const y of [0.7, 1.2, 1.8]) expect(first(y), why).toBe("fridge door"); expect(cooking.visible, why).toBe(false);
    const before = flame.scale.y, count = meshes(scene).length; run(update, 2, true, true); for (const y of [0.7, 1.2, 1.8]) expect(first(y), why).toBe("room"); expect(cooking.visible, why).toBe(true); expect(flame.scale.y, why).not.toBe(before);
    const box = new THREE.Box3().setFromObject(door, true); expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)), `${why}: the open door goes through a wall`).toBeLessThan(plan.width / 2 + 0.13); expect(box.min.z, why).toBeGreaterThan(-plan.depth / 2 - 0.13);
    run(update, 2, false, false); expect(first(1.2), why).toBe("fridge door"); expect(cooking.visible, why).toBe(false); expect(meshes(scene).length, why).toBe(count);
    const c = (part(scene, "host") as THREE.Mesh).geometry.getAttribute("color"), want = new THREE.Color(host.color); expect(Array.from({ length: c.count }, (_, i) => i).some(i => Math.abs(c.getX(i) - want.r) + Math.abs(c.getY(i) - want.g) + Math.abs(c.getZ(i) - want.b) < 0.02), `${why}: host colour`).toBe(true); dispose();
  }
});

test("leaving a room frees everything in it, once", () => {
  for (const room of rooms) {
    const { scene, update, dispose } = open(room), freed = new Map<object, number>(), owned = new Set<THREE.BufferGeometry | THREE.Material>();
    for (const m of meshes(scene)) { owned.add(m.geometry); for (const k of [m.material].flat()) owned.add(k); } for (const o of owned) (o as THREE.EventDispatcher<{ dispose: object }>).addEventListener("dispose", () => freed.set(o, (freed.get(o) ?? 0) + 1));
    dispose(); dispose(); update(0.1, true, true); expect(freed.size, label(room)).toBe(owned.size); expect([...freed.values()].every(n => n === 1), label(room)).toBe(true); expect(scene.children.length).toBe(0);
  }
});
