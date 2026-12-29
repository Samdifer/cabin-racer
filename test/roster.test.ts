import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Vector3 } from "three";
import { type Bird, Birds, DISTRICT, KINDS } from "../src/birds";
import { BREEDS, Herds } from "../src/herds";
import { outing } from "../src/outing";
import { realistic, ROUTES, type Route } from "../src/real";
import { BANDS, bands, fill, FLOCKS, flocks, LANES } from "../src/roster";
import { rng } from "../src/util";
import { buildWorld, edge, height, ICE, key, kindAt, type World } from "../src/world";

const packed = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../src/real.bin`).arrayBuffer())), raw = packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength) as ArrayBuffer;
const only = process.env.ROUTE, valleys = (Object.keys(ROUTES) as Route[]).filter(r => !only || r === only).map(route => { const w = buildWorld(raw, realistic(route)); return { route, w, birds: new Birds(w), herds: new Herds(w, Object.values(outing(w))) }; });
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), id = (b: Bird) => KINDS[b.kind].id, home = (b: Bird) => b.round ?? b, bob = { x: -20, z: 3.1 };
const eye = (w: World, x: number, z: number) => ({ x, z, y: height(w, x, z) + 1.8, vx: 0, vz: 0 }), tally = (l: string[]) => l.reduce<Record<string, number>>((n, k) => ({ ...n, [k]: (n[k] ?? 0) + 1 }), {});
const closest = (l: { x: number; z: number }[]) => Math.min(...l.flatMap((a, i) => l.slice(i + 1).map(b => apart(a, b))));
const lake = (w: World, x: number, z: number, r: number) => { for (let d = 0; d <= r; d += 20) for (let k = 0; k < 24; k++) if (kindAt(w, x + Math.cos(k * 0.262) * d, z + Math.sin(k * 0.262) * d) === ICE) return true; return false; };
const seeds = Array.from({ length: 40 }, (_, i) => i * 251 + 1);

test("every ride on Realistic has the same number of each bird, four eagles over the lakeshore, and never a second lot", () => {
  const want = Object.fromEntries(Object.entries(FLOCKS).map(([k, [groups, each]]) => [k, groups * each]));
  for (const { route, w, birds } of valleys) for (const seed of seeds) {
    birds.reset(seed); const why = `${route} ${seed}`, eagles = birds.all.filter(b => id(b) === "eagle"), nests = birds.all.filter(b => id(b) === "nest"); expect(tally(birds.all.map(id)), why).toEqual(want); expect(birds.all.length).toBe(140);
    expect(closest(eagles.map(home)), why).toBeGreaterThan(1000); for (const e of eagles) { expect(apart(home(e), bob) - (e.round?.r ?? 0), why).toBeGreaterThan(800); expect(lake(w, home(e).x, home(e).z, 60), why).toBe(true); }
    expect(closest(nests), why).toBeGreaterThan(1000); for (const n of nests) { expect(apart(n, bob), why).toBeGreaterThan(800); expect(lake(w, n.x, n.z, 320), why).toBe(true); expect(w.trees.size[n.tree], why).toBeGreaterThan(1.3); expect(Math.min(...w.houses.map(h => apart(h, n))), why).toBeGreaterThan(300); }
    const sit = birds.all.filter(b => b.tree >= 0); expect(new Set(sit.map(b => b.tree)).size, why).toBe(sit.length); for (const b of sit) { expect(!!w.trees.kind[b.tree], why).toBe(id(b) === "magpie"); expect(b.y - height(w, b.x, b.z), why).toBeGreaterThan(4.5); } for (const b of birds.all) expect(edge(w, home(b).x, home(b).z).past, why).toBeLessThan(-29);
  }
  const { birds } = valleys[0]; for (let i = -11; i < 26; i++) for (let j = -29; j < 40; j++) expect(birds.district(i, j).length).toBe(0); expect(DISTRICT).toBe(256);
});
test("a few small flocks live round Bob's cabin, and most of the valley's birds are far from it", () => {
  for (const { route, w, birds } of valleys) for (const seed of seeds) {
    birds.reset(seed); birds.update(1 / 60, seed, [eye(w, -20, 3.1), eye(w, -20, -10)]); const why = `${route} ${seed}`, near = birds.close, kinds = new Set(near.map(id));
    expect(near.length, why).toBeGreaterThanOrEqual(6); expect(near.length, why).toBeLessThanOrEqual(9); expect(kinds.size, why).toBe(4); expect(kinds.has("eagle") || kinds.has("nest"), why).toBe(false);
    const quarter = tally(birds.all.map(b => `${home(b).x > 1500} ${home(b).z < -1000}`)); expect(Object.keys(quarter).length, why).toBe(4); expect(Math.min(...Object.values(quarter)), why).toBeGreaterThan(5);
  }
});
test("two riders share one roster, and see each other's birds without adding any", () => {
  for (const { w, birds } of valleys) { birds.reset(19); const eagles = birds.all.filter(b => id(b) === "eagle"), before = [...birds.all]; for (const a of eagles) for (const b of eagles) { birds.update(1 / 30, 9, [eye(w, a.x, a.z), eye(w, b.x, b.z)]); expect(birds.close.filter(o => id(o) === "eagle").length).toBe(a === b ? 1 : 2); expect(new Set(birds.close).size).toBe(birds.close.length); } expect(birds.all).toEqual(before); }
});
test("Eric can lead a rider to all ten kinds, flying ones too, and each can be marked in the glasses", () => {
  const { w, birds } = valleys[0]; for (const seed of [1, 7, 51]) {
    birds.reset(seed); const seen = new Set<string>(); let at = { x: 0, z: 0 };
    for (let b = birds.missing(0, at.x, at.z); b; b = birds.missing(0, at.x, at.z)) { at = { x: b.x + 25, z: b.z }; birds.update(1 / 60, 3, [eye(w, at.x, at.z)]); const from = new Vector3(b.x + 25, b.y + 3, b.z), got = birds.aim(from, new Vector3(b.x, b.y + (b.round ? 0 : 0.5), b.z).sub(from).normalize()); expect(got && id(got)).toBe(id(b)); expect(birds.mark(0, b)).toBe(true); seen.add(id(b)); }
    expect(seen.size).toBe(10); expect(birds.marked[1].size).toBe(0); expect(birds.missing(1, 0, 0)).not.toBeNull();
  }
});
test("a bird leaves a felled tree, hides when no other stands, and comes back when its own does", () => {
  const { w, birds } = valleys[0], t = w.trees; birds.reset(7); const b = birds.all.find(b => id(b) === "owl" && apart(b, bob) < 520); if (!b) throw new Error("no owl");
  const eyes = [eye(w, b.x + 20, b.z)], look = () => birds.update(1 / 60, 2, eyes), was = b.tree; look(); expect(birds.close).toContain(b);
  t.gone[was] = 14; look(); expect(b.tree).not.toBe(was); expect(birds.close).toContain(b); const now = b.tree; t.gone.fill(14); look(); expect(b.away).toBe(true); expect(birds.close.length).toBe(birds.all.filter(o => o.round && apart(o, eyes[0]) < 520).length);
  expect(birds.missing(0, b.x, b.z)?.round).toBeDefined(); expect(birds.mark(0, b)).toBe(false); expect(birds.near(0, b.x, b.y, b.z + 5, 0)).toBeNull();
  t.now = 15; look(); expect(b.tree).toBe(now); expect(b.away).toBe(false); expect(birds.close).toContain(b); t.now = 0; t.gone.fill(0);
  for (const { route, w, birds } of valleys) for (const seed of [1, 2]) {
    birds.reset(seed); const { gone } = w.trees, sit = birds.all.filter(b => b.tree >= 0), down = sit.map(b => b.tree); for (const i of down) gone[i] = 14; birds.update(1 / 60, 1, [eye(w, 0, 0)]); const moved = sit.filter(b => !b.away); expect(moved.length, route).toBeGreaterThan(100);
    for (const b of moved) { expect(down, route).not.toContain(b.tree); expect(b.y - height(w, b.x, b.z), `${route} ${seed} ${id(b)}`).toBeGreaterThan(4.5); } for (const i of down) gone[i] = 0;
  }
});
test("the whole roster shares one quiet spell after a call", () => {
  const { w, birds } = valleys[0], dice = Math.random; birds.reset(7); try { Math.random = () => 0; const heard: number[] = []; for (let k = 0; k < 1200; k++) { const b = birds.all[k % birds.all.length]; birds.update(1 / 30, k / 30, [{ x: b.x, y: b.y, z: b.z }]); if (birds.calls.length) heard.push(k / 30); } expect(heard.length).toBeGreaterThan(1); heard.slice(1).forEach((s, i) => expect(s - heard[i]).toBeGreaterThan(11.9)); } finally { Math.random = dice; } expect(w.level.id).toBe("real");
});
test("the same bands of each wild animal, apart from each other, off the lake, the lanes and Bob's yard", () => {
  for (const { route, w, herds } of valleys) for (const seed of seeds) {
    herds.reset(seed); const why = `${route} ${seed}`, kinds = tally(herds.all.map(h => h.kind)); expect(kinds, why).toEqual({ ...Object.fromEntries(BREEDS.map(b => [b, BANDS.breed])), antelope: BANDS.antelope, moose: BANDS.moose, bear: BANDS.bear }); expect(herds.all.length).toBe(34);
    const horses = herds.all.filter(h => BREEDS.some(b => b === h.kind)), dist = horses.map(h => Math.hypot(h.x, h.z)).sort((a, b) => a - b); expect(dist[0], why).toBeLessThan(700); expect(dist[1], why).toBeGreaterThan(850); expect(closest(herds.all), why).toBeGreaterThan(290);
    for (const h of herds.all) { expect(herds.open(h.x, h.z), why).toBe(true); if (h.kind === "bear") expect(Math.min(...w.houses.map(o => apart(o, h))), why).toBeGreaterThan(280); if (h.kind === "moose") expect(lake(w, h.x, h.z, 640), why).toBe(true); for (const [x, n] of LANES.flat()) expect(apart(h, { x, z: -n }), why).toBeGreaterThan(30); }
  }
});
test("no wild animal walks onto Kitty's lanes or the ice when a sled chases it", () => {
  for (const { w, herds } of valleys) { herds.reset(rng(4)() * 1e6); for (const h of herds.all) for (let k = 0; k < 200; k++) { herds.update(1 / 20, [{ ...eye(w, h.home.x + 40, h.home.z), vx: 25 }]); if (k % 20) continue; for (const a of h.all ?? []) { expect(kindAt(w, a.x, a.z)).not.toBe(ICE); for (const [x, n] of LANES.flat()) expect(apart(a, { x, z: -n })).toBeGreaterThan(12); } } }
}, 20000);
test("places too close together still take all four, as far apart as they go, and too few places take what there is", () => {
  const self = (p: { x: number; z: number }) => p, any = () => true, row = [0, 10, 20, 30, 40].map(x => ({ x, z: 0 })), ring = Array.from({ length: 40 }, (_, i) => ({ x: Math.cos(i * Math.PI / 20) * 500, z: Math.sin(i * Math.PI / 20) * 500 }));
  for (const seed of seeds) {
    const four = fill(4, 1200, row, self, any, rng(seed)); expect(new Set(four).size).toBe(4); expect(closest(fill(2, 1500, ring, self, any, rng(seed)))).toBeCloseTo(1000, 3);
    expect(fill(4, 1200, row, self, p => p.x > 15, rng(seed)).length).toBe(3); expect(fill(4, 1200, row, self, () => false, rng(seed))).toEqual([]);
  }
});
test("one small aspen wood holds all eight groups of magpies, though none of it is near Bob's", () => {
  const { w } = valleys[0], mid = { x: w.x0 + (w.cols * w.cell) / 2, z: w.z0 + (w.rows * w.cell) / 2 }, wood = Array.from({ length: 64 }, (_, i) => ({ x: mid.x + ((i % 8) - 3.5) * 26, z: mid.z + ((i >> 3) - 3.5) * 26 })), n = wood.length, grid = new Map<number, number[]>(); wood.forEach((p, i) => { const k = key(p.x, p.z); grid.set(k, [...(grid.get(k) ?? []), i]); });
  const small: World = { ...w, grid, houses: [-45, 45].flatMap(a => [-45, 45].map(b => ({ ...w.houses[0], x: mid.x + a, z: mid.z + b }))), trees: { n, x: Float32Array.from(wood, p => p.x), z: Float32Array.from(wood, p => p.z), y: Float32Array.from(wood, p => height(w, p.x, p.z)), size: new Float32Array(n).fill(1), kind: new Uint8Array(n).fill(1), gone: new Float32Array(n), now: 0 } };
  for (const seed of seeds) { const { perches, circles } = flocks(small, rng(seed)); expect(tally(perches.map(p => p.id))).toEqual({ magpie: 24 }); expect(new Set(perches.map(p => p.tree)).size).toBe(24); expect(circles.filter(c => c.id === "eagle").length).toBe(4); }
});
test("a breed keeps its four bands when one meadow is all there is, and no meadow at all is no trouble", () => {
  const { w, herds } = valleys[0]; herds.reset(7); const far = herds.all.filter(h => h.kind === "paint").at(-1); if (!far) throw new Error("no paints"); const mid = (v: number, from: number) => from + (Math.floor((v - from) / 64) + 0.5) * 64, x = mid(far.x, w.x0), z = mid(far.z, w.z0);
  const meadow = Array.from({ length: 49 }, (_, i) => ({ x: x + ((i % 7) - 3) * 6, z: z + (Math.floor(i / 7) - 3) * 6, wood: 0 })), got = bands(w, meadow, ["paint"], rng(3)); expect(got.filter(h => h.kind === "paint").length).toBe(BANDS.breed); expect(closest(got)).toBeGreaterThan(5); expect(bands(w, [], ["paint"], rng(3))).toEqual([]);
});
test("the same seed gives the same valley, and another seed another", () => {
  const { birds, herds } = valleys[0], say = (seed: number) => { birds.reset(seed); herds.reset(seed); return [...birds.all.map(b => `${b.kind} ${home(b).x} ${home(b).z}`), ...herds.all.map(h => `${h.kind} ${h.x} ${h.z}`)]; }, one = say(7), two = say(8); expect(say(7)).toEqual(one); expect(two.filter(s => one.includes(s)).length).toBeLessThan(20);
});

test("thin woods 300 metres from the cabin still hold a flock of magpies in the aspens and chickadees in the evergreens", () => {
  const { w } = valleys[0];
  const grove = (x: number, z: number, kind: number) => Array.from({ length: 9 }, (_, i) => ({ x: x + (i % 3) * 8, z: z + Math.floor(i / 3) * 8, kind })), wood = [...grove(-300, 0, 1), ...grove(0, 300, 0)], n = wood.length, grid = new Map<number, number[]>();
  wood.forEach((p, i) => { const k = key(p.x, p.z); grid.set(k, [...(grid.get(k) ?? []), i]); });
  const thin: World = { ...w, grid, trees: { n, x: Float32Array.from(wood, p => p.x), z: Float32Array.from(wood, p => p.z), y: Float32Array.from(wood, p => height(w, p.x, p.z)), size: new Float32Array(n).fill(1), kind: Uint8Array.from(wood, p => p.kind), gone: new Float32Array(n), now: 0 } };
  const seen = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const { perches } = flocks(thin, rng(seed)), count = (id: string) => perches.filter(p => p.id === id).length; seen.add(`${count("magpie")} ${count("chickadee")}`);
    expect(new Set(perches.map(p => p.tree)).size).toBe(perches.length); for (const p of perches) expect(p.id).toBe(wood[p.tree].kind ? "magpie" : "chickadee");
  }
  expect([...seen].sort()).toEqual(["0 4", "3 0", "3 4"]);
});
