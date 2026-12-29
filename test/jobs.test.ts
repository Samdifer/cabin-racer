import { afterEach, beforeEach, expect, test } from "bun:test";
import { KINDS } from "../src/birds";
import { FISH } from "../src/fishing";
import type { Landing } from "../src/freestyle";
import { credit, type Fact, isPaid, type JobId, JOBS, LAKE_TROUT, pictured, progressOf, skiStreak, wantsPhoto } from "../src/jobs";
import { buy, Logbook, type Pack } from "../src/logbook";
import type { Target } from "../src/optics";
import { album, keepPhoto, shootLegend, snapshot } from "../src/photos";
import { BOARD, CHAIRS, PORCH_Z } from "../src/porch";

const JPEG = "data:image/jpeg;base64,";
const store = new Map<string, string>(), had = (["localStorage", "document"] as const).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
const put = (k: string, value: unknown) => Object.defineProperty(globalThis, k, { configurable: true, value });
beforeEach(() => { store.clear(); put("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } }); });
afterEach(() => { for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); });

const pack = (raw: object = {}): Pack => new Logbook({ packs: [raw] }).packs[0];
const reload = (p: Pack) => pack(JSON.parse(JSON.stringify(p)));
const find = (id: JobId) => JOBS.find(j => j.id === id)!;
const finish = (rescued: boolean, cleanCanyon = false): Fact => ({ kind: "finish", rescued, cleanCanyon });
const trout = (inches: number, name: string = LAKE_TROUT): Fact => ({ kind: "fish", name, inches });
const photo = (bird: string): Fact => ({ kind: "photo", bird });
const paid = (p: Pack, fact: Fact) => credit(p, fact)?.map(j => j.id) ?? null;

test("the board has the seven jobs with their pay", () => {
  expect(JOBS.map(j => [j.id, j.pay])).toEqual([["race", 1000], ["tricks", 750], ["birds", 1500], ["calf", 2000], ["canyon", 2500], ["trout", 3000], ["legends", 5000]]);
});
test("each job pays its rider once, also after a reload, and never the other rider", () => {
  const facts: [JobId, Fact[]][] = [["race", [finish(false)]], ["tricks", [{ kind: "tricks", streak: 3 }]], ["birds", KINDS.slice(0, 5).map(k => photo(k.id))], ["calf", [{ kind: "calf" }]], ["trout", [trout(26)]], ["legends", [{ kind: "legend", who: "yeti" }, { kind: "legend", who: "bigfoot" }]]];
  for (const [id, list] of facts) {
    const book = new Logbook({ packs: [{ balance: 40 }, { balance: 7 }] }), [p, other] = book.packs;
    expect(list.map(f => paid(p, f)).at(-1), id).toEqual([id]); expect(p.balance, id).toBe(40 + find(id).pay);
    for (const f of list) expect(credit(p, f), id).toBeNull(); const again = reload(p); expect(again).toStrictEqual(p);
    for (const f of list) expect(credit(again, f), id).toBeNull(); expect(again.balance, id).toBe(p.balance); expect(progressOf(again, find(id)), id).toBe(find(id).target);
    expect(other, id).toStrictEqual(pack({ balance: 7 }));
  }
});
test("two riders who finish together are both paid, and one clean Canyon Rush pays two jobs", () => {
  const { packs: [a, b] } = new Logbook(null); expect(paid(a, finish(false, true))).toEqual(["race", "canyon"]); expect(paid(b, finish(false))).toEqual(["race"]); expect([a.balance, b.balance]).toEqual([3500, 1000]);
  expect(paid(b, finish(false, true))).toEqual(["canyon"]); expect(b.balance).toBe(3500);
});
test("a rescue, two tricks, a small trout, another fish or a bird twice pay nothing", () => {
  const p = pack(); expect(credit(p, finish(true))).toBeNull(); expect(p).toStrictEqual(pack());
  expect(credit(p, { kind: "tricks", streak: 0 })).toBeNull(); expect(paid(p, { kind: "tricks", streak: 2 })).toEqual([]); expect(credit(p, { kind: "tricks", streak: 1 })).toBeNull();
  expect(credit(p, trout(33, FISH[2]))).toBeNull(); expect(paid(p, trout(25))).toEqual([]); expect(credit(p, trout(20))).toBeNull();
  expect(paid(p, photo("owl"))).toEqual([]); expect(credit(p, photo("owl"))).toBeNull(); expect(credit(p, photo("penguin"))).toBeNull();
  expect(p.balance).toBe(0); expect(p.jobs).toEqual({ tricks: 2, trout: 25, photos: ["owl"] }); expect(["tricks", "trout", "birds", "race"].map(id => progressOf(p, find(id as JobId)))).toEqual([2, 25, 1, 0]);
});
test("a photo is wanted once of each kind, until there are five", () => {
  const p = pack(), ids = KINDS.map(k => k.id); expect(ids.every(id => wantsPhoto(p, id))).toBe(true); credit(p, photo(ids[0])); expect(wantsPhoto(p, ids[0])).toBe(false);
  for (const id of ids.slice(1, 5)) credit(p, photo(id)); expect(isPaid(p, find("birds"))).toBe(true); expect(ids.some(id => wantsPhoto(p, id))).toBe(false); expect(credit(p, photo(ids[7]))).toBeNull(); expect(p.jobs?.photos).toHaveLength(5);
});
test("old saves have no jobs, broken ones keep only what can be true, and finds of both riders pay nobody", () => {
  expect("jobs" in pack({ balance: 5 })).toBe(false); expect(new Logbook({ finds: [{ track: "valley", name: LAKE_TROUT, x: 0, z: 0, inches: 33 }] }).packs.map(p => [p.balance, p.jobs])).toEqual([[0, undefined], [0, undefined]]);
  for (const jobs of [null, 7, "paid", [], { paid: "race", photos: { owl: 1 }, tricks: "3", trout: NaN }, { paid: ["rob the bank"], tricks: 99, trout: 400, photos: ["penguin", 3] }]) expect("jobs" in pack({ jobs }), JSON.stringify(jobs)).toBe(false);
  expect(pack({ jobs: { paid: ["race", "race", "x"], tricks: 2, trout: 25, photos: ["owl", "owl", "x"], more: 1 } }).jobs).toEqual({ paid: ["race"], tricks: 2, trout: 25, photos: ["owl"] });
  expect(pack({ jobs: { photos: KINDS.map(k => k.id) } }).jobs?.photos).toHaveLength(5);
});
test("the pay buys a rod, and buying one leaves the jobs alone", () => {
  const p = pack(); credit(p, finish(false)); expect(buy(p, 1)).toBe(true); expect(p.jobs).toEqual({ paid: ["race"] }); expect(p.balance).toBeLessThan(1000);
});
test("on skis only a clean trick that touched down adds to the row", () => {
  const l = (name: string, quality: Landing["quality"] = "clean", kind: Landing["kind"] = "air"): Landing => ({ kind, name, quality, points: 100, combo: 1 }), run = (...all: Landing[]) => all.reduce(skiStreak, 0);
  expect(run(l("360"), l("Backflip"), l("Tail grab"))).toBe(3); expect(run(l("360"), l("Backflip", "crooked"), l("360"))).toBe(1); expect(run(l("360"), l("", "crash"))).toBe(0);
  expect(run(l("360"), l("Nose press", "clean", "press"), l("Tail press", "clean", "press"))).toBe(1); expect(run(l("360"), l("Rail slide", "clean", "rail"))).toBe(1);
});
test("each rider has their own pictures, and only of birds they photographed", () => {
  keepPhoto(0, "owl", JPEG + "AAAA", ["owl"]); keepPhoto(1, "owl", JPEG + "BBBB", ["owl"]); keepPhoto(0, "jay", JPEG + "CCCC", ["owl", "jay"]);
  expect(album(0)).toEqual({ owl: JPEG + "AAAA", jay: JPEG + "CCCC" }); expect(album(1)).toEqual({ owl: JPEG + "BBBB" });
  keepPhoto(0, "hawk", JPEG + "DDDD", ["hawk"]); expect(album(0)).toEqual({ hawk: JPEG + "DDDD" });
});
test("broken, foreign or oversized pictures are dropped, and blocked storage does no harm", () => {
  store.set("cabin-racer-photos", JSON.stringify([{ owl: "https://example.com/a.jpg", jay: JPEG + "A".repeat(60001), hawk: JPEG + "AAAA", penguin: JPEG + "AAAA", raven: 4 }])); expect(album(0)).toEqual({ hawk: JPEG + "AAAA" }); expect(album(1)).toEqual({});
  store.set("cabin-racer-photos", "{"); expect(album(0)).toEqual({});
  const no = () => { throw new Error("blocked"); }; put("localStorage", { getItem: no, setItem: no }); expect(() => keepPhoto(0, "owl", JPEG + "AAAA", ["owl"])).not.toThrow(); expect(album(0)).toEqual({});
});
const yeti: Target = { type: "legend", who: "yeti", x: 1, y: 3, z: 2 }, bigfoot: Target = { ...yeti, who: "bigfoot" }, shot = (s: string) => () => JPEG + s;
test("both legends are paid for once, and their pictures outlive the pay, a reload and new birds, for each rider apart", () => {
  const { packs: [p, other] } = new Logbook(null); expect(shootLegend(p, 0, "yeti", yeti, shot("AAAA"))).toEqual({ paid: [] }); expect([p.balance, progressOf(p, find("legends"))]).toEqual([0, 1]);
  expect(shootLegend(p, 0, "yeti", yeti, shot("BBBB"))).toEqual({ paid: null }); expect(p.balance).toBe(0); expect(album(0)).toEqual({ yeti: JPEG + "BBBB" });
  shootLegend(other, 1, "bigfoot", bigfoot, shot("EEEE")); expect(progressOf(other, find("legends"))).toBe(1);
  const again = reload(p), last = shootLegend(again, 0, "bigfoot", bigfoot, shot("CCCC")); expect(last).toMatchObject({ paid: [{ id: "legends" }] }); expect(again.balance).toBe(5000);
  expect(shootLegend(again, 0, "bigfoot", bigfoot, shot("DDDD"))).toEqual({ paid: null }); expect(again.balance).toBe(5000);
  for (const { id } of KINDS.slice(0, 5)) { credit(again, photo(id)); keepPhoto(0, id, JPEG + "FFFF", pictured(again)); }
  expect(album(0)).toMatchObject({ yeti: JPEG + "BBBB", bigfoot: JPEG + "DDDD" }); expect(Object.keys(album(0))).toHaveLength(7); expect(album(1)).toEqual({ bigfoot: JPEG + "EEEE" }); expect(other.balance).toBe(0); expect(reload(again).jobs?.legends).toEqual(["yeti", "bigfoot"]); expect(shootLegend(reload(again), 0, "yeti", yeti, shot("BBBB"))).toEqual({ paid: null });
});
test("no credit for a legend that left, another one, a bird, a horse, a blank frame or a picture that was not saved", () => {
  const p = pack(), refuse = (now: Target | null, picture: () => string | null = shot("AAAA")) => { const s = shootLegend(p, 0, "yeti", now, picture); expect("missed" in s && s.missed).toBeTruthy(); expect(p).toStrictEqual(pack()); expect(album(0)).toEqual({}); };
  refuse(null); refuse(bigfoot); refuse({ type: "horse", breed: "paint", x: 0, y: 0, z: 0 }); refuse({ type: "bird", bird: {} as never }); refuse(yeti, () => null);
  const full = () => { throw new Error("full"); }; put("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: full }); refuse(yeti); put("localStorage", { getItem: () => null, setItem: () => {} }); refuse(yeti); put("localStorage", { getItem: full, setItem: full }); refuse(yeti);
  put("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } }); expect(shootLegend(p, 0, "yeti", yeti, shot("AAAA"))).toEqual({ paid: [] }); expect(p.jobs).toEqual({ legends: ["yeti"] });
  expect(pack({ jobs: { legends: ["nessie", "yeti", "yeti", 4] } }).jobs).toEqual({ legends: ["yeti"] });
});
test("a picture is the middle of that rider's half only, and an unreadable one is no picture", () => {
  let cut: number[] = [], flat = false; const game = { width: 1600, height: 900 } as HTMLCanvasElement;
  const pen = { drawImage: (_: unknown, ...at: number[]) => { cut = at; }, getImageData: () => ({ data: Uint8ClampedArray.from({ length: 64 }, (_, k) => (flat ? 0 : k)) }) };
  put("document", { createElement: () => ({ getContext: () => pen, toDataURL: () => JPEG + "AAAA" }) });
  expect(snapshot(game, [0, 0.5, 1, 0.5])).toBe(JPEG + "AAAA"); const top = cut; expect(top[1]).toBeGreaterThanOrEqual(0); expect(top[1] + top[3]).toBeLessThanOrEqual(450);
  snapshot(game, [0, 0, 1, 0.5]); expect(cut[1]).toBeGreaterThanOrEqual(450); expect(cut[1] + cut[3]).toBeLessThanOrEqual(900);
  snapshot(game, [0.5, 0, 0.5, 1]); expect(cut[0]).toBeGreaterThan(799.9); expect(cut[0] + cut[2]).toBeLessThan(1600.1); expect(cut[2] / cut[3]).toBeCloseTo(1.5);
  flat = true; expect(snapshot(game, [0, 0, 1, 1])).toBeNull(); put("document", { createElement: () => { throw new Error("no canvas"); } }); expect(snapshot(game, [0, 0, 1, 1])).toBeNull();
});
test("you can read the board without standing in the door, and still talk to Bob and Dody from their chairs", () => {
  const board = (x: number, z: number) => Math.hypot(x - BOARD.x, z - BOARD.z) < Math.min(BOARD.near, Math.hypot(x - CHAIRS[0], z - PORCH_Z));
  expect(board(BOARD.x, BOARD.z)).toBe(true); expect(board(-3.2, -4.3)).toBe(false); for (const x of CHAIRS) expect(board(x, PORCH_Z)).toBe(false);
});
