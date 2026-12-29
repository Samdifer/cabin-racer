import { expect, test } from "bun:test";
import { Vector3 } from "three";
import type { Bird } from "../src/birds";
import type { Breed } from "../src/herds";
import { Legends, WHO } from "../src/legends";
import { optics, type Target } from "../src/optics";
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
  const l = make(drawSequence(0, 0, 0, 0, 0, 0, 0.9, 0)), me = [rider(0)]; run(l, 99, me); expect(l.dots()).toEqual([]); expect(shown(l)).toBe(0);
  run(l, 2, me); expect(l.state).toMatchObject({ kind: "active", who: "yeti" }); expect(shown(l)).toBe(1); expect(l.dots()).toHaveLength(1); expect(l.dots()[0].z).toBeLessThan(-60);
  run(l, 10, me); expect(l.state.kind).toBe("idle"); expect(l.dots()).toEqual([]); expect(shown(l)).toBe(0);
  run(l, 435, me); expect(l.state.kind).toBe("idle"); run(l, 14, me); expect(l.state).toMatchObject({ kind: "active", who: "bigfoot" });
});
test("both waits are five times the 20 to 45 and 90 to 180 seconds they used to be", () => {
  for (const [roll, first, later] of [[0, 100, 450], [1, 225, 900]]) {
    const l = make(drawSequence(roll)); expect(l.state).toEqual({ kind: "idle", wait: first });
    l.summon("yeti", rider(0), false); run(l, 9, [rider(0)]); expect(l.state.kind).toBe("idle"); expect(l.state.kind === "idle" && l.state.wait).toBeWithin(later - 3, later + 0.01);
  }
});
test("both riders are told once when near, and a distant one never", () => {
  const near = make(drawSequence(0)); expect(run(near, 108, [rider(0), rider(1, 10, 15)]).map(s => s.human).sort()).toEqual([0, 1]);
  const far = make(drawSequence(0)); expect(run(far, 108, [rider(0), rider(1, 500, 500)]).map(s => s.human)).toEqual([0]);
});
test("time only counts while somebody is out and moving", () => {
  const l = make(drawSequence(0)); run(l, 60, []); run(l, 60, [rider(0, 0, 0, 0)]); expect(l.state).toEqual({ kind: "idle", wait: 100 });
});
test("a reset sends it away at once and starts the wait again", () => {
  const l = make(drawSequence(0)); run(l, 101, [rider(0)]); expect(l.state.kind).toBe("active"); l.reset(); expect(l.state).toEqual({ kind: "idle", wait: 100 }); expect(shown(l)).toBe(0); expect(l.dots()).toEqual([]);
});
test("it stays away when there is no clear ground to cross", () => {
  const l = make(drawSequence(0), [{ x: 0, z: -120, r: 90 }]); expect(run(l, 140, [rider(0)])).toEqual([]); expect(l.state.kind).toBe("idle");
});

type Scene = Parameters<typeof optics>[0];
const lens = (l: Legends, o: Partial<Scene> = {}) => optics({ world: flat, birds: { aim: () => null, point: () => {} }, herds: { horses: () => [] }, legends: l, blocked: () => 2, solids: () => [], storm: () => 0, ...o });
const eye = new Vector3(0, 2.4, 0), kind = (t: Target | null) => t && (t.type === "legend" ? t.who : t.type);
const toward = (l: Legends, from = eye, off = 0) => { const t = l.target()!; return new Vector3(t.x, t.y, t.z).sub(from).normalize().applyAxisAngle(new Vector3(0, 1, 0), off); };
test("in Free Ride a rider at any speed can brake, get off and center either one; in a race it is gone by then", () => {
  for (const who of WHO) for (const speed of [15, 40, 100]) for (const linger of [true, false]) {
    const l = make(drawSequence(0)); expect(l.summon(who, rider(0, 0, 0, -speed), linger)).toBe(true); let z = 0, v = speed, told = -1, off = 0, t = 0;
    for (; off < 8 && t < 60; t += 0.1) { if (l.update(0.1, [rider(0, 0, z, -v)], linger).length) told = t; if (told >= 0 && t > told + 2) v = Math.max(0, v - 2); z -= v * 0.1; if (told >= 0 && v === 0) off += 0.1; }
    const at = new Vector3(0, 2.4, z); expect(told, `${who} ${speed}`).toBeGreaterThanOrEqual(0); expect(l.target() ? kind(lens(l)(at, toward(l, at))) : null, `${who} ${speed} ${linger}`).toBe(linger ? who : null);
  }
});
test("the binoculars name a legend only while it is out, near the middle and in the open", () => {
  for (const who of WHO) {
    const l = make(drawSequence(0)); expect(l.target()).toBeNull(); l.summon(who, rider(0)); run(l, 4, [rider(0)]); const dir = toward(l), t = l.target()!;
    expect(kind(lens(l)(eye, dir))).toBe(who); expect(lens(l)(eye, toward(l, eye, 0.12))).toBeNull(); expect(lens(l)(eye, toward(l, eye, Math.PI))).toBeNull();
    expect(lens(l, { blocked: () => 0.5 })(eye, dir)).toBeNull(); expect(lens(l, { solids: () => [{ x: t.x / 2, z: t.z / 2, r: 3, top: 40 }] })(eye, dir)).toBeNull();
    l.reset(); expect(lens(l)(eye, dir)).toBeNull();
  }
});
test("a bird, a horse and a legend are told apart by which is nearer the middle", () => {
  const l = make(drawSequence(0)); l.summon("bigfoot", rider(0)); run(l, 4, [rider(0)]); const t = l.target()!, horse = { breed: "paint" as Breed, x: t.x + 12, y: 2, z: t.z, r: 1.6 };
  const herds = { horses: () => [horse] as never }, at = (x: number, y: number, z: number) => new Vector3(x, y, z).sub(eye).normalize();
  expect(kind(lens(l, { herds })(eye, toward(l)))).toBe("bigfoot"); expect(kind(lens(l, { herds })(eye, at(horse.x, horse.y, horse.z)))).toBe("horse");
  const bird = { kind: 2, x: t.x, y: t.y + 14, z: t.z } as Bird, birds: Scene["birds"] = { aim: () => bird, point: (e, b, a) => { a.yaw = Math.atan2(b.x - e.x, e.z - b.z); a.pitch = Math.atan2(b.y - e.y, Math.hypot(b.x - e.x, b.z - e.z)); } };
  expect(kind(lens(l, { birds })(eye, toward(l)))).toBe("bigfoot"); expect(kind(lens(l, { birds })(eye, at(bird.x, bird.y, bird.z)))).toBe("bird");
});
