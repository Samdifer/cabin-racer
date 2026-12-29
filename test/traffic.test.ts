import { expect, setDefaultTimeout, test } from "bun:test";
import { gunzipSync } from "bun";
import * as THREE from "three";
import { LEVELS } from "../src/levels";
import { realistic } from "../src/real";
import { lake, routes, Traffic } from "../src/traffic";
import { rng } from "../src/util";
import { buildWorld, edge, farHeight, height, ICE, kindAt, ROAD, wall, type World } from "../src/world";

setDefaultTimeout(60_000);
const load = async (file: string, level: Parameters<typeof buildWorld>[1]) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../${file}`).arrayBuffer())); return buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, level); };
const built = new Map<string, Promise<World>>(), maps = ["real", ...LEVELS.map(l => l.id)];
const world = (id: string) => { let w = built.get(id); if (!w) built.set(id, w = id === "real" ? load("src/real.bin", realistic("circuit")) : (l => load(`assets/${l.survey}.bin`, l))(LEVELS.find(q => q.id === id)!)); return w; };

const SLO = { x: 3440, z: -1864 }, CLARK = { x: 4838, z: 8609 }, VISITORS = { x: 2071, z: -2625 }, SAND = { x: -5950, z: 3358 }, MILL_CREEK = { x: -3929, z: 229 }, AWAY = { x: 1e6, z: 0 };
type Spot = { x: number; z: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const nearest = (list: ReturnType<typeof routes>["cars"], p: Spot) => Math.min(...list.flatMap(({ lane: l }) => Array.from(l.x, (x, i) => apart({ x, z: l.z[i] }, p))));
const run = (t: Traffic, seconds: number, seen: readonly (Spot & { y?: number })[], look: (time: number) => void, night = 0, dt = 0.1) => { for (let i = 1; i <= seconds / dt; i++) { t.update(dt, seen, night); look(i * dt); } };

test.each(maps)("%s: cars stay on the road, clear of ice and houses", async id => {
  const w = await world(id);
  for (const { lane: l, name } of routes(w).cars) {
    let road = 0;
    for (let i = 0; i < l.n; i++) {
      const x = l.x[i], z = l.z[i]; if (kindAt(w, x, z) === ROAD) road++;
      expect(kindAt(w, x, z)).not.toBe(ICE);
      expect(w.nearbyHouses(x, z).some(h => wall(h, x, z, 1.3))).toBe(false);
    }
    expect({ name, on: road / l.n > (id === "real" ? 0.99 : 0.9) }).toEqual({ name, on: true });
  }
});
test("the real roads pass the SLO and Clark, and sleds ride the woods to Sand Mountain", async () => {
  const real = await world("real"), { cars, sleds } = routes(real);
  for (const p of [SLO, CLARK, VISITORS]) expect(nearest(cars, p)).toBeLessThan(60);
  expect(nearest(sleds, SAND)).toBeLessThan(20); expect(nearest(sleds, { x: 0, z: 0 })).toBeLessThan(1500);
  const line = real.roads.find(r => r.name === "County roads 62 and 129")!.line.map(([x, n]) => ({ x, z: -n })), t = new Traffic(real, rng(3));
  t.update(0.1, [], 0);
  for (const m of t.movers.filter(q => !q.sled)) {
    let k = 0; line.forEach((p, i) => { if (apart(p, m.at) < apart(line[k], m.at)) k = i; });
    const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], l = apart(a, b), way = Math.sign((b.x - a.x) * Math.sin(m.yaw) - (b.z - a.z) * Math.cos(m.yaw));
    const right = (((m.at.x - line[k].x) * -(b.z - a.z) + (m.at.z - line[k].z) * (b.x - a.x)) / l) * way;
    expect(right).toBeGreaterThan(0.5); expect(right).toBeLessThan(4.6);
  }
});
test.each(maps)("%s: everybody keeps moving on the ground, in small steps, without running into each other", async id => {
  const w = await world(id), t = new Traffic(w, rng(11)), was = t.movers.map(() => new THREE.Vector3()), gone = t.movers.map(() => 0); let step = 0, low = 0, high = 0, close = Infinity, out = -Infinity;
  expect(t.movers.length).toBeGreaterThan(0); expect(t.movers.length).toBeLessThan(30);
  t.update(0.1, [], 0); t.movers.forEach((m, i) => was[i].copy(m.at));
  run(t, 900, [], () => t.movers.forEach((m, i) => {
    const d = apart(m.at, was[i]), up = m.at.y - height(w, m.at.x, m.at.z); step = Math.max(step, d); gone[i] += d; was[i].copy(m.at); low = Math.min(low, up); if (!m.sled) high = Math.max(high, up); out = Math.max(out, edge(w, m.at.x, m.at.z).past);
    for (const o of t.movers) if (o !== m) close = Math.min(close, apart(o.at, m.at));
  }));
  console.log(id, `movers ${t.movers.length} step ${step.toFixed(2)} below ${low.toFixed(2)} above ${high.toFixed(2)} closest ${close.toFixed(1)}`);
  expect(step).toBeLessThan(2.4); expect(low).toBeGreaterThan(-0.4); expect(high).toBeLessThan(0.7); expect(out).toBeLessThan(500); expect(close).toBeGreaterThan(2);
  for (const d of gone) expect(d).toBeGreaterThan(3000);
});
test("meetings are few but not too few", async () => {
  const real = await world("real"), t = new Traffic(real, rng(5)), met = [SLO, CLARK, MILL_CREEK].map(p => ({ p, count: 0, near: new Set<string>(), last: 0, gap: 0 }));
  run(t, 3600, [], time => { for (const s of met) for (const m of t.movers) { const d = apart(m.at, s.p); if (d < 70 && !s.near.has(m.group.name)) { s.near.add(m.group.name); s.count++; s.gap = Math.max(s.gap, time - s.last); s.last = time; } else if (d > 120) s.near.delete(m.group.name); } });
  console.log("in an hour", met.map(s => `${s.count}, longest wait ${s.gap | 0} s`));
  for (const s of met.slice(0, 2)) { expect(s.count).toBeGreaterThan(12); expect(s.count).toBeLessThan(45); expect(s.gap).toBeLessThan(720); }
  expect(met[2].count).toBeGreaterThan(5); expect(met[2].count).toBeLessThan(45);
});
test("a car stops short of a rider in its lane, then goes round, and one in the air does not stop it", async () => {
  const real = await world("real");
  for (const up of [undefined, 40]) {
    const t = new Traffic(real, rng(2)); t.update(0.1, [], 0);
    const m = t.movers[0], l = m.lane, i = Math.round((m.s + 150) / 2) % l.n, me = { x: l.x[i], z: l.z[i], ...(up && { y: height(real, l.x[i], l.z[i]) + up }) }; let least = Infinity, slow = Infinity, before = 0;
    run(t, 90, [me], () => { least = Math.min(least, apart(m.at, me)); slow = Math.min(slow, m.speed); before = m.s; });
    if (up) { expect(least).toBeLessThan(2); expect(slow).toBeGreaterThan(4); }
    else { expect(slow).toBe(0); expect(least).toBeGreaterThan(3.2); }
    expect(before).toBeGreaterThan(i * 2 + 40); expect(Math.abs(m.side)).toBeLessThan(0.2);
  }
});
test("a restart deals the same traffic for the same dice, and nobody appears next to a rider", async () => {
  const real = await world("real"), a = new Traffic(real, rng(9)), b = new Traffic(real, rng(9)), riders = [{ x: a.movers[0].at.x, z: a.movers[0].at.z }, { x: a.movers[15].at.x, z: a.movers[15].at.z }];
  for (const t of [a, b]) run(t, 60, riders, () => {});
  expect(a.movers.map(m => m.at.toArray())).toEqual(b.movers.map(m => m.at.toArray()));
  for (let i = 0; i < 10; i++) { a.reset(); a.update(0.02, riders, 0); for (const m of a.movers) for (const r of riders) expect(apart(m.at, r)).toBeGreaterThan(250); }
});
test("aircraft are rare, high, over the lake, and come and go where nobody can see", async () => {
  for (const who of maps.filter(n => n !== "creek")) {
    const w = await world(who), over = lake(w), t = new Traffic(w, rng(21)); if (!over) { expect(t.aircraft.parent).toBeNull(); continue; }
    const riders = [{ x: 0, z: 0 }, who === "real" ? CLARK : { x: 500, z: -300 }], from: number[] = [], length: number[] = []; let up = false, least = Infinity, low = Infinity, clear = Infinity, edgeOf = Infinity; const was = new THREE.Vector3();
    run(t, 7200, riders, time => {
      const { visible, position: p } = t.aircraft;
      if (visible !== up) { up = visible; edgeOf = Math.min(edgeOf, ...riders.map(r => apart(r, p))); if (up) { from.push(time); least = Infinity; } else { length.push(time - from[from.length - 1]); expect(least).toBeLessThan(600); } }
      else if (up) expect(p.distanceTo(was)).toBeLessThan(24);
      if (up) { was.copy(p); least = Math.min(least, apart(p, over)); low = Math.min(low, p.y - w.iceY); clear = Math.min(clear, p.y - farHeight(w, p.x, p.z)); }
    }, 0, 0.25);
    console.log(who, `passes in two hours ${from.length}, first ${from[0] | 0} s, each ${length.map(Math.round)} s, height ${low | 0}, over the hills ${clear | 0}`);
    expect(from[0]).toBeGreaterThan(149); expect(from.length).toBeGreaterThan(5); expect(from.length).toBeLessThan(18); expect(low).toBeGreaterThanOrEqual(450); expect(clear).toBeGreaterThan(150); expect(edgeOf).toBeGreaterThan(6400);
  }
});
test("lights cost little: one sheet on the snow per vehicle near a rider at night, no lamps in the scene", async () => {
  const real = await world("real"), t = new Traffic(real, rng(4)); t.update(0.1, [], 1); let lamps = 0, triangles = 0;
  t.group.traverse(o => { if (o instanceof THREE.Light) lamps++; if (o instanceof THREE.Mesh) triangles += (o.geometry.index?.count ?? 0) / 3; }); expect(lamps).toBe(0); expect(triangles).toBeLessThan(60_000);
  const m = t.movers[0], beside = { x: m.at.x + 60, z: m.at.z }; t.update(0.1, [beside], 1); expect(m.pool.visible).toBe(true); expect(t.movers.filter(q => q.pool.visible).length).toBeLessThan(5);
  const p = m.pool.geometry.attributes.position; for (let i = 0; i < p.count; i++) expect(Math.abs(p.getY(i) - height(real, p.getX(i), p.getZ(i)))).toBeLessThan(0.01);
  t.update(0.1, [beside], 0); expect(m.pool.visible).toBe(false); t.update(0.1, [AWAY], 1); expect(m.body.visible).toBe(false);
});
