import { afterEach, beforeEach, expect, test } from "bun:test";
import { GROUNDS } from "../src/grounds";
import { Controls } from "../src/input";
import { Logbook, type Pack } from "../src/logbook";
import { neighbor } from "../src/neighbors";
import { type Harvest, pantry, type Species } from "../src/pantry";
import { COOK_SECONDS, type Service, visitPanel, type VisitParts } from "../src/visitPanel";

let page: Bit, clock = 0;
const heard = new Map<string, (e: unknown) => void>();
class Bit {
  parent: Bit | null = null; kids: (Bit | string)[] = []; attrs = new Map<string, string>(); on = new Map<string, (e: unknown) => void>(); names = new Set<string>(); scrollHeight = 0; clientHeight = 0; scrollWidth = 0; clientWidth = 0; style = { setProperty() {} };
  constructor(readonly tag: string) {}
  get id() { return this.attrs.get("id") ?? ""; } get off() { return this.attrs.has("disabled"); }
  get all(): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
  get textContent(): string { return this.kids.map(k => typeof k === "string" ? k : k.textContent).join(" "); } set textContent(t: string) { this.kids = [t]; }
  get parentElement() { return this.parent; } get isConnected(): boolean { return this === page || !!this.parent?.isConnected; }
  get classList() { const c = this.names; return { add: (k: string) => { c.add(k); }, remove: (k: string) => { c.delete(k); }, contains: (k: string) => c.has(k), toggle: (k: string, v: boolean) => { if (v) c.add(k); else c.delete(k); } }; }
  set className(v: string) { this.names = new Set(v.split(" ")); }
  setAttribute(k: string, v: string) { if (k === "class") this.className = v; else this.attrs.set(k, v); } toggleAttribute(k: string, v: boolean) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); } removeAttribute(k: string) { this.attrs.delete(k); }
  addEventListener(k: string, f: (e: unknown) => void) { this.on.set(k, f); }
  append(...kids: (Bit | string)[]) { for (const k of kids) if (typeof k !== "string") k.parent = this; this.kids.push(...kids); }
  replaceChildren(...kids: (Bit | string)[]) { for (const k of this.kids) if (typeof k !== "string") k.parent = null; this.kids = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter(k => k !== this); this.parent = null; }
  contains(o: Bit | null) { return !!o && (o === this || this.all.includes(o)); }
  matches(q: string) { return q.split(",").some(p => (p.trim().match(/^[a-z]+|[.#:][\w-]+|\[[^\]]+\]/g) ?? []).every(t => t[0] === "." ? this.names.has(t.slice(1)) : t[0] === "#" ? this.id === t.slice(1) : t === ":enabled" ? !this.off : t === "[hidden]" ? this.attrs.has("hidden") : t[0] === "[" ? [...this.attrs].some(([k, v]) => t === `[${k}="${v}"]`) : this.tag === t)); }
  querySelectorAll(q: string) { return this.all.filter(e => e.matches(q)); } querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null; }
  closest(q: string): Bit | null { return this.matches(q) ? this : this.parent?.closest(q) ?? null; }
  getClientRects(): number[] { return this.attrs.has("hidden") ? [] : this.parent?.getClientRects() ?? [1]; }
  getBoundingClientRect() { const y = page.all.indexOf(this) * 40; return { x: 0, y, width: 30, height: 30, left: 0, top: y, right: 30, bottom: y + 30 }; }
  click(detail = 0) { if (!this.off) this.on.get("click")?.(new Click(detail)); }
}
class Click { constructor(readonly detail: number) {} }
class Key { stopped = false; constructor(readonly key: string, readonly repeat: boolean) {} preventDefault() { this.stopped = true; } }
const NAMES = ["window", "document", "HTMLElement", "HTMLInputElement", "MouseEvent", "KeyboardEvent", "matchMedia"] as const, had = NAMES.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const), pads0 = Object.getOwnPropertyDescriptor(navigator, "getGamepads"), now0 = performance.now, random0 = Math.random;
beforeEach(() => {
  page = new Bit("body"); clock = 1000; heard.clear(); performance.now = () => clock;
  Object.assign(globalThis, { window: { addEventListener: (k: string, f: (e: unknown) => void) => { heard.set(k, f); } }, HTMLElement: Bit, HTMLInputElement: class extends Bit {}, MouseEvent: Click, KeyboardEvent: Key, matchMedia: () => ({ matches: false }), document: { body: page, createElement: (t: string) => new Bit(t), getElementById: () => page, querySelectorAll: () => [], activeElement: null } });
});
afterEach(() => {
  performance.now = now0; Math.random = random0;
  for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k);
  if (pads0) Object.defineProperty(navigator, "getGamepads", pads0); else Reflect.deleteProperty(navigator, "getGamepads");
});

const NORA: Service = { kind: "talk", person: neighbor("ranger", 1, 0), desk: "ranger" }, WADE: Service = { kind: "talk", person: neighbor("butcher", 1, 0), desk: "butcher" };
const loaded: Harvest = { step: "loaded", species: "elk" };
const stock = (p: Pack, s: Species, raw: number, cooked = 0) => Object.assign(pantry(p).meat[s], { raw, cooked });

function visit() {
  const all = [0, 1].map(index => ({ index, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) }));
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => all });
  const c = new Controls(), book = new Logbook({ packs: [{ balance: 0 }, { balance: 0 }] }), meals = [{ seconds: 0 }, { seconds: 0 }], here = [true, true], sled = [false, false];
  const saved: number[] = [], shut: number[] = [], ways: Parameters<VisitParts["guide"]>[0][] = [], warmed: number[] = [];
  c.playing = true; c.plan(2);
  const frame = () => { c.plan(2); c.pollStart(); c.menus(.05); return [0, 1].map(i => c.read(i, .05)); };
  const press = (pad: number, ...keys: number[]) => all[pad].buttons.forEach((b, i) => { b.pressed = keys.includes(i); b.value = +b.pressed; });
  const open = (seat: number, service: Service, more: Partial<VisitParts> = {}, settle = true) => {
    const host = new Bit("section"); page.append(host);
    const p = visitPanel({ seat, name: `Player ${seat + 1}`, color: "#fff", pack: book.packs[seat], meal: meals[seat], kind: () => c.kinds[seat], hint: () => "[Cross] Select", bind: pane => c.pane(seat, pane), closed: () => { shut.push(seat); },
      service, realistic: true, present: () => here[seat], delivery: () => sled[seat], changed: () => { saved.push(seat); }, warm: () => { warmed.push(seat); }, guide: w => { ways.push(w); }, ...more }, host as unknown as HTMLElement);
    if (settle) { clock += 1000; frame(); }
    const get = (id: string) => host.querySelector(`#visit-${seat}-${id}`)!;
    return { p, root: p.root as unknown as Bit, get, seen: (id: string) => (get(id)?.getClientRects().length ?? 0) > 0, news: () => host.querySelector(".job-news")!.textContent, next: () => host.querySelector(".visit-next")!.textContent, lit: () => host.querySelectorAll(".seat-focus").map(e => e.id).join(),
      shown: () => host.querySelectorAll("button").filter(e => e.getClientRects().length && e.id.includes("ground-")).map(e => e.textContent) };
  };
  return { packs: book.packs, book, meals, here, sled, saved, shut, ways, warmed, frame, press, open, tap: (pad: number, k: number) => { press(pad, k); frame(); press(pad); frame(); } };
}

