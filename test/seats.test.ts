import { afterEach, beforeEach, expect, test } from "bun:test";
import { type Choice, Controls, type Hands } from "../src/input";

type Box = [x: number, y: number, width: number, height: number];
type Make = { id?: string; cls?: string; type?: string; box?: Box; pad?: string; click?: () => void };
let focus: Item | null = null;
class Item {
  parent: Item | null = null; kids: Item[] = []; id: string; type: string; pad?: string; box: Box; click: () => void; classes: Set<string>; disabled = false; hidden = false; tabbed = false; scrollTop = 0; scrollLeft = 0; scrollHeight = 0; clientHeight = 0; scrollWidth = 0; clientWidth = 0; heard: string[] = []; clicks = 0;
  constructor(readonly tag: string, o: Make = {}, ...kids: Item[]) {
    this.id = o.id ?? ""; this.type = o.type ?? ""; this.pad = o.pad; this.box = o.box ?? [0, 0, 10, 10]; this.classes = new Set(o.cls?.split(" ")); this.click = () => { if (!this.disabled) { this.clicks++; o.click?.(); } }; this.append(...kids);
  }
  append(...kids: Item[]) { for (const k of kids) { k.parent = this; this.kids.push(k); } }
  empty() { for (const k of this.kids) k.parent = null; this.kids = []; }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter(k => k !== this); this.parent = null; }
  get parentElement() { return this.parent; }
  get isConnected(): boolean { return this === body || !!this.parent?.isConnected; }
  get classList() { const c = this.classes; return { add: (k: string) => { c.add(k); }, remove: (k: string) => { c.delete(k); }, contains: (k: string) => c.has(k), toggle: (k: string, on: boolean) => { if (on) c.add(k); else c.delete(k); } }; }
  contains(e: Item | null): boolean { return !!e && (e === this || this.contains(e.parent)); }
  matches(q: string): boolean {
    return q.split(",").some(part => (part.trim().match(/^[a-z]+|[.#:][\w-]+|\[[^\]]+\]/g) ?? []).every(t => t[0] === "." ? this.classes.has(t.slice(1)) : t[0] === "#" ? this.id === t.slice(1) : t === ":enabled" ? !this.disabled : t === ":focus-visible" ? focus === this && this.tabbed : t[0] === "[" ? t === `[data-pad="${this.pad}"]` : this.tag === t));
  }
  private all(): Item[] { return this.kids.flatMap(k => [k, ...k.all()]); }
  querySelectorAll(q: string) { const [host, last] = q.startsWith("#ui ") ? [body, q.slice(4)] : [this, q]; return host.all().filter(e => e.matches(last)); }
  querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null; }
  closest(q: string): Item | null { return this.matches(q) ? this : this.parent?.closest(q) ?? null; }
  getClientRects(): Box[] { return this.hidden || (this.parent && !this.parent.getClientRects().length) ? [] : [this.box]; }
  getBoundingClientRect() { const [x, y, width, height] = this.box; return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height }; }
  dispatchEvent(e: Event) { this.heard.push(e.type); return true; }
  focus() { focus = this; } blur() { if (focus === this) focus = null; }
}
class Field extends Item { constructor(o: Make = {}) { super("input", { type: "text", ...o }); } }
let body = new Item("body");
const NAMES = ["window", "document", "HTMLElement", "HTMLInputElement", "matchMedia"] as const, had = Object.getOwnPropertyDescriptors(globalThis), nav = { getGamepads: Object.getOwnPropertyDescriptor(navigator, "getGamepads"), maxTouchPoints: Object.getOwnPropertyDescriptor(navigator, "maxTouchPoints") };
const on: Record<string, (e: unknown) => void> = {};
beforeEach(() => {
  body = new Item("body"); focus = null;
  Object.assign(globalThis, { window: { addEventListener(k: string, f: (e: unknown) => void) { on[k] = f; } }, HTMLElement: Item, HTMLInputElement: Field, matchMedia: () => ({ matches: false }), document: { body, getElementById: () => body, querySelectorAll: (q: string) => body.querySelectorAll(q), querySelector: (q: string) => body.querySelector(q), get activeElement() { return focus; } } });
});
afterEach(() => {
  for (const k of NAMES) { const d = Reflect.get(had, k) as PropertyDescriptor | undefined; if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); }
  for (const [k, d] of Object.entries(nav)) if (d) Object.defineProperty(navigator, k, d); else Reflect.deleteProperty(navigator, k);
});

