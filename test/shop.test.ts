import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { gunzipSync } from "bun";
import { PerspectiveCamera } from "three";
import { Cabin } from "../src/cabin";
import { Walker } from "../src/walk";
import { plates } from "../src/gear";
import { logButtons } from "../src/journal";
import { buyCocoa, buyTune, CUP, DRINK, drinkCocoa, Logbook, type Pack, TUNE } from "../src/logbook";
import { Outpost, signposts, Tank } from "../src/outpost";
import { freeStart, MILL_GAS, realistic, STARTS } from "../src/real";
import { STARTERS } from "../src/rider";
import { shopSheet } from "../src/shop";
import { DT, idle, makeSled, Sim } from "../src/sim";
import { around } from "../src/spots";
import { layTrack } from "../src/track";
import type { Settings } from "../src/ui";
import { levelOf, VALLEY } from "../src/valley";
import { buildWorld, kindAt, TRACK } from "../src/world";
setDefaultTimeout(60_000);

class Bit {
  static focused: Bit | null = null;
  kids: (Bit | string)[] = []; attrs = new Map<string, string>(); on = new Map<string, (e: unknown) => void>(); style = {}; className = ""; scrollTop = 0; hidden = false; clientWidth = 0;
  constructor(readonly tag: string) {}
  get all(): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
  get text(): string { return this.kids.map(k => typeof k === "string" ? k : k.text).join(" "); }
  get childElementCount() { return this.kids.length; }
  get off() { return this.attrs.has("disabled"); }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); } toggleAttribute(k: string, v: boolean) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); }
  addEventListener(k: string, f: (e: unknown) => void) { this.on.set(k, f); }
  append(...k: (Bit | string)[]) { this.kids.push(...k); } replaceChildren(...k: (Bit | string)[]) { this.kids = k; }
  querySelector(q: string) { const id = /^#([\w-]+)/.exec(q)?.[1], tag = /^\w+/.exec(q)?.[0]; return this.all.find(e => (id ? e.attrs.get("id") === id : tag ? e.tag === tag : e.attrs.get("class") === q.slice(1)) && !(q.endsWith(":enabled") && e.off)) ?? null; }
  contains(o: Bit) { return this.all.includes(o); } focus() { Bit.focused = this; } scrollIntoView() {} remove() {} getContext() { return null; }
  get id() { return this.attrs.get("id") ?? ""; }
  fire(k: string, e: unknown = {}) { if (!(k === "click" && this.off)) this.on.get(k)?.(e); }
}
const ui = new Bit("div"), before = { document: globalThis.document, HTMLElement: globalThis.HTMLElement, MouseEvent: globalThis.MouseEvent, KeyboardEvent: globalThis.KeyboardEvent };
class Click { constructor(readonly detail: number) {} }
class Key { stopped = false; constructor(readonly key: string, readonly repeat: boolean) {} preventDefault() { this.stopped = true; } }
Object.assign(globalThis, { HTMLElement: Bit, MouseEvent: Click, KeyboardEvent: Key, document: { createElement: (t: string) => new Bit(t), getElementById: () => ui, get activeElement() { return Bit.focused; } } });
afterAll(() => { Object.assign(globalThis, before); });
const bit = (e: unknown) => e as Bit, reload = (b: Logbook) => new Logbook(JSON.parse(JSON.stringify(b)));

test("a save from before the shop, or a broken one, loads without gifts", () => {
  expect(new Logbook({ packs: [{ balance: 500, rod: 1, light: true }] }).packs[0]).toStrictEqual({ balance: 500, rod: 1, light: true });
  for (const [cocoa, tuned] of [["yes", "Aspen"], [1, { Aspen: true }], [null, [7, null, "Rocket", "toString"]], [false, []]])
    expect(new Logbook({ packs: [{ balance: 5, cocoa, tuned }] }).packs[0]).toStrictEqual({ balance: 5, rod: 0, light: false });
  expect(new Logbook({ packs: [{ cocoa: true, tuned: ["Comet", "Rocket", "Aspen", "Comet"] }] }).packs[0]).toStrictEqual({ balance: 0, rod: 0, light: false, cocoa: true, tuned: ["Aspen", "Comet"] });
});
test("a cup and a tune cost what they say, once, and only the rider who pays", () => {
  const b = new Logbook({ packs: [{ balance: CUP + TUNE - 1 }, { balance: 2 * TUNE }] }), [one, two] = b.packs, friend = structuredClone(two);
  expect(buyCocoa(one)).toBe(true); expect(buyCocoa(one)).toBe(false); expect(one.balance).toBe(TUNE - 1); expect(buyTune(one, "Aspen")).toBe(false); expect(one.balance).toBe(TUNE - 1);
  expect(two).toEqual(friend); expect(buyTune(two, "Comet")).toBe(true); expect(buyTune(two, "Comet")).toBe(false); expect(two.balance).toBe(TUNE);
  expect(buyTune(two, "Drifter")).toBe(true); expect(buyCocoa(two)).toBe(false); expect(two.balance).toBe(0);
  const again = reload(b).packs; expect(again[0]).toEqual({ balance: TUNE - 1, rod: 0, light: false, cocoa: true }); expect([...again[1].tuned!].sort()).toEqual(["Comet", "Drifter"]);
  expect(buyTune(again[1], "Comet")).toBe(false);
});

