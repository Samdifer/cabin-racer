import { expect, setDefaultTimeout, test } from "bun:test";
import { gunzipSync } from "bun";
import { Box3, type BufferGeometry, type Mesh, Vector3 } from "three";
import { FIT, person, sledShape } from "../src/figure";
import { Kit } from "../src/kit";
import { LEVELS } from "../src/levels";
import { EXTRAS, FIGURES, type Handling, handling, HATS, isPrize, type Look, PRIZE_SLEDS, type SledId, SLEDS, starter, STARTERS, STOCK_SLEDS, surprise, tidy, TRAITS } from "../src/rider";
import { mount, Rig } from "../src/rig";
import { DT, makeSled, Sim } from "../src/sim";
import { restore } from "../src/ui";
import { buildWorld } from "../src/world";
setDefaultTimeout(60_000);

const read = async (name: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${name}.bin`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const w = buildWorld(await read(LEVELS[0].survey), LEVELS[0]), kit = new Kit(await read("cabin")), HULL = 0xe34d22, TRIM = 0x2b3a55, look = STARTERS[0].look;
const traits = Object.keys(TRAITS) as (keyof Handling)[], all = Object.keys(SLEDS) as SledId[];

interface Brick { points: Vector3[]; normals: Vector3[]; volume: number; box: Box3 }
function bricks(g: BufferGeometry, dy = 0, dz = 0): Brick[] {
  const p = g.attributes.position, f = g.index!, parent = Array.from({ length: p.count }, (_, i) => i), partOf = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let k = 0; k < f.count; k += 3) for (const j of [1, 2]) parent[partOf(f.getX(k + j))] = partOf(f.getX(k));
  const out = new Map<number, Brick>(), at = (i: number) => new Vector3().fromBufferAttribute(p, i).add(new Vector3(0, dy, dz)), of = (i: number) => { const r = partOf(i); let b = out.get(r); if (!b) out.set(r, b = { points: [], normals: [], volume: 0, box: new Box3() }); return b; };
  for (let i = 0; i < p.count; i++) { const b = of(i), v = at(i); b.points.push(v); b.box.expandByPoint(v); }
  for (let k = 0; k < f.count; k += 3) { const [a, b, c] = [0, 1, 2].map(j => at(f.getX(k + j))), q = of(f.getX(k)), n = b.clone().sub(a).cross(c.clone().sub(a)); q.volume += a.dot(n) / 6; if (n.lengthSq() > 1e-10) q.normals.push(n.normalize()); }
  return [...out.values()];
}
/** How deep two bricks sit in each other, measured along the faces of both. */
function overlap(a: Brick, b: Brick) {
  if (!a.box.intersectsBox(b.box)) return 0; let least = Infinity;
  for (const n of [...a.normals, ...b.normals]) { const s = [a, b].map(q => { const d = q.points.map(v => v.dot(n)); return [Math.min(...d), Math.max(...d)]; }); least = Math.min(least, s[0][1] - s[1][0], s[1][1] - s[0][0]); if (least <= 0) return 0; }
  return least;
}
const deepest = (id: SledId, l: Look) => { const sled = bricks(sledShape(id, kit, HULL, TRIM)), { lift, seat } = FIT[id]; let worst = 0; for (const r of bricks(person(l, "ride"), lift, seat)) for (const s of sled) worst = Math.max(worst, overlap(r, s)); return worst; };

test("earned sleds stay locked: saves, Surprise and the cast only ever give a starter", () => {
  expect([...STOCK_SLEDS, ...PRIZE_SLEDS]).toEqual(all as never);
  for (const id of PRIZE_SLEDS) {
    const mine = { ...STARTERS[1], name: "Sam", sled: id, hull: 0x2c7a3f, built: true };
    expect(tidy(mine, STARTERS[1])).toEqual({ ...mine, sled: STARTERS[1].sled }); expect(restore({ settings: { riders: [mine, { model: id }] } }).settings.riders.map(r => r.sled)).toEqual(["Aspen", "Aspen"]);
    expect(tidy(mine, STARTERS[1], [...STOCK_SLEDS, id])).toEqual(mine); expect(tidy({ ...mine, sled: "toString" }, STARTERS[1], all).sled).toBe("Aspen"); expect(starter(id)).toBe("Aspen");
  }
  for (const id of STOCK_SLEDS) { expect(starter(id)).toBe(id); expect(tidy({ sled: id }, STARTERS[0]).sled).toBe(id); }
  const r = structuredClone(STARTERS[0]), seen = new Set<SledId>(), more = new Set<SledId>();
  for (let i = 0; i < 400; i++) { surprise(r); seen.add(r.sled); surprise(r, Math.random, [...STOCK_SLEDS, "Otter"]); more.add(r.sled); }
  expect([...seen].sort()).toEqual([...STOCK_SLEDS].sort()); expect([...more].sort()).toEqual([...STOCK_SLEDS, "Otter"].sort() as SledId[]);
});
test("an earned sled is a trade: inside the starters' range, never faster than the Comet, never better or worse at everything", () => {
  for (const id of PRIZE_SLEDS) {
    for (const t of traits) { const s = STOCK_SLEDS.map(k => handling(k)[t]); expect(handling(id)[t]).toBeGreaterThanOrEqual(Math.min(...s)); expect(handling(id)[t]).toBeLessThanOrEqual(Math.max(...s)); }
    expect(SLEDS[id].top).toBeLessThan(SLEDS.Comet.top); for (const k of STOCK_SLEDS) { expect(traits.some(t => handling(id)[t] < handling(k)[t])).toBe(true); expect(traits.some(t => handling(id)[t] > handling(k)[t])).toBe(true); }
  }
});
test.each([...PRIZE_SLEDS])("%s: solid bricks on the snow, both paints on it, and no heavier to draw than the kit's own sled", id => {
  const g = sledShape(id, kit, HULL, TRIM), list = bricks(g), box = new Box3().setFromBufferAttribute(g.attributes.position as never), c = g.attributes.color, seen = new Set<string>();
  for (const b of list) expect(b.volume).toBeGreaterThan(0);
  expect(Math.abs(box.min.y)).toBeLessThan(0.01); expect(box.max.x).toBeCloseTo(-box.min.x, 5);
  for (let i = 0; i < c.count; i++) seen.add([c.getX(i), c.getY(i), c.getZ(i)].map(q => q.toFixed(3)).join()); expect(seen.size).toBeGreaterThan(5);
  const other = sledShape(id, kit, 0x027f91, 0xf2a900).attributes.color; let changed = 0; for (let i = 0; i < c.count; i++) if (c.getX(i) !== other.getX(i)) changed++; expect(changed / c.count).toBeGreaterThan(0.3);
  expect(g.index!.count).toBeLessThan(sledShape("Aspen", kit, HULL, TRIM).index!.count);
});
test("three outlines nobody mixes up: the hoop, the curl and the fins, one ski or two", () => {
  const seen = (id: SledId) => { const g = sledShape(id, kit, HULL, TRIM), box = new Box3().setFromBufferAttribute(g.attributes.position as never), list = bricks(g); return { box, high: list.filter(b => b.box.max.y > 2.5), skis: list.filter(b => b.box.min.y < 0.02 && b.box.max.y < 0.2 && b.box.max.z - b.box.min.z > 1.5).map(b => b.box.getCenter(new Vector3()).x) }; };
  const badger = seen("Badger"), otter = seen("Otter"), kestrel = seen("Kestrel"), long = (s: { box: Box3 }) => s.box.max.z - s.box.min.z;
  expect(badger.box.max.y).toBeGreaterThan(3.9); expect(long(badger)).toBeLessThan(long(otter)); expect(long(badger)).toBeLessThan(long(kestrel));
  for (const b of otter.high) expect(b.box.min.z).toBeGreaterThan(1.7); expect(otter.high.length).toBeGreaterThan(1); for (const b of kestrel.high) expect(Math.abs(b.box.getCenter(new Vector3()).x)).toBeGreaterThan(0.9);
  expect([badger, otter, kestrel].map(s => s.skis.length)).toEqual([2, 2, 1]); expect(kestrel.skis[0]).toBeCloseTo(0, 5);
});
test.each([...PRIZE_SLEDS])("%s: the rider sits on it with hands on the bar, in any hat, coat or cape, and nothing but the grips is inside them", id => {
  const { seat, lift } = FIT[id], sled = bricks(sledShape(id, kit, HULL, TRIM)), hand = new Box3(new Vector3(0.57, 1.57 + lift, seat - 1.51), new Vector3(0.87, 1.87 + lift, seat - 1.21));
  expect(sled.some(b => b.box.intersectsBox(hand))).toBe(true); expect(sled.some(b => b.box.containsPoint(new Vector3(0, 0.86 + lift, seat)))).toBe(true); expect(sled.some(b => b.box.containsPoint(new Vector3(0.78, 0.2 + lift, seat - 0.74)))).toBe(true);
  for (const figure of Object.keys(FIGURES) as Look["figure"][]) for (const hat of Object.keys(HATS) as Look["hat"][]) for (const extra of Object.keys(EXTRAS) as Look["extra"][]) expect(deepest(id, { ...look, figure, hat, extra }), `${figure} ${hat} ${extra}`).toBeLessThan(0.18);
});
test.each([...PRIZE_SLEDS])("%s: lamps are fixed to it, the wings clear the rider and the sled, and the flaps move", id => {
  const { all: parts } = mount(kit, id, HULL, TRIM, look), sled = bricks((parts[0] as Mesh).geometry); for (const lamp of parts.slice(2)) { const l = bricks((lamp as Mesh).geometry)[0]; expect(sled.some(b => overlap(l, b) > 0 || l.box.clone().expandByScalar(0.03).intersectsBox(b.box))).toBe(true); }
  const s = makeSled(0, { human: 0, model: id }), rig = new Rig(s, kit, w, look, TRIM), body = rig.rider.parent!, wings = body.children.filter(o => o.name === "wing") as Mesh[], shapes = wings.map(p => p.geometry); expect(wings.length).toBe(2); expect(wings.every(p => !p.visible)).toBe(true);
  const sim = new Sim(w); sim.startRide([s]); sim.wings(s); expect(s.flight).not.toBeNull(); s.flight!.aileron = 1; for (let k = 0; k < 90; k++) rig.sync(1, DT, k * DT);
  expect(wings.every(p => p.visible && Math.abs(Math.abs(p.scale.x) - 1) < 1e-6)).toBe(true); expect(wings.map(p => p.geometry)).toEqual(shapes); const [l, r] = wings.map(p => p.getObjectByName("aileron")!.rotation.x); expect(l * r).toBeLessThan(0);
  const { y, z, span } = FIT[id].wing, panel = new Box3(new Vector3(0.95, y - 0.06, z - 0.45), new Vector3(0.8 + span, y + 0.3, z + 0.7)); for (const b of [...sled, ...bricks(person(look, "ride"), FIT[id].lift, FIT[id].seat)]) expect(b.box.intersectsBox(panel)).toBe(false); rig.dispose();
});
test("the same sled in the same paint is drawn once", () => { for (const id of PRIZE_SLEDS) { const [a, b] = [0, 1].map(() => (mount(kit, id, HULL, TRIM, look).all[0] as Mesh).geometry); expect(a).toBe(b); expect(isPrize(id)).toBe(true); } });
test("all seven finish close enough that any of them can win", () => {
  const time = all.map((model, i) => { const s = new Sim(w), q = makeSled(i, { model, skill: 1 }); s.startRace([q], 1); for (let k = 0; k < 150 / DT && !q.done; k++) s.step([]); expect(q.done).toBeGreaterThan(30); return q.done; });
  console.log("lap by sled", all.map((m, i) => `${m} ${time[i].toFixed(1)}`).join(", ")); expect(Math.max(...time) / Math.min(...time)).toBeLessThan(1.12);
});
