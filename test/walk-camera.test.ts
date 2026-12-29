import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Box3, Euler, PerspectiveCamera, Vector3 } from "three";
import type { Cabin } from "../src/cabin";
import type { Mount } from "../src/horse";
import { realistic } from "../src/real";
import { STARTERS } from "../src/rider";
import { idle } from "../src/sim";
import { Walker } from "../src/walk";
import { buildWorld, wall, type House, type World } from "../src/world";

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../src/real.bin`).arrayBuffer()));
const real = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, realistic("circuit"));
const cabin = { y: real.cabinY, bvh: { shapecast: () => false, raycastFirst: () => null }, leafBox: () => new Box3() } as unknown as Cabin;
const FPS = 1 / 60, SCHOOL = real.houses.find(h => Math.hypot(h.x - 2668.4, h.z + 2365.7) < 2)!;
const village = real.houses.filter(h => Math.hypot(h.x - SCHOOL.x, h.z - SCHOOL.z) < 250);

const walker = (w: World) => new Walker(w, cabin, [], STARTERS[0].look);
const plain = (...houses: House[]): World => ({ ...real, h: new Float32Array(real.h.length), grid: new Map(), houses, nearbyHouses: () => houses });
const house = (x: number, z: number, deg = 0, y = 0, w = 12, d = 9): House => ({ x, z, y, yaw: deg * Math.PI / 180, roof: 0, w, d });
const outside = (h: House, off: number, u = 0) => {
  const c = Math.cos(h.yaw), s = Math.sin(h.yaw), v = h.d / 2 + off;
  return { x: h.x + u * c + v * s, z: h.z - u * s + v * c, yaw: Math.PI - h.yaw };
};
function hiding(w: World, p: Walker, cam: PerspectiveCamera) {
  const { x, y, z } = cam.position, head = p.y + 2;
  return w.houses.filter(h => Math.hypot(h.x - p.x, h.z - p.z) < 60).filter(h => {
    for (let k = 0; k <= 1; k += 0.01) if (y + (head - y) * k < h.y + 9.5 && wall(h, x + (p.x - x) * k, z + (p.z - z) * k, 0)) return true;
    return false;
  });
}
const back = (p: Walker, cam: PerspectiveCamera) => Math.hypot(cam.position.x - p.x, cam.position.z - p.z);

test("walking out of a village house, no wall gets in the way and the rider comes back into view", () => {
  expect(village.length).toBeGreaterThan(20);
  for (const h of village) {
    const p = walker(real), cam = new PerspectiveCamera(), at = outside(h, 1.1, -h.w / 5);
    if (real.houses.some(o => o !== h && wall(o, at.x, at.z, 0.6))) continue;
    p.put(at.x, at.z, at.yaw); p.look(cam, FPS, 16 / 9, false);
    expect(p.atEyes).toBe(true);
    for (let t = 0; t < 180; t++) {
      p.step({ ...idle(), throttle: 1 }, FPS); p.look(cam, FPS, 16 / 9, false);
      expect(hiding(real, p, cam)).toEqual([]);
      if (!p.atEyes) expect(back(p, cam)).toBeGreaterThan(2);
    }
    if (h === SCHOOL) { expect(p.atEyes).toBe(false); expect(back(p, cam)).toBeCloseTo(7.5, 1); }
  }
});

test("a house you walk up to, turn round at or pass between never hides you, whichever way it is turned", () => {
  for (const deg of [0, 37, 90, 200]) {
    const a = house(300, 300, deg), c = Math.cos(a.yaw), s = Math.sin(a.yaw), b = { ...a, x: a.x + (a.w + 2) * c, z: a.z - (a.w + 2) * s }, w = plain(a, b), cam = new PerspectiveCamera();
    const p = walker(w), at = outside(a, 14, a.w / 2 + 1); p.put(at.x, at.z, at.yaw + Math.PI);
    let eyes = 0, seen = 0;
    const check = () => { p.look(cam, FPS, 16 / 9, false); expect(hiding(w, p, cam)).toEqual([]); if (p.atEyes) eyes++; else seen++; };
    for (let t = 0; t < 130; t++) { p.step({ ...idle(), throttle: 1 }, FPS); check(); }
    expect(wall(a, p.x, p.z, 1.6)).toBeDefined(); expect(wall(b, p.x, p.z, 1.6)).toBeDefined();
    expect(eyes).toBe(0);
    for (let t = 0; t < 240; t++) { p.step({ ...idle(), steer: 1 }, FPS); check(); }
    expect(eyes).toBeGreaterThan(0); expect(seen).toBeGreaterThan(130);
  }
});

test("the camera stops at a wall in the same frame and eases back when it is gone", () => {
  const h = house(300, 300, 25), w = plain(h), cam = new PerspectiveCamera(), p = walker(w), at = outside(h, 4);
  p.dual = true; p.put(at.x, at.z, at.yaw + Math.PI); p.look(cam, FPS, 16 / 9, false);
  expect(back(p, cam)).toBeCloseTo(7.5);
  const tip = () => new Euler().setFromQuaternion(cam.quaternion, "YXZ").x, level = tip();
  p.face(at.yaw); p.look(cam, FPS, 16 / 9, false);
  const near = back(p, cam); expect(near).toBeGreaterThan(3); expect(near).toBeLessThan(4); expect(p.atEyes).toBe(false);
  expect(tip()).toBeCloseTo(level, 6);
  let was = near; w.houses.length = 0;
  for (let t = 0; t < 120; t++) { p.look(cam, FPS, 16 / 9, false); const now = back(p, cam); expect(now).toBeGreaterThanOrEqual(was); expect(now - was).toBeLessThan(0.4); was = now; }
  expect(was).toBeCloseTo(7.5, 1);
});

test("a rider backed against a wall on a horse looks out through their own eyes", () => {
  const h = house(300, 300, 60), p = walker(plain(h)), cam = new PerspectiveCamera(), at = outside(h, 0.8);
  p.saddle({ ...at, seat: 1.4, side: 1, seated: () => {}, meshes: [], air: null } as unknown as Mount);
  p.look(cam, FPS, 16 / 9, false); expect(p.atEyes).toBe(true);
});

test("houses beside you, ahead of you or below the view leave the camera alone", () => {
  const view = (w: World, yaw: number) => { const p = walker(w), cam = new PerspectiveCamera(); p.put(300, 300, yaw); p.look(cam, FPS, 16 / 9, false); return [...cam.position.toArray(), ...cam.quaternion.toArray(), p.atEyes]; };
  const open = view(plain(), 0); expect(open.at(-1)).toBe(false);
  for (const h of [house(300, 290), house(309, 304), house(300, 306, 0, -13), house(300, 330)]) expect(view(plain(h), 0)).toEqual(open);
  expect(view(plain(house(300, 306)), 0)).not.toEqual(open);
});

test("on a phone the camera stands ten feet further back outdoors, on foot and in the saddle, and no further indoors", () => {
  for (const aspect of [0.46, 0.56, 1.78, 2.17]) for (const seat of [0, 1.4]) for (const inside of [false, true]) {
    const see = (boom: number) => { const p = walker(plain()), cam = new PerspectiveCamera(); if (inside) Object.defineProperty(p, "indoors", { get: () => true }); p.boom = boom; p.put(300, 300, 0); if (seat) p.saddle({ x: 300, z: 300, yaw: 0, seat, side: 1, seated: () => {}, meshes: [], air: null } as unknown as Mount); for (let k = 0; k < 240; k++) p.look(cam, FPS, aspect, false); cam.updateMatrixWorld(); return { far: back(p, cam), fov: cam.fov, at: cam.position.toArray(), head: new Vector3(p.x, p.y + 2 + seat, p.z).project(cam), feet: new Vector3(p.x, p.y, p.z).project(cam) }; };
    const was = see(0), now = see(3.048), why = `${aspect} ${seat} ${inside}`; expect(now.fov, why).toBe(was.fov); if (inside) { expect(now.at, why).toEqual(was.at); continue; }
    expect(now.far - was.far, why).toBeCloseTo(3.048, 1); for (const p of [now.head, now.feet]) { expect(Math.abs(p.x), why).toBeLessThan(0.05); expect(Math.abs(p.y), why).toBeLessThan(0.9); }
  }
});