const read = async (path: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../${path}`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const fantasy = buildWorld(await read("assets/valley.bin"), VALLEY), real = buildWorld(await read("src/real.bin"), realistic("circuit"));

test("a drink lasts 90 seconds of riding, walking, crashing and towing, for one rider, and the next cup waits for its end", () => {
  const sim = new Sim(fantasy), [a, b] = [0, 1].map(i => makeSled(i, { human: i, tuned: !i, score: 700 })), pack = new Logbook({ packs: [{ balance: 500, cocoa: true }] }).packs[0];
  sim.startRide([a, b]); sim.put(a, 1150, -1150, 0); sim.put(b, 1250, -1150, 0);
  const go = (s: number) => { for (let k = Math.round(s / DT); k > 0; k--) sim.step([idle(), idle()]); };
  expect(drinkCocoa(pack, a)).toBe(true); expect(pack.cocoa).toBeUndefined(); expect(drinkCocoa(pack, a)).toBe(false); expect(a.drink).toBe(DRINK);
  go(20); a.parked = true; go(20); expect(a.drink).toBeCloseTo(50, 3); a.parked = false;
  expect(buyCocoa(pack)).toBe(true); expect(drinkCocoa(pack, a)).toBe(false); expect(pack.cocoa).toBe(true); expect(a.drink).toBeCloseTo(50, 3);
  a.dead = 1; go(3); sim.put(a, 1150, -1150, 0); sim.toTrail(a); expect(a.drink).toBeCloseTo(47, 3); expect(a.tuned).toBe(true);
  go(46.9); expect(a.drink).toBeGreaterThan(0); go(0.2); expect(a.drink).toBe(0); expect(drinkCocoa(pack, a)).toBe(true); expect(a.drink).toBe(DRINK);
  expect([b.drink, b.tuned, b.score]).toEqual([0, false, 700]); expect([makeSled(0).drink, makeSled(0).tuned]).toEqual([0, false]);
});

function visit(pack: Pack, no = "") {
  let sold = 0, closed = 0; const box = bit(shopSheet({ who: "Sam", pack, model: "Comet", no, sold: () => sold++, close: () => closed++ }));
  return { box, get sold() { return sold; }, get closed() { return closed; }, get: (id: string) => box.querySelector("#" + id), click: (id: string) => box.querySelector("#" + id)!.fire("click") };
}
test("the counter sells a cup, asks before a tune, names the model, and a no costs nothing", () => {
  const pack: Pack = { balance: TUNE + CUP, rod: 0, light: false }, s = visit(pack);
  s.click("shop-cocoa"); s.click("shop-cocoa"); expect([pack.balance, pack.cocoa, s.sold]).toEqual([TUNE, true, 1]); expect(Bit.focused?.id).toBe("shop-close");
  s.click("shop-tune"); expect(pack.balance).toBe(TUNE); expect(s.box.text).toContain("Comet"); expect(s.box.text).toContain("10,000"); expect(Bit.focused?.id).toBe("shop-cancel");
  s.click("shop-cancel"); expect([pack.balance, s.sold]).toEqual([TUNE, 1]); expect(Bit.focused?.id).toBe("shop-tune");
  s.click("shop-tune"); const yes = s.get("confirm-tune")!; yes.fire("click", new Click(2)); expect([pack.balance, s.sold]).toEqual([TUNE, 1]); yes.fire("click", new Click(1)); yes.fire("click", new Click(1)); expect([pack.balance, pack.tuned, s.sold]).toEqual([0, ["Comet"], 2]); expect(s.get("shop-tune")!.off).toBe(true);
  const held = new Key("Enter", true), fresh = new Key("Enter", false); s.box.fire("keydown", held); s.box.fire("keydown", fresh); expect([held.stopped, fresh.stopped]).toEqual([true, false]);
  s.click("shop-close"); expect(s.closed).toBe(1);
});
test("too few points, or no sled to work on, leave only what can be had", () => {
  const poor = visit({ balance: CUP - 1, rod: 0, light: false }); expect(poor.get("shop-cocoa")!.off && poor.get("shop-tune")!.off).toBe(true); expect(Bit.focused?.id).toBe("shop-close");
  const horse = visit({ balance: 5 * TUNE, rod: 0, light: false }, "Not on horses."); expect(horse.get("shop-tune")!.off).toBe(true); expect(horse.get("shop-cocoa")!.off).toBe(false); expect(horse.box.text).toContain("Not on horses.");
  const pack: Pack = { balance: TUNE, rod: 0, light: false }, s = visit(pack); s.click("shop-tune"); pack.balance = 10; s.box.fire("refresh"); expect(s.get("confirm-tune")).toBeNull(); expect(s.get("shop-tune")!.off).toBe(true);
});

test("each rider drinks their own cup from the inventory, and never over a drink that still works", () => {
  const book = new Logbook({ packs: [{ cocoa: true }, { cocoa: true }] }), sleds = [makeSled(0), makeSled(1, { drink: 30 })];
  const set = { riders: STARTERS, players: 2, track: "valley", speed: {} } as unknown as Settings;
  const row = bit(logButtons(book, set, { chart: () => new Bit("canvas") as unknown as HTMLCanvasElement }, () => new Bit("img") as unknown as HTMLImageElement, i => ({ balls: 0, logs: 0, tree: false, skis: false, drink: sleds[i].drink, sip: () => { drinkCocoa(book.packs[i], sleds[i]); } })));
  row.querySelector("#book-0")!.fire("click"); const page = ui.kids.at(-1) as Bit, click = (id: string) => page.querySelector("#" + id)!.fire("click");
  click("gear-cocoa"); expect(page.text).toContain("90 seconds of 2x speed"); expect(page.querySelector("#use-item")!.text).toBe("Drink"); click("use-item");
  expect([book.packs[0].cocoa, sleds[0].drink, book.packs[1].cocoa, sleds[1].drink]).toEqual([undefined, DRINK, true, 30]); expect(page.text).toContain("90 s left"); expect(page.querySelector("#use-item")).toBeNull();
  click("bag-1"); click("gear-cocoa"); expect(page.querySelector("#use-item")!.off).toBe(true); click("use-item"); expect([book.packs[1].cocoa, sleds[1].drink]).toEqual([true, 30]);
});
test("the cup's picture comes last, so the others keep their place in the album", () => { expect(plates.at(-1)).toBe("cocoa"); expect(plates.filter(p => p === "cocoa").length).toBe(1); expect(plates.indexOf("Aspen")).toBe(plates.indexOf("boots") + 1); });

test.each([["fantasy", fantasy, [fantasy.track]], ["realistic", real, (["circuit", "road", "trail"] as const).map(r => layTrack(realistic(r)))]] as const)("%s: the workshop stands clear of trees, houses, pumps and every race, with an open way to its counter", (_, w, tracks) => {
  const o = new Outpost(w, []), px = 3440, pz = -1864, body = o.solids.filter(c => Math.hypot(c.x - px + 14, c.z - pz) < 6);
  expect(body.length).toBeGreaterThan(9);
  for (const c of body) {
    expect(w.nearbyHouses(c.x, c.z).some(h => Math.hypot(h.x - c.x, h.z - c.z) < c.r + Math.hypot(h.w, h.d) / 2)).toBe(false); expect(around(w, c.x, c.z, c.r + 1).length).toBe(0); expect(c.x + c.r).toBeLessThan(px - 9);
    for (const t of tracks) { let gap = 1e9; for (let i = 0; i < t.n; i++) gap = Math.min(gap, Math.hypot(t.x[i] - c.x, t.z[i] - c.z) - c.r - t.half[i]); expect(gap).toBeGreaterThan(3); }
  }
  const free = (x: number, z: number, r: number) => o.solids.every(c => Math.hypot(c.x - x, c.z - z) > c.r + r) && !around(w, x, z, r).length;
  for (let k = 0.4; k < 9; k += 0.4) expect(free(o.shop.x, o.shop.z + k, k > 3 ? 2 : 0.3)).toBe(true);
  expect(o.counter({ x: o.shop.x, z: o.shop.z + 5 })).toBeCloseTo(5); expect(o.reaches({ x: o.shop.x, z: o.shop.z + 4 })).toBe(false); expect(Math.hypot(o.shop.x - o.x, o.shop.z - o.z)).toBeGreaterThan(4.8 + 5);
});

test("the SLO door leads to both counters on foot and back to the sled", () => {
  const post = new Outpost(real, []), lodge = post.lodge!;
  expect(new Outpost(fantasy, []).lodge).toBeUndefined();
  const cams = new PerspectiveCamera();
  const [one, two] = STARTERS.slice(0, 2).map(who => new Walker(real, { y: 0 } as Cabin, post.solids, who.look, "stand", lodge));
  const walk = (p: Walker, x: number, z: number) => {
    for (let k = 0; k < 480; k++) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < .18) break;
      p.face(Math.atan2(dx, -dz));
      p.step({ ...idle(), throttle: Math.min(1, d / 1.3) }, DT);
    }
    expect(Math.hypot(x - p.x, z - p.z), `walking to ${x},${z} from ${p.x},${p.z}`).toBeLessThan(.2);
  };
  for (const [i, w] of [one, two].entries()) {
    w.put(3484 + 2*i, -1876, 0);
    walk(w, 3485, -1894);
    expect(w.inLodge && w.indoors && !w.upstairs && !w.open).toBe(true);
    for (let step = 0; step < 24; step++) w.step(idle(), DT);
    expect(Math.abs(w.y - lodge.floor)).toBeLessThan(.02);
    expect(lodge.counter(w.x, w.z)).toBeNull();
  }
  walk(one, lodge.store.x, -1894);
  walk(one, lodge.store.x, lodge.store.z);
  walk(two, 3486, lodge.diner.z + 1);
  walk(two, lodge.diner.x, lodge.diner.z);
  expect(lodge.counter(one.x, one.z)).toBe("store");
  expect(lodge.counter(two.x, two.z)).toBe("diner");
  for (const p of [one, two]) {
    expect(post.reaches(p)).toBe(false);
    expect(post.counter(p)).toBeGreaterThan(5);
    for (let i = 0; i < 16; i++) {
      p.face(i * Math.PI / 8);
      p.look(cams, 1, 16 / 9, false);
      expect(lodge.contains(cams.position.x, cams.position.z)).toBe(true);
    }
  }
  walk(one, lodge.store.x, -1894);
  walk(one, 3485, -1894);
  walk(one, 3485, -1876);
  expect(one.indoors).toBe(false);
  expect(two.inLodge).toBe(true);
  walk(two, 3486, lodge.diner.z + 1);
  walk(two, 3485, -1894);
  walk(two, 3485, -1876);
  expect(two.indoors).toBe(false);
  expect(lodge.counter(post.shop.x, post.shop.z)).toBeNull();
  expect(lodge.counter(post.x, post.z)).toBeNull();
  for (const [z, yaw, inside] of [[-1891.1, 0, true], [-1888.9, Math.PI, false]] as const) {
    one.put(3475, z, yaw);
    one.look(cams, DT, 16 / 9, false);
    expect(lodge.contains(cams.position.x, cams.position.z)).toBe(inside);
    expect(one.atEyes).toBe(true);
  }
});

test("the lodge stops skis and sleds without blocking either SLO finish", () => {
  const post = new Outpost(real, []), lodge = post.lodge!;
  const skier = new Walker(real, { y: 0 } as Cabin, post.solids, STARTERS[0].look, "stand", lodge);
  skier.put(3485, -1876, 0);
  skier.ski(true);
  const sim = new Sim(real), sled = makeSled(0, { human: 0 }), gas = { ...idle(), throttle: 1 };
  sim.startRide([sled]); sim.solids.push(...post.solids, ...lodge.solids);
  sim.put(sled, 3485, -1876, 0);
  let onSnow = true;
  for (let k = 0; k < 480; k++) {
    skier.step(gas, DT); sim.step([gas]);
    if (skier.z < -1890 || sled.z < -1890) onSnow = false;
  }
  expect(onSnow).toBe(true);
  for (const route of ["road", "trail"] as const) {
    const t = layTrack(realistic(route));
    for (const c of lodge.solids) {
      for (let j = t.gates.at(-1)! - 120; j < t.n; j++) {
        if (Math.hypot(t.x[j] - c.x, t.z[j] - c.z) < t.half[j] + c.r + 1)
          throw new Error(`${route} blocked by ${c.x},${c.z}`);
      }
    }
  }
});

test("Free Ride on Quay Loop and in both valleys opens in front of the porch with a clear ride out", async () => {
  const quay = buildWorld(await read("assets/world.bin"), levelOf("quay"));
  const { x: doorX, door, foot, z: stairs } = Cabin.STAIRS;
  for (const w of [quay, fantasy, real]) for (const [seat, split] of [[0, false], [0, true], [1, true]] as const) {
    const at = freeStart("cabin", seat, split), why = `${w.level.id} rider ${seat + 1}`;
    expect(at.z, why).toBeLessThan(stairs - 10);
    expect(kindAt(w, at.x, at.z), `${why} starts off the race track`).not.toBe(TRACK);
    for (const [x, z] of [[doorX, door], [foot, stairs]]) for (let k = 0; k <= 1; k += 0.05)
      expect(around(w, at.x + (x - at.x) * k, at.z + (z - at.z) * k, 2), `${why} sees the porch`).toHaveLength(0);
    const sim = new Sim(w), sled = makeSled(0, { human: 0 }), house = { y: w.cabinY } as Cabin;
    sim.startRide([sled]); sim.put(sled, at.x, at.z, at.yaw);
    sim.solids.push({ x: 0, z: 0, r: 18, soft: s => Cabin.prototype.block.call(house, s) });
    let off = 0, trees = 0;
    for (let t = 0; t < 3; t += DT) {
      sim.step([{ ...idle(), throttle: 1 }]);
      off = Math.max(off, Math.abs((sled.x - at.x) * Math.cos(at.yaw) + (sled.z - at.z) * Math.sin(at.yaw)));
      trees += around(w, sled.x, sled.z, 2.4).length;
    }
    expect(trees, `${why} rides clear of trees`).toBe(0);
    expect(off, `${why} rides straight`).toBeLessThan(0.5);
    expect(sled.dead, why).toBe(0);
    expect(Math.hypot(sled.x - at.x, sled.z - at.z), why).toBeGreaterThan(60);
  }
});

test("the Realistic free ride starts leave space for both riders, their sleds and the trail", () => {
  const signs = signposts(real.track), post = new Outpost(real, signs);
  const solids = [...post.solids, ...post.lodge!.solids];
  for (const start of STARTS) {
    const [one,two] = [0,1].map(i => freeStart(start, i, true));
    expect(Math.hypot(one.x - two.x, one.z - two.z)).toBeGreaterThan(5);
    for (const p of [one, two, freeStart(start, 0, false)]) {
      expect(around(real,p.x,p.z,2.4)).toHaveLength(0);
      expect(solids.every(c => Math.hypot(c.x - p.x, c.z - p.z) > c.r + 2)).toBe(true);
      if (start !== "cabin") expect(Math.hypot(p.x + 5946.4,p.z - 3344)).toBeGreaterThan(6);
    }
  }
  for (const p of signs.filter(p => p.x < -1400)) {
    let gap = Infinity;
    for (const b of real.beds) for (let i = 0; i < b.x.length; i++)
      gap = Math.min(gap, Math.hypot(b.x[i] - p.x, b.z[i] - p.z) - b.road.width! / 2);
    expect(gap,p.text).toBeGreaterThan(6);
  }
});

test("Mill Creek refills the sled only on Realistic and leaves SLO working", () => {
  const realPost = new Outpost(real, []), oldPost = new Outpost(fantasy, []);
  const stop = {x:MILL_GAS.x, z:MILL_GAS.z - 5};
  expect(realPost.solids.every(c => Math.hypot(c.x-stop.x, c.z-stop.z) > c.r+2)).toBe(true);
  expect(realPost.nearestGas(freeStart("sand",0,false)).text).toBe("Gas at Mill Creek");
  expect(oldPost.reaches(stop)).toBe(false);
  expect(realPost.reaches(stop)).toBe(true);
  expect(realPost.reaches({ x:-3929, z:229 })).toBe(false);
  for (const post of [realPost, oldPost]) {
    expect(post.reaches({x:3440,z:-1864})).toBe(true);
    expect(post.nearestGas({x:3440,z:-1864}).text).toBe("Gas at SLO");
  }
  const tank = new Tank();
  tank.step(1,4900,false,false);
  expect(tank.left).toBeGreaterThan(0);
  expect(tank.step(5,0,false,realPost.reaches(stop))).toBe("full");
  tank.step(1,13700,false,false);
  expect(tank.left).toBeGreaterThan(0);
});
