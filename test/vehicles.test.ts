import { expect, setDefaultTimeout, test } from "bun:test";
import { gunzipSync } from "bun";
import { Box3, type Mesh, Vector3 } from "three";
import { campSolids, placeCamps } from "../src/camps";
import { Kit } from "../src/kit";
import { LEVELS } from "../src/levels";
import { park } from "../src/park";
import { STARTERS } from "../src/rider";
import { Rig } from "../src/rig";
import { DT, idle, type Input, makeSled, Sim, speedOf } from "../src/sim";
import { wrapAngle } from "../src/util";
import { Fleet, type Vehicle } from "../src/vehicles";
import { buildWorld, height, ICE, kindAt } from "../src/world";
setDefaultTimeout(30_000);

const read = async (name: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${name}.bin`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const level = LEVELS.find(l => l.docks?.length)!, raw = await read(level.survey), w = buildWorld(raw, level), kit = new Kit(await read("cabin"));
function lake(world = w) {
  const sim = new Sim(world), camps = placeCamps(world), site = park(world), ice = campSolids(camps, () => {}), fleet = new Fleet(sim, camps, site.boats), own = [0, 1].map(i => makeSled(i, { human: i, name: `P${i}`, parked: true, score: 100 * (i + 1), balls: 1 }));
  sim.startRide([...own]); sim.solids.push(...ice.solids, ...site.solids, ...fleet.solids); ice.sync();
  const go = (i: number, input: Partial<Input>, seconds: number) => { for (let k = Math.round(seconds / DT); k > 0; k--) { ice.sync(); sim.step([0, 1].map(n => n === i ? { ...idle(), ...input } : null)); } };
  const live = (seconds: number) => { for (let t = 0; t < seconds; t += 0.1) for (const c of camps) c.camp.update(t, 0.1, [], 0); ice.sync(); };
  return { sim, camps, site, ice, fleet, own, go, live, of: (kind: Vehicle["kind"]) => fleet.all.filter(v => v.kind === kind) };
}
const anywhere = () => true;

test("every camp sled and every dock boat is there to take, on the ice, in its own colours, and nothing else", () => {
  for (const l of LEVELS.filter(q => q.survey === level.survey)) {
    const { fleet, camps, site, of } = lake(l === level ? w : buildWorld(raw, l));
    expect(of("snowmobile").length).toBe(camps.reduce((k, c) => k + c.camp.sleds.length, 0)); expect(of("iceboat").length).toBe((l.docks?.length ?? 0) * 4); expect(fleet.all.length).toBeGreaterThan(3);
    for (const v of fleet.all) { const s = v.sled; expect(kindAt(w, s.x, s.z)).toBe(ICE); expect([s.parked, s.human, v.driver, v.taken]).toEqual([true, -1, null, false]); expect(fleet.near(s.x, s.y, s.z)?.v).toBe(v); }
    let k = 0; for (const c of camps) for (const p of c.camp.sleds) {
      const { sled, trim } = of("snowmobile")[k++], [x, z] = c.toWorld(p.x, p.z), [nx, nz] = c.toWorld(p.x + Math.sin(p.yaw), p.z + Math.cos(p.yaw));
      expect(Math.hypot(sled.x - x, sled.z - z)).toBeLessThan(1e-6); expect([sled.color, trim]).toEqual([p.hull, p.accent]);
      expect(Math.sin(sled.yaw)).toBeCloseTo(nx - x, 5); expect(-Math.cos(sled.yaw)).toBeCloseTo(nz - z, 5);
    }
    of("iceboat").forEach((v, i) => { const b = site.boats[i], c = new Box3().setFromObject(b.mesh).getCenter(new Vector3()); expect(Math.hypot(v.sled.x - c.x, v.sled.z - c.z)).toBeLessThan(0.3); expect([v.sled.color, v.trim]).toEqual([b.hull, b.trim]); expect(-Math.cos(v.sled.yaw)).toBeCloseTo(1); });
  }
});
test("taking a camp sled removes its near shape, its far shape and its circle, and it never grows back", () => {
  const { fleet, camps, of, own, live, ice } = lake(), c = camps.find(q => q.camp.sleds.length)!, v = of("snowmobile")[0], p = c.camp.sleds[0], far = c.camp.group.getObjectByName("far")!, hit = c.camp.colliders.findIndex(q => q.x === p.x && q.z === p.z);
  const near = () => { const mesh = c.camp.group.getObjectByName("solid") as Mesh & { skeleton: { boneMatrices: Float32Array } }, m = mesh.skeleton.boneMatrices; let n = 0; for (let k = 0; k < m.length; k += 16) if (Math.hypot(m[k + 12] - p.x, m[k + 14] - p.z) < 1e-4 && Math.abs(m[k]) + Math.abs(m[k + 2]) > 0.1) n++; return n; }, farShown = () => far.children.filter(o => o.visible).length;
  live(0.1); const all = farShown(); expect(near()).toBe(1); expect(ice.solids.some(s => Math.hypot(s.x - v.sled.x, s.z - v.sled.z) < 0.01 && s.r === 2)).toBe(true);
  expect(fleet.board(v, 0, own[0])).toBe(true);
  for (const seconds of [0.1, 40]) { live(seconds); expect(near()).toBe(0); expect(farShown()).toBe(all - 1); expect(c.camp.colliders[hit].r).toBe(0); expect(c.camp.smash(hit)).toEqual([]); expect(ice.solids.some(s => Math.hypot(s.x - v.sled.x, s.z - v.sled.z) < 0.01 && s.r > 0)).toBe(false); }
});
test("a sled that lies in bricks cannot be taken until it stands again", () => {
  const { fleet, camps, of, own, live } = lake(), c = camps.find(q => q.camp.sleds.length)!, p = c.camp.sleds[0], v = of("snowmobile")[0];
  c.camp.smash(c.camp.colliders.findIndex(q => q.x === p.x && q.z === p.z)); expect(fleet.near(v.sled.x, v.sled.y, v.sled.z)).toBeNull(); expect(fleet.board(v, 0, own[0])).toBe(false); expect(v.taken).toBe(false);
  live(14); expect(fleet.board(v, 0, own[0])).toBe(true);
});
test.each(["snowmobile", "iceboat"] as const)("%s: one driver, off and on again by the other one, and score and snowballs stay with the people", kind => {
  const { sim, fleet, own, go, of } = lake(), v = of(kind)[0], s = v.sled, from = { x: s.x, z: s.z };
  expect(fleet.board(v, 0, own[0])).toBe(true); expect(fleet.board(v, 1, own[1])).toBe(false); expect(fleet.board(of(kind)[1], 0, own[0])).toBe(false); expect(fleet.near(s.x, s.y, s.z)).toBeNull();
  expect([v.driver, s.human, s.parked, s.score, s.balls, s.name]).toEqual([0, 0, false, 100, 1, "P0"]); expect(sim.sleds.filter(q => q === s).length).toBe(1);
  go(0, { throttle: 1 }, 3); expect(Math.hypot(s.x - from.x, s.z - from.z)).toBeGreaterThan(10); expect([own[0].parked, own[0].x]).toEqual([true, 0]); go(0, { brake: 1 }, 0.5); while (speedOf(s) > 0.5) go(0, { brake: s.vx * Math.sin(s.yaw) - s.vz * Math.cos(s.yaw) > 0 ? 1 : 0 }, 0.05);
  s.score += 40; s.balls = 2; const at = { x: s.x, z: s.z, yaw: s.yaw };
  expect(fleet.leave(v, own[0], () => false)).toBeNull(); expect([v.driver, s.parked]).toEqual([0, false]);
  const spot = fleet.leave(v, own[0], anywhere)!; expect([v.driver, s.human, s.parked, own[0].score, own[0].balls, sim.sleds.includes(s)]).toEqual([null, -1, true, 140, 2, false]);
  for (const c of v.solids) { expect(c.r).toBeGreaterThan(1); expect(Math.hypot(c.x - s.x, c.z - s.z)).toBeLessThan(2); expect(sim.solids).toContain(c); expect(Math.hypot(c.x - spot.x, c.z - spot.z)).toBeGreaterThan(c.r + 0.5); }
  go(0, { throttle: 1, boost: true }, 2); expect({ x: s.x, z: s.z, yaw: s.yaw }).toEqual(at); expect(fleet.near(spot.x, height(w, spot.x, spot.z), spot.z)?.v).toBe(v);
  expect(fleet.board(v, 1, own[1])).toBe(true); expect([s.human, s.score, s.name]).toEqual([1, 200, "P1"]); go(1, { throttle: 1 }, 1); expect(speedOf(s)).toBeGreaterThan(3); expect(own[0].score).toBe(140);
});
test.each(["board", "leave"] as const)("a thrown snowball credits its rider even if they %s before impact", change => {
  const { sim, fleet, own, of, go } = lake(), boat = of("iceboat")[0], { x, z } = boat.home;
  const [me, target] = own;
  sim.put(target, x, z + 68, 0);
  target.parked = false;
  target.safe = 0;
  target.snowed = -9;
  if (change === "leave") expect(fleet.board(boat, 0, me)).toBe(true);
  else { sim.put(me, x, z + 13, Math.PI); me.parked = false; }
  sim.toss(change === "leave" ? boat.sled : me);
  go(0, {}, 0.15);
  if (change === "leave") expect(fleet.leave(boat, me, anywhere)).not.toBeNull();
  else { me.parked = true; expect(fleet.board(boat, 0, me)).toBe(true); }
  go(0, {}, 1.6);
  expect(target.score).toBe(100);
  expect((change === "leave" ? me : boat.sled).score).toBe(350);
});
test("you can get out at the dock again, onto the open ice, and a reset brings the boat back to its slip", () => {
  const { sim, fleet, own, of, site, go } = lake();
  for (const v of of("iceboat")) {
    fleet.board(v, 0, own[0]); const spot = fleet.leave(v, own[0], (x, z) => !sim.solids.some(c => !c.soft && c.r > 0 && Math.hypot(c.x - x, c.z - z) < c.r + 1)); expect(spot).not.toBeNull(); expect(kindAt(w, spot!.x, spot!.z)).toBe(ICE);
    fleet.board(v, 0, own[0]); go(0, { throttle: 1, steer: 0.2 }, 4); expect(Math.hypot(v.sled.x - v.home.x, v.sled.z - v.home.z)).toBeGreaterThan(15); fleet.berth(v); expect([v.sled.x, v.sled.z, speedOf(v.sled), v.driver]).toEqual([v.home.x, v.home.z, 0, 0]); fleet.release(v, own[0]);
  }
  expect(site.boats.every(b => !b.mesh.visible)).toBe(true);
});
test("the snowmobile is slower than a race sled and stops, the iceboat ends up faster on ice, slides on and on, and is no good on snow", () => {
  const run = (craft: Vehicle["kind"] | undefined, x: number, z: number, input: Partial<Input>, seconds: number, v = 0, charge = 0) => { const sim = new Sim(w), s = makeSled(0, { human: 0, craft, model: "Drifter", charge }); sim.solids = []; sim.startRide([s]); sim.put(s, x, z, 0); s.vz = -v; let top = 0; for (let k = 0; k < seconds / DT; k++) { s.x = x; s.z = z; sim.step([{ ...idle(), ...input }]); top = Math.max(top, speedOf(s)); } return { top, end: speedOf(s), slide: Math.abs(wrapAngle(Math.atan2(s.vx, -s.vz) - s.yaw)) }; };
  const ice = [-650, 0] as const, snow = [-300, -400] as const; expect(kindAt(w, ...ice)).toBe(ICE); expect(kindAt(w, ...snow)).not.toBe(ICE); const full = (c?: Vehicle["kind"], at: readonly [number, number] = ice, t = 40) => run(c, ...at, { throttle: 1 }, t).top;
  expect(full("snowmobile")).toBeLessThan(full() * 0.85); expect(full("iceboat")).toBeGreaterThan(full() * 1.08); expect(full("iceboat", ice, 2)).toBeLessThan(full("snowmobile", ice, 2)); expect(full("iceboat", snow)).toBeLessThan(14); expect(full("snowmobile", snow)).toBeGreaterThan(25);
  const coast = (c: Vehicle["kind"]) => run(c, ...ice, {}, 4, 30).end; expect(coast("iceboat")).toBeGreaterThan(22); expect(coast("snowmobile")).toBeLessThan(10); expect(run("iceboat", ...ice, { brake: 1 }, 0.7, 30).end).toBeLessThan(5);
  const bend = (c: Vehicle["kind"]) => run(c, ...ice, { throttle: 1, steer: 1 }, 1.2, 30).slide; expect(bend("iceboat")).toBeGreaterThan(bend("snowmobile") * 1.3);
  const boost = (c: Vehicle["kind"], on: boolean) => run(c, ...ice, { throttle: 1, boost: on }, 2, 0, 1).top;
  for (const c of ["snowmobile", "iceboat"] as const) expect(boost(c, true)).toBeGreaterThan(boost(c, false) * 1.2);
});
test("a new game puts back every vehicle, all camp damage and all lines, near and far, even with a camp out of sight", () => {
  const { fleet, camps, own, live, go, site, ice, sim } = lake(), fresh = JSON.stringify(ice.solids), slips = JSON.stringify(site.solids), poses = JSON.stringify(fleet.all.map(v => [v.sled.x, v.sled.y, v.sled.z, v.sled.yaw, v.sled.color]));
  live(0.1); const bones = camps.map(c => (c.camp.group.getObjectByName("solid") as Mesh & { skeleton: { boneMatrices: Float32Array } }).skeleton.boneMatrices), gone = () => bones.reduce((n, m) => { for (let k = 0; k < m.length; k += 16) if (!m[k + 5]) n++; return n; }, 0), hidden = gone();
  for (const v of fleet.all) { fleet.board(v, 0, own[0]); go(0, { throttle: 1 }, 1.5); fleet.release(v, own[0]); }
  for (const c of camps) { c.camp.detail(1000); c.camp.colliders.forEach((_, k) => c.camp.smash(k)); c.camp.holes.forEach((_, k) => c.camp.cast(k, 0)); } live(1); expect(camps.flatMap(c => c.camp.colliders).every(c => c.r === 0)).toBe(true); expect(camps[0].camp.cast(0, 0)).toBeNull();
  for (const c of camps) c.camp.reset(); fleet.reset(); ice.sync();
  expect(JSON.stringify(ice.solids)).toBe(fresh); expect(JSON.stringify(site.solids)).toBe(slips); expect(JSON.stringify(fleet.all.map(v => [v.sled.x, v.sled.y, v.sled.z, v.sled.yaw, v.sled.color]))).toBe(poses);
  expect(fleet.all.every(v => v.driver === null && !v.taken && v.sled.parked && v.sled.human < 0 && !sim.sleds.includes(v.sled))).toBe(true); expect(site.boats.every(b => b.mesh.visible)).toBe(true); expect(fleet.solids.every(c => c.r < 0)).toBe(true);
  for (const c of camps) { expect(c.camp.group.getObjectByName("far")!.children.every(o => o.visible)).toBe(true); c.camp.detail(10); } live(0.1); expect(Math.abs(gone() - hidden)).toBeLessThanOrEqual(6); expect(camps[0].camp.cast(0, 0)).not.toBeNull();
});
test.each(["snowmobile", "iceboat"] as const)("%s: somebody sits in it, on the seat, with the runners on the ice and the right colours", kind => {
  const v = lake().of(kind)[0], rig = new Rig(v.sled, kit, w, STARTERS[0].look, v.trim); rig.sync(1, 0, 0); rig.group.updateMatrixWorld(true);
  const body = rig.rider.parent!.children[0] as Mesh, size = new Box3().setFromObject(body), rider = new Box3().setFromObject(rig.rider), d = size.getSize(new Vector3()), c = body.geometry.attributes.color, seen = new Set<string>(); for (let k = 0; k < c.count; k++) seen.add([c.getX(k), c.getY(k), c.getZ(k)].map(q => q.toFixed(3)).join());
  expect(Math.abs(size.min.y - v.sled.y)).toBeLessThan(0.1); expect(rider.min.y).toBeGreaterThan(size.min.y + 0.3); expect(rider.max.y).toBeGreaterThan(size.min.y + 2.4); expect(size.containsPoint(rider.getCenter(new Vector3()).setY(size.min.y + 0.5))).toBe(true); expect(seen.size).toBeGreaterThan(3);
  if (kind === "iceboat") { expect(Math.max(d.x, d.z)).toBeGreaterThan(7); expect(Math.min(d.x, d.z)).toBeGreaterThan(4); } rig.dispose();
});
