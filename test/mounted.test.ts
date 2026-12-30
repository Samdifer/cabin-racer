import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import * as THREE from "three";
import { realistic } from "../src/real";
import { Traffic } from "../src/traffic";
import { rng } from "../src/util";
import { buildWorld, height, wall } from "../src/world";
import { Kit } from "../src/kit";
import { type SledId, SLEDS, STARTERS } from "../src/rider";
import { Chase, Rig } from "../src/rig";
import { makeSled, idle, Sim } from "../src/sim";

const raw = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../src/real.bin`).arrayBuffer()));
const world = buildWorld(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer, realistic("circuit"));
const traffic = new Traffic(world, rng(3));
const box = (o: THREE.Object3D) => { const g = (o as THREE.Mesh).geometry; g.computeBoundingBox(); return g.boundingBox!; };
const size = (o: THREE.Object3D) => box(o).getSize(new THREE.Vector3());

test("a snowmobiler in the valley is a person on a three metre sled, on the snow", () => {
  const sleds = traffic.movers.filter(m => m.sled); expect(sleds.length).toBe(8);
  for (const m of sleds) {
    const hull = m.body.children[0], s = size(hull);
    expect(s.y).toBeGreaterThan(1.9); expect(s.y).toBeLessThan(2.15);
    expect(s.z).toBeGreaterThan(2.7); expect(s.z).toBeLessThan(3.1);
    expect(Math.abs(box(hull).min.y)).toBeLessThan(0.05);
  }
});
test("its lamps are on the sled, and cars keep their size", () => {
  for (const m of traffic.movers) {
    const reach = box(m.body.children[0]).clone().expandByScalar(0.12);
    for (const o of [m.body.children[1], m.body.children[2], m.group.children[1]]) expect({ name: m.group.name, on: reach.containsBox(box(o)) }).toEqual({ name: m.group.name, on: true });
    if (!m.sled) expect(size(m.body.children[0]).z).toBeGreaterThan(5);
  }
});

test("valley riders fit the same scale as the people at the lake, even after a respawn", async () => {
  const b = gunzipSync(await Bun.file(import.meta.dir + "/../assets/cabin.bin").bytes());
  const kit = new Kit(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  for (const model of Object.keys(SLEDS) as SledId[]) {
    const s = makeSled(0, { model, human: 0, grounded: true });
    const r = new Rig(s, kit, world, STARTERS[0].look, STARTERS[0].trim);
    for (const dead of [0, 1, 0]) {
      s.dead = dead;
      r.keep(); r.sync(1, 1, 0); r.group.updateMatrixWorld(true);
      if (dead) { expect(r.group.visible).toBe(false); continue; }
      const bounds = new THREE.Box3().setFromObject(r.rider, true);
      expect(bounds.max.y - s.y, model).toBeGreaterThan(1.5);
      expect(bounds.max.y - s.y, model).toBeLessThan(2.35);
      const frame = new THREE.Box3().setFromObject(r.rider.parent!.children[0], true);
      expect(Math.abs(frame.min.y - s.y), model).toBeLessThan(0.18);
      expect(frame.max.z - frame.min.z, model).toBeLessThan(4.3);
    }
    r.dispose();
  }
});

test("two riders can park side by side at a house without shoving each other apart", () => {
  const sim = new Sim(world), sleds = [0, 1].map(human => makeSled(human, { human }));
  sim.startRide(sleds);
  for (const [i, s] of sleds.entries()) sim.put(s, 468 + i * 2.2, 56, Math.PI);
  sim.step([idle(), idle()]);
  expect(sleds[1].x - sleds[0].x).toBeCloseTo(2.2, 1);
  sim.put(sleds[1], 469.1, 56, Math.PI);
  sim.step([idle(), idle()]);
  expect(sleds[1].x - sleds[0].x).toBeGreaterThanOrEqual(1.5);
});

test("the chase camera stays outside the house behind either rider", () => {
  const home = world.houses.find(h => h.x === 475 && h.z === 39)!;
  const c = Math.cos(home.yaw), q = Math.sin(home.yaw), cam = new THREE.PerspectiveCamera();
  const chase = new Chase(cam, world);
  for (const aspect of [0.89, 1.8, 3.56]) for (const boom of [0, 3.048]) {
    chase.boom = boom; chase.reset();
    for (let d = 1.5; d <= 18; d += 0.25) {
      const x = home.x + q * (home.d / 2 + d), z = home.z + c * (home.d / 2 + d), y = height(world, x, z);
      const s = makeSled(0, { x, y, z, yaw: Math.PI - home.yaw, human: 0, grounded: true });
      const at = new THREE.Vector3(x, y, z);
      chase.update(at, s.yaw, s, 1 / 60, aspect, false, 0, 0);
      cam.updateMatrixWorld();
      expect(wall(home, cam.position.x, cam.position.z, 0.18), "camera " + d).toBeUndefined();
      const rider = at.clone(); rider.y += 1.24;
      expect(Math.abs(rider.project(cam).y), "rider " + d).toBeLessThan(0.95);
      if (d <= 4) for (const [forward, up] of [[-1.35, 0.18], [-0.36, 2.14], [1.63, 0.18]]) {
        const point = new THREE.Vector3(x + q * forward, y + up, z + c * forward).project(cam);
        expect(Math.abs(point.y), `sled end or helmet at ${d} m, aspect ${aspect}`).toBeLessThan(0.96);
        expect(point.z).toBeLessThan(1);
      }
    }
  }
});
