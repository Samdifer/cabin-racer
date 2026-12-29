import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Vector3 } from "three";
import { Birds, KINDS } from "../src/birds";
import { buffalo, PEAK } from "../src/buffalo";
import { Horses } from "../src/horse";
import { LEVELS } from "../src/levels";
import text from "../src/lines.json";
import { outing } from "../src/outing";
import { idle } from "../src/sim";
import { CORNER, HANG, type News, TreeHunt, type Who } from "../src/tree";
import { STARTERS } from "../src/rider";
import { Walker } from "../src/walk";
import type { Cabin } from "../src/cabin";
import { buildWorld, EDGE, farHeight, height, ICE, kindAt } from "../src/world";

const load = async (l: (typeof LEVELS)[number]) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${l.survey}.bin`).arrayBuffer())); return buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, l); };
const worlds = await Promise.all(LEVELS.map(load)), w = worlds[0];
test("on every map the hosts, the horses and the tree have room, and are not on top of each other", () => {
  worlds.forEach((w, n) => {
    const o = outing(w), all = Object.entries(o); for (const [name, p] of all) { const why = `${LEVELS[n].id} ${name}`; expect(kindAt(w, p.x, p.z), why).not.toBe(ICE); expect(Math.hypot(p.x, p.z), why).toBeLessThan(EDGE - 40); expect(w.houses.every(h => Math.hypot(h.x - p.x, h.z - p.z) > 13), why).toBe(true); const t = w.track; let near = 1e9; for (let i = 0; i < t.n; i++) near = Math.min(near, Math.hypot(t.x[i] - p.x, t.z[i] - p.z) - t.half[i]); expect(near, why).toBeGreaterThan(p.r); for (const [other, q] of all) if (other !== name) expect(Math.hypot(p.x - q.x, p.z - q.z), `${why}, ${other}`).toBeGreaterThan(p.r + q.r); }
    expect(Math.hypot(o.eric.x, o.eric.z)).toBeLessThan(75); expect(Math.hypot(o.tree.x - o.santa.x, o.tree.z - o.santa.z)).toBeGreaterThan(150);
  });
});
test("the tree is chosen, sawn, lost, strapped on again, carried in and decorated", () => {
  const samples = [{ x: 100, z: 100 }, { x: 110, z: 100 }, { x: 118, z: 100 }], h = new TreeHunt(w, samples, { x: 105, z: 95 }, { x: 200, z: 150 }, w.cabinY), news: News[] = []; h.news = n => news.push(n);
  const p: Who = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, free: true, riding: false, indoors: false, sled: { x: 0, y: 0, z: 0, yaw: 0, lost: false } }, go = (x: number, z: number) => { p.x = x; p.z = z; p.y = height(w, x, z); }, use = () => { const o = h.offer(0, p); if (!o) throw new Error(`nothing to do in ${h.step}`); o.act(); return o.text; }, run = (s: number) => { for (let t = 0; t < s; t += 1 / 60) h.update(1 / 60, t, [p]); };
  expect(h.offer(0, p)).toBeNull(); go(110, 101); expect(use()).toBe("Take the round one"); expect(h.offer(0, p)).toBeNull(); go(101, 100); use(); expect(h.kind).toBe(0);
  go(201, 151); run(0.1); let pulls = 0; while (h.step === "saw") { expect(use()).toBe("Saw"); pulls++; } expect(pulls).toBe(14); expect(h.offer(0, p)).toBeNull(); run(3); expect(h.offer(0, p)).toBeNull(); // the sled is still at the cabin
  p.sled.x = 205; p.sled.z = 152; use(); expect(h.step).toBe("haul"); p.free = false; p.riding = true; p.sled.x = 150; run(1); p.sled.lost = true; run(0.1); expect(h.step).toBe("down"); expect(h.goal(0, p)?.x).toBeLessThan(160); p.sled.lost = false; run(1); use();
  p.sled.x = 20; p.sled.z = 20; run(1); p.riding = false; p.free = true; go(22, 22); use(); expect(h.carries(0)).toBe(true); expect(h.offer(0, p)).toBeNull(); go(CORNER.x + 2, CORNER.z); p.indoors = true; use(); let hung = 0; while (h.hung < HANG) { expect(use()).toBe("Hang an ornament"); hung++; } expect(hung).toBe(11); expect(use()).toBe("Put the star on top"); expect(h.step).toBe("done"); expect(h.goal(0, p)).toBeNull();
  expect(news.filter(n => n !== "pull" && n !== "hung")).toEqual(["picked", "picked", "near", "timber", "strapped", "spilled", "strapped", "home", "lifted", "up", "full", "done"]);
});
test("ten kinds of bird, each with a hint, can be found by hint, seen in the glasses and marked once", () => {
  const b = new Birds(w), seen = new Set<string>(); for (const k of KINDS) expect(Object.keys(text)).toContain(`eric.hint.${k.id}.1`); expect(KINDS.length).toBe(10);
  for (let seed = 1; seed < 6; seed++) { b.reset(seed); b.update(1 / 60, 1, [{ x: 0, y: 0, z: 0 }]); expect(b.all.length).toBe(30); for (const q of b.all) expect(Math.hypot(q.x, q.z)).toBeLessThan(EDGE); }
  for (let bird = b.missing(0, 0, 0); bird; bird = b.missing(0, 0, 0)) { const eye = new Vector3(bird.x + 40, bird.y + 8, bird.z), got = b.aim(eye, new Vector3(bird.x, bird.y + 0.5, bird.z).sub(eye).normalize()); expect(got?.kind).toBe(bird.kind); expect(b.mark(0, bird)).toBe(true); expect(b.mark(0, bird)).toBe(false); seen.add(KINDS[bird.kind].id); } expect(seen.size).toBe(10); expect(b.near(0, b.all[0].x, b.all[0].y, b.all[0].z + 5, 0)).toBeNull();
});
test("two riders each mark the same bird once, and a new ride empties both lists", () => {
  const b = new Birds(w), bird = b.all.find(q => !q.round)!;
  const near = (who: number) => b.near(who, bird.x, bird.y, bird.z + 5, 0)?.kind;
  const hint = (who: number) => b.missing(who, bird.x, bird.z);
  expect(near(0)).toBe(bird.kind);
  expect(b.mark(0, bird)).toBe(true);
  expect(near(0)).not.toBe(bird.kind);
  expect(near(1)).toBe(bird.kind);
  expect(hint(0)?.kind).not.toBe(bird.kind);
  expect(hint(1)?.kind).toBe(bird.kind);
  expect(b.mark(1, bird)).toBe(true);
  expect(near(1)).not.toBe(bird.kind);
  expect([...b.found]).toEqual([bird.kind]);

  const twin = b.all.find(q => q !== bird && q.kind === bird.kind)!;
  for (const who of [0, 1]) {
    expect(b.mark(who, bird)).toBe(false);
    expect(b.mark(who, twin)).toBe(false);
    for (let i = 1; i < KINDS.length; i++) expect(b.mark(who, hint(who)!)).toBe(true);
    expect(hint(who)).toBeNull();
    expect(b.found.size).toBe(10);
  }
  b.reset(2);
  expect(b.found.size).toBe(0);
  for (const who of [0, 1]) {
    expect(b.mark(who, bird)).toBe(true);
    expect(b.mark(who, bird)).toBe(false);
  }
});
test("a horse gallops, stops, jumps, stays out of the cabin, and waits where you get off", () => {
  const at = outing(w).horses, herd = new Horses(w, at), cabin = { y: w.cabinY, bvh: { shapecast: () => false, raycastFirst: () => null } } as unknown as Cabin, p = new Walker(w, cabin, herd.solids, STARTERS[0].look), h = herd.all[0], run = (i: object, s: number) => { for (let k = 0; k < s * 240; k++) p.step({ ...idle(), ...i }, 1 / 240); };
  p.put(h.x + 1.5, h.z + 1.5, 0); expect(herd.near(p.x, p.z)).toBe(h); p.saddle(h); herd.update(0.01, 0); expect(h.solid.r).toBeLessThan(-2); expect(p.skis).toBe(false); expect(p.open).toBe(false);
  run({ throttle: 1 }, 3); expect(p.speed).toBeGreaterThan(5); expect(p.speed).toBeLessThan(13); let top = 0; for (let k = 0; k < 30; k++) { run({ throttle: 1, boost: true, steer: 0.4 }, 0.2); top = Math.max(top, p.speed); } expect(top).toBeGreaterThan(17); run({ drift: true, throttle: 1 }, 0.1); expect(p.flying).toBe(true); run({}, 4); expect(p.speed).toBeLessThan(0.5);
  p.x = h.x = 20; p.z = h.z = 0; p.yaw = -Math.PI / 2; run({ throttle: 1 }, 4); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(15.9); p.saddle(null); herd.update(0.01, 0); expect(p.mount).toBeNull(); expect(h.solid.r).toBeGreaterThan(1); expect(Math.hypot(h.x - p.x, h.z - p.z)).toBeLessThan(3); expect(Math.hypot(p.x - h.x, p.z - h.z)).toBeGreaterThan(1.7);
});
test("no bird is ever on the ground: each sits on top of a standing tree of its own, and moves to another when that is ridden down", () => {
  worlds.forEach((w, n) => {
    const b = new Birds(w), t = w.trees; for (const seed of [1, 2, 3]) {
      b.reset(seed); const sit = b.all.filter(q => !q.round), check = () => { expect(new Set(sit.map(q => q.tree)).size).toBe(sit.length); for (const q of sit) { const why = `${LEVELS[n].id} ${KINDS[q.kind].id}`; expect(q.tree, why).toBeGreaterThanOrEqual(0); expect(t.gone[q.tree], why).toBe(0); expect(!!t.kind[q.tree], why).toBe(KINDS[q.kind].id === "magpie"); expect(q.y - height(w, q.x, q.z), why).toBeGreaterThan(4.5); expect(Math.hypot(q.x, q.z), why).toBeLessThan(EDGE); } };
      for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) for (const q of b.district(i, j)) if (!q.round) expect(q.y - height(w, q.x, q.z), `${LEVELS[n].id} ${seed} ${KINDS[q.kind].id}`).toBeGreaterThan(4.5);
      check(); const down = sit.map(q => q.tree); for (const i of down) t.gone[i] = 14; b.update(1 / 60, 1, [{ x: 0, y: 0, z: 0 }]); check(); expect(sit.some(q => down.includes(q.tree))).toBe(false); for (const i of down) t.gone[i] = 0;
    }
  });
}, 20000);
test("the buffalo stands on the real top of Hahns Peak", () => {
  for (const w of worlds) { const [x, z] = PEAK[w.level.survey], top = farHeight(w, x, z);
    const peak = buffalo(w), b = peak.getObjectByName("buffalo")!;
    expect(b.scale.x).toBeCloseTo((70 + Math.hypot(x, z) * .05) / 30);
    expect(b.scale.toArray()).toEqual([b.scale.x,b.scale.x,b.scale.x]);
    expect(peak.getObjectByName("Hahns Peak lookout")).toBeDefined();
    for (let a = 0; a < 6.3; a += 0.4) for (const d of [150, 400]) expect(farHeight(w, x + Math.cos(a) * d, z + Math.sin(a) * d), w.level.id).toBeLessThan(top); }
});
