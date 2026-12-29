import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import * as THREE from "three";
import { address } from "../src/address";
import { Build } from "../src/build";
import { FACADES, HEAD, pitch } from "../src/facades";
import { park } from "../src/park";
import { village } from "../src/props";
import { realistic } from "../src/real";
import { buildWorld, height, type World } from "../src/world";

setDefaultTimeout(60000);
const raw = Bun.gunzipSync(await Bun.file(import.meta.dir + "/../src/real.bin").bytes());
const world = buildWorld(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer, realistic("circuit"));
const IDS = ["butcher", "clark", "glen", "school"], real = world.houses.map((h, i) => ({ h, id: address(h, i, true).id })).filter(({ id }) => FACADES[id]);
const had = Object.getOwnPropertyDescriptor(globalThis, "document"), words: string[] = [];
beforeAll(() => { Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText(text: string) { words.push(text); } }) }) } }); });
afterAll(() => { if (had) Object.defineProperty(globalThis, "document", had); else Reflect.deleteProperty(globalThis, "document"); });

const spot = (at: { x: number; y: number; z: number; yaw: number }, u: number, y: number, v: number) => new THREE.Vector3(u, y, v).applyAxisAngle(THREE.Object3D.DEFAULT_UP, at.yaw).add(new THREE.Vector3(at.x, at.y, at.z));
const hit = (scene: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => new THREE.Raycaster(from, to.clone().sub(from).normalize(), 0, 60).intersectObject(scene, true)[0];
const town = () => { const g = village(world); g.updateMatrixWorld(true); return g; };
const signs = (g: THREE.Object3D) => g.children.filter(m => m.name.endsWith("-sign"));

test("each public building gets its own front, and its name is on it", () => {
  expect(real.map(r => r.id).sort()).toEqual(IDS);
  words.length = 0; const g = town();
  expect([...new Set(signs(g).map(m => m.name))].sort()).toEqual(IDS.map(i => i + "-sign"));
  for (const name of ["THE CLARK STORE", "TAVERN AT THE GLEN", "HAHNS PEAK SCHOOLHOUSE", "WADE’S BUTCHER SHOP"]) expect(words).toContain(name);
  const tiles = new Set(world.houses.map(h => `${Math.floor(h.x / 900)},${Math.floor(h.z / 900)}`));
  expect(g.children.length - signs(g).length).toBe(tiles.size * 2);
});

test("every sign can be read in full from the ground in front of it, on the side it faces", () => {
  const g = town();
  for (const m of signs(g)) {
    if (!(m instanceof THREE.Mesh) || !(m.geometry instanceof THREE.PlaneGeometry)) throw new Error(m.name);
    const { width, height: tall } = m.geometry.parameters, eye = m.localToWorld(new THREE.Vector3(0, 0, 9)); eye.y = real.find(r => m.name === r.id + "-sign")!.h.y + 2.4;
    for (const a of [-0.47, 0, 0.47]) for (const b of [-0.45, 0, 0.45]) expect(hit(g, eye, m.localToWorld(new THREE.Vector3(a * width, b * tall, 0)))?.object.name, `${m.name} ${a} ${b}`).toBe(m.name);
  }
});

test("the door stands where every house has it, in plain view, and nothing at head height is outside the wall that stops you", () => {
  const g = town();
  for (const { h, id } of real) {
    for (const y of [0.6, 1.5, 2.6]) for (const u of [-0.6, 0, 0.6]) {
      const x = -h.w / 5 + u, door = hit(g, spot(h, x, y, h.d / 2 + 9), spot(h, x, y, 0)); expect(door, id).toBeDefined();
      expect(9 - door.distance, `${id} ${u} ${y}`).toBeGreaterThan(0.1); expect(9 - door.distance, `${id} ${u} ${y}`).toBeLessThan(0.3);
    }
    const b = new Build(), glow = new Build(); FACADES[id]!(b, glow, h.w, h.d);
    for (const p of [b, glow].map(b => b.geometry().attributes.position)) for (let i = 0; i < p.count; i++) if (p.getY(i) < HEAD) { expect(Math.abs(p.getX(i)), id).toBeLessThan(h.w / 2 + 0.55); expect(Math.abs(p.getZ(i)), id).toBeLessThan(h.d / 2 + 0.55); }
  }
});

test("the belfry is open, with the bell in it, above the front of the school", () => {
  const { h } = real.find(r => r.id === "school")!, g = town(), t = h.d / 2 - 1.1, across = (y: number) => hit(g, spot(h, -8, y - 0.2, t), spot(h, 8, y - 0.2, t));
  expect(across(10)).toBeDefined(); expect(8 - across(10.9).distance).toBeCloseTo(0.4, 0); expect(across(11.75)).toBeUndefined(); expect(across(12.6)).toBeDefined();
});

test("all parts are closed blocks that face outward, whichever way a roof runs", () => {
  class Checked extends Build {
    put(points: [number, number, number][], faces: number[][], color: number) {
      const at = (i: number) => new THREE.Vector3(...points[i]), mid = points.reduce((s, _, i) => s.add(at(i)), new THREE.Vector3()).divideScalar(points.length); let volume = 0;
      for (const f of faces) for (let i = 2; i < f.length; i++) volume += at(f[0]).sub(mid).dot(at(f[i - 1]).sub(mid).cross(at(f[i]).sub(mid))) / 6;
      expect(volume).toBeGreaterThan(0); return super.put(points, faces, color);
    }
  }
  for (const { h, id } of real) FACADES[id]!(new Checked(), new Checked(), h.w, h.d);
  for (const along of ["x", "z"] as const) pitch(new Checked(), 3, 4, 5, 12, 8, 3, 0, 0, 0, 1, along);
});

test("a map without surveyed buildings keeps its plain cabins", () => {
  const houses = world.houses.slice(0, 3), plain = village({ level: {}, houses } as unknown as World);
  expect(plain.children).toHaveLength(2);
});

test("the park office and marina keep their placards and an open way to both door leaves", () => {
  words.length = 0; const { group } = park(world); group.updateMatrixWorld(true);
  expect(words).toContain("VISITOR CENTER"); expect(words).toContain("MARINA");
  for (const [x, north, deg, face] of [[1979, 2622, 101, 13.5], [220, 2264, 145, 6]]) {
    const at = { x, y: height(world, x, -north), z: -north, yaw: (deg * Math.PI) / 180 };
    for (const u of [-1.1, -0.4, 0.4, 1.1]) { const door = hit(group, spot(at, u, 1.4, face + 12), spot(at, u, 1.4, 0)); expect(12 - door.distance).toBeGreaterThan(0.1); expect(12 - door.distance).toBeLessThan(0.3); }
    for (const u of [-5, 0, 5]) for (const y of [4.1, 4.95, 5.8]) { const seen = hit(group, spot(at, u, 2.4, face + 16), spot(at, u, y, face + 3.42)).object; expect(seen instanceof THREE.Mesh && seen.geometry instanceof THREE.PlaneGeometry).toBe(true); }
  }
});
