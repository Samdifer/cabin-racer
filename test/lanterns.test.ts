import { expect, setDefaultTimeout, test } from "bun:test";
import * as THREE from "three";
import { Lanterns, type News, type Rider } from "../src/lanterns";
import { LEVELS, type Level } from "../src/levels";
import { realistic } from "../src/real";
import { DT, idle, makeSled, Sim, SONIC } from "../src/sim";
import { STEP } from "../src/track";
import { rng } from "../src/util";
import { buildWorld, edge, height, wall, type World } from "../src/world";

setDefaultTimeout(120000);
async function load(level: Level) {
  const file = level.survey === "real" ? "src/real.bin" : `assets/${level.survey}.bin`, g = Bun.gunzipSync(await Bun.file(`${import.meta.dir}/../${file}`).bytes());
  return buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, level);
}
const quay = await load(LEVELS[0]), EYE = new THREE.Vector3(0, 500, 0);
/** A sled on the trail at sample `i`, at `v` metres a second. Backwards along it with a negative `v`. */
function on(w: World, i: number, v: number, human = 0): Rider {
  const t = w.track, x = t.x[i], z = t.z[i]; return { human, x, y: height(w, x, z), z, vx: t.tx[i] * v, vz: t.tz[i] * v, yaw: Math.atan2(t.tx[i] * v, -t.tz[i] * v), along: i * STEP, lost: false, charge: 0.1 };
}
const solid = (w: World) => { const sim = new Sim(w); sim.startRide([makeSled(0, { human: 0 })]); return sim.solids; };
function shown(l: Lanterns) { if (l.state.kind !== "out") throw new Error("no lanterns are out"); return l.state; }
function offer(w: World, r: Rider, seed = 1, solids = solid(w)) { const l = new Lanterns(w, () => solids, rng(seed)); l.update(61, [r]); return l; }
function ready(v = 30, seed = 1) { const solids = solid(quay); for (let i = 0; i < quay.track.n; i += 25) { const r = on(quay, i, v), l = offer(quay, r, seed, solids); if (l.state.kind === "out") return { l, r }; } throw new Error("nowhere on the trail has room"); }
function through(l: Lanterns, r: Rider, lights: number[], v = 30, others: Rider[] = []) {
  const news: News[] = [], { run } = shown(l);
  for (const k of lights) { const q = run.lights[k], d = Math.hypot(q.x - r.x, q.z - r.z), n = Math.max(1, Math.ceil(d / (v * DT))), from = { x: r.x, z: r.z }; for (let s = 1; s <= n; s++) { r.x = from.x + ((q.x - from.x) * s) / n; r.z = from.z + ((q.z - from.z) * s) / n; r.y = height(quay, r.x, r.z); news.push(...l.update(DT, [r, ...others])); } }
  return news;
}
const jump = (l: Lanterns, r: Rider, k: number) => { const q = shown(l).run.lights[k]; r.x = q.x + 30; r.z = q.z; r.y = q.floor; l.update(DT, [r]); };