test("a neighbor answers the question that was picked", () => {
  const g = visit(), person = neighbor("visitor", 3, 0), a = g.open(0, { kind: "talk", person });
  expect(a.root.textContent).toContain(person.hello); expect(a.root.textContent).not.toContain(person.talk[1].answer);
  a.get("ask-1").click(1); expect(a.root.textContent).toContain(person.talk[1].answer); expect(a.root.textContent).not.toContain(person.hello);
  expect([a.get("tag-elk"), a.get("process")]).toSatisfy(l => l.every(e => !e)); expect(g.saved).toEqual([]);
});
test("the ranger gives one tag, swaps it, shows its areas with their units and takes it back", () => {
  const g = visit(), a = g.open(0, NORA), q = pantry(g.packs[0]);
  expect(a.root.textContent).toContain("always rifle season"); expect(a.root.textContent).toContain("No moose"); expect(a.get("tag-elk").textContent).toContain("Units 5, 14, 214"); expect(a.shown()).toEqual([]);
  a.get("tag-elk").click(1); expect(q.hunt).toEqual({ step: "tag", species: "elk" }); expect(g.saved).toEqual([0]); expect(a.shown().length).toBe(3); expect(a.shown().join()).toContain("Unit 214 · Elk"); expect(a.next()).toContain("elk area");
  a.get("tag-elk").click(1); expect(g.saved.length).toBe(1); expect(a.news()).toContain("already yours");
  a.get("tag-bear").click(1); expect(q.hunt).toEqual({ step: "tag", species: "bear" }); expect(a.shown().every(t => t.includes("Black bear"))).toBe(true);
  a.get("ground-3").click(1); expect(g.ways).toEqual([GROUNDS[3]]); expect(a.news()).toContain("North Timber");
  a.get("tag-back").click(1); expect(q.hunt).toBeUndefined(); expect(a.shown()).toEqual([]); expect(g.saved.length).toBe(3);
});
test("the visitor center can guide a new hunter to Bob, and smaller maps have no broken routes", () => {
  const g = visit(), a = g.open(0, NORA);
  a.get("tag-elk").click(1);
  expect(a.next()).toContain("rifle upstairs");
  expect(a.seen("go-rifle")).toBe(true); a.get("go-rifle").click(1); expect(g.ways).toEqual(["cabin"]);
  a.p.close();
  const b = g.open(0, { kind: "range" }, { realistic: false });
  expect(b.next()).toContain("Whole Valley Realistic");
  expect(b.seen("go-visitor")).toBe(false);
});
test("no tag can be changed once an animal is down", () => {
  const g = visit(); for (const hunt of [{ step: "down", species: "elk", x: 1, z: 2 }, { step: "dressed", species: "elk" }, loaded] satisfies Harvest[]) {
    pantry(g.packs[0]).hunt = hunt; const a = g.open(0, NORA); a.get("tag-bear").click(1); a.get("tag-back").click(1);
    expect(pantry(g.packs[0]).hunt).toEqual(hunt); expect(g.saved).toEqual([]); expect(a.seen("go-butcher")).toBe(hunt.step === "loaded"); a.p.close();
  }
});
test("the butcher wraps game only when the rider's own loaded sled is outside, and only once", () => {
  const g = visit(), q = pantry(g.packs[0]); q.hunt = loaded; const a = g.open(0, WADE);
  a.get("process").click(1); expect(q.hunt).toEqual(loaded); expect(q.meat.elk.raw).toBe(0); expect(a.news()).toContain("your own loaded sled"); expect(g.saved).toEqual([]);
  g.sled[0] = true; a.p.tick(1); a.get("process").click(1); a.get("process").click(1); expect(q.hunt).toBeUndefined(); expect([q.meat.elk.raw, g.saved.length]).toEqual([8, 1]);
  expect(a.next()).toContain("cook"); a.get("go-cabin").click(1); a.get("go-visitor").click(1); expect(g.ways).toEqual(["cabin", "visitor"]);
});
test("one portion cooks over game time and teaches, and its meal makes the rider run", () => {
  Math.random = () => .99; const g = visit(), p = g.packs[0], q = pantry(p); stock(p, "elk", 2); const a = g.open(0, { kind: "range" });
  a.p.tick(500); a.get("one-elk").click(1); a.p.tick(500 + COOK_SECONDS * .9); expect(q.meat.elk).toEqual({ raw: 2, cooked: 0, burnt: 0 }); expect(g.saved).toEqual([]);
  a.p.tick(500 + COOK_SECONDS * 1.1); expect(q.meat.elk).toEqual({ raw: 1, cooked: 1, burnt: 0 }); expect([q.xp, g.saved.length]).toEqual([40, 1]); expect(a.news()).toContain("+40 XP");
  a.p.tick(600); expect(q.meat.elk.raw).toBe(1);
  a.get("eat-elk").click(1); expect([g.meals[0].seconds, q.meat.elk.cooked]).toEqual([120, 0]);
});
test("the time before the first press never counts as cooking", () => {
  const g = visit(), p = g.packs[0]; stock(p, "elk", 3); const a = g.open(0, { kind: "range" });
  a.get("all-elk").click(1); a.p.tick(5000); expect(pantry(p).meat.elk.raw).toBe(3); a.p.tick(5000 + COOK_SECONDS); expect(pantry(p).meat.elk.raw).toBe(2);
});
test("cook all works through every portion, burns some, and says when a level is reached", () => {
  const rolls = [.99, 0, .99]; Math.random = () => rolls.shift() ?? .99; const g = visit(), p = g.packs[0], q = pantry(p); stock(p, "elk", 3); const a = g.open(0, { kind: "range" });
  a.p.tick(0); a.get("all-elk").click(1); a.get("all-elk").click(1); expect(a.news()).toContain("busy");
  a.p.tick(COOK_SECONDS * 2); expect(q.meat.elk).toEqual({ raw: 1, cooked: 1, burnt: 1 }); expect(a.news()).toContain("burnt"); expect(q.xp).toBe(40);
  a.p.tick(COOK_SECONDS * 9); expect(q.meat.elk).toEqual({ raw: 0, cooked: 2, burnt: 1 }); expect(a.news()).toContain("2 cooked, 1 burnt"); expect(a.news()).toContain("level 2"); expect(a.root.textContent).toContain("Cooking level 2"); expect(g.saved.length).toBe(3);
});
test("stopping, closing or walking off keeps what was not done", () => {
  Math.random = () => .99; const g = visit(), p = g.packs[0], q = pantry(p); stock(p, "bear", 6);
  const a = g.open(0, { kind: "range" }); a.p.tick(0); a.get("all-bear").click(1); a.p.tick(COOK_SECONDS * 1.5); a.get("stop").click(1); a.p.tick(COOK_SECONDS * 9); expect(q.meat.bear.raw).toBe(5);
  a.get("all-bear").click(1); a.p.tick(COOK_SECONDS * 9.5); a.p.close(); a.p.tick(COOK_SECONDS * 30); expect([q.meat.bear.raw, g.shut.length]).toEqual([5, 1]);
  const b = g.open(0, { kind: "range" }); b.p.tick(0); b.get("all-bear").click(1); g.here[0] = false; b.p.tick(COOK_SECONDS * 2); expect([q.meat.bear.raw, b.root.isConnected, g.shut.length]).toEqual([5, false, 2]);
});
test("a rider who has left the counter gets nothing from a late press", () => {
  const g = visit(), a = g.open(0, NORA); g.here[0] = false; a.get("tag-elk").click(1); expect([pantry(g.packs[0]).hunt, g.saved.length, g.shut]).toEqual([undefined, 0, [0]]);
});
test("the fridge fills a pocket until it is full, and one snack is eaten at a time", () => {
  const g = visit(), a = g.open(0, { kind: "fridge" }), q = pantry(g.packs[0]);
  a.get("eat").click(1); expect(g.meals[0].seconds).toBe(0); for (let i = 0; i < 6; i++) a.get("take").click(1); expect([q.snacks, g.saved.length]).toEqual([3, 3]); expect(a.news()).toContain("full");
  a.get("eat").click(1); a.get("eat").click(1); expect([q.snacks, g.meals[0].seconds, g.saved.length]).toEqual([2, 15, 4]); expect(a.root.textContent).toContain("15 s left"); expect(a.get("take").attrs.get("aria-disabled")).toBe("false");
});
test("a fire warms, and Bob's stove has to burn first", () => {
  const g = visit(); g.open(0, { kind: "fire" }).get("warm").click(1); expect(g.warmed).toEqual([0]);
  let lit = false; const b = g.open(1, { kind: "fire" }, { stove: { lit: () => lit, toggle: () => { lit = !lit; } } }); b.get("warm").click(1); expect(g.warmed).toEqual([0]);
  b.get("stove").click(1); expect(lit).toBe(true); b.get("warm").click(1); expect(g.warmed).toEqual([0, 1]);
});
test("the press that opens a panel does nothing in it, and a double tap counts once", () => {
  const g = visit(); g.press(0, 0); g.frame(); const a = g.open(0, { kind: "fridge" }, {}, false); a.get("take").click(1); g.frame(); g.press(0); g.frame(); expect(pantry(g.packs[0]).snacks).toBe(0);
  clock += 1000; a.get("take").click(1); a.get("take").click(2); expect(pantry(g.packs[0]).snacks).toBe(1);
  const held = new Key("Enter", true), tab = new Key("Tab", true); a.root.on.get("keydown")!(held); a.root.on.get("keydown")!(tab); expect([held.stopped, tab.stopped]).toEqual([true, false]);
});
test("a controller picks a tag, reaches the talk tab and closes", () => {
  const g = visit(), a = g.open(0, NORA); expect(a.lit()).toBe("visit-0-tag-elk"); g.tap(0, 0); expect(pantry(g.packs[0]).hunt?.species).toBe("elk"); expect(a.lit()).toBe("visit-0-tag-elk");
  g.tap(0, 2); expect([a.seen("tag-elk"), a.seen("ask-0")]).toEqual([false, true]); g.tap(0, 2); expect([a.seen("tag-elk"), a.seen("ask-0")]).toEqual([true, false]);
  g.tap(0, 1); g.press(0, 7); expect([a.root.isConnected, g.shut.length, g.frame()[0].throttle]).toEqual([false, 1, 1]);
});
test("two riders cook and shop apart, and one at a counter does not hold up the other", () => {
  Math.random = () => .99; const g = visit(); stock(g.packs[0], "elk", 2); stock(g.packs[1], "antelope", 2);
  const a = g.open(0, { kind: "range" }); g.press(1, 7); expect(g.frame().map(h => h.throttle)).toEqual([0, 1]); g.press(1); g.frame();
  const b = g.open(1, { kind: "range" }), ids = page.all.map(e => e.id).filter(Boolean); expect(new Set(ids).size).toBe(ids.length);
  a.p.tick(0); b.p.tick(0); g.tap(0, 0); a.p.tick(COOK_SECONDS); b.p.tick(COOK_SECONDS); expect([pantry(g.packs[0]).meat.elk.raw, pantry(g.packs[1]).meat.antelope.raw, g.saved]).toEqual([1, 2, [0]]);
  a.p.close(); expect([a.root.isConnected, b.root.isConnected]).toEqual([false, true]);
});
test("closing tells the game once", () => {
  const g = visit(), a = g.open(0, NORA); a.get("close").click(1); a.p.close(); a.p.tick(1); expect(g.shut).toEqual([0]);
});
test("a panel that the game closes while it saves a portion cooks no more", () => {
  const g = visit(), p = g.packs[0]; stock(p, "elk", 5); const a = g.open(0, { kind: "range" }, { changed: () => a.p.close() });
  a.p.tick(0); a.get("all-elk").click(1); a.p.tick(COOK_SECONDS * 4); expect([pantry(p).meat.elk.raw, g.shut]).toEqual([4, [0]]);
});
