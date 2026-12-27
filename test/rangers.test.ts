import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { type Object3D, PerspectiveCamera, Vector3 } from "three";
import type { Cabin } from "../src/cabin";
import { Horses } from "../src/horse";
import type { Kit } from "../src/kit";
import { LEVELS } from "../src/levels";
import { outing } from "../src/outing";
import { BASE, PHASES, Rangers, RESCUE, type Step } from "../src/rangers";
import { STARTERS } from "../src/rider";
import { around } from "../src/spots";
import { type Circle, idle } from "../src/sim";
import { Walker } from "../src/walk";
import { Wildlife } from "../src/wildlife";
import { buildWorld, height, type World } from "../src/world";

const worlds: World[] = []; for (const L of LEVELS) { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${L.survey}.bin`).arrayBuffer())); worlds.push(buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L)); }
const DT = 1 / 60, wildest = worlds.find(w => w.level.animals.some(a => a.kind === "bear"))!;
const scenes = worlds.flatMap(w => new Wildlife(w, () => {}).dots().filter(d => d.color === "#8a4b22" || d.color === "#5b3a26").map(d => ({ w, x: d.x + 3, z: d.z })));
function camp(w: World) {
  const wild = new Wildlife(w, () => {}), herd = new Horses(w, outing(w).horses), solids: Circle[] = [{ x: 0, z: 0, r: 18 }, ...wild.solids, ...herd.solids]; let puffs = 0, clock = 0;
  const rangers = new Rangers(w, {} as Kit, { puff: () => { puffs++; } }, () => solids), cabin = { y: w.cabinY, bvh: { shapecast: () => false, raycastFirst: () => null } } as unknown as Cabin;
  const walker = (x: number, z: number, look = STARTERS[0].look) => { const p = new Walker(w, cabin, wild.hard, look); p.put(x, z, 0.4); p.step(idle(), DT); return p; };
  const part = (i: number, name: string): Object3D => rangers.group.children[i].getObjectByName(name)!;
  return { w, rangers, walker, part, solids, get puffs() { return puffs; }, frame: (dt = DT): Step[] => rangers.update(dt, clock += dt), run(s: number) { const out: Step[] = []; for (let k = 0; k < Math.round(s / DT); k++) out.push(...rangers.update(DT, clock += DT)); return out; } };
}
const [bear] = scenes.filter(s => s.w === wildest), flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("approaching, loading, evacuating: each begins once and on time, 9 s of game time in all", () => {
  const c = camp(wildest), p = c.walker(bear.x, bear.z), seen: [string, number][] = [], phases: string[] = []; expect(c.rangers.begin(0, p)).toBe(true); let t = 0;
  while (c.rangers.helping(0) && t < 20) { const phase = c.rangers.helping(0)!.phase; if (phases.at(-1) !== phase) phases.push(phase); t += DT; for (const s of c.frame()) { expect(s.human).toBe(0); seen.push([s.now, t]); } }
  expect(phases).toEqual(["approaching", "loading", "evacuating"]); expect(seen.map(s => s[0])).toEqual(["loading", "evacuating", "home", "done"]);
  [3, 5.4, 7.2, 9].forEach((at, k) => expect(Math.abs(seen[k][1] - at)).toBeLessThan(DT * 1.5)); expect(RESCUE).toBeCloseTo(9); expect(PHASES.approaching + PHASES.loading + PHASES.evacuating).toBe(RESCUE);
  expect(c.run(5)).toEqual([]); expect(c.rangers.group.children.some(g => g.visible)).toBe(false);
});
test("one long frame skips no step", () => { const c = camp(wildest); c.rangers.begin(0, c.walker(bear.x, bear.z)); expect(c.frame(30).map(s => s.now)).toEqual(["loading", "evacuating", "home", "done"]); });

test("the ranger drives up from far away, the player's own figure goes onto the toboggan and rides away on it", () => {
  const c = camp(wildest), p = c.walker(bear.x, bear.z), start = p.mesh.position.clone(), shape = p.mesh.geometry, sled = c.part(0, "ranger"), bed = c.part(0, "toboggan"), medic = c.part(0, "medic"), head = () => new Vector3(0, 3.5, 0).applyMatrix4((p.mesh.updateMatrixWorld(), p.mesh.matrixWorld)), up = (o: Object3D) => o.position.y - height(c.w, o.position.x, o.position.z);
  c.rangers.begin(0, p); expect(p.mesh.position.distanceTo(start)).toBeLessThan(0.01); expect(flat(sled.position, start)).toBeGreaterThan(30); let last = flat(sled.position, start); expect(c.puffs).toBe(0);
  c.run(1); expect(flat(sled.position, start)).toBeLessThan(last - 15); last = flat(sled.position, start); expect(c.puffs).toBeGreaterThan(10); expect(head().y - p.mesh.position.y).toBeLessThan(1.5); expect(flat(p.mesh.position, start)).toBeLessThan(0.01);
  c.run(1.95); expect(flat(bed.position, start)).toBeLessThan(3.2); expect(flat(bed.position, start)).toBeGreaterThan(2); const parked = sled.position.clone(), back = medic.position.clone();
  c.run(0.9); expect(sled.position.distanceTo(parked)).toBeLessThan(0.05); expect(flat(medic.position, back)).toBeGreaterThan(2); expect(flat(medic.position, head())).toBeLessThan(1.8);
  c.run(1.6); const lying = p.mesh.position.clone().sub(bed.position); expect(lying.length()).toBeLessThan(1.7); expect(head().distanceTo(bed.position)).toBeLessThan(2);
  c.run(1.5); expect(c.rangers.helping(0)!.phase).toBe("evacuating"); expect(flat(bed.position, start)).toBeGreaterThan(12); expect(p.mesh.position.distanceTo(bed.position)).toBeCloseTo(lying.length(), 1); expect(flat(p, bed.position)).toBeLessThan(1.5);
  expect(p.mesh.geometry).toBe(shape); expect(up(sled)).toBeGreaterThan(-0.4); expect(up(sled)).toBeLessThan(0.8);
});

test.each([[0.9, "side by side"], [1.78, "alone"], [3.5, "one above the other"]] as const)("at %p (%s) the camera sees the ranger come, the patient, and the ride, wherever a bear or a moose lives", aspect => {
  const cam = new PerspectiveCamera(), v = new Vector3(), inside = (o: Vector3, up = 1) => { v.copy(o); v.y += up; v.project(cam); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1; }; expect(scenes.length).toBeGreaterThan(5);
  for (const s of scenes) {
    const c = camp(s.w), p = c.walker(s.x, s.z); c.rangers.begin(0, p);
    for (let t = 0; t < RESCUE - DT; t += 0.1) {
      c.rangers.view(0, cam, aspect); cam.updateMatrixWorld(); const r = c.rangers.helping(0)!; expect(cam.position.y).toBeGreaterThan(height(s.w, cam.position.x, cam.position.z) + 1.9);
      expect(inside(p.mesh.position, 0.3)).toBe(true); expect(inside(r.at, 1.5)).toBe(true); c.run(0.1);
    }
  }
});

test("it ends at Bob's cabin, beside the player's own sled and clear of it, of the cabin and of the other player", () => {
  for (const w of worlds) for (const i of [0, 1]) {
    const c = camp(w), p = c.walker(200, 200); c.rangers.begin(i, p); c.run(RESCUE - 0.1); const r = c.rangers.helping(i)!, { sled, foot } = BASE[i]; expect(r.speed).toBeLessThan(1); expect(flat(r.bed, foot)).toBeLessThan(8); expect(flat(sled, foot)).toBeCloseTo(2.6);
    for (const q of [r.at, r.bed]) { expect(Math.hypot(q.x, q.z)).toBeGreaterThan(18); for (const b of BASE) expect(flat(q, b.sled)).toBeGreaterThan(2.4); }
  }
  expect(BASE.map(b => [b.foot.x, b.foot.z])).toEqual([[-20, expect.closeTo(0.5)], [-20, expect.closeTo(7.4)]]);
});

test("both players at once: two crews, two timers, never through each other", () => {
  for (const s of scenes) {
    const c = camp(s.w), a = c.walker(s.x, s.z), b = c.walker(s.x + 5, s.z + 3, STARTERS[1].look), done: [number, number][] = []; c.rangers.begin(0, a); c.run(1); expect(c.rangers.helping(1)).toBeNull(); c.rangers.begin(1, b);
    expect(c.rangers.group.children.map(g => g.visible)).toEqual([true, true]); expect(c.rangers.helping(0)!.left).toBeCloseTo(2); expect(c.rangers.helping(1)!.left).toBeCloseTo(3); let near = 99;
    for (let t = 1; t < 12; t += DT) { for (const s of c.frame()) if (s.now === "done") done.push([s.human, Math.round(t)]); const p = c.rangers.helping(0), q = c.rangers.helping(1); if (p && q) near = Math.min(near, flat(p.at, q.at), flat(p.bed, q.bed), flat(p.at, q.bed), flat(p.bed, q.at)); }
    expect(done).toEqual([[0, 9], [1, 10]]); expect(near).toBeGreaterThan(3);
  }
});

test("asked again while they are out, nothing starts over", () => {
  const c = camp(wildest), p = c.walker(bear.x, bear.z); c.rangers.begin(0, p); c.run(2); const { left } = c.rangers.helping(0)!; expect(c.rangers.begin(0, p)).toBe(false); expect(c.rangers.helping(0)!.left).toBe(left); expect(c.run(RESCUE).filter(s => s.now === "done")).toHaveLength(1);
});
test("paused, everything stands still, the picture too", () => {
  const c = camp(wildest), p = c.walker(bear.x, bear.z), cam = new PerspectiveCamera(); c.rangers.begin(0, p);
  for (const s of [1.3, 3, 2.1, 1.5]) { c.run(s); const shot = () => { c.rangers.view(0, cam, 1.6); return JSON.stringify([c.part(0, "ranger").position, c.part(0, "medic").position, p.mesh.position, p.mesh.quaternion, cam.position, cam.quaternion, c.rangers.helping(0)!.left]); }, was = shot(), { puffs } = c; for (let k = 0; k < 90; k++) expect(c.frame(0)).toEqual([]); expect(shot()).toBe(was); expect(c.puffs).toBe(puffs); }
});
test("reset in any phase leaves nothing behind, and the next call starts from the beginning", () => {
  const c = camp(wildest);
  for (const at of [0, 1.5, 4, 6.5, 8.5]) {
    const a = c.walker(bear.x, bear.z), b = c.walker(bear.x + 5, bear.z + 3); c.rangers.begin(0, a); c.rangers.begin(1, b); c.run(at); c.rangers.reset(); expect([0, 1].map(i => c.rangers.helping(i))).toEqual([null, null]); expect(c.rangers.group.children.map(g => g.visible)).toEqual([false, false]);
    const still = a.mesh.position.clone(), { puffs } = c; expect(c.run(RESCUE)).toEqual([]); expect(a.mesh.position.equals(still)).toBe(true); expect(c.puffs).toBe(puffs);
    a.put(bear.x, bear.z, 0); a.step(idle(), DT); expect(a.mesh.rotation.x).toBe(0); expect(c.rangers.begin(0, a)).toBe(true); expect(c.rangers.helping(0)).toMatchObject({ phase: "approaching", left: 3 }); c.rangers.reset();
  }
});
test("after it the player stands up and walks as before", () => {
  const c = camp(wildest), p = c.walker(bear.x, bear.z); c.rangers.begin(0, p); c.run(RESCUE + 0.1); p.put(BASE[0].foot.x, BASE[0].foot.z, BASE[0].sled.yaw); const x = p.x; for (let k = 0; k < 60; k++) p.step({ ...idle(), throttle: 1 }, DT);
  expect(p.x).toBeLessThan(x - 3); expect(Math.abs(p.mesh.rotation.x)).toBeLessThan(0.01); expect(p.mesh.position.x).toBe(p.x);
});
test("the way in and out keeps clear of trees", () => {
  let hit = 0, of = 0; for (const s of scenes) { const c = camp(s.w); c.rangers.begin(0, c.walker(s.x, s.z)); while (c.rangers.helping(0)) { const { at } = c.rangers.helping(0)!; of++; if (around(s.w, at.x, at.z, 1).some(k => s.w.trees.size[k] > 0)) hit++; c.run(0.1); } } expect(hit / of).toBeLessThan(0.02);
});
