import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { gunzipSync } from "bun";
import { Vector3 } from "three";
import { type Bird, Birds, KINDS } from "../src/birds";
import { mammals } from "../src/gear";
import { type Breed, BREEDS, Herds, HORSE_NAMES, VIEW } from "../src/herds";
import { logButtons } from "../src/journal";
import { breedCount, Logbook, markBreed } from "../src/logbook";
import { claim, optics, range } from "../src/optics";
import { outing } from "../src/outing";
import { obstacles } from "../src/pvp";
import { STARTERS } from "../src/rider";
import type { Circle } from "../src/sim";
import type { Settings } from "../src/ui";
import { VALLEY } from "../src/valley";
import { buildWorld, height, key, type World } from "../src/world";
setDefaultTimeout(60_000);

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/valley.bin`).arrayBuffer()));
const world = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, VALLEY);
const herds = new Herds(world, Object.values(outing(world))), blocked = obstacles(world, { y: world.cabinY, bvh: { raycastFirst: () => null } });
const rider = (x: number, z: number) => ({ x, z, y: height(world, x, z), vx: 0, vz: 0 }), eyes = (x: number, z: number) => new Vector3(x, height(world, x, z) + 2.4, z);
type Seen = ReturnType<Herds["horses"]>[number];
const toward = (eye: Vector3, h: { x: number; y: number; z: number }, off = 0) => new Vector3(h.x, h.y, h.z).sub(eye).normalize().applyAxisAngle(new Vector3(0, 1, 0), off);
const noBirds = { aim: (): Bird | null => null, point: () => {} };

/** Open, level ground with nothing on it but what a test puts there. The first horse stands 100 m north. */
const home = herds.sites.find(s => { const e = eyes(s.x, s.z); return [-3, 0, 3].every(x => blocked(e, new Vector3(s.x + x * 10, height(world, s.x + x * 10, s.z - 100) + 2, s.z - 100)) > 1); })!;
function stage(horses: Seen[], o: { trees?: { x: number; z: number; size?: number; aspen?: boolean; gone?: number }[]; solids?: Circle[]; storm?: number; birds?: Pick<Birds, "aim" | "point"> } = {}) {
  const t = o.trees ?? [], grid = new Map<number, number[]>(); t.forEach((a, i) => { const k = key(a.x, a.z); grid.set(k, [...(grid.get(k) ?? []), i]); });
  const w: World = { ...world, grid, trees: { n: t.length, x: Float32Array.from(t, a => a.x), z: Float32Array.from(t, a => a.z), y: Float32Array.from(t, a => height(world, a.x, a.z)), size: Float32Array.from(t, a => a.size ?? 1), kind: Uint8Array.from(t, a => +!!a.aspen), gone: Float32Array.from(t, a => a.gone ?? 0), now: 0 } };
  const list = { now: horses }; return { list, look: optics({ world: w, birds: o.birds ?? noBirds, herds: { horses: () => list.now }, blocked, solids: () => o.solids ?? [], storm: () => o.storm ?? 0 }) };
}
const horse = (breed: Breed, dx = 0, dz = -100): Seen => ({ breed, x: home.x + dx, z: home.z + dz, y: height(world, home.x + dx, home.z + dz) + 2, r: 1.6 });
const eye = eyes(home.x, home.z), half = (h: Seen) => ({ x: (eye.x + h.x) / 2, z: (eye.z + h.z) / 2 });
const breedOf = (t: ReturnType<ReturnType<typeof optics>>) => t?.type === "horse" ? t.breed : t?.type ?? null;

test("every breed can be named where its own herd stands and walks, and only from a herd that is drawn", () => {
  const named = new Set<Breed>();
  for (const breed of BREEDS) for (const h of herds.all.filter(h => h.kind === breed)) {
    if (named.has(breed)) break;
    for (let a = 0; a < 8 && !named.has(breed); a++) {
      const x = h.home.x + Math.sin(a * 0.785) * 95, z = h.home.z + Math.cos(a * 0.785) * 95, look = optics({ world, birds: noBirds, herds, blocked, solids: () => [], storm: () => 0 });
      herds.reset(1); for (let k = 0; k < 90; k++) herds.update(1 / 30, [rider(x, z)]);
      const near = herds.horses().filter(o => o.breed === breed && Math.hypot(o.x - x, o.z - z) < 200), e = eyes(x, z), got = near.map(o => look(e, toward(e, o))).find(t => t?.type === "horse");
      if (got?.type === "horse") { expect(got.breed).toBe(breed); expect(near.some(o => o.x === got.x && o.z === got.z)).toBe(true); named.add(breed); }
    }
  }
  expect([...named].sort()).toEqual([...BREEDS].sort());
});
test("horses are what the picture has: awake beyond the drawing distance is not enough, and a new ride forgets them", () => {
  herds.reset(1); const h = herds.all.find(h => h.kind === "paint")!, put = (d: number) => herds.update(1 / 60, [rider(h.home.x + d, h.home.z)]), mine = () => herds.horses().filter(o => Math.hypot(o.x - h.x, o.z - h.z) < 60).length;
  put(VIEW - 20); expect(h.all).not.toBeNull(); expect(mine()).toBe(h.all!.length);
  put(VIEW + 20); expect(h.all).not.toBeNull(); expect(mine()).toBe(0);
  put(100); expect(mine()).toBeGreaterThan(0); herds.reset(1); expect(herds.horses()).toEqual([]);
});
test("a herd drawn for the other rider is out of reach of this one", () => {
  herds.reset(1); const h = herds.all.find(h => h.kind === "draft")!, far = rider(h.home.x + VIEW + 150, h.home.z); herds.update(1 / 60, [far, rider(h.home.x + 60, h.home.z)]);
  const e = eyes(far.x, far.z), o = herds.horses().filter(o => o.breed === "draft").find(o => Math.hypot(o.x - h.x, o.z - h.z) < 60)!; expect(o).toBeDefined();
  const open = optics({ world, birds: noBirds, herds, blocked: () => Infinity, solids: () => [], storm: () => 0 }); expect(open(e, toward(e, o))).toBeNull();
});
test("the lock forgives a near miss and lets go of a horse a good way off the middle", () => {
  const h = horse("friesian"), { look, list } = stage([h]);
  expect(breedOf(look(eye, toward(eye, h)))).toBe("friesian"); expect(breedOf(look(eye, toward(eye, h, 0.05)))).toBe("friesian"); expect(look(eye, toward(eye, h, 0.09))).toBeNull(); expect(look(eye, toward(eye, h, Math.PI))).toBeNull();
  const dir = toward(eye, h); list.now = [horse("friesian", 3)]; expect(breedOf(look(eye, dir))).toBe("friesian"); list.now = [horse("friesian", 30)]; expect(look(eye, dir)).toBeNull(); list.now = []; expect(look(eye, dir)).toBeNull();
});
test("the breed nearest the middle wins, then the nearer one", () => {
  const a = horse("paint", -4), b = horse("draft", 4), { look } = stage([a, b]); expect(breedOf(look(eye, toward(eye, a)))).toBe("paint"); expect(breedOf(look(eye, toward(eye, b)))).toBe("draft");
  const front = horse("thoroughbred", 0, -90), back = horse("paint"); expect(breedOf(stage([back, front]).look(eye, toward(eye, back)))).toBe("thoroughbred");
});
test("evergreens hide a horse; aspens, felled trees and trees behind it do not", () => {
  const h = horse("paint"), at = half(h), dir = toward(eye, h), sees = (trees: Parameters<typeof stage>[1]) => breedOf(stage([h], trees).look(eye, dir));
  expect(sees({ trees: [{ ...at, size: 1.2 }] })).toBeNull();
  expect(sees({ trees: [{ ...at, size: 1.2, aspen: true }] })).toBe("paint"); expect(sees({ trees: [{ ...at, size: 1.2, gone: 5 }] })).toBe("paint"); expect(sees({ trees: [{ ...at, size: 0 }] })).toBe("paint");
  expect(sees({ trees: [{ x: at.x + 9, z: at.z, size: 1.2 }] })).toBe("paint"); expect(sees({ trees: [{ x: h.x, z: h.z - 9, size: 1.2 }] })).toBe("paint");
});
test("buildings hide a horse; posts, a low roof under the line of sight and the cabin's bumper do not", () => {
  const h = horse("draft"), at = half(h), floor = height(world, at.x, at.z), dir = toward(eye, h), sees = (c: Partial<Circle>) => breedOf(stage([h], { solids: [{ ...at, r: 3, ...c }] }).look(eye, dir));
  expect(sees({ top: floor + 40 })).toBeNull(); expect(sees({ top: floor - 40 })).toBe("draft"); expect(sees({ r: 0.4 })).toBe("draft"); expect(sees({ r: -9 })).toBe("draft"); expect(sees({ r: 18, top: floor + 40, soft: () => {} })).toBe("draft");
});
test("hills hide a horse, and a hidden one gives way to one in the open", () => {
  const h = horse("paint"), open = horse("draft", 5), look = optics({ world: { ...world, grid: new Map() }, birds: noBirds, herds: { horses: () => [h, open] }, blocked: (_, b) => b.x === h.x ? 0.5 : Infinity, solids: () => [], storm: () => 0 });
  expect(breedOf(look(eye, toward(eye, h)))).toBe("draft");
  let hidden = 0; for (const s of herds.sites.slice(0, 60)) { const e = eyes(s.x, s.z), o = { breed: "paint" as const, x: s.x, z: s.z - 400, y: height(world, s.x, s.z - 400) + 2, r: 1.6 }, seen = optics({ world: { ...world, grid: new Map() }, birds: noBirds, herds: { horses: () => [o] }, blocked, solids: () => [], storm: () => 0 })(e, toward(e, o)); expect(seen !== null).toBe(blocked(e, new Vector3(o.x, o.y, o.z)) > 1); if (!seen) hidden++; } expect(hidden).toBeGreaterThan(0);
});
test("a whole herd out of sight does not mask the one horse in the open", () => {
  const herd = Array.from({ length: 12 }, (_, i) => horse("paint", (i - 6) * 0.25)), open = horse("draft", 4), list = { now: [...herd, open] }; let looks = 0;
  const look = optics({ world: { ...world, grid: new Map() }, birds: noBirds, herds: { horses: () => list.now }, blocked: (_, b) => { looks++; return b.x === open.x ? Infinity : 0.5; }, solids: () => [], storm: () => 0 }), dir = toward(eye, horse("paint"));
  expect(breedOf(look(eye, dir))).toBe("draft"); list.now = herd; expect(look(eye, dir)).toBeNull();
  list.now = [...herd, open]; looks = 0; expect(breedOf(look(eye, toward(eye, open)))).toBe("draft"); expect(looks).toBe(1);
});
test("a blizzard brings the horses' range in, a light storm does not", () => {
  expect(range(0)).toBe(VIEW); expect(range(0.5)).toBe(VIEW); expect(range(1)).toBeGreaterThan(80); expect(range(1)).toBeLessThan(130); for (let s = 0.9; s < 1; s += 0.01) expect(range(s + 0.01)).toBeLessThanOrEqual(range(s));
  const far = horse("paint", 0, -100), near = horse("paint", 0, -60), see = (h: Seen, storm: number) => breedOf(stage([h], { storm }).look(eye, toward(eye, h))); expect(see(near, 1)).toBe("paint"); expect(see(far, 0)).toBe("paint"); expect(see({ ...far, z: far.z - 40, y: far.y }, 1)).toBeNull();
});
test("birds and horses share the glasses: whichever is nearer the middle, and birds alone work as before", () => {
  const birds = new Birds(world), h = horse("friesian", 0, -60), bird = Object.assign(birds.all[0], { round: undefined, x: home.x, y: h.y + 12, z: home.z - 60 }); birds.all.length = 1; birds.close.length = 0;
  const { look, list } = stage([h], { birds }), up = { x: bird.x, y: bird.y + KINDS[bird.kind].size / 2, z: bird.z };
  const got = look(eye, toward(eye, up)); expect(got?.type === "bird" && got.bird).toBe(bird); expect(breedOf(look(eye, toward(eye, h)))).toBe("friesian");
  list.now = []; for (const off of [0, 0.03, 0.049, 0.06]) { const d = toward(eye, up, off), t = look(eye, d), was = birds.aim(eye, d); expect(t?.type === "bird" ? t.bird : null).toBe(was); }
});

test("a breed is written down only if it is still in the middle when Use is pressed", () => {
  const a = horse("paint"), { look, list } = stage([a]), dir = toward(eye, a), pack = new Logbook(null).packs[0]; expect(breedOf(look(eye, dir))).toBe("paint");
  for (const now of [[], [horse("paint", 30)], [horse("draft")]]) { list.now = now; expect(claim(pack, "paint", look(eye, dir), "valley")).toBeNull(); expect(pack).not.toHaveProperty("breeds"); }
  list.now = [horse("paint", 2)]; expect(claim(pack, "paint", look(eye, dir), "valley")).toMatchObject({ breed: "paint", x: home.x + 2 }); expect(pack.breeds?.paint?.x).toBe(home.x + 2); expect(claim(pack, "paint", look(eye, dir), "valley")).toBeNull();
});

const at = { track: "valley", x: 12, z: -34 }, reload = (b: Logbook) => new Logbook(JSON.parse(JSON.stringify(b)));
test("each rider names breeds for themself, once, and keeps them after a reload", () => {
  const b = new Logbook(null), [one, two] = b.packs; expect(one).not.toHaveProperty("breeds");
  expect(markBreed(one, "paint", at)).toBe(true); expect(markBreed(one, "paint", { track: "quay", x: 1, z: 1 })).toBe(false); expect(markBreed(two, "draft", at)).toBe(true);
  const [p, q] = reload(b).packs; expect(p.breeds).toEqual({ paint: { ...at, name: HORSE_NAMES.paint } }); expect(Object.keys(q.breeds!)).toEqual(["draft"]);
  for (const k of BREEDS) markBreed(p, k, at); expect(breedCount(p)).toBe(4); expect(breedCount(q)).toBe(1);
});
test("old saves load unchanged and broken breeds are dropped without touching the rest", () => {
  const old = { balance: 500, rod: 1, light: true, cocoa: true as const }; expect(new Logbook({ packs: [old] }).packs[0]).toStrictEqual(old);
  for (const breeds of [null, 7, "paint", [], ["paint"], {}, { paint: true }, { paint: { ...at, track: "nowhere" } }, { paint: { ...at, x: null } }, { paint: { ...at, z: "3" } }, { zebra: at }, { toString: at }]) expect(new Logbook({ packs: [{ ...old, breeds }] }).packs[0]).toStrictEqual(old);
  expect(new Logbook({ packs: [{ ...old, breeds: { paint: { ...at, name: 9, extra: 1 }, draft: { ...at, x: Infinity } } }] }).packs[0]).toStrictEqual({ ...old, breeds: { paint: { ...at, name: HORSE_NAMES.paint } } });
});
test("breeds change no achievement; the Horse itself still counts once", () => {
  const b = new Logbook(null), score = () => b.achievements(KINDS.map(k => k.name), [], mammals), before = score(); for (const k of BREEDS) markBreed(b.packs[0], k, at); expect(score()).toEqual(before);
  b.discover({ ...at, name: "Horse" }); b.discover({ ...at, x: 99, name: "Horse" }); expect(b.finds).toHaveLength(1); expect(score().find(a => a.title === "Wild neighbors")?.value).toBe(1);
});
test("coming close is news of a herd with its breed attached, and the guide entry stays plain Horse", () => {
  herds.reset(1); const h = herds.all.find(h => h.kind === "friesian")!; herds.update(1 / 60, [rider(h.home.x + 40, h.home.z)]); const s = herds.sights.find(s => s.x === h.x)!; expect([s.breed, s.guide]).toEqual(["friesian", "Horse"]);
  const m = herds.all.find(h => h.kind === "moose")!; herds.update(1 / 60, [rider(m.home.x + 40, m.home.z)]); expect(herds.sights.at(-1)).toMatchObject({ guide: "Moose", breed: undefined });
});

class Bit {
  static focused: Bit | null = null;
  kids: (Bit | string)[] = []; attrs = new Map<string, string>(); on = new Map<string, (e: unknown) => void>(); style = {}; className = ""; scrollTop = 0;
  constructor(readonly tag: string) {}
  get all(): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
  get text(): string { return this.kids.map(k => typeof k === "string" ? k : k.text).join(" "); }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); } toggleAttribute(k: string, v: boolean) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); }
  addEventListener(k: string, f: (e: unknown) => void) { this.on.set(k, f); }
  append(...k: (Bit | string)[]) { this.kids.push(...k); } replaceChildren(...k: (Bit | string)[]) { this.kids = k; }
  querySelector(q: string) { return this.all.find(e => q[0] === "#" ? e.attrs.get("id") === q.slice(1) : e.attrs.get("class") === q.slice(1)) ?? null; }
  contains(o: Bit) { return this.all.includes(o); } focus() { Bit.focused = this; } scrollIntoView() {} remove() {} getContext() { return null; }
  click() { this.on.get("click")?.({}); }
}
const was = { document: globalThis.document, HTMLElement: globalThis.HTMLElement }; afterAll(() => { Object.assign(globalThis, was); });
test("the guide shows the four breeds before any horse is seen, then each rider's own, with pins", () => {
  const ui = new Bit("div"), bit = (e: unknown) => e as Bit; Object.assign(globalThis, { HTMLElement: Bit, document: { createElement: (t: string) => new Bit(t), getElementById: () => ui, get activeElement() { return Bit.focused; } } });
  const pins: { x: number; z: number; color: string }[][] = [], book = new Logbook(null), set = { track: "valley", players: 2, riders: structuredClone(STARTERS), speed: 0, mode: "race" } as unknown as Settings;
  const row = bit(logButtons(book, set, { chart: dots => { pins.push(dots); return new Bit("canvas") as unknown as HTMLCanvasElement; } }, () => new Bit("img") as unknown as HTMLImageElement, () => null));
  const press = (id: string) => (row.querySelector("#" + id) ?? ui.querySelector("#" + id))!.click(), list = () => ui.querySelector(".breeds"), marked = () => list()!.all.filter(e => e.attrs.get("class") === "done").map(e => e.text);
  press("book-1"); expect(list()).toBeNull(); const horse = "animal-" + mammals.indexOf("Horse"); press(horse);
  for (const b of BREEDS) expect(list()!.text).toContain(HORSE_NAMES[b]); expect(list()!.text).toContain("0 of 4"); expect(list()!.text).toContain("binoculars"); expect(marked()).toEqual([]);
  markBreed(book.packs[0], "paint", at); markBreed(book.packs[1], "draft", { ...at, track: "quay" }); press(horse);
  expect(list()!.text).toContain("1 of 4"); expect(marked()).toHaveLength(1); expect(marked()[0]).toContain("Paint"); expect(pins.at(-1)).toEqual([expect.objectContaining({ x: at.x, z: at.z })]);
  press("breeds-1"); expect(marked()[0]).toContain("Draft"); expect(pins.at(-1)).toEqual([]); expect(Bit.focused?.attrs.get("id")).toBe("breeds-1");
  set.players = 1; press("animal-0"); expect(list()).toBeNull();
});
