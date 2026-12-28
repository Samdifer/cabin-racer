import { afterEach, beforeEach, expect, test } from "bun:test";
import { counterPanel, type CounterPanelParts } from "../src/counter";
import { Controls } from "../src/input";
import { Logbook } from "../src/logbook";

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
  setAttribute(k: string, v: string) { if (k === "class") this.className = v; else this.attrs.set(k, v); } toggleAttribute(k: string, v: boolean) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); }
  addEventListener(k: string, f: (e: unknown) => void) { this.on.set(k, f); }
  append(...kids: (Bit | string)[]) { for (const k of kids) if (typeof k !== "string") k.parent = this; this.kids.push(...kids); }
  replaceChildren(...kids: (Bit | string)[]) { this.kids = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter(k => k !== this); this.parent = null; }
  contains(o: Bit | null) { return !!o && (o === this || this.all.includes(o)); }
  matches(q: string) { return q.split(",").some(p => (p.trim().match(/^[a-z]+|[.#:][\w-]+|\[[^\]]+\]/g) ?? []).every(t => t[0] === "." ? this.names.has(t.slice(1)) : t[0] === "#" ? this.id === t.slice(1) : t === ":enabled" ? !this.off : t[0] === "[" ? t === `[role="${this.attrs.get("role")}"]` : this.tag === t)); }
  querySelectorAll(q: string) { return this.all.filter(e => e.matches(q)); } querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null; }
  closest(q: string): Bit | null { return this.matches(q) ? this : this.parent?.closest(q) ?? null; }
  getClientRects() { return [1]; }
  getBoundingClientRect() { const y = page.all.indexOf(this) * 40; return { x: 0, y, width: 30, height: 30, left: 0, top: y, right: 30, bottom: y + 30 }; }
  click(detail = 0) { if (!this.off) this.on.get("click")?.(new Click(detail)); }
}
class Click { constructor(readonly detail: number) {} }
const NAMES = ["window", "document", "HTMLElement", "HTMLInputElement", "MouseEvent", "matchMedia"] as const, had = NAMES.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const), pads0 = Object.getOwnPropertyDescriptor(navigator, "getGamepads"), now0 = performance.now;
beforeEach(() => {
  page = new Bit("body"); clock = 1000; heard.clear(); performance.now = () => clock;
  Object.assign(globalThis, { window: { addEventListener: (k: string, f: (e: unknown) => void) => { heard.set(k, f); } }, HTMLElement: Bit, HTMLInputElement: class extends Bit {}, MouseEvent: Click, matchMedia: () => ({ matches: false }), document: { body: page, createElement: (t: string) => new Bit(t), getElementById: () => page, querySelectorAll: () => [], activeElement: null } });
});
afterEach(() => {
  performance.now = now0;
  for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k);
  if (pads0) Object.defineProperty(navigator, "getGamepads", pads0); else Reflect.deleteProperty(navigator, "getGamepads");
});

function ride(balances: [number, number], pads = true) {
  const all = [0, 1].map(index => ({ index, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) }));
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => pads ? all : [] });
  const c = new Controls(), book = new Logbook({ packs: balances.map(balance => ({ balance })) }), meals = [{ seconds: 0 }, { seconds: 0 }], sold: [number, number | undefined][] = [], shut: number[] = [];
  c.playing = true; c.plan(2);
  const frame = () => { c.plan(2); c.pollStart(); c.menus(.05); return [0, 1].map(i => c.read(i, .05)); };
  const press = (pad: number, ...keys: number[]) => all[pad].buttons.forEach((b, i) => { b.pressed = keys.includes(i); b.value = +b.pressed; });
  const key = (code: string, down: boolean, repeat = false) => heard.get(down ? "keydown" : "keyup")!({ code, repeat, target: page, preventDefault() {} });
  const open = (seat: number, counter: CounterPanelParts["counter"], settle = true) => {
    const host = new Bit("section"); page.append(host);
    const p = counterPanel({ seat, name: `Player ${seat + 1}`, color: "#fff", counter, pack: book.packs[seat], meal: meals[seat], kind: () => c.kinds[seat], hint: () => "[Cross] Select", bind: pane => c.pane(seat, pane), sold: rod => { sold.push([seat, rod]); }, closed: () => { shut.push(seat); } }, host as unknown as HTMLElement);
    if (settle) { clock += 1000; frame(); }
    return { p, root: p.root as unknown as Bit, get: (id: string) => host.querySelector(`#counter-${seat}-${id}`)!, news: () => host.querySelector(`[role="status"]`)!.textContent, lit: () => host.querySelectorAll(".seat-focus").map(e => e.id).join() };
  };
  return { book, meals, sold, shut, frame, press, key, open, tap: (pad: number, k: number) => { press(pad, k); frame(); press(pad); frame(); } };
}