test("a map of jumps and a narrow open trail both have room for lanterns, both ways and at any speed, only on open snow in front of the rider", async () => {
  const room: Record<string, number> = {}, bad: string[] = [], kinds = new Set<string>();
  for (const level of [LEVELS[0], LEVELS[1], realistic("trail")]) {
    const w = level.id === quay.level.id ? quay : await load(level), t = w.track, solids = solid(w); let tried = 0, laid = 0;
    for (let q = 0; q < 24; q++) for (const v of [25, -25, 70, -70, SONIC]) {
      const i = Math.floor(((q + 0.5) / 24) * t.n), r = on(w, i, v), l = offer(w, r, q * 7 + 1, solids); tried++; if (l.state.kind !== "out") continue;
      laid++; const { run } = l.state, first = run.lights[0], d = Math.hypot(first.x - r.x, first.z - r.z); kinds.add(run.id);
      if (d < 40 || d > 900) bad.push(`${level.id} ${i} starts ${d | 0} m off`); if (run.goal >= run.lights.length) bad.push(`${level.id} no spare light`);
      let at = i;
      run.lights.forEach((c, k) => {
        const say = (what: string) => bad.push(`${level.id} ${run.id} ${k} ${what}`), next = Array.from({ length: Math.ceil(1000 / STEP) }, (_, m) => at + m * Math.sign(v)).filter(j => !t.open || (j >= 0 && j < t.n)).map(j => ((j % t.n) + t.n) % t.n).find(j => Math.hypot(t.x[j] - c.x, t.z[j] - c.z) <= t.half[j]);
        if (next === undefined) say("is not further along the trail"); else at = next; if (edge(w, c.x, c.z).past > -20) say("is over the edge"); if (Math.abs(c.floor - height(w, c.x, c.z)) > 1e-6 || c.y < c.floor + 1 || c.y > c.floor + 4) say("hangs wrong");
        if (w.nearbyHouses(c.x, c.z).some(h => wall(h, c.x, c.z, 1))) say("is in a house"); if (solids.some(o => o.r > 0 && Math.hypot(o.x - c.x, o.z - c.z) < o.r + 1)) say("is in something solid");
        if (t.jumps.some(j => Math.hypot(t.x[j] - c.x, t.z[j] - c.z) < 20)) say("is on a jump");
      });
    }
    room[level.id] = laid / tried;
  }
  expect(bad).toEqual([]); expect(kinds.size).toBe(3); for (const [id, share] of Object.entries(room)) expect(`${id} ${share > 0.4}`).toBe(`${id} true`);
});
test("the trail is quiet at first, and for riders who stand still, are lost, up in the air or off the trail", () => {
  const { r } = ready(), l = new Lanterns(quay, () => [], rng(3));
  for (let k = 0; k < 29; k++) l.update(1, [r]); expect(l.state.kind).toBe("rest"); expect(l.dots()).toEqual([]); expect(l.hudText(0)).toBe("");
  for (const odd of [{ vx: 0, vz: 0 }, { lost: true }, { y: r.y + 40 }, { x: r.x + 300 }, { vx: -r.vz, vz: r.vx }]) { const q = new Lanterns(quay, () => [], rng(3)); for (let k = 0; k < 300; k++) q.update(1, [{ ...r, ...odd }]); expect(q.state.kind).toBe("rest"); }
  const busy = new Lanterns(quay, () => [], rng(3)); for (let k = 0; k < 300; k++) busy.update(1, [r], false); expect(busy.state.kind).toBe("rest"); for (let k = 0; k < 300; k++) busy.update(1, []); expect(busy.state.kind).toBe("rest");
});
test("the same luck gives the same trail, other luck another one, and never the same kind twice running", () => {
  const { r } = ready(30, 5), a = offer(quay, r, 5), b = offer(quay, r, 5); expect(shown(a).run).toEqual(shown(b).run);
  expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].flatMap(s => { const l = offer(quay, r, s); return l.state.kind === "out" ? [JSON.stringify(l.state.run.lights.map(q => [q.x | 0, q.warm]))] : []; })).size).toBeGreaterThan(3);
  let last = ""; for (let k = 0; k < 6; k++) { a.reset(); expect(a.state.kind).toBe("rest"); for (let j = 0; j < 40 && a.state.kind === "rest"; j++) a.update(61, [r]); const { id } = shown(a).run; expect(id).not.toBe(last as typeof id); last = id; }
});
test("a full run counts each light once, tells the time that was really ridden, and fills the boost", () => {
  const { l, r } = ready(); const { run } = shown(l); jump(l, r, 0); expect(l.hudText(0)).toBe(""); expect(r.charge).toBe(0.1);
  through(l, r, [0]); expect(l.hudText(0)).toStartWith(`${run.name} 1/${run.goal} · Next `); expect(l.hudText(1)).toBe("");
  const news = through(l, r, run.lights.map((_, k) => k).slice(1)); expect(news.length).toBe(run.goal - 1); expect(r.charge).toBe(1); expect(news.slice(0, -1).some(n => n.message)).toBe(false);
  let far = 0; for (let k = 1; k < run.goal; k++) far += Math.hypot(run.lights[k].x - run.lights[k - 1].x, run.lights[k].z - run.lights[k - 1].z);
  const told = /in (\d+):([\d.]+) · Boost full$/.exec(news.at(-1)!.message!)!; expect(Math.abs(Number(told[1]) * 60 + Number(told[2]) - far / 30)).toBeLessThan(0.3);
  expect(l.hudText(0)).toBe(""); expect(l.dots()).toEqual([]);
});
test("any order will do, and a missed light or two is no matter", () => {
  const { l, r } = ready(), { run } = shown(l), spare = run.lights.length - run.goal; jump(l, r, run.lights.length - 1);
  expect(through(l, r, run.lights.map((_, k) => k).slice(spare).reverse(), 60).at(-1)?.message).toStartWith(run.name);
});
test("a light is hit between two steps at 500 mph, but not by one put down beyond it, beside it or far above it", () => {
  const go = (side: number, up: number, step: number) => { const { l, r } = ready(), { lights } = shown(l).run, [a, b] = lights, d = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / d, tz = (b.z - a.z) / d, put = (m: number) => { r.x = a.x + tx * m - tz * side; r.z = a.z + tz * m + tx * side; r.y = a.floor + up; return l.update(DT, [r]).length; }; put(-step / 2); return put(step / 2); };
  expect(go(0, 0, SONIC * DT)).toBe(1); expect(go(9, 0, SONIC * DT)).toBe(0); expect(go(0, 15, SONIC * DT)).toBe(0); expect(go(0, 0, 16)).toBe(0);
});
test("each rider has the whole trail to themselves, on the map and in the picture", () => {
  const { l, r } = ready(), { run } = shown(l), two: Rider = { ...r, human: 1, x: r.x + 3 }; jump(l, r, 0); const all = run.lights.map((_, k) => k);
  through(l, r, all, 60, [two]); expect(r.charge).toBe(1); expect(two.charge).toBe(0.1); expect(l.dots().map(d => d.onlyPlayer)).toEqual([2]); for (let k = 0; k < 240; k++) l.update(DT, [r, two]);
  l.light(0, EYE, 0); expect(l.group.children.map(g => g.visible)).toEqual([false, false]); l.light(1, EYE, 0); expect(l.group.children.map(g => g.visible)).toEqual([false, true]);
  jump(l, two, 0); expect(through(l, two, all, 60, [r]).at(-1)).toMatchObject({ human: 1, message: expect.stringContaining("Boost full") }); expect(two.charge).toBe(1);
});
test("a taken lantern is gone for its rider only, and one at the camera is out of the way", () => {
  const { l, r } = ready(), two: Rider = { ...r, human: 1, x: r.x + 3 }, m = new THREE.Matrix4(), size = (i: number, k: number) => { (l.group.children[i].children[0] as THREE.InstancedMesh).getMatrixAt(k, m); return m.getMaxScaleOnAxis(); };
  for (let k = 0; k < 240; k++) l.update(DT, [r, two]); jump(l, r, 0); through(l, r, [0], 30, [two]); l.light(0, EYE, 0); l.light(1, EYE, 0); expect(size(0, 0)).toBe(0); expect(size(0, 1)).toBeGreaterThan(0.9); expect(size(1, 0)).toBeGreaterThan(0.9);
  const q = shown(l).run.lights[0]; l.light(1, new THREE.Vector3(q.x, q.y, q.z + 2), 0); expect(size(1, 0)).toBe(0);
});
test("leaving it alone costs nothing: it ends without a word and the trail rests again", () => {
  const { l, r } = ready(), news: News[] = []; for (let k = 0; k < 120 * 70; k++) news.push(...l.update(DT, [r])); expect(news).toEqual([]); expect(l.state.kind).toBe("rest"); expect(r.charge).toBe(0.1);
  const g = ready(); jump(g.l, g.r, 0); through(g.l, g.r, [0]); g.r.x += 60; const after: News[] = []; for (let k = 0; k < 120 * 40; k++) after.push(...g.l.update(DT, [g.r])); expect(after).toEqual([]); expect(g.l.hudText(0)).toBe(""); expect(g.r.charge).toBe(0.1);
});
test("lanterns never touch the ride: the same sled ends in the same place with them out", () => {
  const go = (with_: boolean) => { const sim = new Sim(quay), s = makeSled(0, { human: 0 }); sim.startRide([s]); const l = with_ ? new Lanterns(quay, () => sim.solids, rng(2)) : null; let out = false; for (let k = 0; k < 120 * 90; k++) { sim.step([{ ...idle(), throttle: 1, steer: Math.sin(k / 200) * 0.2 }]); l?.update(DT, [{ ...s }]); out ||= l?.state.kind === "out"; } return { out, at: [s.x, s.y, s.z, s.charge] }; };
  const a = go(true), b = go(false); expect(a.at).toEqual(b.at);
});
test("a new ride clears the lights, progress and HUD for both riders", () => {
  const { l, r } = ready();
  jump(l, r, 0); through(l, r, [0]);
  expect(l.hudText(0)).not.toBe("");
  l.reset();
  expect(l.dots()).toEqual([]);
  expect([l.hudText(0), l.hudText(1)]).toEqual(["", ""]);
  expect(l.group.children.every(p => !p.visible)).toBe(true);
  expect(l.state.kind).toBe("rest");
});
