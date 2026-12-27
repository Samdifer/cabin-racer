import { expect, test } from "bun:test";
import { LEVELS } from "../src/levels";
import { LOW, RANGE, signposts, SPARE, Tank } from "../src/outpost";
import { layTrack, nearest, STEP } from "../src/track";
import { SLO, TOWNS, VALLEY } from "../src/valley";

const t = layTrack(VALLEY), signs = signposts(t), miles = (s: string) => Number(/([\d.]+) MI/.exec(s)?.[1]);
test("one trail passes every place of every track, and the pumps", () => {
  const off = (x: number, z: number) => { const i = nearest(t, x, z); return Math.hypot(t.x[i] - x, t.z[i] - z); };
  for (const [name, [x, n]] of TOWNS) expect([name, off(x, -n) < 40]).toEqual([name, true]); expect(off(SLO.pumps[0], -SLO.pumps[1])).toBeGreaterThan(18);
  expect(VALLEY.jumps.length).toBeGreaterThan(10); expect(VALLEY.calves?.length).toBeGreaterThan(LEVELS.reduce((n, l) => n + (l.calves?.length ?? 0), 0)); expect(VALLEY.outpost).toBe(true); for (const l of LEVELS) expect(l.outpost).toBeUndefined();
});
test("whoever follows the arrows gets from the cabin to the gas on what is in the tank", () => {
  // Ride forward from the start line, and at every arrow change to the lane it points at.
  const gas = nearest(t, SLO.pumps[0], -SLO.pumps[1]), arrows = signs.filter(p => p.sub.startsWith("TURN")).map(p => ({ i: nearest(t, p.x, p.z), text: p.text })); let i = 0, way = 0;
  for (let n = 0; i !== gas && n < t.n; n++) {
    const a = arrows.find(p => p.i === i); if (!a) { i = (i + 1) % t.n; way += STEP; continue; }
    const want = miles(a.text) * 1609, found = Array.from({ length: t.n }, (_, k) => k).filter(k => Math.hypot(t.x[k] - t.x[i], t.z[k] - t.z[i]) < 130 && Math.abs(((gas - k + t.n) % t.n) * STEP - want) < 260); expect(found.length).toBeGreaterThan(0); i = found[0]; way += 100;
  }
  expect(i).toBe(gas); expect(way).toBeLessThan(RANGE * 0.6);
});
test("signs stand beside the trail, never on it, and count down to the next place", () => {
  expect(signs.length).toBeGreaterThan(12); expect(signs.length).toBeLessThan(40);
  for (const p of signs) { const i = nearest(t, p.x, p.z), d = Math.hypot(t.x[i] - p.x, t.z[i] - p.z); expect(d).toBeGreaterThan(t.half[i] + 2); expect(miles(p.text)).toBeGreaterThan(0); expect(p.text.length).toBeLessThan(28); }
});
test("a tank runs low once, runs out, and Tom Collins helps before you have to walk", () => {
  const k = new Tank(), news: string[] = []; let way = 0; while (news.length < 2 && way < RANGE * 3) { const n = k.step(0.1, 3, false, false); way += 3; if (n) news.push(n); } expect(news).toEqual(["low", "out"]); expect(k.left).toBeCloseTo(SPARE); expect(way).toBeGreaterThan(RANGE * 0.6 - 10);
  for (let n = 0; n < 400; n++) expect(k.step(0.1, 3, false, false)).toBeNull(); expect(k.left).toBeLessThan(LOW); // it does not nag
  const soft = new Tank(), hard = new Tank(); soft.step(1, 100, false, false); hard.step(1, 100, true, false); expect(hard.left).toBeLessThan(soft.left);
});
test("the pump fills it up, says so once, and starts over only after a ride", () => {
  const k = new Tank(), said: string[] = []; for (let n = 0; n < 200; n++) { const s = k.step(0.1, 0, false, true); if (s) said.push(s); } expect(said).toEqual(["full"]); expect(k.left).toBe(1); k.step(1, RANGE * 0.02, false, false); expect(k.step(0.1, 0, false, true)).toBeNull(); expect(k.filling).toBe(false);
});