test("each meal costs its price and runs for its time, and no second one stacks on it", () => {
  for (const [id, cost, seconds] of [["burger", 50, 60], ["steak", 100, 120]] as const) {
    const g = ride([500, 500]), a = g.open(0, "diner"); a.get(id).click(1);
    expect([g.book.packs[0].balance, g.meals[0].seconds, g.sold.length]).toEqual([500 - cost, seconds, 1]); expect(a.news()).toContain("eaten");
    a.get("burger").click(1); a.get("steak").click(1); expect([g.book.packs[0].balance, g.meals[0].seconds, g.sold.length]).toEqual([500 - cost, seconds, 1]);
    g.meals[0].seconds = 0; a.get("burger").click(1); expect([g.book.packs[0].balance, g.meals[0].seconds]).toEqual([450 - cost, 60]);
  }
});
test("too few points buy nothing, and the counter says how many are missing", () => {
  const g = ride([49, 99]), a = g.open(0, "diner"), b = g.open(1, "store");
  a.get("burger").click(); expect(a.news()).toContain("1 pts"); a.get("steak").click(); expect(a.news()).toContain("51 pts");
  b.get("cocoa").click(); b.get("rod-1").click(); expect(b.news()).toContain("651 pts");
  expect(g.book.packs).toEqual(new Logbook({ packs: [{ balance: 49 }, { balance: 99 }] }).packs); expect(g.meals).toEqual([{ seconds: 0 }, { seconds: 0 }]); expect(g.sold).toEqual([]);
});
test("the store sells one cup and each rod once, and changes between owned rods for nothing", () => {
  const g = ride([3000, 0]), a = g.open(0, "store"), p = g.book.packs[0];
  a.get("cocoa").click(); a.get("cocoa").click(); expect([p.balance, p.cocoa]).toEqual([2900, true]);
  a.get("rod-1").click(); a.get("rod-1").click(); expect([p.balance, p.rod]).toEqual([2150, 1]);
  a.get("rod-2").click(); expect([p.balance, p.rod]).toEqual([150, 2]); expect(a.news()).toContain("Deepwater rod");
  a.get("rod-1").click(); a.get("rod-2").click(); a.get("rod-1").click(); expect([p.balance, p.rod, p.owned]).toEqual([150, 1, 2]);
  expect(g.sold.map(s => s[1])).toEqual([undefined, 1, 2, undefined, undefined, undefined]);
});
test("a double tap buys once, keeps its confirmation, and never slides to the next row", () => {
  const g = ride([3000, 0]), a = g.open(0, "store"); a.get("cocoa").click(1); const said = a.news(); a.get("cocoa").click(2); expect(a.news()).toBe(said);
  const b = ride([3000, 0]), s = b.open(0, "store"); b.tap(0, 0); b.tap(0, 0); b.tap(0, 0); expect([b.book.packs[0].balance, b.book.packs[0].rod]).toEqual([2900, 0]); expect(s.lit()).toBe("counter-0-cocoa");
});
test("the press that opens the counter buys nothing, held or doubled, on a controller or the keyboard", () => {
  const g = ride([500, 500]); g.press(0, 0); g.frame(); const a = g.open(0, "diner"); for (let i = 0; i < 5; i++) g.frame(); expect(g.book.packs[0].balance).toBe(500);
  g.press(0); g.frame(); g.tap(0, 0); expect(g.book.packs[0].balance).toBe(450); expect(a.root.isConnected).toBe(true);
  const k = ride([500, 500], false); k.key("KeyE", true); k.frame(); k.open(0, "diner", false); k.key("KeyE", true, true); k.frame(); k.key("KeyE", false); k.frame();
  k.key("KeyE", true); k.frame(); k.key("KeyE", false); k.frame(); expect(k.book.packs[0].balance).toBe(500);
  clock += 1000; k.key("KeyE", true); k.frame(); expect([k.book.packs[0].balance, k.book.packs[1].balance]).toEqual([450, 500]);
});
test("two riders eat and shop apart, and one shopping does not hold up the other", () => {
  const g = ride([500, 500]), a = g.open(0, "diner"); g.press(1, 7); expect(g.frame().map(h => h.throttle)).toEqual([0, 1]); g.press(0, 7); expect(g.frame().map(h => h.throttle)).toEqual([0, 1]); g.press(0); g.press(1); g.frame();
  const b = g.open(1, "diner"), ids = page.all.map(e => e.id).filter(Boolean); expect(new Set(ids).size).toBe(ids.length);
  g.tap(0, 0); expect(g.meals).toEqual([{ seconds: 60 }, { seconds: 0 }]); g.tap(1, 13); g.tap(1, 0); expect(g.meals).toEqual([{ seconds: 60 }, { seconds: 120 }]);
  expect(g.book.packs.map(p => p.balance)).toEqual([450, 400]); expect(g.sold.map(s => s[0])).toEqual([0, 1]);
  a.p.close(); expect([a.root.isConnected, b.root.isConnected]).toEqual([false, true]);
});
test("leaving costs nothing, tells the game once, and gives the controls back", () => {
  const g = ride([500, 500]), a = g.open(0, "diner"); g.tap(0, 1); a.p.close(); expect(g.shut).toEqual([0]); expect(a.root.isConnected).toBe(false);
  expect([g.book.packs[0].balance, g.meals[0].seconds, g.sold.length]).toEqual([500, 0, 0]); g.press(0, 7); expect(g.frame()[0].throttle).toBe(1);
  g.press(0); g.frame(); g.open(0, "store").get("close").click(1); expect(g.shut).toEqual([0, 0]);
});
test("the time that is left counts down in the open panel, and the meals come back at the end", () => {
  const g = ride([500, 500]), a = g.open(0, "diner"), row = a.get("steak"); a.get("burger").click(); expect(row.attrs.get("aria-disabled")).toBe("true");
  g.meals[0].seconds = 41.2; a.p.tick(10); expect(a.root.textContent).toContain("42 s left"); expect(a.get("steak")).toBe(row);
  g.meals[0].seconds = 0; a.p.tick(11); expect(a.root.textContent).not.toContain("s left"); expect(row.attrs.get("aria-disabled")).toBe("false");
});
