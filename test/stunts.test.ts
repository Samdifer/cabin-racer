import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Raycaster, Vector3 } from "three";
import { Calves } from "../src/extras";
import { placeCamps } from "../src/camps";
import { tierOf } from "../src/difficulty";
import { levelOf, MAPS } from "../src/valley";
import { scatterSets, trail } from "../src/props";
import { dress, WARN } from "../src/dress";
import { Chase, Sky } from "../src/rig";
import { DT, idle, makeSled, MPH, Sim, speedOf } from "../src/sim";
import { arch, BENDS, GAPS, GLASS, isStunt, STUNTS } from "../src/stunts";
import { nearest, STEP } from "../src/track";
import { restore } from "../src/ui";
import { buildWorld, height, ICE, indoors, kindAt, onRoof, type World } from "../src/world";

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/valley.bin`).arrayBuffer())), raw = g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer;
const [lake, iceway, canyon] = STUNTS.map(l => buildWorld(raw, l)), worlds = [lake, iceway, canyon];
const FAIR = (d: number, side: number) => arch(GLASS, side) + d;
function race(w: World, fast: boolean, tier: number, laps = 1) {
  const sim = new Sim(w); sim.fast = fast; sim.tier = tierOf(tier);
  const people = [0, 1].map(i => makeSled(i, { human: i, tuned: fast, lane: i ? 3 : -3 })), rivals = [2, 3].map(i => makeSled(i, { skill: sim.tier.skill, lane: (i - 2.5) * 6 }));
  sim.startRace([...rivals, ...people], laps); sim.phase = "run"; sim.count = 0;
  return { sim, people, all: [...rivals, ...people] };
}
test("the three courses join the seven maps in Fantasy Valley, and a damaged save still opens", () => {
  expect(MAPS).toHaveLength(10); expect(new Set(MAPS.map(l => l.id)).size).toBe(10);
  for (const l of STUNTS) { expect(l.survey).toBe("valley"); expect(l.route).toBeUndefined(); expect(l.outpost).toBeUndefined(); expect(levelOf(l.id)).toBe(l); expect(restore({ settings: { toured: true, track: l.id } }).settings.track).toBe(l.id); }
  expect(MAPS.filter(l => !isStunt(l.id))).toHaveLength(7);
  for (const track of [null, 7, {}, "nowhere"]) expect(MAPS.some(l => l.id === levelOf(restore({ settings: { toured: true, track } }).settings.track).id)).toBe(true);
  expect([lake, iceway, canyon].map(w => Math.round(w.track.length))).toEqual([8944, 6083, 9904]);
});

test("all three courses load their collectibles without houses on the route", () => {
  for (const w of worlds) {
    const camps = placeCamps(w);
    const calves = new Calves(w, camps[1] ?? camps[0]);
    expect(calves.spots.every(p => [p.x, p.y, p.z].every(Number.isFinite))).toBe(true);
  }
});

test("every course keeps camps, and none stands on the trail", () => {
  for (const w of worlds) { const camps = placeCamps(w); expect(camps.length).toBeGreaterThan(0); for (const c of camps) for (let i = 0; i < w.track.n; i += 5) expect(Math.hypot(w.track.x[i] - c.x, w.track.z[i] - c.z)).toBeGreaterThan(w.track.half[i] + 8); }
});

function straight(w: World, fast: boolean, spot: number, end: number, drive: (s: ReturnType<typeof makeSled>, landed: boolean) => Partial<ReturnType<typeof idle>> | null) {
  const sim = new Sim(w); sim.fast = fast; const all = Array.from({ length: 8 }, (_, i) => makeSled(i, { human: i === spot ? 0 : -1, tuned: fast && i === spot })), s = all[spot]; sim.startRace(all, 1);
  const headings = all.map(q => q.yaw), sides = all.map(q => Math.abs(q.side)); sim.sleds = [s]; sim.phase = "run"; sim.count = 0; let wide = 0, jumps = 0, last = 0, stop = 0; const heard: string[] = [];
  for (let k = 0; k < 60 / DT && s.s < end && s.dead <= 0; k++) {
    const input = drive(s, last > 1000), air = s.air, flying = !s.grounded; if (!input) { stop = s.s; break; } sim.step([{ ...idle(), throttle: 1, ...input }]); heard.push(...sim.events.splice(0).map(e => e.name));
    wide = Math.max(wide, Math.abs(s.side)); if (flying && s.grounded) { if (air > 0.8) { jumps++; last = s.s; } }
  }
  return { s, headings, sides, wide, jumps, last, stop, heard };
}

test("every grid spot points down the straight, and the gas alone holds the line in both classes", () => {
  for (const [n, end] of [[0, 1160], [1, 1740], [2, 780]] as const) for (const fast of [false, true]) for (const spot of [0, 1, 7]) {
    const w = worlds[n], t = w.track, k = Math.round(180 / STEP), aim = Math.atan2(t.tx[k], -t.tz[k]), r = straight(w, fast, spot, end, () => ({})), why = `${STUNTS[n].id} ${fast} ${spot}`;
    for (const yaw of r.headings) expect(Math.abs(yaw - aim), why).toBeLessThan(0.005); for (const side of r.sides) expect(side, why).toBeLessThan(5);
    expect(r.wide, why).toBeLessThan(6); expect(r.s.s, why).toBeGreaterThanOrEqual(end - 5); expect(r.heard, why).toContain("gate"); expect(r.heard, why).not.toContain("missed");
  }
});

test("the first straight leaves room to brake after its big jump", () => {
  for (const spot of [0, 7]) { const r = straight(lake, true, spot, 1700, (s, landed) => landed && speedOf(s) * MPH < 115 ? null : landed ? { throttle: 0, brake: 1 } : {}); expect(r.jumps).toBe(3); expect(r.last).toBeGreaterThan(1100); expect(r.stop).toBeGreaterThan(0); expect(1700 - r.stop).toBeGreaterThan(300); }
});

test("Lake Launch stays on the lake", () => {
  const t = lake.track; for (let i = 0; i < t.n; i += 4) { expect(height(lake, t.x[i], t.z[i])).toBeGreaterThan(-1); expect(t.y[i]).toBeLessThan(32.5); for (const side of [-20, 0, 20]) expect(kindAt(lake, t.x[i] - t.tz[i] * side, t.z[i] + t.tx[i] * side), `${i * STEP} ${side}`).toBe(ICE); }
});

const turns = BENDS.map(([x, north]) => nearest(lake.track, x, -north) * STEP), lips = lake.track.jumps.map(j => j * STEP), legOf = (along: number) => turns.findIndex(b => along < b);
function lap(fast: boolean, pedals: (s: ReturnType<typeof makeSled>, sinceLanding: number, leg: number) => Partial<ReturnType<typeof idle>>) {
  const sim = new Sim(lake), s = makeSled(0, { human: 0, tuned: fast }), airs: number[] = [], heard: string[] = [], wide = [0, 0, 0, 0]; sim.fast = fast; sim.startRace([s], 1); sim.phase = "run"; sim.count = 0; let lip = 0, landedAt: number | undefined;
  for (let k = 0; k < 200 / DT && !s.done; k++) {
    const { grounded, air } = s, leg = s.s < 0 ? 0 : legOf(s.along), straight = leg >= 0 && Math.abs(lake.track.curve[Math.round(s.along / STEP) % lake.track.n]) < 0.0005, big = lips[leg * 3 + 2];
    if (s.along < big) landedAt = undefined;
    sim.step([{ ...sim.autopilot(s), boost: false, drift: false, ...(straight ? pedals(s, landedAt === undefined ? 0 : k * DT - landedAt, leg) : {}) }]); heard.push(...sim.events.splice(0).map(e => e.name));
    if (s.s > 150) { const near = leg < 0 ? 3 : leg; wide[near] = Math.max(wide[near], Math.abs(s.side)); }
    if (grounded && !s.grounded) lip = lips.findIndex(j => Math.abs(j - s.along) < 12); else if (!grounded && s.grounded && lip >= 0 && air > 0.8) { airs[lip] = air; if (lip === leg * 3 + 2) landedAt = k * DT; }
  }
  return { s, airs, heard, wide };
}

test("each Lake Launch straight builds up to its biggest jump, and the giants hang the longest", () => {
  const { jumps, pads } = STUNTS[0]; expect(jumps).toHaveLength(12); expect(pads.length).toBeGreaterThanOrEqual(8); expect(new Set(jumps.map(j => j.kind ?? "ramp")).size).toBe(4);
  expect(lips.map(legOf)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
  for (let k = 0; k < 12; k += 3) { const [a, b, c] = jumps.slice(k, k + 3).map(j => j.rise); expect(b).toBeGreaterThan(a); expect(c).toBeGreaterThan(b); }
  expect([2, 5, 8, 11].map(k => jumps[k].rise)).toEqual([18, 26, 29, 32]);
  for (const fast of [false, true]) { const { s, airs, heard } = lap(fast, () => ({})), why = `${fast} ${airs.map(a => a.toFixed(2))}`; expect(s.done, why).toBeGreaterThan(0); expect(heard).not.toContain("missed"); expect(heard).not.toContain("wreck"); for (const [a, b] of [[2, 5], [5, 8], [8, 11]]) expect(airs[b], why).toBeGreaterThan(airs[a]); expect(airs[11], why).toBeGreaterThan(2.7); }
});

test("at the third checkpoint the gas alone is worth less than 1000 points, and one trick takes you over", () => {
  const score = (trick: boolean) => {
    const sim = new Sim(lake), s = makeSled(0, { human: 0 }); sim.startRace([s], 1); sim.phase = "run"; sim.count = 0; let passed = 0;
    for (let k = 0; k < 60 / DT && passed < 3; k++) { const flip = trick && !s.grounded && !s.tricks && s.along > lips[2]; sim.step([{ ...idle(), throttle: 1, brake: flip ? 1 : 0, drift: flip }]); passed += sim.events.splice(0).filter(e => e.name === "gate" && !e.wide).length; }
    expect(passed).toBe(3); return s.score;
  };
  expect(score(false)).toBeLessThan(1000); expect(score(true)).toBeGreaterThan(1000);
});

test("flat out in the 500 mph class there is time to land the last jump, look up for a second and still brake for every bend", () => {
  for (const boost of [false, true]) {
    const spare = [0, 0, 0, 0], { s, wide, heard } = lap(true, (s, landed, leg) => {
      const slow = speedOf(s) * MPH < (leg === 3 ? 230 : 135); if (landed >= 1 && slow) spare[leg] ||= turns[leg] - s.along;
      return landed < 1 ? { throttle: 1, brake: 0, boost } : slow ? { throttle: 0.2, brake: 0 } : { throttle: 0, brake: 1 };
    }), why = `${boost} ${spare.map(Math.round)} ${wide.map(Math.round)}`;
    for (const room of spare) expect(room, why).toBeGreaterThan(50); for (const side of wide) expect(side, why).toBeLessThan(14); expect(s.done, why).toBeGreaterThan(0); expect(heard, why).not.toContain("missed");
  }
});

test("rivals of every sort get round Lake Launch on the trail with a player of either class in the race", () => {
  for (const fast of [false, true]) for (const tier of [0, 1, 2, 3]) {
    const sim = new Sim(lake); sim.fast = fast; sim.tier = tierOf(tier); const me = makeSled(0, { human: 0, tuned: fast, lane: -7.5 }), rivals = Array.from({ length: 5 }, (_, i) => makeSled(i + 1, { skill: sim.tier.skill, lane: (i - 1.5) * 3 })), hurt = new Set<number>(); sim.startRace([me, ...rivals], 1); /* No pickups: takedowns say nothing about the trail. */ for (const s of sim.sleds) s.power.taken = -1; sim.phase = "run"; sim.count = 0; let wide = 0;
    for (let k = 0; k < 330 / DT && [me, ...rivals].some(s => !s.done); k++) { sim.step([sim.autopilot(me)]); sim.events.splice(0); for (const s of rivals) { if (s.dead > 0) hurt.add(s.id); if (!s.done && !hurt.has(s.id)) wide = Math.max(wide, s.out); } }
    const why = `${fast} ${tier} wide ${wide.toFixed(1)} hurt ${[...hurt]}`; expect(me.done, why).toBeGreaterThan(0); expect(rivals.every(s => s.done > 0), why).toBe(true); expect(wide, why).toBeLessThan(10); expect(hurt.size, why).toBeLessThan(3);
  }
}, 60000);

test("with power-ups out, everybody still finishes Lake Launch, and nobody keeps wrecking", () => {
  for (const fast of [false, true]) for (const tier of [0, 1, 2, 3]) {
    const sim = new Sim(lake); sim.fast = fast; sim.tier = tierOf(tier); const me = makeSled(0, { human: 0, tuned: fast, lane: -7.5 }), all = [me, ...Array.from({ length: 5 }, (_, i) => makeSled(i + 1, { skill: sim.tier.skill, lane: (i - 1.5) * 3 }))], wrecks = all.map(() => 0), alone = new Set<number>(); sim.startRace(all, 1); sim.phase = "run"; sim.count = 0; let taken = 0;
    for (let k = 0; k < 330 / DT && all.some(s => !s.done); k++) { sim.step([sim.autopilot(me)]); sim.events.splice(0).forEach((e, i, list) => { if (e.name === "powerup") taken++; if (e.name === "wreck") { wrecks[e.sled.id]++; if (e.sled !== me && list[i + 1]?.name !== "takedown") alone.add(e.sled.id); } }); }
    const why = `${fast} ${tier} items ${taken} wrecks ${wrecks} alone ${[...alone]}`; expect(taken, why).toBeGreaterThan(0); expect(all.every(s => s.done > 0), why).toBe(true); expect(Math.max(...wrecks), why).toBeLessThan(7); expect(alone.size, why).toBeLessThan(3);
  }
}, 120000);

test("signs on both shoulders and lit arrows show the way before each lake bend", () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, "document"), words: string[] = [], pen = { fillRect() {}, fillText(text: string) { words.push(text); } };
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => ({ getContext: () => pen }) } });
  try {
    const t = lake.track, show = dress(lake)!, signs = show.group.children.filter(c => c.position.lengthSq() > 0);
    for (const [k, bend] of turns.entries()) {
      const i = Math.round((bend - WARN) / STEP);
      const shoulders = signs.filter(c => Math.abs(nearest(t, c.position.x, c.position.z) * STEP - bend + WARN) < STEP * 2)
        .map(c => (c.position.z - t.z[i]) * t.tx[i] - (c.position.x - t.x[i]) * t.tz[i]);
      expect(shoulders.some(x => x < -t.half[i] - 9)).toBe(true);
      expect(shoulders.some(x => x > t.half[i] + 9)).toBe(true);
      expect(i * STEP).toBeGreaterThan(lips[k * 3 + 2] + 400);
    }
    const right = turns.map(b => t.curve[Math.round((b + 120) / STEP)] > 0); expect(right).toEqual([false, true, false, false]);
    expect(words.filter(x => / (LEFT|RIGHT)$/.test(x))).toEqual(right.map((r, k) => `${k === 3 ? "LONG BEND" : "HAIRPIN"} ${r ? "RIGHT" : "LEFT"}`));
    show.group.updateMatrixWorld(true); const ray = new Raycaster();
    for (const b of turns) for (const back of [40, 200, WARN - 20]) for (const s of [-1, 1]) { const i = Math.round(b / STEP) - Math.round(back / STEP), side = s * (t.half[i] + 3.6); ray.set(new Vector3(t.x[i] - t.tz[i] * side, 40, t.z[i] + t.tx[i] * side), new Vector3(0, -1, 0)); expect(ray.intersectObject(show.group, true)[0]?.point.y, `${b} ${back}`).toBeGreaterThan(4); }
    show.pulse(1);
  } finally { if (was) Object.defineProperty(globalThis, "document", was); else Reflect.deleteProperty(globalThis, "document"); }
});

for (const [n, w] of worlds.entries()) test(`${STUNTS[n].name}: Extra Easy rivals and both riders finish in both classes`, () => {
  for (const fast of [false, true]) {
    const { sim, people, all } = race(w, fast, 3); let k = 0;
    for (; k < 330 / DT && all.some(s => !s.done); k++) { sim.pace(); sim.step(people.map(s => sim.autopilot(s))); sim.events.length = 0; }
    expect(all.map(s => s.done > 0), `${fast}`).toEqual(all.map(() => true));
  }
}, 60000);

test("in the tubes neither the sled nor the camera reaches the glass, at any speed or look", () => {
  const t = iceway.track, cast = iceway.cast!, cam = new PerspectiveCamera(), at = new Vector3(); let seen = 0;
  for (const v of [45, 100, 170, 300, 499]) for (const [a, b] of cast.tubes) for (const pitch of [0, 0.7]) {
    const sim = new Sim(iceway), s = makeSled(0, { human: 0, tuned: true }), start = a * STEP - 60, chase = new Chase(cam, iceway); sim.fast = v > 180; sim.startRace([s], 3); sim.phase = "run"; sim.count = 0; sim.place(s, Math.round(start / STEP), start < 800 ? 8 : 0);
    const i0 = Math.round(s.along / STEP); s.vx = (t.tx[i0] * v) / MPH; s.vz = (t.tz[i0] * v) / MPH;
    for (let k = 0; k < 60 / DT && s.along < b * STEP + 60; k++) {
      const input = sim.autopilot(s); input.boost = false; if (s.grounded) { const f = v / MPH / Math.max(1, speedOf(s)); s.vx *= f; s.vz *= f; } sim.step([input]); sim.events.length = 0;
      if (k % 2) continue; at.set(s.x, s.y, s.z); chase.update(at, s.yaw, s, DT * 2, 1.8, pitch > 0 && k % 480 < 240, k * DT, 0, { yaw: pitch ? 1.4 : 0, pitch });
      const i = Math.round(s.along / STEP) % t.n; if (cast.tube[i]) { seen++; expect(s.y, `${v} ${s.along}`).toBeLessThan(t.y[i] + FAIR(-2.4, s.side)); }
      const p = cam.position; if (!indoors(iceway, { x: p.x, y: p.y, z: p.z })) continue;
      let j = i; for (let q = i - 40; q < i + 40; q++) if (Math.hypot(p.x - t.x[q], p.z - t.z[q]) < Math.hypot(p.x - t.x[j], p.z - t.z[j])) j = q; const side = (p.z - t.z[j]) * t.tx[j] - (p.x - t.x[j]) * t.tz[j]; expect(Math.abs(side), `${v} ${s.along}`).toBeLessThan(GLASS.wide - 1); expect(p.y).toBeLessThan(t.y[j] + FAIR(-0.3, side)); expect(p.y).toBeGreaterThan(height(iceway, p.x, p.z) + 0.5);
    }
  }
  expect(seen).toBeGreaterThan(5000);
}, 60000);

test("whoever drops into a crevasse can drive out of it, or be towed back before it", () => {
  for (const { lip, back } of GAPS) for (const tow of [false, true]) {
    const sim = new Sim(iceway), s = makeSled(0, { human: 0 }), run = (seconds: number, throttle: number) => { for (let k = 0; k < seconds / DT; k++) sim.step([{ ...idle(), throttle }]); }; sim.startRace([s], 1); sim.phase = "run"; sim.count = 0; sim.place(s, Math.round((lip - 4) / STEP), 0);
    run(3, 0.3); run(12, 0); expect(s.y).toBeLessThan(-7); expect(speedOf(s)).toBeLessThan(0.5);
    if (tow) { sim.toTrail(s); expect(Math.abs(s.along - back)).toBeLessThan(STEP * 2); } else { run(12, 1); expect(s.along).toBeGreaterThan(lip + 90); }
  }
});

test("Under the Ice stays on the lake, bends under it, and never needs a corner tighter than 150 m", () => {
  const t = iceway.track, cast = iceway.cast!, bent = cast.tubes.map(([a, b]) => { let left = 0, right = 0; for (let i = a; i < b; i++) if (Math.abs(t.curve[i]) > 0.003) t.curve[i] > 0 ? right += STEP : left += STEP; return [left, right]; });
  for (let i = 0; i < t.n; i++) { expect(Math.abs(t.curve[i]), `${i * STEP}`).toBeLessThan(1 / 150); for (const side of [-35, 0, 35]) expect(kindAt(iceway, t.x[i] - t.tz[i] * side, t.z[i] + t.tx[i] * side), `${i * STEP} ${side}`).toBe(ICE); if (cast.tube[i]) expect(t.y[i] + GLASS.high, `${i * STEP}`).toBeLessThan(0); }
  expect(bent[2][0]).toBeGreaterThan(300); expect(bent[4][0]).toBeGreaterThan(250); expect(bent[4][1]).toBeGreaterThan(200); expect(cast.tubes.length).toBeGreaterThanOrEqual(5);
});

test("the tunnels hold a point inside the glass along their bends, and let go past their ends", () => {
  const t = iceway.track; for (const [a, b] of iceway.cast!.tubes) {
    const at = (i: number, side: number, up: number, on = 0) => ({ x: t.x[i] - t.tz[i] * side + t.tx[i] * on, y: t.y[i] + up, z: t.z[i] + t.tx[i] * side + t.tz[i] * on });
    for (let i = a; i <= b; i += 7) for (const side of [-24, -10, 0, 10, 24]) for (const up of [3, 20]) {
      const p = at(i, side, up), why = `${i * STEP} ${side} ${up}`; expect(indoors(iceway, p), why).toBe(true); const now = (p.z - t.z[i]) * t.tx[i] - (p.x - t.x[i]) * t.tz[i];
      expect(Math.abs(now), why).toBeLessThan(GLASS.wide - 1.9); if (Math.abs(side) < 15) expect(now, why).toBeCloseTo(side, 0); expect(p.y, why).toBeLessThan(t.y[i] + FAIR(-0.5, now)); if (up === 3 && side === 0) expect(p.y, why).toBeCloseTo(t.y[i] + 3, 5);
    }
    for (const side of [-12, 0, 12]) for (const [on, held] of [[1, true], [2.5, false], [30, false]] as const) { expect(indoors(iceway, at(a, side, 3, -on)), `before ${a} ${on}`).toBe(held); expect(indoors(iceway, at(b, side, 3, on)), `after ${b} ${on}`).toBe(held); }
  }
});

test("free look at a tunnel mouth stays inside the ice until the camera is past the wall and its lamps", () => {
  const t = iceway.track, open = { ...iceway, cast: { ...iceway.cast!, tubes: [] } }, held = new PerspectiveCamera(), free = new PerspectiveCamera(), at = new Vector3(), v = new Vector3(); let near = 0, past = 0;
  const show = dress(iceway)!, from = (p: { x: number; y: number; z: number }, i: number, out: number) => { const dx = p.x - t.x[i], dz = p.z - t.z[i]; return { on: (dx * t.tx[i] + dz * t.tz[i]) * out, side: dz * t.tx[i] - dx * t.tz[i], up: p.y - t.y[i] }; };
  for (const [a, b] of iceway.cast!.tubes) for (const [i, out] of [[a, -1], [b, 1]]) {
    let wall = 0; for (const c of show.group.children) if (c instanceof Mesh && !(c instanceof InstancedMesh)) { const p = c.geometry.getAttribute("position"); for (let k = 0; k < p.count; k++) { const { on, side, up } = from(v.fromBufferAttribute(p, k), i, out); if (on > 0 && on < 4 && Math.abs(side) < GLASS.wide && up > 5 && up < 25) wall = Math.max(wall, on); } }
    expect(wall, `${i}`).toBeGreaterThan(1); for (const [on, inside] of [[wall + 0.1, true], [2.5, false]] as const) expect(indoors(iceway, { x: t.x[i] + t.tx[i] * on * out, y: t.y[i] + 3, z: t.z[i] + t.tz[i] * on * out }), `${i} ${on}`).toBe(inside);
    for (let j = i - 12; j <= i + 12; j++) for (const off of [-13, 0, 13]) for (const yaw of [0, 0.8, -0.8, 1.6, 2.4, Math.PI]) for (const pitch of [-0.8, 0, 0.7]) {
      const s = makeSled(0, { human: 0, x: t.x[j] - t.tz[j] * off, y: t.y[j], z: t.z[j] + t.tx[j] * off, yaw: Math.atan2(t.tx[j], -t.tz[j]) }); at.set(s.x, s.y, s.z);
      for (const [cam, w] of [[held, iceway], [free, open]] as const) new Chase(cam, w).update(at, s.yaw, s, DT, 1.8, false, 0, 0, { yaw, pitch });
      const want = from(free.position, i, out), got = from(held.position, i, out), why = `${i * STEP} ${j - i} ${off} ${yaw} ${pitch}`; if (Math.abs(want.side) > 28) continue;
      if (want.on > 0 && want.on <= 1) { near++; expect(Math.abs(got.side), why).toBeLessThan(GLASS.wide - 1.8); expect(got.up, why).toBeLessThan(FAIR(-0.2, got.side)); }
      if (want.on >= 2.5 && want.on < 6) { past++; expect(held.position.distanceTo(free.position), why).toBeLessThan(1e-6); }
    }
  }
  expect(near).toBeGreaterThan(300); expect(past).toBeGreaterThan(1000);
}, 60000);

test("a leap at any speed comes down before the next tunnel, and neither sled nor camera is snatched down", () => {
  const t = iceway.track, cam = new PerspectiveCamera(), at = new Vector3();
  for (const [from, tube, lip] of [[t.length - 120, 0, 0], [700, 1, GAPS[0].lip], [2210, 3, GAPS[1].lip], [3975, 4, 0]]) for (const mph of [170, 250, 300, 350, 400, 450, 499]) for (const boost of [false, true]) for (const lane of [-6, 0, 6]) {
    const sim = new Sim(iceway), s = makeSled(0, { human: 0, tuned: true }), i = Math.round(from / STEP) % t.n, door = iceway.cast!.tubes[tube][0], why = `${from} ${mph} ${boost} ${lane}`; sim.fast = true; sim.startRace([s], 3); sim.phase = "run"; sim.count = 0; sim.place(s, i, lane);
    s.vx = (t.tx[i] * mph) / MPH; s.vz = (t.tz[i] * mph) / MPH; const chase = new Chase(cam, iceway); let eye = -1e9, up = 0, far = 0, entered = false;
    for (let k = 0; k < 14 / DT && !entered; k++) {
      const { y, x, z, grounded, along } = s; sim.step([{ ...idle(), throttle: 1, boost, steer: sim.autopilot(s).steer }]); sim.events.length = 0; at.set(s.x, s.y, s.z); chase.update(at, s.yaw, s, DT, 1.8, false, k * DT, 0);
      expect(Math.hypot(s.x - x, s.z - z), `${why} towed at ${s.along}`).toBeLessThan(3); expect(y - s.y, `${why} sled at ${s.along}`).toBeLessThan(0.7); expect(eye - cam.position.y, `${why} camera at ${s.along}`).toBeLessThan(1.2); eye = cam.position.y;
      if (grounded && !s.grounded) up = along; if (!grounded && s.grounded && lip && Math.abs(up - lip) < 8) far = s.along;
      const on = Math.round(s.along / STEP) - door; entered = on > 30 && on < 60;
    }
    expect(entered, why).toBe(true); expect(Math.abs(s.side), why).toBeLessThan(GLASS.wide); if (lip) { expect(far, why).toBeGreaterThan(GAPS.find(g => g.lip === lip)!.land); expect(far, why).toBeLessThan(door * STEP); }
  }
}, 60000);

test("a sled that ran wide rides on top of the lake beside a tunnel, not down in it", () => {
  const t = iceway.track; for (const [a] of iceway.cast!.tubes) for (const side of [-42, 42]) {
    const sim = new Sim(iceway), s = makeSled(0, { human: 0 }), i = a - 20; sim.startRace([s], 3); sim.phase = "run"; sim.count = 0; sim.place(s, i, side); s.vx = t.tx[i] * 40; s.vz = t.tz[i] * 40;
    for (let k = 0; k < 1.8 / DT; k++) { sim.step([{ ...idle(), throttle: 1 }]); if (Math.abs(s.side) > 37) expect(s.y, `${a * STEP} ${side} ${s.along}`).toBeGreaterThan(-1); }
    expect(s.along, `${a} ${side}`).toBeGreaterThan(a * STEP + 20);
  }
});

function onIce(along: number, side: number, turn: number, mph: number, mode: "race" | "ride" = "race") {
  const t = iceway.track, sim = new Sim(iceway), s = makeSled(0, { human: 0, tuned: true }), i = Math.round(along / STEP), chase = new Chase(new PerspectiveCamera(), iceway), at = new Vector3(), heard: string[] = [];
  sim.fast = mph > 180; if (mode === "race") sim.startRace([s], 3); else sim.startRide([s]); sim.phase = "run"; sim.count = 0; sim.place(s, i, side); s.y = 0; s.yaw += turn; s.vx = (Math.sin(s.yaw) * mph) / MPH; s.vz = (-Math.cos(s.yaw) * mph) / MPH; s.laps = 0; s.passed = t.gates.filter(g => g * STEP <= s.along).length;
  const step = (k: number, gaze?: { yaw: number; pitch: number }, back = false, input: Partial<ReturnType<typeof idle>> = {}) => {
    const { x, y, z } = s, eye = chase.cam.position.y; sim.step([{ ...idle(), throttle: 0.6, ...input }]); heard.push(...sim.events.splice(0).map(e => e.wide ? "wide" : e.name)); at.set(s.x, s.y, s.z); chase.update(at, s.yaw, s, DT, 1.8, back, k * DT, 0, gaze);
    return { slid: Math.hypot(s.x - x, s.z - z), fell: y - s.y, sank: k ? eye - chase.cam.position.y : 0, eye: chase.cam.position.y };
  };
  return { t, sim, s, chase, heard, step };
}

test("crossing the lake over any tunnel, straight or at a slant and from either side, keeps sled and camera on top", () => {
  let over = 0; for (const [a, b] of iceway.cast!.tubes) for (const i of [a + 1, a + 12, (a + b) >> 1, b - 12, b - 1]) for (const from of [-1, 1]) for (const turn of [35, 90, 145]) for (const mph of [15, 60, 150, 400]) for (const [gaze, back] of [[undefined, false], [{ yaw: 1.4, pitch: 0.7 }, false], [{ yaw: -2.4, pitch: -0.8 }, false], [undefined, true]] as const) {
    const { t, s, chase, step, heard } = onIce(i * STEP, from * 60, (-from * turn * Math.PI) / 180, mph), why = `${i * STEP} ${from} ${turn} ${mph} ${gaze?.yaw} ${back}`, x0 = t.x[i], z0 = t.z[i]; let crossed = false;
    for (let k = 0; k < 14 / DT && !crossed; k++) {
      const many = heard.length, { slid, fell, sank, eye } = step(k, gaze, back), dx = s.x - x0, dz = s.z - z0, side = dz * t.tx[i] - dx * t.tz[i], roofed = onRoof(iceway, s.x, s.z);
      const enteredOpenTrench = turn !== 90 && !roofed && s.y < -0.5;
      if (enteredOpenTrench) break;
      over += +roofed; expect(s.y, why).toBeGreaterThan(-0.5); expect(slid, why).toBeLessThan(speedOf(s) * DT + 0.05); expect(fell, why).toBeLessThan(0.3);
      const c = chase.cam.position, cameraOverIce = onRoof(iceway, c.x, c.z), cameraOverBank = !cameraOverIce && height(iceway, c.x, c.z) < -0.01;
      if (!cameraOverBank && (roofed || cameraOverIce)) { expect(sank, why).toBeLessThan(0.5); expect(eye, why).toBeGreaterThan(1); }
      if (roofed) { expect(chase.inside, why).toBe(false); expect(heard.slice(many), why).not.toContain("gate"); }
      crossed = side * from < -45;
    }
    if (turn === 90) expect(crossed, why).toBe(true);
  }
  expect(over).toBeGreaterThan(50000);
}, 60000);

test("riding along on top of a tunnel earns no checkpoint and no boost from the road below", () => {
  const t = iceway.track, cast = iceway.cast!, inside = (list: number[]) => list.filter(i => cast.tube[i]); expect(inside(t.gates).length).toBeGreaterThan(2); expect(inside(t.pads).length).toBeGreaterThan(0);
  for (const [kind, list] of [["gate", inside(t.gates)], ["pad", inside(t.pads)]] as const) for (const i of list) for (const top of [true, false]) {
    const { s, step, heard } = onIce((i - 8) * STEP, 0, 0, 60), why = `${kind} ${i * STEP} ${top}`; if (!top) s.y = t.y[i - 8]; for (let k = 0; k < 3 / DT && s.along < (i + 8) * STEP; k++) { step(k); expect(s.y > -0.5, why).toBe(top); }
    expect(s.along, why).toBeGreaterThanOrEqual((i + 8) * STEP); expect(heard.includes(kind), why).toBe(!top); if (kind === "gate") expect(heard.includes("wide"), why).toBe(top);
  }
});

test("riding off either end of the ice is a fall into the open cut, with no tow and no snatch of the camera", () => {
  for (const [a, b] of iceway.cast!.tubes) for (const [end, way] of [[a, -1], [b, 1]]) for (const side of [-24, -19, 0, 19, 24]) for (const mph of [15, 40, 90, 150]) {
    const { t, s, step } = onIce((end - way * 12) * STEP, side, way > 0 ? 0 : Math.PI, mph), why = `${end * STEP} ${way} ${side} ${mph}`; let low = 0;
    for (let k = 0; k < 6 / DT && Math.abs(s.along - end * STEP) < 30; k++) { const { slid, fell, sank } = step(k), at = `${why} at ${s.along} ${s.side}`; expect(slid, at).toBeLessThan(speedOf(s) * DT + 0.35); expect(fell, at).toBeLessThan(0.7); expect(sank, at).toBeLessThan(0.7); low = Math.min(low, s.y); }
    expect((s.along - end * STEP) * way, why).toBeGreaterThan(12); const overOpenCut = Math.abs(side) < 20;
    if (overOpenCut) { expect(low, why).toBeLessThan(-1); expect(Math.abs(s.side), why).toBeLessThan(GLASS.wide); }
    expect(t.y[end]).toBeLessThan(-10);
  }
}, 60000);

test("a rider who jumps from one roof to the next is carried up onto it or drops in under it, never snatched", () => {
  const [, two, three] = iceway.cast!.tubes; let up = 0, down = 0;
  for (const [i, way, door] of [[two[1] - 20, 1, three[0]], [three[0] + 20, -1, two[1]]]) for (const side of [-20, -14, 0, 14, 20]) for (const mph of [100, 140, 160, 180, 200, 230, 260, 300, 400, 499]) {
    const { t, s, chase, step } = onIce(i * STEP, side, way > 0 ? 0 : Math.PI, mph), why = `${way} ${side} ${mph}`, spot = (k: number) => (s.along - (door + way * k) * STEP) * way > 0;
    for (let k = 0; k < 4 / DT && !spot(35); k++) { const { x, z } = chase.cam.position, { slid, fell, sank } = step(k), at = `${why} at ${s.along} ${s.y}`, c = chase.cam.position; expect(slid, at).toBeLessThan(speedOf(s) * DT + 0.35); expect(Math.abs(fell), at).toBeLessThan(0.7); expect(sank, at).toBeLessThan(0.7); if (k) expect(Math.hypot(c.x - x, c.z - z), at).toBeLessThan(speedOf(s) * DT + 1); }
    if (!spot(35)) continue;
    if (s.y > -0.5) { up++; expect(chase.inside, why).toBe(false); expect(chase.cam.position.y, why).toBeGreaterThan(1); } else { down++; expect(s.y, why).toBeLessThan(t.y[Math.round(s.along / STEP)] + FAIR(-2.4, s.side)); expect(chase.inside, why).toBe(true); }
  }
  expect(up).toBeGreaterThan(10); expect(down).toBeGreaterThan(10);
}, 60000);

test("from on top of a tunnel a tow goes to the trail without gaining ground, and a free rider gets back up where they fell", () => {
  for (const [a, b] of iceway.cast!.tubes) for (const side of [-30, 0, 30]) {
    const along = ((a + b) >> 1) * STEP, race = onIce(along, side, 0, 30), i = (a + b) >> 1; race.step(0); const was = race.s.along; race.sim.toTrail(race.s); race.chase.reset(); const { eye } = race.step(1);
    expect(race.s.along).toBeLessThanOrEqual(was + STEP); expect(race.s.y).toBeCloseTo(race.t.y[Math.round(race.s.along / STEP)], 0); expect(Math.abs(race.s.side)).toBeLessThan(7); expect(race.chase.inside).toBe(true); expect(eye).toBeLessThan(race.t.y[i] + GLASS.high);
    const free = onIce(along, side, 0, 30, "ride"); free.s.safe = 0; free.sim.wreck(free.s); for (let k = 0; k < 3 / DT; k++) { free.step(k); expect(free.s.y, `${along} ${side}`).toBeGreaterThan(-0.5); } expect(free.heard).toContain("rebuild");
  }
});

test("a flying sled passes over a tunnel, lands on the ice there, and its snowballs burst on it", () => {
  for (const [a, b] of iceway.cast!.tubes) {
    const { sim, s, step, heard } = onIce((a + 10) * STEP, 0, 0, 60, "ride"), sky = new Sky(new PerspectiveCamera(), iceway); s.y = 25; sim.wings(s); expect(s.flight).not.toBeNull(); step(0); expect(s.y).toBeGreaterThan(20); sim.wings(s);
    for (let k = 1; k < 12 / DT && s.flight; k++) { s.x = iceway.track.x[(a + b) >> 1]; s.z = iceway.track.z[(a + b) >> 1]; step(k); sky.update(s, s.yaw, s.flight, DT, 1.8, false, { yaw: 0, pitch: 0.7 }); expect(s.y, `${a}`).toBeGreaterThan(-0.5); expect(sky.cam.position.y, `${a}`).toBeGreaterThan(-0.5); }
    expect(s.flight).toBeNull(); expect(heard).toContain("land"); s.balls = 1; sim.toss(s); let burst: number | undefined; for (let k = 0; k < 3 / DT && burst === undefined; k++) { sim.step([idle()]); burst = sim.events.splice(0).find(e => e.name === "splat")?.y; } expect(burst).toBeCloseTo(0, 1);
  }
});

test("a standard sled clears both ice gaps on the gas alone, passes every gate and can take every pad", () => {
  const t = iceway.track, sim = new Sim(iceway), s = makeSled(0, { human: 0 }), heard: string[] = [], jumps: number[][] = []; sim.startRace([s], 1); sim.phase = "run"; sim.count = 0; let from = 0, out = 0;
  for (let k = 0; k < 150 / DT && !s.done; k++) { const { grounded, along } = s; sim.step([{ ...idle(), throttle: 1, steer: sim.autopilot(s).steer }]); heard.push(...sim.events.splice(0).map(e => e.wide ? "wide" : e.name)); out = Math.max(out, s.out); if (grounded && !s.grounded) from = along; if (!grounded && s.grounded && s.along - from > 40) jumps.push([from, s.along]); }
  expect(s.done).toBeGreaterThan(0); expect(out).toBe(0); expect(heard.filter(e => e === "gate")).toHaveLength(t.gates.length - 1); for (const bad of ["wide", "missed"]) expect(heard).not.toContain(bad); expect(heard).not.toContain("wreck");
  for (const { lip, land } of GAPS) { expect(jumps.some(([a, b]) => a > lip - 8 && a < lip + 3 && b > land + 20), `${lip} ${jumps}`).toBe(true); for (const g of t.gates) expect(g * STEP > lip - 20 && g * STEP < land + 20).toBe(false); }
  expect(t.pads.length).toBeGreaterThanOrEqual(2);
  for (const pad of t.pads) {
    const run = new Sim(iceway), me = makeSled(0, { human: 0 }), names: string[] = []; run.startRace([me], 1); run.phase = "run"; run.count = 0; run.place(me, pad - 50, 0);
    for (let k = 0; k < 20 / DT && me.along < pad * STEP + 600; k++) { run.step([{ ...run.autopilot(me), ...(me.along < pad * STEP ? { steer: 0 } : {}), boost: false }]); names.push(...run.events.splice(0).map(e => e.name)); expect(me.out, `${pad * STEP}`).toBe(0); }
    expect(names, `${pad * STEP}`).toContain("pad"); expect(names).not.toContain("wreck");
  }
});

test("no light, crystal, arrow or fish reaches into the space where people ride under the ice", () => {
  const t = iceway.track, show = dress(iceway)!, v = new Vector3(), m = new Matrix4(), near = new Map<string, number[]>(); let looked = 0;
  for (let i = 0; i < t.n; i++) if (t.y[i] < -3) { const key = `${Math.floor(t.x[i] / 40)} ${Math.floor(t.z[i] / 40)}`; near.set(key, [...(near.get(key) ?? []), i]); }
  const footingHeight = 0.6, ribWidth = 1.5;
  const clear = (margin: number, why: string) => {
    let best = -1, far = 900; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const i of near.get(`${Math.floor(v.x / 40) + a} ${Math.floor(v.z / 40) + b}`) ?? []) { const d = (v.x - t.x[i]) ** 2 + (v.z - t.z[i]) ** 2; if (d < far) { far = d; best = i; } }
    if (best < 0) return; const side = (v.z - t.z[best]) * t.tx[best] - (v.x - t.x[best]) * t.tz[best], up = v.y - t.y[best]; looked++;
    if (up > footingHeight && Math.abs(side) < GLASS.wide - ribWidth - margin && up < FAIR(-1.2 - margin, side)) throw Error(`${why} at ${best * STEP} m, side ${side.toFixed(1)}, up ${up.toFixed(1)}`);
  };
  for (const [n, c] of show.group.children.entries()) if (c instanceof Mesh && !(c instanceof InstancedMesh)) { const p = c.geometry.getAttribute("position"); for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); clear(0, `mesh ${n}`); } }
  for (const clock of [0, 7, 61, 500]) { show.pulse(clock); for (const c of show.group.children) if (c instanceof InstancedMesh) for (let k = 0; k < c.count; k++) { c.getMatrixAt(k, m); v.setFromMatrixPosition(m); clear(-1.6, `fish ${clock}`); } }
  expect(looked).toBeGreaterThan(10000);
});

test("nothing of the road hangs over the ice gaps, and it carries on at both edges", () => {
  { const w = iceway;
    const t = w.track, road = trail(w).group, curbs = scatterSets(w)[2], cam = new PerspectiveCamera(60, 1, 0.1, 4000), ray = new Raycaster(); road.updateMatrixWorld(true);
    const over = (along: number, side: number) => { const i = Math.round(along / STEP); ray.set(new Vector3(t.x[i] - t.tz[i] * side, 400, t.z[i] + t.tx[i] * side), new Vector3(0, -1, 0)); return ray.intersectObjects([road, curbs.group], true).length; };
    for (const { lip, land } of w.cast!.leaps) {
      const i = Math.round((lip + land) / 2 / STEP); cam.position.set(t.x[i], 600, t.z[i]); cam.lookAt(t.x[i], 0, t.z[i] - 0.01); cam.updateMatrixWorld(); curbs.update(cam, 0, 4); curbs.group.traverse(o => { if (o instanceof InstancedMesh) o.boundingSphere = null; });  // three keeps the first one
      for (const side of [-0.75, 0, 0.75].map(k => k * t.half[i]).concat(-t.half[i] - 0.75, t.half[i] + 0.75)) {
        for (let d = lip + 2; d < land - 1; d += STEP) expect(over(d, side), `${w.level.id} ${d} ${side}`).toBe(0);
        for (const d of [lip - 10, lip - 3, land + 3, land + 10]) expect([d - STEP, d, d + STEP].some(a => over(a, side) > 0), `${w.level.id} ${d} ${side}`).toBe(true);
      }
    }
  }
});