function game(pads: number, playing: boolean, want: Choice = [null, null], players = 2) {
  const make = (index: number) => ({ index, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) }), all: (ReturnType<typeof make> | null)[] = Array.from({ length: pads }, (_, i) => make(i));
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => all }); Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 0 });
  const c = new Controls(), maps: (number | undefined)[] = [], log = { pauses: 0 }; c.want = want; c.playing = playing; c.onMap = i => { maps.push(i); }; c.onPause = () => { log.pauses++; }; c.plan(players);
  const frame = (dt = 0.1): Hands[] => { c.plan(players); c.pollStart(); c.menus(dt); return c.kinds.map((_, i) => { const h = c.read(i, dt); return { ...h, ahead: h.ahead + 0, aimY: h.aimY + 0 }; }); };
  const press = (pad: number, ...keys: number[]) => all[pad]?.buttons.forEach((b, i) => { b.pressed = keys.includes(i); b.value = b.pressed ? 1 : 0; });
  const prevented: string[] = [], key = (code: string, o: { repeat?: boolean; target?: Item; shiftKey?: boolean; metaKey?: boolean } = {}) => on.keydown({ code, repeat: false, target: body, preventDefault() { prevented.push(code); }, ...o }), up = (code: string) => on.keyup({ code });
  return { c, maps, log, frame, press, key, up, prevented, tap: (pad: number, k: number) => { press(pad, k); const h = frame(); press(pad); frame(); return h; }, type: (code: string) => { key(code); up(code); frame(); }, axes: (pad: number, ...a: number[]) => { const p = all[pad]; if (p) p.axes = a; }, pull: (i: number) => { all[i] = null; }, put: (i: number) => { all[i] = make(i); }, all };
}
const list = (seat: number, click?: (id: string) => void) => ["name", "hat", "coat", "ready"].map((k, i) => { const o = { id: `s${seat}-${k}`, box: [seat * 500, i * 40, 100, 30] as Box, click: () => click?.(k) }; return k === "name" ? new Field(o) : new Item("button", o); });
function pane(seat: number, click?: (id: string) => void) { const root = new Item("div", { box: [seat * 500, 0, 400, 400] }, ...list(seat, click), new Item("button", { cls: "back", id: `s${seat}-back`, box: [seat * 500, 160, 100, 30], click: () => click?.("back") })); body.append(root); return root; }
const html = (e: Item) => e as unknown as HTMLElement, lit = (root: Item) => root.querySelectorAll(".seat-focus").map(e => e.id.slice(3)).join();
const CALM = { throttle: 0, brake: 0, steer: 0, boost: false, drift: false, reeling: false, use: false, reset: false, toss: false, look: false, ahead: 0, glass: false, aimX: 0, aimY: 0, wing: false, fire: false, missile: false, scope: false };

