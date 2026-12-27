import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { DepthTexture, type Mesh, PerspectiveCamera, type ShaderMaterial, Vector3 } from "three";
import { Kit } from "../src/kit";
import { CONE } from "../src/sonic";
import { VALLEY } from "../src/valley";
import { realistic } from "../src/real";
import { Chase, Rig } from "../src/rig";
import { type SledId, SLEDS, STARTERS } from "../src/rider";
import { DT, idle, type Input, makeSled, MPH, REARM, Sim, type Sled, SONIC, speedOf } from "../src/sim";
import { buildWorld, edge, height } from "../src/world";

const read = async (name: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../${name}.bin`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const valley = buildWorld(await read("assets/valley"), VALLEY), LANE = [-422.61, -2248.348, 2.02458] as const, models = Object.keys(SLEDS) as SledId[];

function lake(o: Partial<Sled> = {}, w = valley) {
  const sim = new Sim(w), s = makeSled(0, { human: 0, tuned: true, ...o }), other = makeSled(1, { human: 1 }), booms: number[] = [], speeds: number[] = [];
  sim.startRide([s, other]); sim.put(s, ...LANE); sim.put(other, LANE[0] + 14, LANE[1] + 28, LANE[2]);
  const go = (seconds: number, i: Partial<Input> = {}, until = () => false) => { let k = 0; for (; k < Math.round(seconds / DT) && !until(); k++) { sim.step([{ ...idle(), throttle: 1, ...i }, { ...idle(), throttle: 1 }]); speeds.push(speedOf(s)); for (const e of sim.events.splice(0)) if (e.name === "sonic") booms.push(e.sled.id); } return k * DT; };
  return { sim, s, other, booms, speeds, go };
}
const mph = (s: Sled) => speedOf(s) * MPH, full = (s: Sled) => () => mph(s) >= 499.99;

test.each(models)("tuned %s: gas alone ramps to exactly 500 mph on the open lake, and never past it", model => {
  const { s, other, booms, speeds, go } = lake({ model }), took = go(20, {}, full(s));
  expect(took).toBeGreaterThan(8); expect(took).toBeLessThan(11); expect(mph(s)).toBeCloseTo(500, 2); expect(booms).toEqual([0]); expect(s.sonic).toBe(true);
  go(2); expect(mph(s)).toBeCloseTo(500, 2); expect(booms).toEqual([0]); expect(Math.max(...speeds)).toBeLessThanOrEqual(SONIC + 1e-9);
  expect(Math.max(...speeds.map((v, i) => Math.abs(v - (speeds[i - 1] ?? 0)))) * MPH).toBeLessThan(3); expect([s.dead, s.damage, s.buried]).toEqual([0, 0, false]);
  expect(mph(other)).toBeLessThan(170); expect(other.sonic).toBe(false);
});

test("the realistic lake has room for it too", async () => {
  const level = realistic("circuit"), { s, booms, go } = lake({}, buildWorld(await read("src/real"), level)), took = go(20, {}, full(s));
  expect(took).toBeGreaterThan(8); expect(took).toBeLessThan(11); expect(booms).toEqual([0]);
});

test("from 500 the brakes stop it in under six seconds, and the shockwave is ready again only under 450", () => {
  const { s, booms, go } = lake(); go(20, {}, full(s));
  go(5, { throttle: 0, brake: 1 }, () => mph(s) < 452); expect(s.sonic).toBe(true); go(20, {}, full(s)); expect(booms).toEqual([0]);
  go(0.9, { throttle: 0, brake: 1 }); expect(mph(s)).toBeLessThan(449); expect(s.sonic).toBe(false);
  go(20, {}, full(s)); expect(booms).toEqual([0, 0]);
  expect(go(9, { throttle: 0, brake: 1 }, () => speedOf(s) < 0.5)).toBeLessThan(6); expect(booms.length).toBe(2);
});

test("slip, a shove, boost and a downhill never get past 500", () => {
  const { sim, s, booms, speeds, go } = lake(); go(20, {}, full(s));
  go(2, { steer: 1, drift: true }); go(1, { steer: -1, drift: true }); s.vx *= 1.4; s.vz *= 1.4; go(DT); s.charge = 1; go(3, { boost: true }); s.pad = 1; go(1);
  expect(Math.max(...speeds)).toBeLessThanOrEqual(SONIC + 1e-9); expect(booms.length).toBeLessThanOrEqual(2);
  s.y += 4; s.vy = -20; go(0.5); expect(speedOf(s)).toBeLessThanOrEqual(SONIC + 1e-9); expect(sim.souped(s)).toBe(true);
});

test("the bars still work at 500: a smooth, wide turn that keeps its speed and its direction", () => {
  const { s, go } = lake(); go(20, {}, full(s)); const yaw = s.yaw; go(1, { steer: 1 });
  expect(s.yaw - yaw).toBeGreaterThan(0.15); expect(s.yaw - yaw).toBeLessThan(0.6); expect(mph(s)).toBeGreaterThan(450);
  const at = s.yaw; go(1.5); const settled = s.yaw; go(0.5); expect(Math.abs(s.yaw - settled)).toBeLessThan(1e-3); expect(Math.abs(s.yaw - at)).toBeLessThan(0.1);
});

test("hot chocolate doubles an ordinary sled, gets a tuned one there faster, and wears off gently", () => {
  const top = (o: Partial<Sled>) => { const l = lake(o); l.go(14); return { ...l, v: speedOf(l.s) }; }, plain = top({ tuned: false }), hot = top({ tuned: false, drink: 90 });
  expect(hot.v / plain.v).toBeGreaterThan(1.97); expect(hot.v / plain.v).toBeLessThan(2.04); expect([...plain.booms, ...hot.booms]).toEqual([]);
  hot.s.drink = 0.5; hot.speeds.length = 0; hot.go(8); expect(speedOf(hot.s) / plain.v).toBeLessThan(1.05);
  expect(Math.max(...hot.speeds.map((v, i) => (hot.speeds[i - 1] ?? v) - v)) / DT).toBeLessThan(25);
  const a = lake(), b = lake({ drink: 90 }), slow = a.go(20, {}, full(a.s)), fast = b.go(20, {}, full(b.s)); expect(fast).toBeLessThan(slow - 1); expect(mph(b.s)).toBeCloseTo(500, 2); expect(b.booms).toEqual([0]);
  b.s.drink = 0; b.go(3); expect(mph(b.s)).toBeCloseTo(500, 2);
});

test("only your own snowmobile in a free ride is souped up", () => {
  const reach = (change: (l: ReturnType<typeof lake>) => void) => { const l = lake({ drink: 90 }); change(l); l.go(13); expect(l.booms).toEqual([]); expect(l.s.sonic).toBe(false); expect(l.s.kick).toBe(0); return mph(l.s); };
  const base = (() => { const l = lake({ tuned: false }); l.go(13); return mph(l.s); })();
  expect(reach(l => { l.sim.wheelies = false; })).toBeCloseTo(base, 3);
  expect(reach(l => { l.sim.mode = "race"; })).toBeLessThan(base * 1.1);
  expect(reach(l => { l.s.craft = "snowmobile"; })).toBeLessThan(base);
  expect(reach(l => { l.s.human = -1; })).toBeLessThan(base * 1.6);
});

test("a wreck, parking or a fresh start ends the shockwave but keeps the engine", () => {
  const ends: ((sim: Sim, s: Sled) => void)[] = [(_, s) => { s.dead = 1; }, (_, s) => { s.parked = true; }, (_, s) => { s.buried = s.parked = true; }, (sim, s) => sim.put(s, ...LANE)];
  for (const end of ends) { const { sim, s, go } = lake(); go(20, {}, full(s)); end(sim, s); go(DT); expect(s.sonic).toBe(false); expect(s.tuned).toBe(true); }
});

test("a snowball still slows a tuned sled, and letting go of the gas coasts down", () => {
  const { sim, s, go } = lake(); go(20, {}, full(s)); s.snowed = 1.5; go(1); expect(mph(s)).toBeLessThan(400);
  s.snowed = 0; go(20, {}, full(s)); go(2, { throttle: 0 }); expect(mph(s)).toBeLessThan(490); expect(speedOf(s)).toBeGreaterThan(REARM * 0.9); expect(sim.sleds.length).toBe(2);
});

test("the rider folds down behind the bars with hands and feet in place, inside a cone and one ring that go when the sled stops", async () => {
  const { s, go } = lake(), look = STARTERS[0].look, rig = new Rig(s, new Kit(await read("assets/cabin")), valley, look, 0xffffff, false, new DepthTexture(4, 4)), shock = rig.shock!, rider = rig.rider as Mesh, [bell, hoop] = [shock.group.children[2], shock.group.children[1]];
  const from = rider.geometry.attributes.position, to = rider.geometry.morphAttributes.position![0]; let top = [-9, -9], front = 9;
  for (let i = 0; i < from.count; i++) { const [y, z] = [from.getY(i), from.getZ(i)]; top = [Math.max(top[0], y), Math.max(top[1], to.getY(i))]; if (y > 2.4) front = Math.min(front, to.getZ(i) - z); if (y < 0.98 || (z < -1.1 && y < 2.2)) expect(Math.hypot(to.getY(i) - y, to.getZ(i) - z)).toBeLessThan(1e-5); }
  expect(top[1]).toBeLessThan(top[0] - 0.3); expect(front).toBeLessThan(-0.6);
  const frame = (seconds: number, i: Partial<Input> = {}) => { for (let k = 0; k < seconds * 60; k++) { rig.keep(); go(DT * 2, i); rig.sync(1, 1 / 60, s.x); } };
  frame(1); expect([shock.power < 0.01, bell.visible, hoop.visible, rider.morphTargetInfluences![0] < 0.01]).toEqual([true, false, false, true]);
  while (!s.sonic) frame(1 / 60); expect(hoop.visible).toBe(true); frame(0.5); const wide = hoop.scale.x; expect(wide).toBeGreaterThan(8); expect(bell.visible).toBe(true);
  frame(1.5); expect(hoop.visible).toBe(false); expect(shock.power).toBeGreaterThan(0.95); expect(rider.morphTargetInfluences![0]).toBeGreaterThan(0.95);
  const cam = new PerspectiveCamera(), chase = new Chase(cam, valley), at = new Vector3(), seen: number[] = []; for (let k = 0; k < 240; k++) { chase.update(at.set(s.x, s.y, s.z), s.yaw, s, 1 / 60, 1.8, false, k / 60, 0); if (k > 60) seen.push(cam.position.distanceTo(at)); }
  expect(Math.min(...seen)).toBeGreaterThan(CONE.tail * 2); expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(0.05);
  s.parked = true; rig.sync(1, 1 / 60, 0); expect([shock.power, bell.visible, hoop.visible]).toEqual([0, false, false]);
  let gone = 0; for (const m of [bell, hoop]) ((m as Mesh).material as ShaderMaterial).addEventListener("dispose", () => gone++); rig.dispose(); expect(gone).toBe(2);
  expect(new Rig(makeSled(3), new Kit(await read("assets/cabin")), valley, look, 0xffffff, false, new DepthTexture(4, 4)).shock).toBeNull();
});

test("a tuned sled never slips through a post between steps, even at 500 mph", () => {
  const { sim, s, go } = lake(), dx = Math.sin(s.yaw), dz = -Math.cos(s.yaw);
  for (const phase of [0, .25, .5, .75]) {
    sim.put(s, ...LANE);
    s.vx = SONIC * dx; s.vz = SONIC * dz; s.safe = 0;
    const distance = 50 + phase * DT * SONIC;
    sim.solids.push({ x: s.x + dx * distance, z: s.z + dz * distance, r: .3 });
    go(.4); expect(s.dead).toBeGreaterThan(0); expect(s.sonic).toBe(false);
    sim.solids.pop();
  }
});

test("oncoming sleds at 500 mph collide only inside the width of the runners", () => {
  const { sim, s, other } = lake(), dx = Math.sin(s.yaw), dz = -Math.cos(s.yaw);
  for (const gap of [0, 1, 3.2]) for (let i = 0; i < 10; i++) {
    const dist = 70 + i / 10 * 2 * DT * SONIC;
    sim.put(s, ...LANE);
    sim.put(other, s.x + dx * dist + dz * gap, s.z + dz * dist - dx * gap, s.yaw + Math.PI);
    for (const rider of [s, other]) {
      rider.safe = 0; rider.tuned = true;
      rider.vx = Math.sin(rider.yaw) * SONIC; rider.vz = -Math.cos(rider.yaw) * SONIC;
    }
    const gas = { ...idle(), throttle: 1 };
    for (let k = 0; k < 28; k++) sim.step([gas, gas]);
    expect(Number(s.dead > 0) + Number(other.dead > 0)).toBe(gap < 3 ? 1 : 0);
  }
});

const air = (s: Sled) => s.flight!.v * MPH, whole = (s: Sled) => Math.hypot(s.vx, s.vy, s.vz), fast = (s: Sled) => () => air(s) >= 499.99;

test.each(models)("tuned %s: in the air the throttle alone builds up to exactly 500 mph and holds it", model => {
  const run = (boost: boolean) => { const l = lake({ model }), { sim, s, go } = l; let jump = 0, was = 26; sim.wings(s); const took = go(20, { boost }, () => { jump = Math.max(jump, s.flight!.v - was); was = s.flight!.v; return fast(s)(); }); return { ...l, took, jump }; };
  const gas = run(false), { s, booms, go } = gas; expect(gas.took).toBeGreaterThan(6); expect(gas.took).toBeLessThan(12); expect(gas.jump * MPH).toBeLessThan(3);
  go(3); expect(air(s)).toBeCloseTo(500, 6); expect(Math.round(air(s))).toBe(500); expect(booms).toEqual([0]); expect(s.sonic).toBe(true); expect(s.dead).toBe(0);
  const boost = run(true); expect(boost.took).toBeLessThan(gas.took); expect(boost.booms).toEqual([0]);
});

test("a boosted climb, dive, roll or loop never gets past 500", () => {
  const { sim, s, booms, go } = lake(); let most = 0; const watch = () => { most = Math.max(most, whole(s), s.flight?.v ?? 0); return false; };
  sim.wings(s); go(20, { boost: true }, fast(s)); go(1.2, { boost: true, ahead: 0.8 }, watch); expect(s.y - height(valley, s.x, s.z)).toBeGreaterThan(130); expect(air(s)).toBeCloseTo(500, 2);
  go(0.7, { boost: true, ahead: -1 }, watch); go(0.6, { boost: true }, watch); go(0.05, { boost: true, drift: true, steer: 1 }, watch); go(1, { boost: true }, watch); go(0.05, { boost: true, drift: true, ahead: 1 }, watch); go(2, { boost: true }, watch);
  expect(s.flight!.done).toEqual(["roll", "loop"]); expect(most).toBeLessThanOrEqual(SONIC + 1e-9); expect(booms).toEqual([0]);
});

test("taking off at 500 keeps the speed and the shockwave without a second boom, and under 450 it is ready again", () => {
  const { sim, s, booms, go } = lake(); go(20, {}, full(s)); sim.wings(s); go(DT); expect(air(s)).toBeCloseTo(500, 2); go(1.5); expect(air(s)).toBeCloseTo(500, 2); expect(s.sonic).toBe(true); expect(booms).toEqual([0]);
  let drop = 0, was = s.flight!.v; go(0.3, { throttle: 0 }, () => { drop = Math.max(drop, was - s.flight!.v); was = s.flight!.v; return false; }); const coast = air(s); expect(coast).toBeLessThan(480); expect(coast).toBeGreaterThan(450); expect(drop * MPH).toBeLessThan(1.5); expect(s.sonic).toBe(true);
  go(20, {}, fast(s)); expect(booms).toEqual([0]); go(0.3, { throttle: 0, brake: 1 }); expect(air(s)).toBeLessThan(coast - 5); go(1, { throttle: 1, brake: 1 }); expect(air(s)).toBeLessThan(449); expect(s.sonic).toBe(false);
  go(20, {}, fast(s)); expect(booms).toEqual([0, 0]);
  sim.wings(s); go(12, { throttle: 0 }, () => !s.flight); expect([s.flight, s.grounded, s.dead, s.buried, s.sonic]).toEqual([null, true, 0, false, false]); expect(booms).toEqual([0, 0]); expect(s.tuned).toBe(true);
});

test("without throttle a tuned sled bleeds off its speed, loses lift and glides down like any other", () => {
  const { sim, s, go } = lake(); sim.wings(s); go(20, {}, fast(s)); go(6, { throttle: 0 }); expect(air(s)).toBeLessThan(150); go(6, { throttle: 0 }); expect(s.flight!.hold).toBeLessThan(0.9); expect(s.vy).toBeLessThan(-2);
  go(3); expect(s.flight!.hold).toBeGreaterThan(0.95); expect(s.vy).toBeGreaterThan(-1);
});

test("everybody else flies the stock engine", () => {
  const fly = (change: (l: ReturnType<typeof lake>) => void, boost = false) => { const l = lake(); change(l); l.sim.wings(l.s); l.go(12, { boost }); expect(l.booms).toEqual([]); expect(l.s.sonic).toBe(false); return air(l.s); };
  for (const boost of [false, true]) {
    const stock = fly(l => { l.s.tuned = false; }, boost); expect(stock).toBeGreaterThan(boost ? 215 : 140); expect(stock).toBeLessThan(boost ? 220 : 144);
    expect(fly(l => { l.s.tuned = false; l.s.drink = 90; }, boost)).toBe(stock); expect(fly(l => { l.sim.wheelies = false; }, boost)).toBe(stock); expect(fly(l => { l.s.craft = "snowmobile"; }, boost)).toBe(stock);
  }
  const { sim, s, go } = lake(); sim.wings(s); sim.mode = "race"; go(8); expect(air(s)).toBeLessThan(144);
  const ai = lake(); ai.s.human = -1; ai.sim.wings(ai.s); expect(ai.s.flight).toBeNull();
});

test("at 500 mph the edge of the map turns it home before it runs out of sky", () => {
  for (const yaw of [0, 1.6, 3.2, 4.8]) { const { sim, s, go } = lake(); valley.trees.gone.fill(1e9); sim.wings(s); go(1); s.yaw = yaw; s.flight!.v = SONIC; let far = -1e9, near = 0; go(40, {}, () => { const { past } = edge(valley, s.x, s.z); far = Math.max(far, past); if (far > -100) near = Math.min(near, past); return !s.flight || near < -400; }); expect(s.flight).not.toBeNull(); expect(far).toBeLessThan(0); expect(near).toBeLessThan(-400); expect(air(s)).toBeCloseTo(500, 2); valley.trees.gone.fill(0); }
});

test("a post and a tree end the flight at 500 mph too, wherever between two steps they stand", () => {
  for (const tree of [false, true]) for (let i = 0; i < 8; i++) {
    const { sim, s, go } = lake(); sim.wings(s); go(1.6); const fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw), ahead = 60 + (i / 8) * DT * SONIC; s.flight!.v = SONIC; s.flight!.pitch = s.flight!.turn = 0; s.safe = 0;
    const x = s.x + fx * ahead, z = s.z + fz * ahead, t = valley.trees; if (!tree) sim.solids.push({ x: x - fz * 0.5, z: z + fx * 0.5, r: 0.3, top: s.y + 40 });
    else { const k = t.size.findIndex((size, q) => size > 0.9 && t.kind[q] === 0); s.x = t.x[k] - fx * ahead; s.z = t.z[k] - fz * ahead; s.y = t.y[k] + 6 * t.size[k]; t.gone.fill(1e9); t.gone[k] = 0; }
    go(0.4); expect(s.dead, `${tree} ${i}`).toBeGreaterThan(0); expect(s.sonic).toBe(false); t.gone.fill(0);
  }
});

test("in the air the cone sits round the sled and points where it flies, and the rider tucks in", async () => {
  const { sim, s, booms, go } = lake(), rig = new Rig(s, new Kit(await read("assets/cabin")), valley, STARTERS[0].look, 0xffffff, false, new DepthTexture(4, 4)), shock = rig.shock!, [bell, hoop] = [shock.group.children[2], shock.group.children[1]];
  const frame = (seconds: number, i: Partial<Input> = {}) => { for (let k = 0; k < seconds * 60; k++) { rig.keep(); go(DT * 2, i); rig.sync(1, 1 / 60, s.x); } };
  sim.wings(s); frame(1); expect([bell.visible, hoop.visible]).toEqual([false, false]); while (!s.sonic) frame(1 / 60); expect(hoop.visible).toBe(true); frame(2); expect(hoop.visible).toBe(false); expect(shock.power).toBeGreaterThan(0.95); expect((rig.rider as Mesh).morphTargetInfluences![0]).toBeGreaterThan(0.95);
  const nose = new Vector3(), way = new Vector3(), middle = new Vector3(), aligned = () => { rig.group.updateMatrixWorld(true); shock.group.updateMatrixWorld(true); nose.set(0, 0, -1).transformDirection(shock.group.matrixWorld); expect(nose.dot(way.set(s.vx, s.vy, s.vz).normalize())).toBeGreaterThan(0.99); expect(bell.getWorldPosition(middle).distanceTo(way.set(s.x, s.y + 1.3, s.z))).toBeLessThan(0.15); };
  aligned(); frame(0.8, { ahead: 1 }); expect(s.pitch).toBeGreaterThan(0.7); aligned(); frame(0.6, { ahead: -1 }); expect(s.pitch).toBeLessThan(-0.5); aligned(); frame(0.5, { ahead: 0.6, steer: 1 }); aligned(); expect(booms).toEqual([0]);
  frame(1.5, { throttle: 0, brake: 1 }); expect(shock.power).toBeLessThan(0.3); rig.dispose();
});
