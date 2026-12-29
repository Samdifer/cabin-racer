import { afterEach, beforeEach, expect, test } from "bun:test";
import { icon } from "../src/gear";
import { type Bag, inventory, type Loadout, type Shelf, stock } from "../src/journal";
import { Logbook } from "../src/logbook";
import { butcher, dress, eat, GAME, harvest, loadGame, pantry, SPECIES, tag, takeSnack } from "../src/pantry";
import { STARTERS } from "../src/rider";
import type { Settings } from "../src/ui";

class Bit {
  kids: (Bit | string)[] = []; attrs = new Map<string, string>(); on = new Map<string, () => void>(); style: { background?: string } = {}; className = "";
  constructor(readonly tag: string) {}
  get all(): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
  get text(): string { return this.kids.map(k => typeof k === "string" ? k : k.text).join(" "); }
  get off() { return this.attrs.has("disabled"); }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  toggleAttribute(k: string, v: boolean) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); }
  addEventListener(k: string, f: () => void) { this.on.set(k, f); }
  append(...k: (Bit | string)[]) { this.kids.push(...k); }
  click() { if (!this.off) this.on.get("click")?.(); }
}
const page = Object.getOwnPropertyDescriptor(globalThis, "document"), store = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
let saved: string[] = [];
beforeEach(() => {
  saved = [];
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: (t: string) => new Bit(t) } });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { setItem: (_: string, v: string) => { saved.push(v); } } });
});
afterEach(() => {
  for (const [k, d] of [["document", page], ["localStorage", store]] as const) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k);
});

const cuts = (raw = 0, cooked = 0, burnt = 0) => ({ raw, cooked, burnt });
const LARDER = { meat: { elk: cuts(7, 2, 1), bear: cuts(0, 1, 0), antelope: cuts(3, 0, 4) }, snacks: 2, xp: 120 };
function bags(packs: object[], over: Partial<Shelf> = {}, players = 2) {
  const book = new Logbook({ packs }), meals = [{ seconds: 0 }, { seconds: 0 }], ride = { free: true, on: true };
  const carried = (i: number): Loadout | null => ride.on ? { balls: 0, logs: 0, tree: false, skis: false, drink: 0, ...(ride.free ? { meal: meals[i] } : {}) } : null;
  const bag: Bag = { book, set: { riders: STARTERS, players, track: "real" } as unknown as Settings, photo: () => new Bit("img") as unknown as HTMLImageElement, carried };
  const open = (player: number) => {
    const shelf: Shelf = { player, selection: "binoculars", idPrefix: `r${player}-`, ...over }, asked: string[] = []; let body = new Bit("div");
    const draw = (id = "") => { if (id) asked.push(id); body = new Bit("div"); inventory(bag, shelf, body as unknown as HTMLElement, draw); };
    draw();
    const get = (id: string) => body.all.find(e => e.attrs.get("id") === shelf.idPrefix + id);
    return { draw, get, asked, shelf, text: () => body.text, pick: (kind: string) => { get("gear-" + kind)!.click(); return get("use-item"); }, status: () => get("item-status")!.text };
  };
  return { bag, book, meals, ride, open };
}

test("looking at an old save shows no tag, no meat and level 1, and writes nothing", () => {
  const g = bags([{ balance: 500, light: true }]), before = JSON.stringify(g.book), a = g.open(0);
  expect(a.text()).toContain("5 items");
  expect(a.pick("hunt")).toBeUndefined();
  expect(a.status()).toBe("No tag");
  expect(a.text()).toContain("Map → Hunt in Whole Valley Realistic");
  a.pick("cooking");
  expect(a.status()).toBe("Level 1");
  expect(a.text()).toContain("0 XP. Level 2 starts at 80 XP.");
  expect(a.pick("snack")!.off).toBe(true);
  for (const s of SPECIES) for (const cut of ["raw", "cooked", "burnt"]) expect(a.get(`gear-${cut}-${s}`)).toBeUndefined();
  expect([JSON.stringify(g.book), saved]).toEqual([before, []]);
});

test("the larder shows the exact portions of each animal, and only for the rider who has them", () => {
  const g = bags([{ pantry: LARDER }, {}]), a = g.open(0), b = g.open(1);
  for (const s of SPECIES) for (const cut of ["raw", "cooked", "burnt"] as const) {
    const n = LARDER.meat[s][cut], slot = a.get(`gear-${cut}-${s}`);
    if (n) expect(slot!.text).toEndWith("×" + n); else expect(slot).toBeUndefined();
    expect(b.get(`gear-${cut}-${s}`)).toBeUndefined();
  }
  expect(a.get("gear-cooked-elk")!.text).toContain("Elk stew");
  a.pick("cooking");
  expect(a.status()).toBe("Level 2");
  expect(a.text()).toContain("120 XP. Level 3 starts at 200 XP.");
  for (const kind of ["raw-elk", "burnt-elk"]) expect(a.pick(kind)).toBeUndefined();
});

test("the top cooking level has no next one", () => {
  const a = bags([{ pantry: { ...LARDER, xp: 1500 } }]).open(0);
  a.pick("cooking");
  expect(a.status()).toBe("Level 8");
  expect(a.text()).toContain("1,500 XP. This is the top level.");
});