test("each rider's map button opens only their own map, even while the other one is held", () => {
  const g = game(3, true); for (const k of [17, 8, 16]) {
    g.maps.length = 0; g.press(0, k); g.frame(); g.frame(); expect(g.maps).toEqual([0]);
    g.press(1, k); g.frame(); expect(g.maps).toEqual([0, 1]); g.press(0); g.frame(); g.press(0, k); g.frame(); expect(g.maps).toEqual([0, 1, 0]); g.press(0); g.press(1); g.frame();
  }
  g.maps.length = 0; g.press(0, 17); g.press(1, 17); g.frame(); expect(g.maps).toEqual([0, 1]); g.press(2, 17); g.frame(); expect(g.maps).toEqual([0, 1]);
  g.press(0, 9); g.frame(); g.press(1, 9); g.frame(); expect(g.log.pauses).toBe(2);
});
test("L3 while steering at full throttle changes nothing for either rider, and leaves an open map open", () => {
  const g = game(2, true);
  const drive = (...more: number[]) => {
    for (const i of [0, 1]) { g.press(i, 7, ...more); g.axes(i, 0.7, 0, 0, 0); }
    return g.frame();
  };
  const before = drive();
  expect(before.every(h => h.throttle === 1 && h.steer > 0.5)).toBe(true);
  for (let k = 0; k < 3; k++) { expect(drive(10)).toEqual(before); expect(drive(10)).toEqual(before); expect(drive()).toEqual(before); }
  expect(g.maps).toEqual([]);
  for (const k of [17, 16, 8]) {
    g.maps.length = 0; g.press(1, 7, 10); g.frame();
    g.press(1, 7, 10, k); g.frame(); g.press(1, 7, k); g.frame(); g.press(1, 7); g.frame();
    expect(g.maps).toEqual([1]);
  }
  const root = pane(1); g.c.pane(1, { root: html(root) }); g.frame(); g.maps.length = 0;
  for (const i of [0, 1]) g.tap(i, 10);
  expect(g.maps).toEqual([]); expect(root.querySelector("#s1-back")?.clicks).toBe(0); expect(lit(root)).toBe("name");
});
test("L3 cannot take or keep control of a solo ride", () => {
  const g = game(2, true, [null, null], 1);
  g.press(1, 10); g.frame(); expect(g.c.padOf(0)?.index).toBe(0);
  g.axes(0, 0.7, 0, 0, 0); expect(g.frame()[0].steer).toBeGreaterThan(0.5);
  g.axes(0, 0, 0, 0, 0); g.press(1); g.frame(); expect(g.maps).toEqual([]);
  g.press(0, 10); g.frame(); g.press(1, 7); expect(g.frame()[0].throttle).toBe(1); expect(g.c.padOf(0)?.index).toBe(1);
  g.press(1, 10, 17); g.frame(); g.frame(); expect(g.maps).toEqual([undefined]);
});
test("alone or paused the map stays shared, and the left stick button does nothing", () => {
  const solo = game(1, true, [null, null], 1); solo.tap(0, 17); solo.tap(0, 10); solo.key("Quote"); expect(solo.maps).toEqual([undefined, undefined]); expect(solo.maps.length).toBe(2);
  const paused = game(2, false); paused.tap(1, 17); paused.tap(1, 10); paused.key("KeyM"); expect(paused.maps).toEqual([undefined, undefined]); expect(paused.maps.length).toBe(2);
});
test("map keys belong to whoever has that half of the keyboard", () => {
  const both = game(0, true); both.key("KeyM"); both.key("Quote"); both.key("KeyM", { repeat: true }); expect(both.maps).toEqual([0, 1]);
  const second = game(1, true, ["pad", "keys"]); second.key("KeyM"); second.key("Quote"); expect(second.maps).toEqual([1, 1]);
  const first = game(1, true, ["keys", "pad"]); first.key("Quote"); expect(first.maps).toEqual([0]);
});
test("a rider with a panel open coasts while the other one drives, and nothing held through the close gets back in", () => {
  const g = game(2, true), root = pane(0); g.press(0, 7, 1, 15); g.press(1, 7, 5); expect(g.frame()[0]).toMatchObject({ throttle: 1, drift: true, steer: 1 });
  const close = g.c.pane(0, { root: html(root) }), [mine, other] = g.frame(); expect(mine).toEqual(CALM); expect(other).toMatchObject({ throttle: 1, drift: true });
  close(); expect(g.frame()[0]).toEqual(CALM); g.press(0, 7, 1, 15, 0); expect(g.frame()[0]).toMatchObject({ boost: true, throttle: 0, drift: false, wing: false, steer: 0 });
  g.press(0); g.frame(); g.press(0, 7, 1); expect(g.frame()[0]).toMatchObject({ throttle: 1, drift: true }); expect(g.frame()[1].throttle).toBe(1);
});
test("a held key does not leak into the ride after the panel closes, and the other half keeps driving", () => {
  const g = game(0, true), root = pane(0); g.key("KeyW"); g.key("ArrowUp"); expect(g.frame().map(h => h.throttle)).toEqual([1, 1]);
  const close = g.c.pane(0, { root: html(root) }); g.key("KeyW", { repeat: true }); expect(g.frame().map(h => h.throttle)).toEqual([0, 1]); expect(lit(root)).toBe("name");
  g.key("Space"); close(); g.key("Space", { repeat: true }); g.key("KeyW", { repeat: true }); expect(g.frame()[0]).toEqual(CALM);
  g.up("KeyW"); g.key("KeyW"); expect(g.frame().map(h => h.throttle)).toEqual([1, 1]);
});
test("a panel that is taken off the page without being closed gives the rider back, without the button that did it", () => {
  const g = game(2, true), root = pane(0, id => { if (id === "back") root.remove(); }); g.c.pane(0, { root: html(root) }); g.frame(); g.press(0, 1); expect(g.frame()[0]).toEqual(CALM); expect(g.frame()[0]).toEqual(CALM);
  g.press(0); g.frame(); g.press(0, 1); expect(g.frame()[0].drift).toBe(true);
});
test("two riders move and press at once, each in their own panel, without touching the page's focus", () => {
  const g = game(2, false), said: string[] = [], a = pane(0, k => said.push(`0 ${k}`)), b = pane(1, k => said.push(`1 ${k}`)); g.c.seat(2); g.c.pane(0, { root: html(a) }); g.c.pane(1, { root: html(b), selected: "s1-coat" }); g.frame(); expect([lit(a), lit(b)]).toEqual(["name", "coat"]);
  g.press(0, 13); g.press(1, 12); g.frame(); expect([lit(a), lit(b)]).toEqual(["hat", "hat"]);
  g.press(1); for (let k = 0; k < 3; k++) g.frame(); expect([lit(a), lit(b)]).toEqual(["hat", "hat"]); g.frame(); expect([lit(a), lit(b)]).toEqual(["coat", "hat"]);
  g.press(0, 0); g.frame(); g.press(1, 0); g.frame(); g.frame(); expect(said).toEqual(["0 coat", "1 hat"]); g.press(1); g.frame(); g.press(1, 1); g.frame(); expect(said).toEqual(["0 coat", "1 hat", "1 back"]); expect(focus).toBeNull();
});
test("a text box asks for a keyboard, and the keyboard keeps the cursor until it goes away", () => {
  const g = game(2, false), a = pane(0), b = pane(1); g.c.seat(2); g.c.pane(0, { root: html(a) }); g.c.pane(1, { root: html(b) }); g.frame(); g.tap(0, 13); g.tap(0, 12); g.tap(0, 0); expect(a.kids[0].heard).toEqual(["padtype"]); expect(b.kids[0].heard).toEqual([]); expect(focus).toBeNull();
  const board = new Item("div", { cls: "sheet" }, new Item("button", { id: "s0-q", box: [0, 60, 30, 30] }), new Item("button", { id: "s0-w", box: [40, 60, 30, 30] }), new Item("button", { id: "s0-del", pad: "2", box: [0, 100, 30, 30] }), new Item("button", { id: "s0-done", cls: "main back", box: [40, 100, 30, 30], click: () => board.remove() })); a.append(board);
  g.frame(); expect(lit(a)).toBe("q"); g.tap(0, 15); expect(lit(a)).toBe("w"); g.tap(0, 12); expect(lit(a)).toBe("w"); g.tap(0, 2); expect(board.kids[2].clicks).toBe(1); g.tap(1, 2); expect(board.kids[2].clicks).toBe(1); g.tap(0, 1); expect(lit(a)).toBe("name"); expect(a.querySelector("#s0-back")?.clicks).toBe(0);
});
test("what is held when a panel opens does nothing there, and does not block another button", () => {
  const g = game(2, true), root = pane(0); g.press(0, 0, 15); g.axes(0, 0, 1, 0, 1); g.frame(); let pans = 0; g.c.pane(0, { root: html(root), selected: "s0-hat", stick: () => { pans++; } });
  for (let k = 0; k < 10; k++) g.frame(); expect([lit(root), root.kids[1].clicks, pans]).toEqual(["hat", 0, 0]); g.press(0, 0, 15, 13); g.frame(); expect(lit(root)).toBe("coat");
  g.axes(0, 0, 0, 0, 0); g.press(0); g.frame(); g.axes(0, 0, 0, 0, 1); g.frame(); expect(pans).toBe(1); g.tap(0, 0); expect(root.kids[2].clicks).toBe(1);
});
test("the cursor finds its place again after a redraw and never rests on something hidden or switched off", () => {
  const g = game(2, true), root = pane(0); g.c.pane(0, { root: html(root), selected: "s0-hat" }); g.frame(); g.tap(0, 13); expect(lit(root)).toBe("coat");
  root.empty(); root.append(...list(0)); g.frame(); expect(lit(root)).toBe("coat"); root.kids[2].disabled = true; g.frame(); expect(lit(root)).toBe("ready"); g.tap(0, 12); expect(lit(root)).toBe("hat");
  root.kids[2].disabled = false; root.kids[2].hidden = true; g.tap(0, 13); expect(lit(root)).toBe("ready");
});
test("the cursor scrolls only its own panel, and reaches the 500 mph row above Race", () => {
  const g = game(2, true), outer = new Item("div", { box: [0, 0, 900, 100] }), fast = new Item("label", { cls: "fast", box: [0, 40, 400, 40] }, new Item("input", { id: "s0-fast", type: "checkbox", box: [0, 50, 20, 20] })), race = new Item("button", { cls: "main", id: "s0-race", box: [0, 90, 400, 60] }), root = new Item("div", { box: [0, 0, 400, 100] }, fast, race, new Item("button", { id: "s0-low", box: [0, 200, 400, 40] }));
  outer.append(root); body.append(outer); for (const e of [root, outer]) { e.scrollHeight = 300; e.clientHeight = 100; } g.c.pane(0, { root: html(root) }); g.frame(); expect(lit(root)).toBe("race"); g.tap(0, 12); expect(lit(root)).toBe("fast"); g.tap(0, 0); expect(fast.kids[0].clicks).toBe(1); g.tap(0, 13); g.tap(0, 13); expect(lit(root)).toBe("low"); expect(root.scrollTop).toBeGreaterThan(0); expect(outer.scrollTop).toBe(0);
});
test("the cursor goes through a list that scrolls behind the footer before it leaves the list", () => {
  const g = game(2, false), b = (id: string, x: number, y: number) => new Item("button", { id: `s0-${id}`, box: [x, y, 60, 30] }), opts = new Item("div", { cls: "opts", box: [0, 60, 400, 120] }, b("sled", 0, 70), b("body", 100, 140), b("trim", 170, 140), b("red", 100, 260), b("blue", 170, 260)), root = new Item("div", { box: [0, 0, 400, 240] }, b("tab", 0, 10), opts, b("ready", 0, 200), b("surprise", 100, 200), b("leave", 170, 200));
  opts.scrollHeight = 240; opts.clientHeight = 120; body.append(root); g.c.pane(0, { root: html(root), selected: "s0-body" }); g.frame();
  g.tap(0, 13); expect(lit(root)).toBe("red"); expect(opts.scrollTop).toBeGreaterThan(0); g.tap(0, 12); g.tap(0, 15); expect(lit(root)).toBe("trim"); g.tap(0, 13); expect(lit(root)).toBe("blue");
  for (const e of opts.kids) e.box[1] -= 118; g.tap(0, 13); expect(lit(root)).toBe("leave"); for (const e of opts.kids) e.box[1] += 118; opts.scrollTop = 0; g.tap(0, 12); expect(lit(root)).toBe("trim"); g.tap(0, 12); g.tap(0, 12); expect(lit(root)).toBe("tab");
});
test("on one keyboard each rider has their own keys", () => {
  const g = game(0, false), said: string[] = [], a = pane(0, k => said.push(`0 ${k}`)), b = pane(1, k => said.push(`1 ${k}`)); g.c.seat(2); g.c.pane(0, { root: html(a) }); g.c.pane(1, { root: html(b) }); g.frame();
  g.type("KeyS"); expect([lit(a), lit(b)]).toEqual(["hat", "name"]); g.type("ArrowDown"); g.type("ArrowDown"); expect([lit(a), lit(b)]).toEqual(["hat", "coat"]); g.type("KeyE"); g.type("Period"); g.type("Space"); g.type("Slash"); expect(said).toEqual(["0 hat", "1 coat", "0 back", "1 back"]);
  g.key("KeyM"); g.key("Quote"); expect(g.maps.length).toBe(0); g.key("Escape"); expect(g.log.pauses).toBe(1);
});
test("one rider on the keyboard has all of it, but typing and native focus stay theirs", () => {
  const g = game(1, false), said: string[] = [], a = pane(0, k => said.push(`0 ${k}`)), b = pane(1, k => said.push(`1 ${k}`)); g.c.seat(2); g.c.pane(0, { root: html(a) }); g.c.pane(1, { root: html(b) }); g.frame(); g.type("ArrowDown"); g.type("KeyS"); expect([lit(a), lit(b)]).toEqual(["coat", "name"]);
  const name = a.kids[0]; name.focus(); g.prevented.length = 0; for (const code of ["KeyW", "Space", "KeyE", "KeyM"]) g.key(code, { target: name }); g.frame(); expect([lit(a), g.prevented.length, said.length]).toEqual(["coat", 0, 0]); g.key("Escape", { target: name }); expect(focus).toBeNull(); expect(said).toEqual([]);
  const ready = a.kids[3]; ready.focus(); ready.tabbed = true; on.focusin({ target: ready }); g.frame(); expect(lit(a)).toBe("ready"); g.prevented.length = 0; g.key("Enter", { target: ready }); g.frame(); expect([g.prevented.length, said.length]).toEqual([0, 0]);
  g.key("Enter", { target: b.kids[1] }); g.frame(); expect(g.prevented).toEqual(["Enter"]); g.key("Escape"); expect(said).toEqual(["0 ready", "0 back"]); expect(g.log.pauses).toBe(0);
  g.c.pane(0, null); g.prevented.length = 0; g.key("Enter", { target: b.kids[1] }); g.frame(); expect(g.prevented).toEqual(["Enter"]); expect(said.length).toBe(2);
});
test("controllers keep their riders from a solo lobby through setup into PvP, whatever is unplugged", () => {
  const g = game(2, false, [null, null], 1), seats = () => { g.frame(); return g.c.kinds.map((k, i) => g.c.padOf(i)?.index ?? k); }; expect(g.c.kinds).toEqual(["pad"]); expect(g.c.seat(2)).toEqual(["pad", "pad"]); expect(seats()).toEqual([0, 1]);
  const a = pane(0), b = pane(1); g.c.pane(0, { root: html(a) }); const done = g.c.pane(1, { root: html(b) }); g.frame(); g.pull(0); expect(seats()).toEqual(["keys", 1]); expect([g.c.missing(0), g.c.missing(1)]).toEqual([true, false]); g.tap(1, 13); expect([lit(a), lit(b)]).toEqual(["name", "hat"]);
  g.put(0); g.press(0, 0, 13); expect(seats()).toEqual([0, 1]); g.frame(); expect([lit(a), a.kids[0].heard.length]).toEqual(["name", 0]); done(); g.c.pane(0, null); g.c.playing = true; expect(seats()).toEqual([0, 1]); g.c.playing = false; g.c.leave(); g.frame(); expect(g.c.kinds).toEqual(["pad"]);
});
test("holding Enter on a keyboard-focused Done cannot launch the next screen", () => {
  const g = game(1, false), a = pane(0), b = pane(1);
  g.c.seat(2); const close = [a, b].map((p, i) => g.c.pane(i, { root: html(p) })); g.frame();
  const done = a.kids[3]; done.focus(); done.tabbed = true; on.focusin({ target: done }); g.frame();
  g.key("Enter", { target: done }); expect(g.prevented).toEqual([]);
  for (const c of close) c(); a.remove(); b.remove();
  g.key("Enter", { repeat: true }); expect(g.prevented).toEqual(["Enter"]);
  g.up("Enter"); g.key("Enter"); expect(g.prevented).toEqual(["Enter"]);
});
test("a key still held when the setup closes does not press what the menu selects next", () => {
  const g = game(0, false), a = pane(0), b = pane(1); g.c.seat(2); const close = [a, b].map((p, i) => g.c.pane(i, { root: html(p) })); g.frame(); g.key("Space"); g.frame(); for (const c of close) c(); a.remove(); b.remove();
  g.prevented.length = 0; g.key("Space", { repeat: true }); expect(g.prevented).toEqual(["Space"]); g.up("Space"); g.key("Space"); expect(g.prevented).toEqual(["Space"]);
});
test("a keyboard rider does not take over the panel of a rider whose controller dropped out", () => {
  const g = game(1, false), a = pane(0), b = pane(1); g.c.seat(2); g.c.pane(0, { root: html(a) }); g.c.pane(1, { root: html(b) }); g.frame(); g.key("ArrowDown"); g.frame(); g.pull(0); g.frame(); g.up("ArrowDown"); g.type("ArrowDown"); g.type("Period"); expect(lit(b)).toBe("name"); expect(b.kids[0].heard).toEqual([]); expect(lit(a)).toBe("coat"); expect(g.c.missing(1)).toBe(true);
});
test("Options goes back only in its owner's setup, and a rider without a panel cannot reach the other one", () => {
  const g = game(2, false), said: string[] = [], a = pane(0, k => said.push(`0 ${k}`)), b = pane(1, k => said.push(`1 ${k}`)); g.c.seat(2); g.c.pane(0, { root: html(a) }); const close = g.c.pane(1, { root: html(b) }); g.frame(); g.tap(1, 9); expect(said).toEqual(["1 back"]); expect(g.log.pauses).toBe(0);
  close(); b.remove(); for (let k = 0; k < 10; k++) g.frame(); for (const k of [13, 0, 1, 9, 17]) g.tap(1, k); expect(said).toEqual(["1 back"]); expect(lit(a)).toBe("name"); expect(focus).toBeNull(); expect([g.maps.length, g.log.pauses]).toEqual([0, 0]);
});
test("a pause sheet belongs to both, and an open map gets its rider back afterwards", () => {
  const g = game(2, true), root = pane(0); g.c.pane(0, { root: html(root) }); g.frame(); const sheet = new Item("div", { cls: "sheet" }, new Item("button", { cls: "main", id: "s0-resume", click: () => { sheet.remove(); g.c.clear(); g.c.playing = true; } })); body.kids.unshift(sheet); sheet.parent = body; g.tap(0, 9); expect(g.log.pauses).toBe(1);
  g.c.playing = false; for (let k = 0; k < 6; k++) g.frame(); g.press(0, 0); g.frame(); expect(g.c.playing).toBe(true); g.frame(); expect(root.kids[0].heard).toEqual([]); expect(g.frame()[0]).toEqual(CALM); g.press(0); g.frame(); g.press(0, 13); g.frame(); expect(lit(root)).toBe("hat");
});
test("switching tabs keeps the rider's hands off the sled, and an old close does nothing", () => {
  const g = game(2, true), map = pane(0), bag = pane(0), other = pane(1); const first = g.c.pane(0, { root: html(map) }); g.c.pane(1, { root: html(other), selected: "s1-coat" }); g.frame(); g.press(0, 0); const second = g.c.pane(0, { root: html(bag), selected: "s0-hat" }); first(); g.frame(); expect([lit(map), lit(bag), lit(other), bag.kids[1].clicks]).toEqual(["", "hat", "coat", 0]);
  g.press(0); g.frame(); g.press(0, 7); expect(g.frame()[0]).toEqual(CALM); second(); expect([lit(bag), lit(other)]).toEqual(["", "coat"]); expect(g.frame()[1]).toEqual(CALM);
});
test("every controller moves the full map, but never with what was held before it was on top", () => {
  const g = game(2, false), root = new Item("div", { cls: "sheet" }), moved: [string, number][] = []; let fits = 0;
  root.append(new Item("button", { pad: "11", click: () => { fits++; } })); body.append(root);
  const did = (n = 1) => { moved.length = 0; for (let k = 0; k < n; k++) g.frame(); return moved.map(([what, by]) => `${what}${Math.sign(by)}`); };
  g.press(0, 7); g.frame(); g.c.chartOpen({ root: html(root), stick: x => { moved.push(["pan", x]); }, zoom: by => { moved.push(["zoom", by]); } });
  expect(did(3)).toEqual([]); g.press(0); g.frame(); g.press(0, 7); expect(did()).toEqual(["zoom1"]); g.press(0); g.press(1, 6); expect(did()).toEqual(["zoom-1"]); g.press(1, 6, 7); expect(did()).toEqual([]);
  g.press(1); g.axes(1, 0, 0, -1, 0); expect(did()).toEqual(["pan-1"]); g.axes(1, 0, 0, .1, 0); expect(did()).toEqual([]);
  g.frame(); g.press(0, 11); did(5); expect(fits).toBe(1); g.press(0);
  const bag = new Item("div", { cls: "sheet logbook" }); body.append(bag); g.frame(); g.press(0, 7); expect(did(3)).toEqual([]); bag.remove(); expect(did(3)).toEqual([]); g.press(0); g.frame(); g.press(0, 7); expect(did()).toEqual(["zoom1"]);
  g.pull(0); g.frame(); g.put(0); g.press(0, 7); expect(did(3)).toEqual([]);
});
test("closing the full map with a trigger held does not start the sled", () => {
  const g = game(1, false, [null, null], 1), root = new Item("div", { cls: "sheet" }); body.append(root); g.c.chartOpen({ root: html(root) }); g.frame(); g.press(0, 7); g.axes(0, 0, 0, 1, 0); g.frame();
  root.remove(); g.c.playing = true; g.c.clear(); expect(g.frame()[0]).toMatchObject({ throttle: 0, aimX: 0 }); g.press(0); g.axes(0, 0, 0, 0, 0); g.frame(); g.press(0, 7); g.axes(0, 0, 0, 1, 0); expect(g.frame()[0]).toMatchObject({ throttle: 1, aimX: 1 });
});
test("alone with two controllers, the one in use rides: every button, both sticks and a light trigger", () => {
  const g = game(2, true, [null, null], 1), [, second] = g.all, idle = () => { g.press(0); g.press(1); g.axes(0, 0, 0, 0, 0); g.axes(1, 0, 0, 0, 0); g.frame(); };
  const active = (): number | undefined => { const h = g.frame(); expect(h.length).toBe(1); return g.c.padOf(0)?.index; };
  expect(active()).toBe(0); g.press(1, 3); expect(g.frame()[0].use).toBe(true); expect(g.frame()[0].use).toBe(false); idle(); expect(active()).toBe(1);
  g.press(1, 3); g.axes(1, 0, -1, 0, 0); g.c.plan(1); expect(g.c.read(0, 0.1, "foot")).toMatchObject({ use: true, ahead: 1 }); idle(); g.press(1, 3); expect(g.frame()[0].use).toBe(true); idle();
  g.press(0, 7); expect(g.frame()[0].throttle).toBe(1); idle(); second!.buttons[7].value = 0.3; expect(g.frame()[0].throttle).toBeCloseTo(0.3); expect(active()).toBe(1); idle();
  g.press(0, 0); expect(g.frame()[0].boost).toBe(true); idle(); g.axes(1, 1, 0, 0, 0); expect(g.frame()[0].steer).toBeCloseTo(1); idle(); expect(active()).toBe(1);
  g.press(0, 0); g.frame(); idle(); g.axes(1, 0, 0, 0.45, -0.45); const h = g.frame()[0]; expect(h.aimX).toBeGreaterThan(0); expect(h.aimY).toBeGreaterThan(0);
  idle(); g.tap(0, 8); expect(active()).toBe(0); expect(g.maps).toEqual([undefined]);
});
test("alone, a held controller keeps the ride, two never mix, and the other one takes over after the release", () => {
  const g = game(2, true, [null, null], 1); g.press(1, 7); expect(g.frame()[0].throttle).toBe(1); g.press(0, 6, 3); g.axes(0, -1, 0, 1, 0);
  for (let k = 0; k < 3; k++) expect(g.frame()[0]).toMatchObject({ throttle: 1, brake: 0, steer: 0, use: false, aimX: 0 });
  g.press(1); expect(g.frame()[0]).toMatchObject({ throttle: 0, brake: 1, use: true, aimX: 1 }); expect(g.c.padOf(0)?.index).toBe(0);
});
test("alone, a drifting stick neither takes the ride nor holds on to it", () => {
  const g = game(2, true, [null, null], 1); g.axes(1, 0.2, 0.1, -0.2, 0.1); g.all[1]!.buttons[7].value = 0.05; g.frame(); expect(g.c.padOf(0)?.index).toBe(0);
  g.tap(1, 3); g.frame(); expect(g.c.padOf(0)?.index).toBe(1); g.press(0, 7); expect(g.frame()[0]).toMatchObject({ throttle: 1, steer: 0 }); expect(g.c.padOf(0)?.index).toBe(0);
});
test("alone, the controller in use is known by its index, not its place in the list, and the other one steps in when it goes", () => {
  const g = game(3, true, [null, null], 1); g.pull(0); g.press(2, 7); expect(g.frame()[0].throttle).toBe(1); g.press(2); g.frame(); expect(g.c.padOf(0)?.index).toBe(2);
  g.all.reverse(); g.frame(); expect(g.c.padOf(0)?.index).toBe(2); g.all.reverse(); g.put(0); g.frame(); expect(g.c.padOf(0)?.index).toBe(2);
  g.pull(2); expect(g.c.padOf(0)?.index).toBe(0); g.frame(); g.press(1, 3); expect(g.frame()[0].use).toBe(true); expect(g.c.padOf(0)?.index).toBe(1);
});
test("alone, a button held on the second controller through a closing map stays quiet until it is let go", () => {
  const g = game(2, false, [null, null], 1), root = new Item("div", { cls: "sheet" }); body.append(root); g.c.chartOpen({ root: html(root) }); g.frame(); g.press(1, 7, 1); g.frame();
  root.remove(); g.c.playing = true; g.c.clear(); expect(g.frame()[0]).toEqual(CALM); g.press(1); g.frame(); g.press(1, 7, 1); expect(g.frame()[0]).toMatchObject({ throttle: 1, drift: true });
});
test("the controller used alone changes no seat with two riders, and a picked keyboard stays the only one", () => {
  const g = game(2, true, [null, null], 1); g.tap(1, 3); expect(g.c.padOf(0)?.index).toBe(1); g.c.plan(2); expect([0, 1].map(i => g.c.padOf(i)?.index)).toEqual([0, 1]);
  const keys = game(2, true, ["keys", null], 1); keys.press(1, 7, 3); keys.axes(1, 1, 0, 1, 0); expect(keys.frame()[0]).toEqual(CALM); expect(keys.c.padOf(0)).toBeUndefined();
});
test("in the Play menu arrows start at Race and go by place, and leave options, sliders, typing and shortcuts alone", () => {
  const g = game(0, false, [null, null], 1), solo = new Field({ type: "radio", box: [0, 0, 60, 30] }), split = new Field({ type: "radio", box: [80, 0, 60, 30] }), sound = new Field({ type: "range", box: [0, 50, 200, 30] }), name = new Field({ box: [0, 100, 200, 30] });
  const race = new Item("button", { cls: "main", box: [0, 150, 90, 30] }), ride = new Item("button", { box: [100, 150, 90, 30] }), home = new Item("main", { cls: "menu home" }, solo, split, sound, name, race, ride); body.append(home);
  const go = (code: string, from: Item | null = focus, o = {}) => { focus = from; g.prevented.length = 0; g.key(code, o); return [focus, g.prevented.length > 0]; };
  expect(go("ArrowDown")).toEqual([race, true]); expect(go("ArrowRight")).toEqual([ride, true]); expect(go("ArrowLeft")).toEqual([race, true]);
  expect(go("ArrowDown", sound)).toEqual([name, true]); expect(go("ArrowUp", sound)).toEqual([split, true]); expect(go("ArrowDown", split)).toEqual([sound, true]);
  for (const [from, code] of [[solo, "ArrowRight"], [split, "ArrowLeft"], [sound, "ArrowRight"], [name, "ArrowUp"], [name, "ArrowLeft"], [race, "Tab"], [ride, "ArrowDown"]] as const) expect(go(code, from)).toEqual([from, false]);
  expect(go("ArrowRight", race, { metaKey: true })).toEqual([race, false]); expect(go("ArrowRight", race, { shiftKey: true })).toEqual([race, false]);
  body.append(new Item("div", { cls: "sheet card" }, new Item("button"))); expect(go("ArrowRight", race)).toEqual([race, false]); expect(go("Tab", race)).toEqual([race, false]);
});
test("the pause menu keeps keyboard navigation on its visible controls", () => {
  const g = game(0, false), resume = new Item("button", { id: "resume", cls: "main", box: [0, 0, 80, 36] });
  const map = new Item("button", { box: [0, 45, 80, 36] }), hidden = new Item("button");
  hidden.hidden = true;
  body.append(new Item("button"), new Item("div", { cls: "sheet", id: "pause-screen" }, resume, hidden, map));
  resume.focus(); g.key("ArrowDown"); expect(focus).toBe(map);
  g.key("Tab"); expect(focus).toBe(resume);
  g.key("Tab", { shiftKey: true }); expect(focus).toBe(map);
});

