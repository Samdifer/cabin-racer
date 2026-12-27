import { expect, test } from "bun:test";
import { Legends } from "../src/legends";
import type { Circle } from "../src/sim";
import type { Mover } from "../src/wildlife";
import { N, SQUARE, type World } from "../src/world";

const n = 900, all = (f: (i: number) => number) => Float32Array.from({ length: n }, (_, i) => f(i));
const flat = { ...SQUARE, h: new Float32Array(N * N), grid: new Map(), nearbyHouses: () => [], trees: { n: 0, x: [], z: [], size: [], gone: [], now: 0 }, track: { open: true, n, x: all(() => 0), z: all(i => 720 - i * 1.6), tx: all(() => 0), tz: all(() => -1), half: all(() => 7) } } as unknown as World;
const drawSequence = (...list: number[]) => () => (list.length > 1 ? list.shift() : list[0]) ?? 0;
const make = (random: () => number, solids: Circle[] = []) => new Legends(flat, { puff() {} }, () => solids, random);
const rider = (human: number, x = 0, z = 0, vz = -20): Mover => ({ human, x, z, vx: 0, vz });
const run = (l: Legends, seconds: number, humans: Mover[]) => { const told = []; for (let t = 0; t < seconds; t += 0.1) told.push(...l.update(0.1, humans)); return told; };
const shown = (l: Legends) => l.group.children.filter(c => c.visible).length;

test("each comes in its turn, ahead of the rider, and then goes away for a good while", () => {
  const l = make(drawSequence(0, 0, 0, 0, 0, 0, 0.9, 0)), me = [rider(0)]; run(l, 19, me); expect(l.dots()).toEqual([]); expect(shown(l)).toBe(0);
  run(l, 2, me); expect(l.state).toMatchObject({ kind: "active", who: "yeti" }); expect(shown(l)).toBe(1); expect(l.dots()).toHaveLength(1); expect(l.dots()[0].z).toBeLessThan(-60);
  run(l, 10, me); expect(l.state.kind).toBe("idle"); expect(l.dots()).toEqual([]); expect(shown(l)).toBe(0);
  run(l, 80, me); expect(l.state.kind).toBe("idle"); run(l, 9, me); expect(l.state).toMatchObject({ kind: "active", who: "bigfoot" });
});
test("both riders are told once when near, and a distant one never", () => {
  const near = make(drawSequence(0)); expect(run(near, 28, [rider(0), rider(1, 10, 15)]).map(s => s.human).sort()).toEqual([0, 1]);
  const far = make(drawSequence(0)); expect(run(far, 28, [rider(0), rider(1, 500, 500)]).map(s => s.human)).toEqual([0]);
});
test("time only counts while somebody is out and moving", () => {
  const l = make(drawSequence(0)); run(l, 60, []); run(l, 60, [rider(0, 0, 0, 0)]); expect(l.state).toEqual({ kind: "idle", wait: 20 });
});
test("a reset sends it away at once and starts the wait again", () => {
  const l = make(drawSequence(0)); run(l, 21, [rider(0)]); expect(l.state.kind).toBe("active"); l.reset(); expect(l.state).toEqual({ kind: "idle", wait: 20 }); expect(shown(l)).toBe(0); expect(l.dots()).toEqual([]);
});
test("it stays away when there is no clear ground to cross", () => {
  const l = make(drawSequence(0), [{ x: 0, z: -120, r: 90 }]); expect(run(l, 40, [rider(0)])).toEqual([]); expect(l.state.kind).toBe("idle");
});