test("the hunt names its animal, its step and what comes next", () => {
  const g = bags([{}]), p = g.book.packs[0], a = g.open(0), seen: string[] = [];
  const look = (next: string) => { a.draw(); a.pick("hunt"); seen.push(a.get("gear-hunt")!.text); expect(a.text()).toContain(next); expect(a.get("use-item")).toBeUndefined(); return a.status(); };
  tag(p, "bear"); expect(look("Map → Hunt in Whole Valley Realistic")).toBe("One tag");
  harvest(p, "bear", 5386, -3084); expect(look("Field dress")).toBe("Down");
  dress(p); expect(look("use Load")).toBe("Field dressed");
  loadGame(p); expect(look("butcher in Hahns Peak Village")).toBe("On your sled");
  for (const text of seen) expect(text).toContain("Black bear");
  butcher(p); a.draw(); expect(a.status()).toBe("No tag"); expect(a.get("gear-raw-bear")!.text).toEndWith("×" + GAME.bear.portions);
});

test("eating takes one portion from its owner, starts the boost the text promised, and saves", () => {
  const g = bags([{ pantry: LARDER }, { pantry: LARDER }]), a = g.open(0), other = JSON.stringify(g.book.packs[1]);
  const use = a.pick("cooked-elk")!;
  expect(use.text).toBe("Eat"); expect(a.text()).toContain(`for ${GAME.elk.seconds} seconds`);
  use.click();
  expect(pantry(g.book.packs[0]).meat).toEqual({ ...LARDER.meat, elk: cuts(7, 1, 1) });
  expect(g.meals).toEqual([{ seconds: GAME.elk.seconds }, { seconds: 0 }]);
  expect(JSON.stringify(g.book.packs[1])).toBe(other);
  expect(new Logbook(JSON.parse(saved.at(-1)!)).packs[0].pantry!.meat.elk.cooked).toBe(1);
  expect(a.get("gear-cooked-elk")!.text).toEndWith("×1"); expect(a.asked.at(-1)).toBe("r0-gear-cooked-elk");
  for (const kind of ["cooked-elk", "cooked-bear", "snack"]) expect(a.pick(kind)!.off).toBe(true);
  expect(a.status()).toBe("Boost running");
});

test("a snack says how many fit and how long it lasts, as the pantry has it", () => {
  const g = bags([{}]), p = g.book.packs[0], a = g.open(0); while (takeSnack(p));
  const cap = pantry(p).snacks, meal = { seconds: 0 }; eat(structuredClone(p), "snack", meal); a.draw();
  const use = a.pick("snack")!;
  expect(a.status()).toBe(`${cap} of ${cap}`); expect(a.text()).toContain(`for ${meal.seconds} seconds`);
  use.click(); expect([pantry(p).snacks, g.meals[0].seconds]).toEqual([cap - 1, meal.seconds]);
});

test("the last portion of a dish leaves the cursor on a slot that is still there", () => {
  const g = bags([{ pantry: LARDER }]), a = g.open(0);
  a.pick("cooked-bear")!.click();
  expect(a.get("gear-cooked-bear")).toBeUndefined();
  expect([a.shelf.selection, a.asked.at(-1)]).toEqual(["cooking", "r0-gear-cooking"]); expect(a.get("gear-cooking")).toBeDefined();
});

test("a button drawn earlier eats nothing once the ride, the boost or the food has changed", () => {
  const g = bags([{ pantry: LARDER }]), a = g.open(0), p = g.book.packs[0], left = () => pantry(p).meat.elk.cooked;
  const late = (change: () => void) => { g.ride.free = g.ride.on = true; g.meals[0].seconds = 0; a.draw(); const use = a.pick("cooked-elk")!; expect(use.off).toBe(false); change(); use.click(); };
  late(() => { g.ride.free = false; }); late(() => { g.ride.on = false; }); late(() => { g.meals[0].seconds = 9; });
  expect([left(), g.meals[0].seconds, saved]).toEqual([2, 9, []]);
  late(() => { pantry(p).meat.elk.cooked = 0; }); expect([left(), g.meals[0].seconds, saved]).toEqual([0, 0, []]);
});

test("nothing can be eaten in a duel, a race, the menu or by a rider who is not playing", () => {
  const packs = [{ pantry: LARDER }, { pantry: LARDER }], race = bags(packs), menu = bags(packs), duel = bags(packs, { viewOnly: true }), alone = bags(packs, {}, 1);
  race.ride.free = false; menu.ride.on = false;
  for (const [g, seat] of [[race, 0], [menu, 0], [duel, 0], [alone, 1]] as const) {
    const a = g.open(seat);
    for (const kind of ["snack", "cooked-elk"]) { const use = a.pick(kind)!; expect(use.off).toBe(true); use.on.get("click")?.(); }
    expect([pantry(g.book.packs[seat]).snacks, pantry(g.book.packs[seat]).meat.elk.cooked, g.meals[seat].seconds, saved]).toEqual([2, 2, 0, []]);
  }
});

test("the stock holds still while the boost counts down, and changes when it starts, ends, or the pantry changes", () => {
  const g = bags([{ pantry: LARDER }]), now = () => stock(g.bag, 0), rest = now();
  g.meals[0].seconds = 60; const running = now(); expect(running).not.toBe(rest);
  g.meals[0].seconds = 0.01; expect(now()).toBe(running);
  g.meals[0].seconds = 0; expect(now()).toBe(rest);
  g.ride.free = false; expect(now()).not.toBe(rest); g.ride.free = true;
  tag(g.book.packs[0], "elk"); expect(now()).not.toBe(rest);
});

test("every food picture is its own drawing, apart from the photo atlas", () => {
  const kinds = ["hunt", "cooking", "snack", ...SPECIES.flatMap(s => ["raw-" + s, "cooked-" + s, "burnt-" + s])];
  const art = kinds.map(k => (icon(k) as unknown as Bit).style.background!);
  for (const a of art) expect(a).toStartWith('url("data:image/svg+xml,');
  expect(new Set(art).size).toBe(kinds.length); expect(() => icon("toString")).toThrow();
});