test("Tab goes round the full map or the logbook on top of it, and arrows leave a pin that is being placed alone", () => {
  const g = game(0, false, [null, null], 1), under = new Item("button"), close = new Item("button", { cls: "main", box: [0, 0, 50, 30] }), book = new Item("button", { box: [60, 0, 50, 30] }), off = new Item("button"), pin = new Item("button", { box: [0, 50, 50, 30] }), frame = new Item("div", {}, pin); off.disabled = true;
  body.append(new Item("main", { cls: "menu home" }, under), new Item("div", { cls: "sheet", id: "map-screen" }, close, book, off, frame));
  const tab = (shiftKey = false) => { g.key("Tab", { shiftKey }); return focus; }, arrow = (code: string) => { g.key(code); return focus; };
  focus = close; expect([tab(), tab(), tab(), tab(true), tab(true)]).toEqual([book, pin, close, pin, book]);
  focus = under; expect(tab(true)).toBe(pin); focus = null; expect(tab()).toBe(close);
  expect(arrow("ArrowDown")).toBe(pin); frame.classes.add("placing"); expect(arrow("ArrowUp")).toBe(pin); frame.classes.clear(); expect(arrow("ArrowUp")).toBe(close);
  const one = new Item("button", { box: [0, 0, 50, 30] }), back = new Item("button", { cls: "back", box: [60, 0, 50, 30] }), log = new Item("section", { cls: "sheet logbook" }, one, back); body.append(log);
  focus = back; expect(tab()).toBe(one); expect(arrow("ArrowRight")).toBe(back); log.remove();
  g.c.playing = true; focus = close; expect([arrow("ArrowDown"), tab()]).toEqual([close, close]); expect(g.c.read(0, 0.1).brake).toBe(1);
});
